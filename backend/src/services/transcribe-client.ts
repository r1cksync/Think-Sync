import {
  TranscribeStreamingClient,
  StartStreamTranscriptionCommand,
  type LanguageCode,
} from '@aws-sdk/client-transcribe-streaming';
import {
  KinesisClient,
  GetShardIteratorCommand,
  GetRecordsCommand,
  ListShardsCommand,
} from '@aws-sdk/client-kinesis';
import { TranscriptChunk } from '../db/mongo';
import { getPub } from '../db/redis';
import { logger } from '../utils/logger';

/**
 * Bridges Kinesis → Transcribe Streaming for a given meeting. The bot
 * publishes raw 16kHz mono PCM chunks to a partition key equal to the
 * meetingId; this function reads the shard, pipes the bytes into Transcribe
 * Streaming, persists each finalized utterance to DocumentDB, and broadcasts
 * partials over Redis pub/sub for the websocket layer to relay to the UI.
 */
export async function streamTranscribe(meetingId: string, languageCode: LanguageCode = 'en-US') {
  const region = process.env.AWS_REGION ?? 'us-east-1';
  const streamName = process.env.AUDIO_STREAM_NAME!;
  const kinesis = new KinesisClient({ region });
  const transcribe = new TranscribeStreamingClient({ region });

  const shards = await kinesis.send(new ListShardsCommand({ StreamName: streamName }));
  const shard = shards.Shards?.[0];
  if (!shard) throw new Error('no shards');
  const it = await kinesis.send(
    new GetShardIteratorCommand({
      StreamName: streamName,
      ShardId: shard.ShardId!,
      ShardIteratorType: 'LATEST',
    }),
  );
  let iterator = it.ShardIterator!;
  let alive = true;

  async function* audioStream() {
    while (alive) {
      const recs = await kinesis.send(new GetRecordsCommand({ ShardIterator: iterator, Limit: 25 }));
      iterator = recs.NextShardIterator ?? iterator;
      for (const r of recs.Records ?? []) {
        if (r.PartitionKey !== meetingId) continue;
        if (!r.Data) continue;
        yield { AudioEvent: { AudioChunk: r.Data } };
      }
      if (!recs.Records?.length) await new Promise((res) => setTimeout(res, 200));
    }
  }

  const out = await transcribe.send(
    new StartStreamTranscriptionCommand({
      LanguageCode: languageCode,
      MediaSampleRateHertz: 16000,
      MediaEncoding: 'pcm',
      ShowSpeakerLabel: true,
      AudioStream: audioStream(),
      VocabularyName: process.env.TRANSCRIBE_VOCABULARY_NAME,
    }),
  );

  const pub = getPub();
  try {
    for await (const event of out.TranscriptResultStream ?? []) {
      const result = event.TranscriptEvent?.Transcript?.Results?.[0];
      if (!result?.Alternatives?.length) continue;
      const alt = result.Alternatives[0];
      const speaker = alt.Items?.[0]?.Speaker ?? 'spk_0';
      const startMs = Math.round((result.StartTime ?? 0) * 1000);
      const endMs = Math.round((result.EndTime ?? 0) * 1000);
      const payload = {
        meetingId,
        startMs,
        endMs,
        text: alt.Transcript ?? '',
        speakerLabel: speaker,
        confidence: alt.Items?.[0]?.Confidence ?? 0,
        isPartial: !!result.IsPartial,
      };
      await pub.publish(`meeting:${meetingId}:transcript`, JSON.stringify(payload));
      if (!result.IsPartial) {
        await TranscriptChunk.create(payload);
      }
    }
  } catch (err) {
    logger.error({ err, meetingId }, 'transcribe stream failed');
  } finally {
    alive = false;
  }
}

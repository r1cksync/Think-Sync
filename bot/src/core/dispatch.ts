import type { Logger } from 'pino';
import { GoogleMeetAdapter } from '../google-meet/adapter';
import { TeamsAdapter } from '../teams/adapter';
import { ZoomAdapter } from '../zoom/adapter';
import { KinesisAudioSink } from './kinesis-audio-sink';
import type { BotJob, MeetingAdapter, AdapterContext } from './types';

const ADAPTERS: MeetingAdapter[] = [new GoogleMeetAdapter(), new TeamsAdapter(), new ZoomAdapter()];

export async function dispatchBot(job: BotJob, logger: Logger): Promise<void> {
  const adapter =
    ADAPTERS.find((a) => a.platform === job.platform) ?? ADAPTERS.find((a) => a.matchesUrl(job.joinUrl));
  if (!adapter) throw new Error(`no adapter for platform ${job.platform}`);

  const audioSink = new KinesisAudioSink(
    process.env.AUDIO_STREAM_NAME ?? 'thinksync-audio',
    process.env.RECORDINGS_BUCKET ?? 'thinksync-recordings',
    job.meetingId,
  );

  const ctx: AdapterContext = {
    logger,
    audioSink,
    emitEvent: (e) => logger.info({ event: e }, 'bot event'),
  };

  const session = await adapter.join(job, ctx);
  logger.info({ meetingId: job.meetingId }, 'bot joined');

  const maxDurationMs = 4 * 60 * 60 * 1000;
  const start = Date.now();
  while (session.isActive() && Date.now() - start < maxDurationMs) {
    await new Promise((r) => setTimeout(r, 5000));
  }
  await session.leave();
  await audioSink.finalize();
  logger.info({ meetingId: job.meetingId }, 'bot left');
}

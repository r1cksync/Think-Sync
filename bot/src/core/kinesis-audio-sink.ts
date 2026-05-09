import { KinesisClient, PutRecordCommand } from '@aws-sdk/client-kinesis';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import type { AudioSink } from './types';

export class KinesisAudioSink implements AudioSink {
  private kinesis = new KinesisClient({ region: process.env.AWS_REGION ?? 'us-east-1' });
  private s3 = new S3Client({ region: process.env.AWS_REGION ?? 'us-east-1' });
  private buffer: Buffer[] = [];
  private bufferedBytes = 0;
  private segmentSec = 30;
  private segmentStartMs: number | null = null;

  constructor(
    private streamName: string,
    private bucket: string,
    private meetingId: string,
  ) {}

  push(chunk: Buffer, timestampMs: number): void {
    if (this.segmentStartMs === null) this.segmentStartMs = timestampMs;
    this.kinesis
      .send(
        new PutRecordCommand({
          StreamName: this.streamName,
          PartitionKey: this.meetingId,
          Data: chunk,
        }),
      )
      .catch((e) => console.error('kinesis put failed', e));
    this.buffer.push(chunk);
    this.bufferedBytes += chunk.length;
    if (timestampMs - this.segmentStartMs >= this.segmentSec * 1000) {
      void this.flushSegment(timestampMs);
    }
  }

  private async flushSegment(endMs: number): Promise<void> {
    const data = Buffer.concat(this.buffer);
    this.buffer = [];
    this.bufferedBytes = 0;
    const startMs = this.segmentStartMs ?? 0;
    this.segmentStartMs = endMs;
    const key = `recordings/${this.meetingId}/segment-${startMs}-${endMs}.pcm`;
    try {
      await this.s3.send(
        new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: data, ContentType: 'audio/L16' }),
      );
    } catch (e) {
      console.error('s3 put failed', e);
    }
  }

  async finalize(): Promise<void> {
    if (this.buffer.length) {
      const data = Buffer.concat(this.buffer);
      const key = `recordings/${this.meetingId}/final.pcm`;
      await this.s3.send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: data }));
      this.buffer = [];
    }
  }
}

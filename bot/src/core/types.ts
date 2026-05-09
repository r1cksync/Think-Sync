import { z } from 'zod';

export const BotJobSchema = z.object({
  meetingId: z.string().uuid(),
  platform: z.enum(['GOOGLE_MEET', 'MICROSOFT_TEAMS', 'ZOOM']),
  joinUrl: z.string().url(),
  displayName: z.string().default('ThinkSync Bot'),
  language: z.string().default('en-US'),
  passcode: z.string().optional(),
  scheduledStart: z.string().datetime().optional(),
});
export type BotJob = z.infer<typeof BotJobSchema>;

export interface MeetingAdapter {
  platform: BotJob['platform'];
  matchesUrl(url: string): boolean;
  join(job: BotJob, ctx: AdapterContext): Promise<AdapterSession>;
}

export interface AdapterContext {
  logger: { info: (m: string, e?: any) => void; warn: (m: string, e?: any) => void; error: (m: string, e?: any) => void };
  emitEvent: (event: BotEvent) => void;
  audioSink: AudioSink;
  videoSink?: VideoSink;
}

export interface AdapterSession {
  leave(): Promise<void>;
  isActive(): boolean;
}

export interface AudioSink {
  push(chunk: Buffer, timestampMs: number): void;
  finalize(): Promise<void>;
}

export interface VideoSink {
  pushFrame(frame: Buffer, timestampMs: number): void;
  finalize(): Promise<void>;
}

export type BotEvent =
  | { type: 'bot:joined'; meetingId: string; at: number }
  | { type: 'bot:participant_joined'; meetingId: string; name: string }
  | { type: 'bot:participant_left'; meetingId: string; name: string }
  | { type: 'bot:host_ended'; meetingId: string }
  | { type: 'bot:lobby_denied'; meetingId: string; reason: string }
  | { type: 'bot:error'; meetingId: string; message: string }
  | { type: 'bot:recording_segment'; meetingId: string; s3Key: string; durationMs: number };

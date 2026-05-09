export const KINESIS_TOPICS = {
  AUDIO: 'thinksync-audio',
  TRANSCRIPT: 'thinksync-transcript',
  EVENTS: 'thinksync-events',
} as const;

export const SQS_QUEUES = {
  ANALYTICS: 'thinksync-analytics',
  AGENT: 'thinksync-agent',
  INTEGRATIONS: 'thinksync-integrations',
  DLQ: 'thinksync-dlq',
} as const;

export const REDIS_CHANNELS = {
  liveTranscript: (meetingId: string) => `meeting:${meetingId}:transcript`,
  liveScores: (meetingId: string) => `meeting:${meetingId}:scores`,
  coaching: (meetingId: string) => `meeting:${meetingId}:coaching`,
  agentEvents: (orgId: string) => `org:${orgId}:agents`,
} as const;

export const S3_PREFIXES = {
  recordings: 'recordings',
  audioChunks: 'audio-chunks',
  exports: 'exports',
  thumbnails: 'thumbnails',
  agentTraces: 'agent-traces',
} as const;

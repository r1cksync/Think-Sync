import { z } from 'zod';

export const ScoreBand = z.enum(['POOR', 'AVERAGE', 'GOOD', 'GREAT']);
export type ScoreBand = z.infer<typeof ScoreBand>;

export const Score = z.object({
  value: z.number().min(0).max(100),
  band: ScoreBand,
});
export type Score = z.infer<typeof Score>;

export const TimeSeriesPoint = z.object({
  tMs: z.number().int().nonnegative(),
  readScore: z.number().min(0).max(100),
  engagement: z.number().min(0).max(100),
  sentiment: z.number().min(0).max(100),
});
export type TimeSeriesPoint = z.infer<typeof TimeSeriesPoint>;

export const ParticipantStanding = z.object({
  participantId: z.string(),
  displayName: z.string(),
  participantScore: z.number().min(0).max(100),
  engagement: z.number().min(0).max(100),
  sentiment: z.number().min(0).max(100),
  charisma: z.number().min(0).max(100),
  bias: z.number().min(0).max(100),
  micOffPct: z.number().min(0).max(100),
  cameraOffPct: z.number().min(0).max(100),
  talkSharePct: z.number().min(0).max(100),
});
export type ParticipantStanding = z.infer<typeof ParticipantStanding>;

export const MeetingAnalytics = z.object({
  meetingId: z.string().uuid(),
  readScore: Score,
  engagement: Score,
  sentiment: Score,
  summaryShort: z.string(),
  summaryLong: z.string(),
  keywords: z.array(z.string()),
  topics: z.array(z.string()),
  participation: z.array(
    z.object({
      participantId: z.string(),
      displayName: z.string(),
      sharePct: z.number().min(0).max(100),
    }),
  ),
  absentees: z.array(z.string()).default([]),
  standings: z.array(ParticipantStanding),
  timeSeries: z.array(TimeSeriesPoint),
  generatedAt: z.string().datetime(),
  modelVersions: z.record(z.string(), z.string()).default({}),
});
export type MeetingAnalytics = z.infer<typeof MeetingAnalytics>;

import { z } from 'zod';

export const MeetingPlatform = z.enum(['google_meet', 'microsoft_teams', 'zoom', 'webex', 'other']);
export type MeetingPlatform = z.infer<typeof MeetingPlatform>;

export const MeetingStatus = z.enum([
  'scheduled',
  'bot_dispatching',
  'bot_joining',
  'in_progress',
  'finalizing',
  'completed',
  'failed',
  'cancelled',
]);
export type MeetingStatus = z.infer<typeof MeetingStatus>;

export const Participant = z.object({
  id: z.string(),
  displayName: z.string(),
  email: z.string().email().nullable().optional(),
  isHost: z.boolean().default(false),
  isInternal: z.boolean().default(true),
  joinedAt: z.string().datetime().nullable().optional(),
  leftAt: z.string().datetime().nullable().optional(),
  talkSeconds: z.number().int().nonnegative().default(0),
  micOffPct: z.number().min(0).max(100).default(0),
  cameraOffPct: z.number().min(0).max(100).default(0),
});
export type Participant = z.infer<typeof Participant>;

export const Meeting = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  ownerId: z.string().uuid(),
  title: z.string(),
  platform: MeetingPlatform,
  externalMeetingId: z.string().nullable(),
  joinUrl: z.string().url().nullable(),
  status: MeetingStatus,
  scheduledStart: z.string().datetime().nullable(),
  scheduledEnd: z.string().datetime().nullable(),
  actualStart: z.string().datetime().nullable(),
  actualEnd: z.string().datetime().nullable(),
  durationSec: z.number().int().nonnegative().nullable(),
  recordingS3Key: z.string().nullable(),
  participants: z.array(Participant).default([]),
  language: z.string().default('en-US'),
  tags: z.array(z.string()).default([]),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type Meeting = z.infer<typeof Meeting>;

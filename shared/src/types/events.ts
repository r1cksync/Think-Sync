import { z } from 'zod';

/**
 * WebSocket / Kinesis event topics.
 * Naming: <domain>.<entity>.<action>
 */
export const EventTopic = z.enum([
  'meeting.lifecycle.scheduled',
  'meeting.lifecycle.bot_dispatched',
  'meeting.lifecycle.started',
  'meeting.lifecycle.ended',
  'meeting.lifecycle.failed',
  'transcript.segment.partial',
  'transcript.segment.final',
  'transcript.speaker.changed',
  'analytics.score.update',
  'analytics.report.ready',
  'agent.run.queued',
  'agent.run.started',
  'agent.run.progress',
  'agent.run.succeeded',
  'agent.run.failed',
  'integration.synced',
  'coaching.nudge',
]);
export type EventTopic = z.infer<typeof EventTopic>;

export const WsEnvelope = z.object({
  topic: EventTopic,
  meetingId: z.string().uuid().nullable(),
  orgId: z.string().uuid(),
  ts: z.string().datetime(),
  payload: z.unknown(),
});
export type WsEnvelope = z.infer<typeof WsEnvelope>;

import { z } from 'zod';

export const TranscriptSegment = z.object({
  id: z.string(),
  meetingId: z.string().uuid(),
  speakerLabel: z.string(),
  speakerId: z.string().nullable(),
  startMs: z.number().int().nonnegative(),
  endMs: z.number().int().nonnegative(),
  text: z.string(),
  confidence: z.number().min(0).max(1),
  isPartial: z.boolean().default(false),
  language: z.string().default('en-US'),
  sentiment: z.enum(['positive', 'neutral', 'negative', 'mixed']).optional(),
  fillerCount: z.number().int().nonnegative().default(0),
  redactedSpans: z
    .array(
      z.object({
        type: z.enum(['email', 'phone', 'ssn', 'credit_card', 'name', 'address', 'other']),
        startChar: z.number().int(),
        endChar: z.number().int(),
      }),
    )
    .default([]),
});
export type TranscriptSegment = z.infer<typeof TranscriptSegment>;

export const Chapter = z.object({
  id: z.string(),
  meetingId: z.string().uuid(),
  index: z.number().int().nonnegative(),
  startMs: z.number().int().nonnegative(),
  endMs: z.number().int().nonnegative(),
  title: z.string(),
  description: z.string(),
  bullets: z.array(z.string()).default([]),
});
export type Chapter = z.infer<typeof Chapter>;

export const Highlight = z.object({
  id: z.string(),
  meetingId: z.string().uuid(),
  kind: z.enum(['key_question', 'topic', 'action_item', 'decision', 'risk', 'kudos']),
  startMs: z.number().int().nonnegative(),
  text: z.string(),
  proposedAnswer: z.string().nullable().optional(),
  acceptedAt: z.string().datetime().nullable().optional(),
  rejectedAt: z.string().datetime().nullable().optional(),
});
export type Highlight = z.infer<typeof Highlight>;

export const ActionItem = z.object({
  id: z.string(),
  meetingId: z.string().uuid(),
  startMs: z.number().int().nonnegative(),
  text: z.string(),
  ownerName: z.string().nullable(),
  ownerEmail: z.string().email().nullable(),
  dueDate: z.string().datetime().nullable(),
  status: z.enum(['open', 'in_progress', 'done', 'dropped']).default('open'),
  externalLinks: z
    .array(
      z.object({
        provider: z.string(),
        url: z.string().url(),
        externalId: z.string(),
      }),
    )
    .default([]),
});
export type ActionItem = z.infer<typeof ActionItem>;

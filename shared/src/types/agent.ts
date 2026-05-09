import { z } from 'zod';

export const AgentCategory = z.enum([
  'project_management',
  'communication',
  'crm',
  'engineering',
  'knowledge',
  'people',
  'sales',
  'support',
  'finance',
  'compliance',
  'analytics',
  'productivity',
  'meta',
]);
export type AgentCategory = z.infer<typeof AgentCategory>;

export const AgentTrigger = z.enum([
  'meeting_finalized',
  'action_item_detected',
  'key_question_detected',
  'sentiment_drop',
  'risk_detected',
  'manual',
  'scheduled',
]);
export type AgentTrigger = z.infer<typeof AgentTrigger>;

export const AgentDescriptor = z.object({
  slug: z.string(),
  name: z.string(),
  category: AgentCategory,
  description: z.string(),
  triggers: z.array(AgentTrigger),
  requiredIntegrations: z.array(z.string()).default([]),
  inputSchema: z.unknown(),
  outputSchema: z.unknown(),
  defaultModel: z.string().default('anthropic.claude-3-5-sonnet-20240620-v1:0'),
  enabledByDefault: z.boolean().default(false),
});
export type AgentDescriptor = z.infer<typeof AgentDescriptor>;

export const AgentRunStatus = z.enum([
  'queued',
  'running',
  'awaiting_human',
  'succeeded',
  'failed',
  'cancelled',
]);
export type AgentRunStatus = z.infer<typeof AgentRunStatus>;

export const AgentRun = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  meetingId: z.string().uuid().nullable(),
  agentSlug: z.string(),
  status: AgentRunStatus,
  trigger: AgentTrigger,
  input: z.unknown(),
  output: z.unknown().nullable(),
  errorMessage: z.string().nullable(),
  costUsd: z.number().nonnegative().default(0),
  tokensIn: z.number().int().nonnegative().default(0),
  tokensOut: z.number().int().nonnegative().default(0),
  startedAt: z.string().datetime(),
  finishedAt: z.string().datetime().nullable(),
  trace: z.array(z.unknown()).default([]),
});
export type AgentRun = z.infer<typeof AgentRun>;

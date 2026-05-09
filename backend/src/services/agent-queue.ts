import { Queue } from 'bullmq';
import IORedis from 'ioredis';

const connection = new IORedis(process.env.REDIS_URL ?? 'redis://localhost:6379', {
  maxRetriesPerRequest: null,
});

export const agentQueue = new Queue('agent-runs', { connection });
export const analyticsQueue = new Queue('analytics', { connection });
export const integrationsQueue = new Queue('integrations', { connection });

export async function enqueueAgentRun(runId: string) {
  await agentQueue.add('run', { runId }, { attempts: 3, backoff: { type: 'exponential', delay: 5000 } });
}

export async function enqueueAnalytics(meetingId: string) {
  await analyticsQueue.add('finalize', { meetingId }, { attempts: 3, backoff: { type: 'exponential', delay: 10_000 } });
}

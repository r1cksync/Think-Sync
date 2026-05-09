import { Worker, Queue } from 'bullmq';
import IORedis from 'ioredis';
import { runAgent } from './agent-runner';
import { finalizeMeeting } from './analytics-finalizer';
import { startAgentResultsConsumer } from './agent-results';
import { runDigest } from './email-digest';
import { logger } from '../utils/logger';

const connection = new IORedis(process.env.REDIS_URL ?? 'redis://localhost:6379', {
  maxRetriesPerRequest: null,
});

export async function startWorkers() {
  new Worker(
    'agent-runs',
    async (job) => {
      const { runId } = job.data as { runId: string };
      await runAgent(runId);
    },
    { connection, concurrency: 8 },
  );

  new Worker(
    'analytics',
    async (job) => {
      const { meetingId } = job.data as { meetingId: string };
      await finalizeMeeting(meetingId);
    },
    { connection, concurrency: 4 },
  );

  // Email digests — repeatable cron jobs scheduled at boot.
  const digestQueue = new Queue('digests', { connection });
  await digestQueue.add('daily', {}, { repeat: { pattern: '0 13 * * 1-5' }, jobId: 'digest:daily' }); // 13:00 UTC ≈ 9am ET
  await digestQueue.add('weekly', {}, { repeat: { pattern: '0 13 * * 1' }, jobId: 'digest:weekly' });
  new Worker(
    'digests',
    async (job) => {
      if (job.name === 'daily' || job.name === 'weekly') await runDigest(job.name);
    },
    { connection, concurrency: 1 },
  );

  // Long-poll SQS for finished agent runs from the Python service.
  startAgentResultsConsumer().catch((err) => logger.error({ err }, 'agent-results consumer crashed'));

  // Outbound webhook delivery loop (public webhooks → customer endpoints).
  import('../services/webhook-dispatch').then(({ startWebhookDispatcher }) => {
    startWebhookDispatcher().catch((err) => logger.error({ err }, 'webhook dispatcher crashed'));
  });

  // Real-time analytics: rolling read/engagement/sentiment + coaching nudges.
  import('../services/realtime-analytics').then(({ startRealtimeAnalytics }) => {
    startRealtimeAnalytics().catch((err) => logger.error({ err }, 'realtime analytics crashed'));
  });

  // Outlook calendar poller — only when Microsoft OAuth is configured.
  if (process.env.MICROSOFT_CLIENT_ID && process.env.MICROSOFT_CLIENT_SECRET) {
    import('../services/outlook-calendar').then(({ startOutlookCalendarSync }) => {
      startOutlookCalendarSync().catch((err) => logger.error({ err }, 'outlook poller crashed'));
    });
  }

  logger.info('workers started');
}

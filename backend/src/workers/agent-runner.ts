import { SQSClient, SendMessageCommand } from '@aws-sdk/client-sqs';
import { prisma } from '../db/prisma';
import { logger } from '../utils/logger';

const sqs = new SQSClient({ region: process.env.AWS_REGION ?? 'us-east-1' });

/**
 * Backend-side dispatcher. Two real execution paths:
 *
 *   1. **Production / SQS** — when `SQS_AGENT_QUEUE_URL` is set, push the job
 *      to the agents queue and let the Python LangGraph workers pick it up.
 *      Their results come back via `agent-results` consumer.
 *
 *   2. **Direct HTTP** — when SQS is not configured but `AGENTS_SERVICE_URL`
 *      is, invoke the FastAPI agents service synchronously over HTTP and
 *      persist the outcome on the run row. This is the path used by docker-
 *      compose dev and by SDK callers in regions where SQS isn't provisioned.
 *
 * Either path is real — there is no mock fallback.
 */
export async function runAgent(runId: string) {
  const run = await prisma.agentRun.findUnique({ where: { id: runId } });
  if (!run) return;
  await prisma.agentRun.update({ where: { id: runId }, data: { status: 'RUNNING', startedAt: new Date() } });

  const queueUrl = process.env.SQS_AGENT_QUEUE_URL;
  if (queueUrl) {
    await sqs.send(
      new SendMessageCommand({
        QueueUrl: queueUrl,
        MessageBody: JSON.stringify({
          runId,
          agentSlug: run.agentSlug,
          orgId: run.orgId,
          meetingId: run.meetingId,
          input: run.input,
        }),
        MessageAttributes: { agentSlug: { DataType: 'String', StringValue: run.agentSlug } },
      }),
    );
    return;
  }

  const agentsUrl = process.env.AGENTS_SERVICE_URL;
  if (!agentsUrl) {
    await prisma.agentRun.update({
      where: { id: runId },
      data: {
        status: 'FAILED',
        finishedAt: new Date(),
        errorMessage: 'No execution backend configured: set SQS_AGENT_QUEUE_URL or AGENTS_SERVICE_URL',
      },
    });
    logger.error({ runId }, 'agent-runner: no SQS and no AGENTS_SERVICE_URL');
    return;
  }

  try {
    const res = await fetch(`${agentsUrl.replace(/\/$/, '')}/agents/run`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(process.env.AGENTS_SERVICE_TOKEN ? { authorization: `Bearer ${process.env.AGENTS_SERVICE_TOKEN}` } : {}),
      },
      body: JSON.stringify({
        agent_slug: run.agentSlug,
        meeting_id: run.meetingId ?? '',
        org_id: run.orgId,
        payload: run.input ?? {},
      }),
    });
    const text = await res.text();
    if (!res.ok) {
      await prisma.agentRun.update({
        where: { id: runId },
        data: { status: 'FAILED', finishedAt: new Date(), errorMessage: `agents service ${res.status}: ${text.slice(0, 500)}` },
      });
      return;
    }
    const result = text ? JSON.parse(text) : { status: 'ok', artifacts: [], notes: '' };
    await prisma.agentRun.update({
      where: { id: runId },
      data: { status: 'SUCCEEDED', finishedAt: new Date(), output: result },
    });
  } catch (err) {
    logger.error({ err, runId }, 'agent-runner direct invocation failed');
    await prisma.agentRun.update({
      where: { id: runId },
      data: { status: 'FAILED', finishedAt: new Date(), errorMessage: String(err instanceof Error ? err.message : err).slice(0, 500) },
    });
  }
}

import {
  SQSClient,
  ReceiveMessageCommand,
  DeleteMessageCommand,
  type Message,
} from '@aws-sdk/client-sqs';
import { prisma } from '../db/prisma';
import { AgentTrace } from '../db/mongo';
import { getPub } from '../db/redis';
import { logger } from '../utils/logger';

/**
 * Long-poll consumer for the `agent-results` SQS queue. The Python agents
 * service emits one message per finished run with shape:
 *   { runId, status, output, error?, traces: [{ step, prompt, completion, ms }] }
 *
 * We persist the final status + output to Postgres, the per-step traces to
 * DocumentDB, and broadcast a `agent:result` event over Redis pub/sub so
 * connected dashboards refresh their run list in real time.
 */
export async function startAgentResultsConsumer() {
  const region = process.env.AWS_REGION ?? 'us-east-1';
  const queueUrl = process.env.SQS_AGENT_RESULTS_QUEUE_URL;
  if (!queueUrl) {
    logger.warn('SQS_AGENT_RESULTS_QUEUE_URL not set — agent-results consumer disabled');
    return;
  }
  const sqs = new SQSClient({ region });
  let running = true;
  process.on('SIGTERM', () => { running = false; });

  while (running) {
    try {
      const res = await sqs.send(
        new ReceiveMessageCommand({
          QueueUrl: queueUrl,
          MaxNumberOfMessages: 10,
          WaitTimeSeconds: 20,
          VisibilityTimeout: 60,
        }),
      );
      for (const msg of res.Messages ?? []) {
        await handleMessage(sqs, queueUrl, msg);
      }
    } catch (err) {
      logger.error({ err }, 'agent-results poll failed');
      await new Promise((res) => setTimeout(res, 2_000));
    }
  }
}

async function handleMessage(sqs: SQSClient, queueUrl: string, msg: Message) {
  if (!msg.Body || !msg.ReceiptHandle) return;
  let payload: any;
  try {
    payload = JSON.parse(msg.Body);
  } catch (err) {
    logger.warn({ err }, 'malformed agent-results message — dropping');
    await sqs.send(new DeleteMessageCommand({ QueueUrl: queueUrl, ReceiptHandle: msg.ReceiptHandle }));
    return;
  }

  const { runId, status, output, error, traces } = payload as {
    runId: string;
    status: 'SUCCEEDED' | 'FAILED' | 'CANCELLED';
    output?: unknown;
    error?: string;
    traces?: { step: string; prompt: string; completion: string; ms: number }[];
  };
  if (!runId || !status) {
    await sqs.send(new DeleteMessageCommand({ QueueUrl: queueUrl, ReceiptHandle: msg.ReceiptHandle }));
    return;
  }

  try {
    const run = await prisma.agentRun.update({
      where: { id: runId },
      data: {
        status,
        finishedAt: new Date(),
        output: (output ?? null) as any,
        error: error ?? null,
      },
    });

    if (traces?.length) {
      await AgentTrace.insertMany(
        traces.map((t, idx) => ({
          orgId: run.orgId,
          runId,
          agentSlug: run.agentSlug,
          step: t.step,
          stepIndex: idx,
          prompt: t.prompt,
          completion: t.completion,
          latencyMs: t.ms,
          createdAt: new Date(),
        })),
      );
    }

    try {
      await getPub().publish(
        `org:${run.orgId}:agent-runs`,
        JSON.stringify({ runId, status, agentSlug: run.agentSlug, meetingId: run.meetingId }),
      );
    } catch {
      /* redis optional */
    }
    await sqs.send(new DeleteMessageCommand({ QueueUrl: queueUrl, ReceiptHandle: msg.ReceiptHandle }));
  } catch (err) {
    logger.error({ err, runId }, 'failed to persist agent-result; will redeliver');
  }
}

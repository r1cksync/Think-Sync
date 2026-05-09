import { createHmac, timingSafeEqual } from 'node:crypto';
import { prisma } from '../db/prisma';
import { logger } from '../utils/logger';

/**
 * Outbound webhook dispatcher with HMAC-SHA256 signing and exponential
 * backoff. Public events:
 *   meeting.created, meeting.finalized, meeting.recap_ready
 *   action_item.created, action_item.completed
 *   agent_run.succeeded, agent_run.failed
 *   comment.created
 */

const RETRY_DELAYS_SEC = [60, 300, 900, 3_600, 14_400, 86_400]; // 1m → 24h

export interface WebhookEvent {
  orgId: string;
  event: string;
  payload: unknown;
}

export async function dispatchWebhookEvent(evt: WebhookEvent): Promise<void> {
  const hooks = await prisma.webhook.findMany({
    where: { orgId: evt.orgId, active: true, events: { has: evt.event } },
  });
  if (!hooks.length) return;

  await Promise.all(
    hooks.map((h) =>
      prisma.webhookDelivery.create({
        data: {
          webhookId: h.id,
          event: evt.event,
          payload: evt.payload as any,
          nextRetryAt: new Date(),
        },
      }),
    ),
  );
}

export async function deliverPending(now: Date = new Date()): Promise<number> {
  const due = await prisma.webhookDelivery.findMany({
    where: {
      succeededAt: null,
      failedAt: null,
      nextRetryAt: { lte: now },
    },
    take: 50,
    include: { webhook: true },
  });

  let processed = 0;
  for (const d of due) {
    if (!d.webhook.active) continue;
    const body = JSON.stringify({
      id: d.id,
      event: d.event,
      created_at: d.createdAt.toISOString(),
      data: d.payload,
    });
    const signature = createHmac('sha256', d.webhook.secret).update(body).digest('hex');
    let status = 0;
    let respBody = '';
    try {
      const res = await fetch(d.webhook.url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-thinksync-event': d.event,
          'x-thinksync-signature': `sha256=${signature}`,
          'x-thinksync-delivery': d.id,
        },
        body,
        signal: AbortSignal.timeout(15_000),
      });
      status = res.status;
      respBody = (await res.text()).slice(0, 4_000);
    } catch (err) {
      respBody = `network: ${(err as Error).message}`;
    }

    const ok = status >= 200 && status < 300;
    const attempt = d.attempt + 1;
    if (ok) {
      await prisma.webhookDelivery.update({
        where: { id: d.id },
        data: { statusCode: status, responseBody: respBody, succeededAt: new Date(), attempt },
      });
    } else if (attempt >= RETRY_DELAYS_SEC.length) {
      await prisma.webhookDelivery.update({
        where: { id: d.id },
        data: { statusCode: status, responseBody: respBody, failedAt: new Date(), attempt },
      });
      logger.warn({ id: d.id, status }, 'webhook permanently failed');
    } else {
      const next = new Date(now.getTime() + RETRY_DELAYS_SEC[attempt]! * 1000);
      await prisma.webhookDelivery.update({
        where: { id: d.id },
        data: { statusCode: status, responseBody: respBody, attempt, nextRetryAt: next },
      });
    }
    processed += 1;
  }
  return processed;
}

/** Verify an inbound webhook signature (used by integration webhook handlers
 *  that embed our own shared-secret style scheme). */
export function verifySignature(secret: string, body: string, header: string | undefined): boolean {
  if (!header) return false;
  const [scheme, sig] = header.split('=');
  if (scheme !== 'sha256' || !sig) return false;
  const expected = createHmac('sha256', secret).update(body).digest('hex');
  const a = Buffer.from(sig, 'hex');
  const b = Buffer.from(expected, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function startWebhookDispatcher(): Promise<void> {
  let running = true;
  process.on('SIGTERM', () => { running = false; });
  while (running) {
    try {
      const n = await deliverPending();
      if (n === 0) await new Promise((res) => setTimeout(res, 5_000));
    } catch (err) {
      logger.error({ err }, 'webhook dispatcher tick failed');
      await new Promise((res) => setTimeout(res, 5_000));
    }
  }
}

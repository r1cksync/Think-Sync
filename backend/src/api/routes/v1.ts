import { Router } from 'express';
import { z } from 'zod';
import { AGENT_BY_SLUG } from '@thinksync/shared';
import { prisma } from '../../db/prisma';
import { enqueueAgentRun } from '../../services/agent-queue';
import { requireApiKey, requireScope, type ApiKeyRequest } from '../middleware/api-key';

/**
 * Public REST API, mounted at /v1. Authenticated with personal access tokens
 * (tsk_…) issued under Settings → API keys. Stable contract — breaking
 * changes ship as /v2.
 */
export const v1Router: Router = Router();

v1Router.use(requireApiKey);

v1Router.get('/me', (req: ApiKeyRequest, res) => {
  res.json({ orgId: req.orgId, userId: req.userId, scopes: req.scopes });
});

// ---- Meetings ---------------------------------------------------------------

v1Router.get('/meetings', requireScope('org:read'), async (req: ApiKeyRequest, res, next) => {
  try {
    const { limit = '25', cursor, status } = req.query as Record<string, string>;
    const take = Math.min(Number(limit) || 25, 100);
    const meetings = await prisma.meeting.findMany({
      where: { orgId: req.orgId!, ...(status ? { status: status as never } : {}) },
      orderBy: { scheduledStart: 'desc' },
      take: take + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: { id: true, title: true, status: true, platform: true, scheduledStart: true, durationSec: true },
    });
    const nextCursor = meetings.length > take ? meetings[take].id : null;
    res.json({ items: meetings.slice(0, take), nextCursor });
  } catch (err) {
    next(err);
  }
});

v1Router.get('/meetings/:id', requireScope('org:read'), async (req: ApiKeyRequest, res, next) => {
  try {
    const meeting = await prisma.meeting.findFirst({
      where: { id: req.params.id, orgId: req.orgId! },
      include: {
        analytics: true,
        chapters: { orderBy: { startMs: 'asc' } },
        actionItems: { orderBy: { startMs: 'asc' } },
        keyQuestions: true,
      },
    });
    if (!meeting) return res.status(404).json({ error: 'not_found' });
    res.json(meeting);
  } catch (err) {
    next(err);
  }
});

// ---- Action items -----------------------------------------------------------

v1Router.get('/action-items', requireScope('org:read'), async (req: ApiKeyRequest, res, next) => {
  try {
    const { status = 'OPEN' } = req.query as Record<string, string>;
    const rows = await prisma.actionItem.findMany({
      where: { meeting: { orgId: req.orgId! }, ...(status === 'all' ? {} : { status: status as never }) },
      include: { meeting: { select: { id: true, title: true } } },
      orderBy: [{ status: 'asc' }, { dueDate: 'asc' }],
      take: 200,
    });
    // Stable public-API shape: rename internal columns to documented field names.
    const items = rows.map((r) => ({
      id: r.id,
      title: r.text,
      description: null as string | null,
      status: r.status,
      dueDate: r.dueDate,
      assigneeName: r.ownerName,
      assigneeEmail: r.ownerEmail,
      meeting: r.meeting,
    }));
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

v1Router.patch('/action-items/:id', requireScope('org:write'), async (req: ApiKeyRequest, res, next) => {
  try {
    const body = z.object({ status: z.enum(['OPEN', 'IN_PROGRESS', 'DONE', 'DROPPED']) }).parse(req.body);
    const item = await prisma.actionItem.findFirst({
      where: { id: req.params.id, meeting: { orgId: req.orgId! } },
      select: { id: true },
    });
    if (!item) return res.status(404).json({ error: 'not_found' });
    const updated = await prisma.actionItem.update({ where: { id: item.id }, data: { status: body.status } });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// ---- Agents -----------------------------------------------------------------

v1Router.post('/agents/:slug/run', requireScope('org:write'), async (req: ApiKeyRequest, res, next) => {
  try {
    const slug = req.params.slug;
    if (!AGENT_BY_SLUG[slug]) return res.status(404).json({ error: 'unknown_agent' });
    const body = z.object({ meetingId: z.string().uuid().optional(), input: z.unknown() }).parse(req.body);
    const run = await prisma.agentRun.create({
      data: {
        orgId: req.orgId!,
        meetingId: body.meetingId ?? null,
        agentSlug: slug,
        status: 'QUEUED',
        trigger: `api:${req.apiKeyId}`,
        input: body.input as never,
      },
    });
    await enqueueAgentRun(run.id);
    res.status(202).json(run);
  } catch (err) {
    next(err);
  }
});

v1Router.get('/agent-runs/:id', requireScope('org:read'), async (req: ApiKeyRequest, res, next) => {
  try {
    const run = await prisma.agentRun.findFirst({ where: { id: req.params.id, orgId: req.orgId! } });
    if (!run) return res.status(404).json({ error: 'not_found' });
    res.json(run);
  } catch (err) {
    next(err);
  }
});

// ---- Webhooks dispatch (read-only) ------------------------------------------

v1Router.get('/webhooks/deliveries', requireScope('org:read'), async (req: ApiKeyRequest, res, next) => {
  try {
    const items = await prisma.webhookDelivery.findMany({
      where: { webhook: { orgId: req.orgId! } },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: { id: true, event: true, statusCode: true, attempt: true, succeededAt: true, failedAt: true, createdAt: true },
    });
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

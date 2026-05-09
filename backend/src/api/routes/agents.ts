import { Router } from 'express';
import { z } from 'zod';
import { AGENT_REGISTRY, AGENT_BY_SLUG } from '@thinksync/shared';
import { prisma } from '../../db/prisma';
import { enqueueAgentRun } from '../../services/agent-queue';
import type { AuthedRequest } from '../middleware/auth';

export const agentsRouter: Router = Router();

agentsRouter.get('/catalog', (_req, res) => {
  res.json({ agents: AGENT_REGISTRY });
});

agentsRouter.get('/configs', async (req: AuthedRequest, res, next) => {
  try {
    const configs = await prisma.agentConfig.findMany({ where: { orgId: req.orgId! } });
    res.json({ items: configs });
  } catch (err) {
    next(err);
  }
});

agentsRouter.put('/configs/:slug', async (req: AuthedRequest, res, next) => {
  try {
    const slug = req.params.slug;
    if (!AGENT_BY_SLUG[slug]) return res.status(404).json({ error: 'unknown_agent' });
    const body = z
      .object({ enabled: z.boolean().optional(), config: z.record(z.unknown()).optional(), triggers: z.array(z.string()).optional() })
      .parse(req.body);
    const result = await prisma.agentConfig.upsert({
      where: { orgId_agentSlug: { orgId: req.orgId!, agentSlug: slug } },
      create: {
        orgId: req.orgId!,
        agentSlug: slug,
        enabled: body.enabled ?? false,
        config: body.config ?? {},
        triggers: body.triggers ?? [],
      },
      update: {
        ...(body.enabled !== undefined ? { enabled: body.enabled } : {}),
        ...(body.config ? { config: body.config } : {}),
        ...(body.triggers ? { triggers: body.triggers } : {}),
      },
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

agentsRouter.get('/runs', async (req: AuthedRequest, res, next) => {
  try {
    const { meetingId, agentSlug, status, take = '50' } = req.query as Record<string, string>;
    const runs = await prisma.agentRun.findMany({
      where: {
        orgId: req.orgId!,
        ...(meetingId ? { meetingId } : {}),
        ...(agentSlug ? { agentSlug } : {}),
        ...(status ? { status: status as never } : {}),
      },
      orderBy: { startedAt: 'desc' },
      take: Number(take),
    });
    res.json({ items: runs });
  } catch (err) {
    next(err);
  }
});

agentsRouter.post('/runs', async (req: AuthedRequest, res, next) => {
  try {
    const body = z
      .object({ agentSlug: z.string(), meetingId: z.string().uuid().optional(), input: z.unknown() })
      .parse(req.body);
    if (!AGENT_BY_SLUG[body.agentSlug]) return res.status(404).json({ error: 'unknown_agent' });
    const run = await prisma.agentRun.create({
      data: {
        orgId: req.orgId!,
        meetingId: body.meetingId ?? null,
        agentSlug: body.agentSlug,
        status: 'QUEUED',
        trigger: 'manual',
        input: body.input as never,
      },
    });
    await enqueueAgentRun(run.id);
    res.status(202).json(run);
  } catch (err) {
    next(err);
  }
});

agentsRouter.get('/runs/:id', async (req: AuthedRequest, res, next) => {
  try {
    const run = await prisma.agentRun.findFirst({
      where: { id: req.params.id, orgId: req.orgId! },
      include: { meeting: { select: { id: true, title: true, scheduledStart: true } } },
    });
    if (!run) return res.status(404).json({ error: 'not_found' });
    res.json(run);
  } catch (err) {
    next(err);
  }
});

agentsRouter.post('/runs/:id/cancel', async (req: AuthedRequest, res, next) => {
  try {
    const run = await prisma.agentRun.findFirst({ where: { id: req.params.id, orgId: req.orgId! }, select: { id: true, status: true } });
    if (!run) return res.status(404).json({ error: 'not_found' });
    if (!['QUEUED', 'RUNNING', 'AWAITING_HUMAN'].includes(run.status)) {
      return res.status(409).json({ error: 'not_cancellable', state: run.status });
    }
    await prisma.agentRun.update({
      where: { id: run.id },
      data: { status: 'CANCELLED', finishedAt: new Date(), errorMessage: 'cancelled by user' },
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

agentsRouter.post('/runs/:id/retry', async (req: AuthedRequest, res, next) => {
  try {
    const original = await prisma.agentRun.findFirst({ where: { id: req.params.id, orgId: req.orgId! } });
    if (!original) return res.status(404).json({ error: 'not_found' });
    const retry = await prisma.agentRun.create({
      data: {
        orgId: original.orgId,
        meetingId: original.meetingId,
        agentSlug: original.agentSlug,
        status: 'QUEUED',
        trigger: `retry:${original.id}`,
        input: original.input as never,
      },
    });
    await enqueueAgentRun(retry.id);
    res.json(retry);
  } catch (err) {
    next(err);
  }
});

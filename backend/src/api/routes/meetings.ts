import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../db/prisma';
import { dispatchBot } from '../../services/bot-dispatch';
import { assertCanCreateMeeting, QuotaExceededError } from '../../services/quota';
import type { AuthedRequest } from '../middleware/auth';

export const meetingsRouter: Router = Router();

meetingsRouter.get('/', async (req: AuthedRequest, res, next) => {
  try {
    const { cursor, take = '20', q, status } = req.query as Record<string, string>;
    const meetings = await prisma.meeting.findMany({
      where: {
        orgId: req.orgId!,
        ...(q ? { title: { contains: q, mode: 'insensitive' } } : {}),
        ...(status ? { status: status as never } : {}),
      },
      take: Number(take) + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      orderBy: { scheduledStart: 'desc' },
      include: { analytics: true, _count: { select: { participants: true, agentRuns: true } } },
    });
    const nextCursor = meetings.length > Number(take) ? meetings.pop()!.id : null;
    res.json({ items: meetings, nextCursor });
  } catch (err) {
    next(err);
  }
});

const ScheduleSchema = z.object({
  title: z.string(),
  platform: z.enum(['GOOGLE_MEET', 'MICROSOFT_TEAMS', 'ZOOM', 'WEBEX', 'OTHER']),
  joinUrl: z.string().url(),
  scheduledStart: z.string().datetime(),
  scheduledEnd: z.string().datetime().optional(),
  language: z.string().default('en-US'),
  participants: z
    .array(z.object({ email: z.string().email(), displayName: z.string() }))
    .default([]),
});

meetingsRouter.post('/', async (req: AuthedRequest, res, next) => {
  try {
    const body = ScheduleSchema.parse(req.body);
    try {
      await assertCanCreateMeeting(req.orgId!);
    } catch (err) {
      if (err instanceof QuotaExceededError) {
        return res.status(402).json({ error: 'quota_exceeded', code: err.code, limit: err.limit, current: err.current });
      }
      throw err;
    }
    const meeting = await prisma.meeting.create({
      data: {
        orgId: req.orgId!,
        ownerId: req.userId!,
        title: body.title,
        platform: body.platform,
        joinUrl: body.joinUrl,
        scheduledStart: new Date(body.scheduledStart),
        scheduledEnd: body.scheduledEnd ? new Date(body.scheduledEnd) : null,
        language: body.language,
        participants: { create: body.participants.map((p) => ({ ...p, isInternal: false })) },
      },
      include: { participants: true },
    });
    res.status(201).json(meeting);
  } catch (err) {
    next(err);
  }
});

meetingsRouter.get('/:id', async (req: AuthedRequest, res, next) => {
  try {
    const meeting = await prisma.meeting.findFirst({
      where: { id: req.params.id, orgId: req.orgId! },
      include: {
        participants: true,
        chapters: { orderBy: { index: 'asc' } },
        highlights: { orderBy: { startMs: 'asc' } },
        actionItems: true,
        keyQuestions: true,
        analytics: true,
        standings: true,
        timeSeries: { orderBy: { tMs: 'asc' } },
        bot: true,
      },
    });
    if (!meeting) return res.status(404).json({ error: 'not_found' });
    res.json(meeting);
  } catch (err) {
    next(err);
  }
});

meetingsRouter.post('/:id/dispatch-bot', async (req: AuthedRequest, res, next) => {
  try {
    const meeting = await prisma.meeting.findFirst({
      where: { id: req.params.id, orgId: req.orgId! },
    });
    if (!meeting) return res.status(404).json({ error: 'not_found' });
    const session = await dispatchBot(meeting);
    res.json(session);
  } catch (err) {
    next(err);
  }
});

meetingsRouter.delete('/:id', async (req: AuthedRequest, res, next) => {
  try {
    await prisma.meeting.deleteMany({ where: { id: req.params.id, orgId: req.orgId! } });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

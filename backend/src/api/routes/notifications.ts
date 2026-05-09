import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../db/prisma';
import { requireAuth } from '../middleware/auth';

/**
 * In-app notifications. The actual delivery (email, Slack, mobile push) is
 * fanned out by `services/email.ts` and the Python `email-recap-sender` /
 * `slack-summary-poster` agents; this router only manages the user-facing
 * inbox and read state.
 */
export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

notificationsRouter.get('/', async (req, res) => {
  const { cursor, unreadOnly } = req.query as { cursor?: string; unreadOnly?: string };
  const items = await prisma.notification.findMany({
    where: {
      orgId: req.orgId!,
      userId: req.userId!,
      ...(unreadOnly === '1' ? { readAt: null } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: 30,
    ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
  });
  const unreadCount = await prisma.notification.count({
    where: { orgId: req.orgId!, userId: req.userId!, readAt: null },
  });
  res.json({ items, unreadCount, nextCursor: items.length === 30 ? items[29]!.id : null });
});

const ReadSchema = z.object({ ids: z.array(z.string()).min(1).max(200) });
notificationsRouter.post('/read', async (req, res) => {
  const parsed = ReadSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'invalid' });
  await prisma.notification.updateMany({
    where: { id: { in: parsed.data.ids }, orgId: req.orgId!, userId: req.userId! },
    data: { readAt: new Date() },
  });
  return res.json({ ok: true });
});

notificationsRouter.post('/read-all', async (req, res) => {
  await prisma.notification.updateMany({
    where: { orgId: req.orgId!, userId: req.userId!, readAt: null },
    data: { readAt: new Date() },
  });
  return res.json({ ok: true });
});

const PrefSchema = z.object({
  emailRecap: z.boolean().optional(),
  emailFollowups: z.boolean().optional(),
  emailWeeklyDigest: z.boolean().optional(),
  inAppMentions: z.boolean().optional(),
  inAppAgentResults: z.boolean().optional(),
});

notificationsRouter.get('/preferences', async (req, res) => {
  const prefs = await prisma.notificationPreference.findUnique({
    where: { userId: req.userId! },
  });
  res.json(prefs ?? {
    emailRecap: true, emailFollowups: true, emailWeeklyDigest: true,
    inAppMentions: true, inAppAgentResults: true,
  });
});

notificationsRouter.put('/preferences', async (req, res) => {
  const parsed = PrefSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'invalid' });
  const prefs = await prisma.notificationPreference.upsert({
    where: { userId: req.userId! },
    create: { userId: req.userId!, ...parsed.data },
    update: parsed.data,
  });
  return res.json(prefs);
});

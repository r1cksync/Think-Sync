import { Router } from 'express';
import { z } from 'zod';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { prisma } from '../../db/prisma';
import type { AuthedRequest } from '../middleware/auth';
import { sendEmail, Templates } from '../../services/email';
import { logger } from '../../utils/logger';

export const settingsRouter: Router = Router();

settingsRouter.get('/me', async (req: AuthedRequest, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { cognitoSub: req.cognitoSub! },
      include: { memberships: { include: { org: true } } },
    });
    if (!user) {
      // Lazy-create on first authed call.
      const created = await prisma.user.create({
        data: {
          cognitoSub: req.cognitoSub!,
          email: `${req.cognitoSub}@unknown.local`,
          fullName: 'New User',
        },
      });
      return res.json({ user: created, memberships: [] });
    }
    res.json({ user, memberships: user.memberships });
  } catch (err) {
    next(err);
  }
});

settingsRouter.put('/me', async (req: AuthedRequest, res, next) => {
  try {
    const body = z
      .object({ fullName: z.string().optional(), avatarUrl: z.string().url().optional(), timezone: z.string().optional(), locale: z.string().optional() })
      .parse(req.body);
    const updated = await prisma.user.update({ where: { cognitoSub: req.cognitoSub! }, data: body });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

settingsRouter.get('/org', async (req: AuthedRequest, res, next) => {
  try {
    const org = await prisma.organization.findUnique({
      where: { id: req.orgId! },
      include: { memberships: { include: { user: true } } },
    });
    res.json(org);
  } catch (err) {
    next(err);
  }
});

settingsRouter.put('/org', async (req: AuthedRequest, res, next) => {
  try {
    const body = z
      .object({ name: z.string().optional(), brandColor: z.string().optional(), logoUrl: z.string().url().optional() })
      .parse(req.body);
    const updated = await prisma.organization.update({ where: { id: req.orgId! }, data: body });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

settingsRouter.post('/org/invite', async (req: AuthedRequest, res, next) => {
  try {
    const { email, role = 'MEMBER' } = z
      .object({ email: z.string().email(), role: z.enum(['ADMIN', 'MEMBER', 'VIEWER']).optional() })
      .parse(req.body);

    const token = crypto.randomBytes(24).toString('base64url');
    const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1_000);
    const invite = await prisma.invite.upsert({
      where: { orgId_email: { orgId: req.orgId!, email } },
      create: { orgId: req.orgId!, email, role: role as never, token, invitedById: req.userId!, expiresAt },
      update: { role: role as never, token, expiresAt, acceptedAt: null, invitedById: req.userId! },
    });

    const [org, inviter] = await Promise.all([
      prisma.organization.findUnique({ where: { id: req.orgId! }, select: { name: true } }),
      prisma.user.findUnique({ where: { id: req.userId! }, select: { name: true, email: true } }),
    ]);
    const joinUrl = `${process.env.APP_URL ?? 'https://app.thinksync.app'}/invite/${token}`;
    const tmpl = Templates.invite(org?.name ?? 'your team', inviter?.name ?? inviter?.email ?? 'A teammate', joinUrl);
    await sendEmail({ to: email, subject: tmpl.subject, html: tmpl.html }).catch((err) => {
      // Don't fail the request if SES is misconfigured in dev — surface in audit log.
      logger.warn({ err, email }, 'invite email send failed');
    });

    await prisma.auditLog.create({
      data: { orgId: req.orgId!, actorId: req.userId, action: 'invite.sent', target: email, metadata: { role, inviteId: invite.id } },
    });
    res.json({ ok: true, inviteId: invite.id, expiresAt });
  } catch (err) {
    next(err);
  }
});

// =========================================================== Webhooks (admin)

settingsRouter.get('/webhooks', async (req: AuthedRequest, res, next) => {
  try {
    const items = await prisma.webhook.findMany({
      where: { orgId: req.orgId! },
      orderBy: { createdAt: 'desc' },
      select: { id: true, url: true, events: true, active: true, createdAt: true },
    });
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

settingsRouter.post('/webhooks', async (req: AuthedRequest, res, next) => {
  try {
    const body = z.object({ url: z.string().url(), events: z.array(z.string()).min(1) }).parse(req.body);
    const secret = `whsk_${crypto.randomBytes(24).toString('hex')}`;
    const hook = await prisma.webhook.create({
      data: { orgId: req.orgId!, url: body.url, events: body.events, secret },
    });
    res.json({ ...hook, secret });
  } catch (err) {
    next(err);
  }
});

settingsRouter.patch('/webhooks/:id', async (req: AuthedRequest, res, next) => {
  try {
    const body = z.object({ active: z.boolean().optional(), events: z.array(z.string()).optional(), url: z.string().url().optional() }).parse(req.body);
    const updated = await prisma.webhook.updateMany({ where: { id: req.params.id, orgId: req.orgId! }, data: body });
    if (updated.count === 0) return res.status(404).json({ error: 'not_found' });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

settingsRouter.delete('/webhooks/:id', async (req: AuthedRequest, res, next) => {
  try {
    const deleted = await prisma.webhook.deleteMany({ where: { id: req.params.id, orgId: req.orgId! } });
    if (deleted.count === 0) return res.status(404).json({ error: 'not_found' });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

settingsRouter.get('/webhooks/:id/deliveries', async (req: AuthedRequest, res, next) => {
  try {
    const hook = await prisma.webhook.findFirst({ where: { id: req.params.id, orgId: req.orgId! }, select: { id: true } });
    if (!hook) return res.status(404).json({ error: 'not_found' });
    const items = await prisma.webhookDelivery.findMany({
      where: { webhookId: hook.id },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: { id: true, event: true, statusCode: true, attempt: true, succeededAt: true, failedAt: true, createdAt: true },
    });
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

settingsRouter.post('/webhooks/deliveries/:id/replay', async (req: AuthedRequest, res, next) => {
  try {
    const delivery = await prisma.webhookDelivery.findUnique({
      where: { id: req.params.id },
      include: { webhook: { select: { orgId: true } } },
    });
    if (!delivery || delivery.webhook.orgId !== req.orgId!) return res.status(404).json({ error: 'not_found' });
    await prisma.webhookDelivery.update({
      where: { id: delivery.id },
      data: { attempt: 0, nextRetryAt: new Date(), succeededAt: null, failedAt: null },
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// =========================================================== API keys

settingsRouter.get('/api-keys', async (req: AuthedRequest, res, next) => {
  try {
    const items = await prisma.apiKey.findMany({
      where: { userId: req.userId!, revokedAt: null },
      orderBy: { createdAt: 'desc' },
      select: { id: true, name: true, lastUsedAt: true, createdAt: true, hash: true },
    });
    res.json({
      items: items.map((k) => ({
        id: k.id,
        name: k.name,
        prefix: k.hash.slice(0, 8),
        lastUsedAt: k.lastUsedAt,
        createdAt: k.createdAt,
      })),
    });
  } catch (err) {
    next(err);
  }
});

settingsRouter.post('/api-keys', async (req: AuthedRequest, res, next) => {
  try {
    const { name } = z.object({ name: z.string().min(1).max(80) }).parse(req.body);
    const token = `tsk_${crypto.randomBytes(32).toString('hex')}`;
    const hash = await bcrypt.hash(token, 10);
    const key = await prisma.apiKey.create({
      data: { userId: req.userId!, name, hash, scopes: ['org:read', 'org:write'] },
    });
    res.json({ id: key.id, name: key.name, prefix: token.slice(0, 12), createdAt: key.createdAt, token });
  } catch (err) {
    next(err);
  }
});

settingsRouter.delete('/api-keys/:id', async (req: AuthedRequest, res, next) => {
  try {
    const result = await prisma.apiKey.updateMany({
      where: { id: req.params.id, userId: req.userId! },
      data: { revokedAt: new Date() },
    });
    if (result.count === 0) return res.status(404).json({ error: 'not_found' });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// =========================================================== Security & SSO

settingsRouter.get('/security', async (req: AuthedRequest, res, next) => {
  try {
    const org = await prisma.organization.findUnique({
      where: { id: req.orgId! },
      select: { settings: true },
    });
    const cfg = ((org?.settings as Record<string, unknown>) ?? {}) as Record<string, unknown>;
    const sec = (cfg.security as Record<string, unknown>) ?? {};
    res.json({
      ssoEnabled: !!sec.ssoEnabled,
      ssoMetadataUrl: sec.ssoMetadataUrl ?? '',
      scimEnabled: !!sec.scimEnabled,
      scimToken: null,
      ipAllowList: Array.isArray(sec.ipAllowList) ? sec.ipAllowList : [],
      enforceSso: !!sec.enforceSso,
      auditRetentionDays: typeof sec.auditRetentionDays === 'number' ? sec.auditRetentionDays : 365,
      sessionTimeoutMinutes: typeof sec.sessionTimeoutMinutes === 'number' ? sec.sessionTimeoutMinutes : 480,
    });
  } catch (err) {
    next(err);
  }
});

settingsRouter.put('/security', async (req: AuthedRequest, res, next) => {
  try {
    const body = z.object({
      ssoEnabled: z.boolean(),
      ssoMetadataUrl: z.string().optional().default(''),
      scimEnabled: z.boolean(),
      ipAllowList: z.array(z.string()).max(64),
      enforceSso: z.boolean(),
      auditRetentionDays: z.number().int().min(30).max(2555),
      sessionTimeoutMinutes: z.number().int().min(15).max(43_200),
    }).parse(req.body);
    const org = await prisma.organization.findUnique({ where: { id: req.orgId! }, select: { settings: true } });
    const settings = ((org?.settings as Record<string, unknown>) ?? {}) as Record<string, unknown>;
    settings.security = body;
    await prisma.organization.update({ where: { id: req.orgId! }, data: { settings: settings as any } });
    await prisma.auditLog.create({
      data: { orgId: req.orgId!, actorId: req.userId, action: 'security.updated', metadata: body as any },
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

settingsRouter.post('/security/scim/rotate', async (req: AuthedRequest, res, next) => {
  try {
    const token = `scim_${crypto.randomBytes(32).toString('hex')}`;
    const hash = await bcrypt.hash(token, 10);
    const org = await prisma.organization.findUnique({ where: { id: req.orgId! }, select: { settings: true } });
    const settings = ((org?.settings as Record<string, unknown>) ?? {}) as Record<string, unknown>;
    const sec = (settings.security as Record<string, unknown>) ?? {};
    sec.scimTokenHash = hash;
    settings.security = sec;
    await prisma.organization.update({ where: { id: req.orgId! }, data: { settings: settings as any } });
    await prisma.auditLog.create({ data: { orgId: req.orgId!, actorId: req.userId, action: 'security.scim_rotated' } });
    res.json({ token });
  } catch (err) {
    next(err);
  }
});

// =========================================================== Notification prefs

settingsRouter.get('/notifications', async (req: AuthedRequest, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId! }, select: { preferences: true } });
    const prefs = ((user?.preferences as Record<string, unknown>) ?? {}) as Record<string, unknown>;
    res.json(prefs.notifications ?? {
      channels: { email: true, inApp: true, slack: false },
      events: {
        meeting_finalized: true,
        comment_mention: true,
        action_item_due: true,
        agent_run_failed: true,
        agent_run_completed: true,
        share_link_viewed: false,
      },
      digest: 'weekly',
    });
  } catch (err) {
    next(err);
  }
});

settingsRouter.put('/notifications', async (req: AuthedRequest, res, next) => {
  try {
    const body = z.object({
      channels: z.object({ email: z.boolean(), inApp: z.boolean(), slack: z.boolean() }),
      events: z.record(z.boolean()),
      digest: z.enum(['off', 'daily', 'weekly']),
    }).parse(req.body);
    const user = await prisma.user.findUnique({ where: { id: req.userId! }, select: { preferences: true } });
    const prefs = ((user?.preferences as Record<string, unknown>) ?? {}) as Record<string, unknown>;
    prefs.notifications = body;
    await prisma.user.update({ where: { id: req.userId! }, data: { preferences: prefs as any } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

settingsRouter.get('/audit', async (req: AuthedRequest, res, next) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 100, 500);
    const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : undefined;
    const events = await prisma.auditLog.findMany({
      where: { orgId: req.orgId! },
      orderBy: { createdAt: 'desc' },
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    // Resolve actor names in one batch.
    const actorIds = Array.from(new Set(events.map((e) => e.actorId).filter((x): x is string => !!x)));
    const actors = actorIds.length
      ? await prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true, email: true } })
      : [];
    const byId = new Map(actors.map((u) => [u.id, u.name ?? u.email] as const));
    const items = events.slice(0, limit).map((e) => ({ ...e, actorName: e.actorId ? byId.get(e.actorId) ?? null : null }));
    const nextCursor = events.length > limit ? events[limit].id : null;
    res.json({ items, nextCursor });
  } catch (err) {
    next(err);
  }
});

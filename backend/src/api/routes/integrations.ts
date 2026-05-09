import { Router } from 'express';
import { prisma } from '../../db/prisma';
import { startOAuth, exchangeOAuth } from '../../services/oauth';
import type { AuthedRequest } from '../middleware/auth';

export const integrationsRouter: Router = Router();

integrationsRouter.get('/', async (req: AuthedRequest, res, next) => {
  try {
    const items = await prisma.integration.findMany({ where: { orgId: req.orgId! } });
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

integrationsRouter.get('/:provider/install', async (req: AuthedRequest, res, next) => {
  try {
    const url = await startOAuth(req.params.provider, req.orgId!, req.userId!);
    res.json({ url });
  } catch (err) {
    next(err);
  }
});

integrationsRouter.get('/:provider/callback', async (req, res, next) => {
  try {
    const integration = await exchangeOAuth(req.params.provider, req.query as Record<string, string>);
    res.redirect(`${process.env.APP_URL}/integrations?installed=${integration.provider}`);
  } catch (err) {
    next(err);
  }
});

integrationsRouter.delete('/:id', async (req: AuthedRequest, res, next) => {
  try {
    await prisma.integration.deleteMany({ where: { id: req.params.id, orgId: req.orgId! } });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

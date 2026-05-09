import { Router } from 'express';
import Stripe from 'stripe';
import { z } from 'zod';
import { prisma } from '../../db/prisma';
import { getQuotaSummary } from '../../services/quota';
import type { AuthedRequest } from '../middleware/auth';

export const billingRouter: Router = Router();

const stripe = process.env.STRIPE_SECRET_KEY
  ? new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: '2024-04-10' })
  : null;

billingRouter.post('/checkout', async (req: AuthedRequest, res, next) => {
  try {
    if (!stripe) return res.status(503).json({ error: 'stripe_not_configured' });
    const { priceId } = z.object({ priceId: z.string() }).parse(req.body);
    const org = await prisma.organization.findUnique({ where: { id: req.orgId! } });
    if (!org) return res.status(404).json({ error: 'org_not_found' });

    let customerId = org.stripeCustomerId;
    if (!customerId) {
      const customer = await stripe.customers.create({ name: org.name, metadata: { orgId: org.id } });
      customerId = customer.id;
      await prisma.organization.update({ where: { id: org.id }, data: { stripeCustomerId: customerId } });
    }

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${process.env.APP_URL}/settings?billing=success`,
      cancel_url: `${process.env.APP_URL}/settings?billing=cancel`,
    });
    res.json({ url: session.url });
  } catch (err) {
    next(err);
  }
});

billingRouter.post('/portal', async (req: AuthedRequest, res, next) => {
  try {
    if (!stripe) return res.status(503).json({ error: 'stripe_not_configured' });
    const org = await prisma.organization.findUnique({ where: { id: req.orgId! } });
    if (!org?.stripeCustomerId) return res.status(404).json({ error: 'no_customer' });
    const portal = await stripe.billingPortal.sessions.create({
      customer: org.stripeCustomerId,
      return_url: `${process.env.APP_URL}/settings`,
    });
    res.json({ url: portal.url });
  } catch (err) {
    next(err);
  }
});

billingRouter.get('/invoices', async (req: AuthedRequest, res, next) => {
  try {
    const invoices = await prisma.invoice.findMany({ where: { orgId: req.orgId! }, orderBy: { createdAt: 'desc' } });
    res.json({ items: invoices });
  } catch (err) {
    next(err);
  }
});

billingRouter.get('/usage', async (req: AuthedRequest, res, next) => {
  try {
    const summary = await getQuotaSummary(req.orgId!);
    res.json(summary);
  } catch (err) {
    next(err);
  }
});

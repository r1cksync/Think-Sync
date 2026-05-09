import { Router, raw } from 'express';
import Stripe from 'stripe';
import { prisma } from '../../db/prisma';
import { logger } from '../../utils/logger';

export const webhooksRouter: Router = Router();

const stripe = process.env.STRIPE_SECRET_KEY
  ? new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: '2024-04-10' })
  : null;

webhooksRouter.post('/', raw({ type: 'application/json' }), async (req, res) => {
  if (!stripe || !process.env.STRIPE_WEBHOOK_SECRET) {
    return res.status(503).json({ error: 'stripe_not_configured' });
  }
  const sig = req.headers['stripe-signature'] as string;
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    logger.warn({ err }, 'stripe webhook bad signature');
    return res.status(400).send('invalid signature');
  }

  switch (event.type) {
    case 'invoice.paid':
    case 'invoice.payment_failed': {
      const inv = event.data.object as Stripe.Invoice;
      const customerId = typeof inv.customer === 'string' ? inv.customer : inv.customer?.id;
      const org = customerId
        ? await prisma.organization.findFirst({ where: { stripeCustomerId: customerId } })
        : null;
      if (org && inv.id) {
        await prisma.invoice.upsert({
          where: { stripeInvoiceId: inv.id },
          create: {
            orgId: org.id,
            stripeInvoiceId: inv.id,
            amountCents: inv.amount_paid ?? inv.amount_due ?? 0,
            currency: inv.currency ?? 'usd',
            status: inv.status ?? 'open',
            periodStart: new Date((inv.period_start ?? 0) * 1000),
            periodEnd: new Date((inv.period_end ?? 0) * 1000),
            hostedInvoiceUrl: inv.hosted_invoice_url ?? null,
          },
          update: { status: inv.status ?? 'open', amountCents: inv.amount_paid ?? 0 },
        });
      }
      break;
    }
    case 'customer.subscription.deleted':
    case 'customer.subscription.updated': {
      const sub = event.data.object as Stripe.Subscription;
      const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;
      const tier =
        sub.status === 'active' || sub.status === 'trialing'
          ? sub.items.data[0]?.price?.lookup_key?.toUpperCase() ?? 'PRO'
          : 'FREE';
      await prisma.organization.updateMany({
        where: { stripeCustomerId: customerId },
        data: { plan: tier as never },
      });
      break;
    }
    default:
      logger.debug({ type: event.type }, 'unhandled stripe event');
  }
  res.json({ received: true });
});

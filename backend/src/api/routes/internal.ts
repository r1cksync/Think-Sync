import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { sendEmail } from '../../services/email';
import { logger } from '../../utils/logger';

/**
 * Internal-only endpoints called by the Python agents service over the
 * private VPC. Authentication is a shared secret pulled from Secrets Manager
 * and injected into both services at boot.
 */
export const internalRouter = Router();

function requireInternalSecret(req: Request, res: Response, next: NextFunction) {
  const expected = process.env.INTERNAL_SHARED_SECRET;
  if (!expected) return res.status(503).json({ error: 'internal channel disabled' });
  const got = req.header('x-internal-secret');
  if (got !== expected) return res.status(401).json({ error: 'unauthorized' });
  return next();
}

internalRouter.use(requireInternalSecret);

const EmailSchema = z.object({
  to: z.array(z.string().email()).min(1).max(50),
  subject: z.string().min(1).max(180),
  html: z.string().min(1).max(200_000),
  text: z.string().optional(),
  replyTo: z.string().email().optional(),
});

internalRouter.post('/email', async (req, res) => {
  const parsed = EmailSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'invalid', issues: parsed.error.issues });
  try {
    await sendEmail(parsed.data);
    return res.json({ ok: true });
  } catch (err) {
    logger.error({ err }, 'internal email failed');
    return res.status(502).json({ error: 'send failed' });
  }
});

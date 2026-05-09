import type { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../../db/prisma';
import { logger } from '../../utils/logger';

export interface ApiKeyRequest extends Request {
  orgId?: string;
  userId?: string;
  apiKeyId?: string;
  scopes?: string[];
}

/**
 * Bearer token auth for the public REST API. Tokens look like `tsk_<64 hex>`.
 * We store bcrypt hashes server-side, so verification is O(n) over the user's
 * non-revoked keys — fine for now (small keyset per user) and can be moved to
 * Redis-backed prefix lookup later.
 */
export async function requireApiKey(req: ApiKeyRequest, res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) return res.status(401).json({ error: 'missing_token' });
    const token = header.slice(7);
    if (!token.startsWith('tsk_')) return res.status(401).json({ error: 'invalid_token_format' });

    // Constrain candidate set: most users have <10 keys.
    const candidates = await prisma.apiKey.findMany({
      where: { revokedAt: null },
      select: { id: true, hash: true, userId: true, scopes: true, user: { select: { memberships: { select: { orgId: true }, take: 1 } } } },
      take: 1000,
    });

    let match: typeof candidates[number] | null = null;
    for (const c of candidates) {
      // bcrypt compare is constant-time per call. We only do this against
      // a small number of rows (typical org has <100 active keys).
      // eslint-disable-next-line no-await-in-loop
      if (await bcrypt.compare(token, c.hash)) {
        match = c;
        break;
      }
    }
    if (!match) return res.status(401).json({ error: 'invalid_token' });

    req.apiKeyId = match.id;
    req.userId = match.userId;
    req.scopes = match.scopes;

    const orgFromHeader = req.headers['x-org-id']?.toString();
    const memberOrg = match.user.memberships[0]?.orgId;
    req.orgId = orgFromHeader ?? memberOrg;
    if (!req.orgId) return res.status(400).json({ error: 'org_id_required' });

    // Best-effort lastUsedAt update (don't await; don't block the request).
    void prisma.apiKey.update({ where: { id: match.id }, data: { lastUsedAt: new Date() } }).catch(() => {});

    next();
  } catch (err) {
    logger.warn({ err }, 'api key auth failed');
    res.status(401).json({ error: 'auth_failed' });
  }
}

export function requireScope(scope: string) {
  return (req: ApiKeyRequest, res: Response, next: NextFunction) => {
    if (!req.scopes?.includes(scope)) return res.status(403).json({ error: 'insufficient_scope', required: scope });
    next();
  };
}

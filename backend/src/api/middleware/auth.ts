import type { Request, Response, NextFunction } from 'express';
import { CognitoJwtVerifier } from 'aws-jwt-verify';
import { logger } from '../../utils/logger';

const verifier =
  process.env.COGNITO_USER_POOL_ID && process.env.COGNITO_CLIENT_ID
    ? CognitoJwtVerifier.create({
        userPoolId: process.env.COGNITO_USER_POOL_ID,
        clientId: process.env.COGNITO_CLIENT_ID,
        tokenUse: 'access',
      })
    : null;

export interface AuthedRequest extends Request {
  userId?: string;
  orgId?: string;
  cognitoSub?: string;
  scopes?: string[];
}

export async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'missing_token' });
    }
    const token = header.slice(7);

    if (!verifier) {
      // Local dev fallback: decode unverified to keep things moving.
      if (process.env.NODE_ENV === 'production') {
        return res.status(500).json({ error: 'cognito_not_configured' });
      }
      const [, payloadB64] = token.split('.');
      const payload = JSON.parse(Buffer.from(payloadB64 ?? '', 'base64').toString('utf8'));
      req.cognitoSub = payload.sub;
      req.userId = payload['custom:userId'] ?? payload.sub;
      req.orgId = payload['custom:orgId'] ?? req.headers['x-org-id']?.toString();
      req.scopes = (payload.scope ?? '').split(' ');
      return next();
    }

    const payload = await verifier.verify(token);
    req.cognitoSub = payload.sub;
    req.userId = (payload as Record<string, unknown>)['custom:userId'] as string | undefined;
    req.orgId =
      ((payload as Record<string, unknown>)['custom:orgId'] as string | undefined) ??
      req.headers['x-org-id']?.toString();
    req.scopes = (payload.scope ?? '').split(' ');
    next();
  } catch (err) {
    logger.warn({ err }, 'auth failed');
    res.status(401).json({ error: 'invalid_token' });
  }
}

export function requireRole(...roles: string[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.scopes?.some((s) => roles.includes(s))) {
      return res.status(403).json({ error: 'forbidden' });
    }
    next();
  };
}

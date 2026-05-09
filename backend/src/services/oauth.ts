import { randomBytes } from 'crypto';
import { getRedis } from '../db/redis';
import { prisma } from '../db/prisma';
import { HttpError } from '../api/middleware/error-handler';
import { encryptSecret, encryptIfPresent, decryptSecret, decryptIfPresent } from './crypto';
import { logger } from '../utils/logger';

interface OAuthProviderConfig {
  authUrl: string;
  tokenUrl: string;
  clientId: string;
  clientSecret: string;
  scope: string;
  audience?: string;
}

const PROVIDERS: Record<string, () => OAuthProviderConfig | null> = {
  jira: () => process.env.ATLASSIAN_CLIENT_ID && process.env.ATLASSIAN_CLIENT_SECRET
    ? {
        authUrl: 'https://auth.atlassian.com/authorize',
        tokenUrl: 'https://auth.atlassian.com/oauth/token',
        clientId: process.env.ATLASSIAN_CLIENT_ID,
        clientSecret: process.env.ATLASSIAN_CLIENT_SECRET,
        scope: 'read:jira-work write:jira-work read:jira-user manage:jira-project offline_access',
        audience: 'api.atlassian.com',
      }
    : null,
  linear: () => process.env.LINEAR_CLIENT_ID && process.env.LINEAR_CLIENT_SECRET
    ? {
        authUrl: 'https://linear.app/oauth/authorize',
        tokenUrl: 'https://api.linear.app/oauth/token',
        clientId: process.env.LINEAR_CLIENT_ID,
        clientSecret: process.env.LINEAR_CLIENT_SECRET,
        scope: 'read,write,issues:create',
      }
    : null,
  slack: () => process.env.SLACK_CLIENT_ID && process.env.SLACK_CLIENT_SECRET
    ? {
        authUrl: 'https://slack.com/oauth/v2/authorize',
        tokenUrl: 'https://slack.com/api/oauth.v2.access',
        clientId: process.env.SLACK_CLIENT_ID,
        clientSecret: process.env.SLACK_CLIENT_SECRET,
        scope: 'chat:write,channels:read,users:read,team:read,channels:join',
      }
    : null,
  notion: () => process.env.NOTION_CLIENT_ID && process.env.NOTION_CLIENT_SECRET
    ? {
        authUrl: 'https://api.notion.com/v1/oauth/authorize',
        tokenUrl: 'https://api.notion.com/v1/oauth/token',
        clientId: process.env.NOTION_CLIENT_ID,
        clientSecret: process.env.NOTION_CLIENT_SECRET,
        scope: '',
      }
    : null,
  hubspot: () => process.env.HUBSPOT_CLIENT_ID && process.env.HUBSPOT_CLIENT_SECRET
    ? {
        authUrl: 'https://app.hubspot.com/oauth/authorize',
        tokenUrl: 'https://api.hubapi.com/oauth/v1/token',
        clientId: process.env.HUBSPOT_CLIENT_ID,
        clientSecret: process.env.HUBSPOT_CLIENT_SECRET,
        scope: 'crm.objects.contacts.read crm.objects.contacts.write crm.objects.deals.read crm.objects.deals.write',
      }
    : null,
  microsoft: () => process.env.MICROSOFT_CLIENT_ID && process.env.MICROSOFT_CLIENT_SECRET
    ? {
        authUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
        tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
        clientId: process.env.MICROSOFT_CLIENT_ID,
        clientSecret: process.env.MICROSOFT_CLIENT_SECRET,
        scope: 'offline_access Calendars.Read Calendars.ReadWrite OnlineMeetings.Read User.Read',
      }
    : null,
  google: () => process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
    ? {
        authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
        tokenUrl: 'https://oauth2.googleapis.com/token',
        clientId: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        scope: 'https://www.googleapis.com/auth/calendar.readonly openid email profile',
      }
    : null,
};

export async function startOAuth(provider: string, orgId: string, userId: string) {
  const cfg = PROVIDERS[provider]?.();
  if (!cfg) throw new HttpError(400, `unsupported_or_unconfigured_provider:${provider}`);
  const state = randomBytes(24).toString('hex');
  await getRedis().setex(`oauth:${state}`, 600, JSON.stringify({ provider, orgId, userId }));
  const redirectUri = `${process.env.API_URL}/api/integrations/${provider}/callback`;
  const params = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    state,
    ...(cfg.scope ? { scope: cfg.scope } : {}),
    ...(cfg.audience ? { audience: cfg.audience } : {}),
  });
  return `${cfg.authUrl}?${params.toString()}`;
}

export async function exchangeOAuth(provider: string, query: Record<string, string>) {
  const cfg = PROVIDERS[provider]?.();
  if (!cfg) throw new HttpError(400, `unsupported_provider:${provider}`);
  const { code, state } = query;
  if (!code || !state) throw new HttpError(400, 'missing_code_or_state');
  const ctxRaw = await getRedis().get(`oauth:${state}`);
  if (!ctxRaw) throw new HttpError(400, 'invalid_or_expired_state');
  const ctx = JSON.parse(ctxRaw) as { provider: string; orgId: string; userId: string };
  await getRedis().del(`oauth:${state}`);

  const redirectUri = `${process.env.API_URL}/api/integrations/${provider}/callback`;
  const tokenRes = await fetch(cfg.tokenUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
    }).toString(),
  });
  if (!tokenRes.ok) throw new HttpError(502, 'token_exchange_failed');
  const tokens = (await tokenRes.json()) as Record<string, unknown>;
  const accessToken = String(tokens['access_token'] ?? '');
  const refreshToken = tokens['refresh_token'] ? String(tokens['refresh_token']) : null;
  const expiresIn = Number(tokens['expires_in'] ?? 0);

  const integration = await prisma.integration.upsert({
    where: {
      orgId_provider_externalAccountId: {
        orgId: ctx.orgId,
        provider: provider.toUpperCase() as never,
        externalAccountId: 'primary',
      },
    },
    create: {
      orgId: ctx.orgId,
      provider: provider.toUpperCase() as never,
      status: 'ACTIVE',
      externalAccountId: 'primary',
      externalAccountName: provider,
      scopes: cfg.scope.split(/[,\s]+/).filter(Boolean),
      encryptedAccessToken: await encryptSecret(accessToken),
      encryptedRefreshToken: await encryptIfPresent(refreshToken),
      expiresAt: expiresIn ? new Date(Date.now() + expiresIn * 1000) : null,
      installedById: ctx.userId,
    },
    update: {
      status: 'ACTIVE',
      encryptedAccessToken: await encryptSecret(accessToken),
      encryptedRefreshToken: await encryptIfPresent(refreshToken),
      expiresAt: expiresIn ? new Date(Date.now() + expiresIn * 1000) : null,
    },
  });
  return integration;
}

/**
 * Resolve a usable access token for an integration, refreshing automatically
 * when expired. Returns the plaintext token; never logs it.
 */
export async function getValidAccessToken(orgId: string, providerEnum: string): Promise<string | null> {
  const integration = await prisma.integration.findFirst({
    where: { orgId, provider: providerEnum as never, status: 'ACTIVE' },
    select: { id: true, encryptedAccessToken: true, encryptedRefreshToken: true, expiresAt: true, provider: true },
  });
  if (!integration) return null;

  const stillFresh = !integration.expiresAt || integration.expiresAt.getTime() - 60_000 > Date.now();
  if (stillFresh) return decryptSecret(integration.encryptedAccessToken);

  // Refresh path. Map provider enum back to the lowercase key used in PROVIDERS.
  const key = providerEnum.toLowerCase().replace('microsoft_365', 'microsoft');
  const cfg = PROVIDERS[key]?.();
  if (!cfg) return decryptSecret(integration.encryptedAccessToken);
  const refresh = await decryptIfPresent(integration.encryptedRefreshToken);
  if (!refresh) return decryptSecret(integration.encryptedAccessToken);

  const res = await fetch(cfg.tokenUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refresh,
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
    }).toString(),
  });
  if (!res.ok) {
    logger.warn({ provider: providerEnum, status: res.status }, 'oauth refresh failed');
    return decryptSecret(integration.encryptedAccessToken);
  }
  const tokens = (await res.json()) as Record<string, unknown>;
  const newAccess = String(tokens['access_token'] ?? '');
  const newRefresh = tokens['refresh_token'] ? String(tokens['refresh_token']) : null;
  const expiresIn = Number(tokens['expires_in'] ?? 0);
  await prisma.integration.update({
    where: { id: integration.id },
    data: {
      encryptedAccessToken: await encryptSecret(newAccess),
      encryptedRefreshToken: newRefresh ? await encryptSecret(newRefresh) : integration.encryptedRefreshToken,
      expiresAt: expiresIn ? new Date(Date.now() + expiresIn * 1000) : null,
    },
  });
  return newAccess;
}

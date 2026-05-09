import type { Server, Socket } from 'socket.io';
import { CognitoJwtVerifier } from 'aws-jwt-verify';
import IORedis from 'ioredis';
import { logger } from '../utils/logger';
import { prisma } from '../db/prisma';

const verifier =
  process.env.COGNITO_USER_POOL_ID && process.env.COGNITO_CLIENT_ID
    ? CognitoJwtVerifier.create({
        userPoolId: process.env.COGNITO_USER_POOL_ID,
        clientId: process.env.COGNITO_CLIENT_ID,
        tokenUse: 'access',
      })
    : null;

type LiveEventName = 'transcript:chunk' | 'agent:suggestion' | 'analytics:tick' | 'coaching:nudge';

const CHANNEL_TO_EVENT: Record<string, LiveEventName> = {
  transcript: 'transcript:chunk',
  scores: 'analytics:tick',
  coaching: 'coaching:nudge',
  suggestions: 'agent:suggestion',
};

interface SocketState {
  /** Per-socket dedicated Redis subscriber, so we can detach cleanly. */
  redisSub: IORedis;
  /** meetingId → set of channel names this socket is subscribed to. */
  subs: Map<string, Set<string>>;
}

/**
 * Authorize that the connected user has access to a meeting.
 * Throws on missing/foreign meetings — never returns true for unauthorized.
 */
async function assertMeetingAccess(meetingId: string, orgId: string | null): Promise<void> {
  if (!orgId) throw new Error('unauthenticated');
  const meeting = await prisma.meeting.findFirst({ where: { id: meetingId, orgId }, select: { id: true } });
  if (!meeting) throw new Error('meeting_not_found_or_forbidden');
}

function makeRedisSub(): IORedis {
  return new IORedis(process.env.REDIS_URL ?? 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
    lazyConnect: false,
  });
}

export function registerSocketHandlers(io: Server) {
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token as string | undefined;
      if (verifier) {
        if (!token) return next(new Error('missing_token'));
        const payload = await verifier.verify(token);
        socket.data.cognitoSub = payload.sub;
        socket.data.orgId =
          (payload as Record<string, unknown>)['custom:orgId'] ?? socket.handshake.auth?.orgId;
      } else {
        // Dev fallback: org id from handshake. Production always has the verifier.
        socket.data.orgId = socket.handshake.auth?.orgId;
      }
      next();
    } catch (err) {
      next(err as Error);
    }
  });

  io.on('connection', (socket: Socket) => {
    const orgId = (socket.data.orgId as string | undefined) ?? null;
    logger.info({ socketId: socket.id, orgId }, 'ws connected');

    const state: SocketState = { redisSub: makeRedisSub(), subs: new Map() };

    // Single message router for this socket. We attach exactly one listener and
    // dispatch by parsing the channel name `meeting:<id>:<kind>`.
    state.redisSub.on('message', (channel, message) => {
      const parts = channel.split(':');
      if (parts.length !== 3 || parts[0] !== 'meeting') return;
      const [, meetingId, kind] = parts;
      const event = CHANNEL_TO_EVENT[kind];
      if (!event) return;
      // Only forward if this socket is still subscribed to that meeting.
      if (!state.subs.get(meetingId)?.has(channel)) return;
      try {
        socket.emit(event, JSON.parse(message));
      } catch {
        // ignore malformed payload; never crash the socket
      }
    });

    socket.on('meeting:subscribe', async (data: { meetingId: string }, ack?: (err?: string) => void) => {
      try {
        await assertMeetingAccess(data.meetingId, orgId);
        socket.join(`meeting:${data.meetingId}`);
        const channels = ['transcript', 'scores', 'coaching', 'suggestions'].map((k) => `meeting:${data.meetingId}:${k}`);
        await state.redisSub.subscribe(...channels);
        state.subs.set(data.meetingId, new Set(channels));
        ack?.();
      } catch (err) {
        logger.warn({ err, meetingId: data.meetingId, orgId }, 'meeting:subscribe denied');
        ack?.(err instanceof Error ? err.message : 'subscribe_failed');
      }
    });

    socket.on('meeting:unsubscribe', async (data: { meetingId: string }) => {
      const channels = state.subs.get(data.meetingId);
      if (!channels) return;
      await state.redisSub.unsubscribe(...channels).catch(() => {});
      state.subs.delete(data.meetingId);
      socket.leave(`meeting:${data.meetingId}`);
    });

    socket.on('disconnect', async () => {
      try {
        const all = Array.from(state.subs.values()).flatMap((s) => Array.from(s));
        if (all.length) await state.redisSub.unsubscribe(...all).catch(() => {});
        await state.redisSub.quit().catch(() => {});
      } finally {
        logger.debug({ socketId: socket.id }, 'ws disconnected');
      }
    });
  });
}

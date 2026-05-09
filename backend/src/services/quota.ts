/**
 * Plan-aware quota enforcement. Enforces real limits before consuming
 * resources (meetings recorded, agent runs, seat invites). Counts are read
 * from Postgres in a single query each — no caching layer yet, callers
 * should expect ~5–10 ms overhead per check.
 */
import { prisma } from '../db/prisma';

export class QuotaExceededError extends Error {
  constructor(public code: string, public limit: number, public current: number) {
    super(`quota_exceeded:${code} (${current}/${limit})`);
  }
}

interface PlanLimits {
  meetingsPerMonth: number;
  agentRunsPerMonth: number;
  seatLimit: number; // overridden by Organization.seatLimit when set
  storageGb: number;
}

const PLAN_LIMITS: Record<string, PlanLimits> = {
  FREE: { meetingsPerMonth: 10, agentRunsPerMonth: 50, seatLimit: 5, storageGb: 2 },
  PRO: { meetingsPerMonth: 200, agentRunsPerMonth: 2_000, seatLimit: 25, storageGb: 50 },
  TEAM: { meetingsPerMonth: 1_000, agentRunsPerMonth: 20_000, seatLimit: 100, storageGb: 250 },
  ENTERPRISE: { meetingsPerMonth: Number.POSITIVE_INFINITY, agentRunsPerMonth: Number.POSITIVE_INFINITY, seatLimit: 10_000, storageGb: 5_000 },
};

function startOfMonth(d = new Date()): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

async function getOrg(orgId: string) {
  const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { plan: true, seatLimit: true } });
  if (!org) throw new Error(`org_not_found:${orgId}`);
  return org;
}

function limitsFor(plan: string): PlanLimits {
  return PLAN_LIMITS[plan] ?? PLAN_LIMITS.FREE;
}

export async function assertCanCreateMeeting(orgId: string): Promise<void> {
  const org = await getOrg(orgId);
  const limits = limitsFor(org.plan);
  if (!Number.isFinite(limits.meetingsPerMonth)) return;
  const since = startOfMonth();
  const used = await prisma.meeting.count({ where: { orgId, createdAt: { gte: since } } });
  if (used >= limits.meetingsPerMonth) {
    throw new QuotaExceededError('meetings_per_month', limits.meetingsPerMonth, used);
  }
}

export async function assertCanRunAgent(orgId: string): Promise<void> {
  const org = await getOrg(orgId);
  const limits = limitsFor(org.plan);
  if (!Number.isFinite(limits.agentRunsPerMonth)) return;
  const since = startOfMonth();
  const used = await prisma.agentRun.count({ where: { orgId, createdAt: { gte: since } } });
  if (used >= limits.agentRunsPerMonth) {
    throw new QuotaExceededError('agent_runs_per_month', limits.agentRunsPerMonth, used);
  }
}

export async function assertCanInviteSeat(orgId: string): Promise<void> {
  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    select: { plan: true, seatLimit: true, _count: { select: { memberships: true } } },
  });
  if (!org) throw new Error(`org_not_found:${orgId}`);
  const limits = limitsFor(org.plan);
  // Org override wins when set (e.g. ENTERPRISE custom seat counts).
  const cap = org.seatLimit > 0 ? org.seatLimit : limits.seatLimit;
  const used = org._count.memberships;
  if (used >= cap) {
    throw new QuotaExceededError('seats', cap, used);
  }
}

export async function getQuotaSummary(orgId: string) {
  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    select: { plan: true, seatLimit: true, _count: { select: { memberships: true } } },
  });
  if (!org) throw new Error(`org_not_found:${orgId}`);
  const limits = limitsFor(org.plan);
  const since = startOfMonth();
  const [meetings, agentRuns] = await Promise.all([
    prisma.meeting.count({ where: { orgId, createdAt: { gte: since } } }),
    prisma.agentRun.count({ where: { orgId, createdAt: { gte: since } } }),
  ]);
  const seatCap = org.seatLimit > 0 ? org.seatLimit : limits.seatLimit;
  return {
    plan: org.plan,
    periodStart: since,
    meetings: { used: meetings, limit: limits.meetingsPerMonth },
    agentRuns: { used: agentRuns, limit: limits.agentRunsPerMonth },
    seats: { used: org._count.memberships, limit: seatCap },
    storageGb: { limit: limits.storageGb },
  };
}

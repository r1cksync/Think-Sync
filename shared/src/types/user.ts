import { z } from 'zod';

export const UserRole = z.enum(['owner', 'admin', 'member', 'viewer']);
export type UserRole = z.infer<typeof UserRole>;

export const PlanTier = z.enum(['free', 'pro', 'team', 'enterprise']);
export type PlanTier = z.infer<typeof PlanTier>;

export const User = z.object({
  id: z.string().uuid(),
  cognitoSub: z.string(),
  email: z.string().email(),
  fullName: z.string(),
  avatarUrl: z.string().url().nullable(),
  defaultOrgId: z.string().uuid().nullable(),
  createdAt: z.string().datetime(),
});
export type User = z.infer<typeof User>;

export const Organization = z.object({
  id: z.string().uuid(),
  name: z.string(),
  slug: z.string(),
  plan: PlanTier,
  stripeCustomerId: z.string().nullable(),
  seatLimit: z.number().int().positive().default(5),
  createdAt: z.string().datetime(),
});
export type Organization = z.infer<typeof Organization>;

export const Membership = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  orgId: z.string().uuid(),
  role: UserRole,
  joinedAt: z.string().datetime(),
});
export type Membership = z.infer<typeof Membership>;

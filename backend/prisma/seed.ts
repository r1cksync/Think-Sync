import { prisma } from '../src/db/prisma';
import { AGENT_REGISTRY } from '@thinksync/shared';

async function main() {
  const orgId = '00000000-0000-0000-0000-000000000001';
  const userId = '00000000-0000-0000-0000-000000000002';
  await prisma.organization.upsert({
    where: { id: orgId },
    create: { id: orgId, name: 'ThinkSync Demo', slug: 'demo', plan: 'PRO' },
    update: {},
  });
  await prisma.user.upsert({
    where: { id: userId },
    create: {
      id: userId,
      cognitoSub: 'demo-sub',
      email: 'demo@thinksync.app',
      fullName: 'Demo User',
      defaultOrgId: orgId,
    },
    update: {},
  });
  await prisma.membership.upsert({
    where: { userId_orgId: { userId, orgId } },
    create: { userId, orgId, role: 'OWNER' },
    update: {},
  });
  for (const a of AGENT_REGISTRY) {
    await prisma.agentConfig.upsert({
      where: { orgId_agentSlug: { orgId, agentSlug: a.slug } },
      create: { orgId, agentSlug: a.slug, enabled: a.defaultEnabled ?? false, triggers: a.triggers },
      update: {},
    });
  }
  console.log(`Seeded org=${orgId}, user=${userId}, agents=${AGENT_REGISTRY.length}`);
  await prisma.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });

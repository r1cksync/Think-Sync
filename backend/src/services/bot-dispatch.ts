import { ECSClient, RunTaskCommand } from '@aws-sdk/client-ecs';
import type { Meeting } from '@prisma/client';
import { prisma } from '../db/prisma';
import { logger } from '../utils/logger';

const ecs = new ECSClient({ region: process.env.AWS_REGION ?? 'us-east-1' });

export async function dispatchBot(meeting: Meeting) {
  const cluster = process.env.ECS_CLUSTER;
  const taskDef = process.env.ECS_BOT_TASK_DEF;
  const subnets = (process.env.ECS_BOT_SUBNETS ?? '').split(',').filter(Boolean);
  const sgs = (process.env.ECS_BOT_SECURITY_GROUPS ?? '').split(',').filter(Boolean);

  let ecsTaskArn: string | null = null;
  if (cluster && taskDef && subnets.length && sgs.length) {
    const out = await ecs.send(
      new RunTaskCommand({
        cluster,
        taskDefinition: taskDef,
        launchType: 'FARGATE',
        count: 1,
        networkConfiguration: {
          awsvpcConfiguration: { subnets, securityGroups: sgs, assignPublicIp: 'ENABLED' },
        },
        overrides: {
          containerOverrides: [
            {
              name: 'bot',
              environment: [
                { name: 'MEETING_ID', value: meeting.id },
                { name: 'JOIN_URL', value: meeting.joinUrl ?? '' },
                { name: 'PLATFORM', value: meeting.platform },
                { name: 'LANGUAGE', value: meeting.language },
              ],
            },
          ],
        },
      }),
    );
    ecsTaskArn = out.tasks?.[0]?.taskArn ?? null;
  } else {
    logger.warn('ECS bot config not present — skipping real dispatch (dev mode).');
  }

  const session = await prisma.botSession.upsert({
    where: { meetingId: meeting.id },
    create: { meetingId: meeting.id, ecsTaskArn, status: 'DISPATCHED', startedAt: new Date() },
    update: { ecsTaskArn, status: 'DISPATCHED', startedAt: new Date(), joinAttempts: { increment: 1 } },
  });

  await prisma.meeting.update({
    where: { id: meeting.id },
    data: { status: 'BOT_DISPATCHING' },
  });

  return session;
}

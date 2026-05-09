import IORedis from 'ioredis';
import { logger } from '../utils/logger';

let client: IORedis | null = null;
let pub: IORedis | null = null;
let sub: IORedis | null = null;

export async function initRedis() {
  const url = process.env.REDIS_URL ?? 'redis://localhost:6379';
  client = new IORedis(url, { maxRetriesPerRequest: null });
  pub = client.duplicate();
  sub = client.duplicate();
  await client.ping();
  logger.info('redis connected');
}

export function getRedis(): IORedis {
  if (!client) throw new Error('Redis not initialized');
  return client;
}

export function getPub(): IORedis {
  if (!pub) throw new Error('Redis pub not initialized');
  return pub;
}

export function getSub(): IORedis {
  if (!sub) throw new Error('Redis sub not initialized');
  return sub;
}

import 'dotenv/config';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { app } from './app';
import { logger } from './utils/logger';
import { initRedis } from './db/redis';
import { initMongo } from './db/mongo';
import { registerSocketHandlers } from './websocket/handlers';
import { startWorkers } from './workers';

const PORT = Number(process.env.PORT ?? 4000);

async function main() {
  await initRedis();
  await initMongo();

  const server = createServer(app);
  const io = new SocketIOServer(server, {
    cors: { origin: process.env.APP_URL ?? '*', credentials: true },
    path: '/ws',
    transports: ['websocket'],
  });
  registerSocketHandlers(io);

  await startWorkers();

  server.listen(PORT, () => {
    logger.info({ port: PORT }, 'ThinkSync backend listening');
  });

  const shutdown = async (signal: string) => {
    logger.warn({ signal }, 'shutdown initiated');
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  logger.fatal({ err }, 'fatal startup error');
  process.exit(1);
});

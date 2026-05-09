import { SQSClient, ReceiveMessageCommand, DeleteMessageCommand } from '@aws-sdk/client-sqs';
import pino from 'pino';
import { BotJobSchema, type BotJob } from './types';
import { dispatchBot } from './dispatch';

const logger = pino({ name: 'thinksync-bot', level: process.env.LOG_LEVEL ?? 'info' });

async function main() {
  const region = process.env.AWS_REGION ?? 'us-east-1';
  const queueUrl = process.env.BOT_QUEUE_URL;
  if (!queueUrl) {
    logger.error('BOT_QUEUE_URL not set; exiting');
    process.exit(1);
  }
  const sqs = new SQSClient({ region });
  logger.info({ queueUrl }, 'bot worker started');

  while (true) {
    try {
      const out = await sqs.send(
        new ReceiveMessageCommand({
          QueueUrl: queueUrl,
          MaxNumberOfMessages: 1,
          WaitTimeSeconds: 20,
          VisibilityTimeout: 60 * 60,
        }),
      );
      for (const msg of out.Messages ?? []) {
        let job: BotJob;
        try {
          job = BotJobSchema.parse(JSON.parse(msg.Body ?? '{}'));
        } catch (e) {
          logger.error({ err: e, body: msg.Body }, 'invalid job payload');
          await sqs.send(new DeleteMessageCommand({ QueueUrl: queueUrl, ReceiptHandle: msg.ReceiptHandle! }));
          continue;
        }
        logger.info({ job }, 'dispatching bot');
        try {
          await dispatchBot(job, logger);
          await sqs.send(new DeleteMessageCommand({ QueueUrl: queueUrl, ReceiptHandle: msg.ReceiptHandle! }));
        } catch (e) {
          logger.error({ err: e, job }, 'bot dispatch failed; leaving message for retry');
        }
      }
    } catch (e) {
      logger.error({ err: e }, 'sqs receive failed');
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
}

main().catch((e) => {
  logger.error(e, 'fatal');
  process.exit(1);
});

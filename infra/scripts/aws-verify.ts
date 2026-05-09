/**
 * Equivalent of `aws sts get-caller-identity` + the audit `aws-verify.ps1` does,
 * but via the Node AWS SDK so it runs even when aws.exe is blocked locally.
 *
 * Usage: cd backend && npx tsx ../infra/scripts/aws-verify.ts [environment]
 */
import { STSClient, GetCallerIdentityCommand } from '@aws-sdk/client-sts';
import { S3Client, HeadBucketCommand } from '@aws-sdk/client-s3';
import { SQSClient, GetQueueUrlCommand } from '@aws-sdk/client-sqs';
import { KinesisClient, DescribeStreamSummaryCommand } from '@aws-sdk/client-kinesis';
import { KMSClient, DescribeKeyCommand } from '@aws-sdk/client-kms';
import { CognitoIdentityProviderClient, ListUserPoolsCommand } from '@aws-sdk/client-cognito-identity-provider';
import { SESv2Client, GetConfigurationSetCommand } from '@aws-sdk/client-sesv2';
import { BedrockClient, ListFoundationModelsCommand } from '@aws-sdk/client-bedrock';
import { CloudWatchLogsClient, DescribeLogGroupsCommand } from '@aws-sdk/client-cloudwatch-logs';
import { ECSClient, DescribeClustersCommand } from '@aws-sdk/client-ecs';

const region = process.env.AWS_REGION ?? 'us-east-1';
const env = process.argv[2] ?? 'dev';
const prefix = `thinksync-${env}`;

interface Result { service: string; resource: string; status: 'ok' | 'missing' | 'error'; detail?: string }
const results: Result[] = [];
const ok = (s: string, r: string, d?: string) => results.push({ service: s, resource: r, status: 'ok', detail: d });
const miss = (s: string, r: string, d?: string) => results.push({ service: s, resource: r, status: 'missing', detail: d });
const err = (s: string, r: string, d: string) => results.push({ service: s, resource: r, status: 'error', detail: d });

async function check<T>(svc: string, res: string, fn: () => Promise<T>): Promise<T | null> {
  try {
    const out = await fn();
    ok(svc, res);
    return out;
  } catch (e: any) {
    const code = e?.name ?? e?.Code ?? '';
    if (/NotFound|NoSuchBucket|NoSuchEntity|ResourceNotFoundException|404/.test(code) || e?.$metadata?.httpStatusCode === 404) {
      miss(svc, res);
    } else {
      err(svc, res, `${code}: ${e?.message ?? String(e)}`);
    }
    return null;
  }
}

async function main() {
  const sts = new STSClient({ region });
  const id = await sts.send(new GetCallerIdentityCommand({})).catch((e) => {
    console.error('FATAL: credentials failed:', e?.name, e?.message);
    process.exit(2);
  });
  console.log(`Account=${id.Account} Arn=${id.Arn} Region=${region} Env=${env}\n`);

  const s3 = new S3Client({ region });
  for (const b of [`${prefix}-recordings`, `${prefix}-exports`, `${prefix}-assets`]) {
    await check('s3', b, () => s3.send(new HeadBucketCommand({ Bucket: b })));
  }

  const sqs = new SQSClient({ region });
  for (const q of [`${prefix}-bot`, `${prefix}-agent`, `${prefix}-agent-results`]) {
    await check('sqs', q, () => sqs.send(new GetQueueUrlCommand({ QueueName: q })));
  }

  const kinesis = new KinesisClient({ region });
  await check('kinesis', `${prefix}-audio`, () => kinesis.send(new DescribeStreamSummaryCommand({ StreamName: `${prefix}-audio` })));

  const kms = new KMSClient({ region });
  await check('kms', `alias/${prefix}-envelope`, () => kms.send(new DescribeKeyCommand({ KeyId: `alias/${prefix}-envelope` })));

  const cognito = new CognitoIdentityProviderClient({ region });
  const pools = await check('cognito', `${prefix}-users`, () => cognito.send(new ListUserPoolsCommand({ MaxResults: 60 })));
  if (pools && !pools.UserPools?.some((p) => p.Name === `${prefix}-users`)) {
    // override the optimistic ok above
    const last = results[results.length - 1];
    last.status = 'missing';
  }

  const ses = new SESv2Client({ region });
  await check('ses', `${prefix}-default`, () => ses.send(new GetConfigurationSetCommand({ ConfigurationSetName: `${prefix}-default` })));

  const bedrock = new BedrockClient({ region });
  await check('bedrock', 'list-foundation-models', () => bedrock.send(new ListFoundationModelsCommand({ byOutputModality: 'TEXT' })));

  const logs = new CloudWatchLogsClient({ region });
  for (const lg of ['/thinksync/api', '/thinksync/agents', '/thinksync/bot']) {
    const out = await check('logs', lg, () => logs.send(new DescribeLogGroupsCommand({ logGroupNamePrefix: lg })));
    if (out && !out.logGroups?.some((g) => g.logGroupName === lg)) {
      results[results.length - 1].status = 'missing';
    }
  }

  const ecs = new ECSClient({ region });
  const cluster = await check('ecs', `${prefix}-cluster`, () => ecs.send(new DescribeClustersCommand({ clusters: [`${prefix}-cluster`] })));
  if (cluster && (cluster.clusters?.length ?? 0) === 0) {
    results[results.length - 1].status = 'missing';
  }

  const okCount = results.filter((r) => r.status === 'ok').length;
  const missing = results.filter((r) => r.status === 'missing');
  const errs = results.filter((r) => r.status === 'error');

  console.log('\n=== Results ===');
  for (const r of results) {
    const icon = r.status === 'ok' ? '✓' : r.status === 'missing' ? '✗' : '!';
    console.log(`  ${icon} ${r.service.padEnd(8)} ${r.resource}${r.detail ? '  ' + r.detail : ''}`);
  }
  console.log(`\nSummary: ${okCount} present, ${missing.length} missing, ${errs.length} errors`);
  if (errs.length) process.exit(3);
  if (missing.length) {
    console.log('\nTo provision the missing safe resources, after the AWS CLI is unblocked run:');
    console.log(`  infra\\scripts\\aws-verify.ps1 -Create -Environment ${env} -FromEmail <verified@yourdomain>`);
    console.log('Or use Terraform for full provisioning:');
    console.log(`  cd infra/terraform && terraform init && terraform apply -var environment=${env}`);
    process.exit(1);
  }
  console.log('\nAll required AWS resources are present.');
}

main().catch((e) => { console.error('verify failed:', e); process.exit(2); });

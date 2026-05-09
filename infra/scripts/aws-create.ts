/**
 * Provisions the safe AWS resources the ThinkSync codebase needs. Idempotent:
 * skips anything that already exists. Uses the Node SDK so it works even when
 * the AWS CLI binary is unusable. Heavy resources (RDS / DocumentDB /
 * ElastiCache / ECS / CloudFront) are deliberately left to Terraform.
 *
 *   cd backend && npx tsx ../infra/scripts/aws-create.ts [environment]
 */
import { S3Client, CreateBucketCommand, PutBucketEncryptionCommand, PutPublicAccessBlockCommand, PutBucketVersioningCommand, HeadBucketCommand } from '@aws-sdk/client-s3';
import { SQSClient, CreateQueueCommand, GetQueueUrlCommand } from '@aws-sdk/client-sqs';
import { KinesisClient, CreateStreamCommand, DescribeStreamSummaryCommand } from '@aws-sdk/client-kinesis';
import { KMSClient, CreateKeyCommand, CreateAliasCommand, EnableKeyRotationCommand, DescribeKeyCommand } from '@aws-sdk/client-kms';
import { CognitoIdentityProviderClient, CreateUserPoolCommand, ListUserPoolsCommand, CreateUserPoolClientCommand } from '@aws-sdk/client-cognito-identity-provider';
import { SESv2Client, CreateConfigurationSetCommand, GetConfigurationSetCommand } from '@aws-sdk/client-sesv2';
import { CloudWatchLogsClient, CreateLogGroupCommand, PutRetentionPolicyCommand, DescribeLogGroupsCommand } from '@aws-sdk/client-cloudwatch-logs';

const region = process.env.AWS_REGION ?? 'us-east-1';
const env = process.argv[2] ?? 'dev';
const prefix = `thinksync-${env}`;

function log(icon: string, msg: string) { console.log(`  ${icon} ${msg}`); }
const made = (m: string) => log('+', m);
const skip = (m: string) => log('=', m);
const fail = (m: string, e: any) => log('!', `${m}: ${e?.name ?? ''} ${e?.message ?? e}`);

async function existsBucket(s3: S3Client, b: string): Promise<boolean> {
  try { await s3.send(new HeadBucketCommand({ Bucket: b })); return true; } catch { return false; }
}

async function s3Buckets() {
  console.log('\n=== S3 ===');
  const s3 = new S3Client({ region });
  for (const b of [`${prefix}-recordings`, `${prefix}-exports`, `${prefix}-assets`]) {
    if (await existsBucket(s3, b)) { skip(b); continue; }
    try {
      await s3.send(new CreateBucketCommand({
        Bucket: b,
        ...(region === 'us-east-1' ? {} : { CreateBucketConfiguration: { LocationConstraint: region as any } }),
      }));
      await s3.send(new PutBucketEncryptionCommand({
        Bucket: b,
        ServerSideEncryptionConfiguration: { Rules: [{ ApplyServerSideEncryptionByDefault: { SSEAlgorithm: 'AES256' } }] },
      }));
      await s3.send(new PutPublicAccessBlockCommand({
        Bucket: b,
        PublicAccessBlockConfiguration: { BlockPublicAcls: true, IgnorePublicAcls: true, BlockPublicPolicy: true, RestrictPublicBuckets: true },
      }));
      await s3.send(new PutBucketVersioningCommand({ Bucket: b, VersioningConfiguration: { Status: 'Enabled' } }));
      made(b);
    } catch (e) { fail(b, e); }
  }
}

async function sqsQueues() {
  console.log('\n=== SQS ===');
  const sqs = new SQSClient({ region });
  for (const q of [`${prefix}-bot`, `${prefix}-agent`, `${prefix}-agent-results`]) {
    try {
      await sqs.send(new GetQueueUrlCommand({ QueueName: q }));
      skip(q);
    } catch {
      try {
        await sqs.send(new CreateQueueCommand({
          QueueName: q,
          Attributes: { VisibilityTimeout: '900', MessageRetentionPeriod: '345600' },
        }));
        made(q);
      } catch (e) { fail(q, e); }
    }
  }
}

async function kinesisStream() {
  console.log('\n=== Kinesis ===');
  const k = new KinesisClient({ region });
  const name = `${prefix}-audio`;
  try { await k.send(new DescribeStreamSummaryCommand({ StreamName: name })); skip(name); return; } catch {}
  try {
    await k.send(new CreateStreamCommand({ StreamName: name, StreamModeDetails: { StreamMode: 'ON_DEMAND' } }));
    made(name);
  } catch (e) { fail(name, e); }
}

async function kmsKey() {
  console.log('\n=== KMS ===');
  const kms = new KMSClient({ region });
  const alias = `alias/${prefix}-envelope`;
  try { await kms.send(new DescribeKeyCommand({ KeyId: alias })); skip(alias); return; } catch {}
  try {
    const key = await kms.send(new CreateKeyCommand({
      Description: `${prefix} envelope encryption`,
      KeyUsage: 'ENCRYPT_DECRYPT',
      KeySpec: 'SYMMETRIC_DEFAULT',
    }));
    const id = key.KeyMetadata!.KeyId!;
    await kms.send(new CreateAliasCommand({ AliasName: alias, TargetKeyId: id }));
    await kms.send(new EnableKeyRotationCommand({ KeyId: id }));
    made(`${alias} (${id})`);
  } catch (e) { fail(alias, e); }
}

async function cognitoPool() {
  console.log('\n=== Cognito ===');
  const c = new CognitoIdentityProviderClient({ region });
  const name = `${prefix}-users`;
  try {
    const list = await c.send(new ListUserPoolsCommand({ MaxResults: 60 }));
    const found = list.UserPools?.find((p) => p.Name === name);
    if (found) { skip(`${name} (${found.Id})`); return; }
  } catch {}
  try {
    const pool = await c.send(new CreateUserPoolCommand({
      PoolName: name,
      AutoVerifiedAttributes: ['email'],
      UsernameAttributes: ['email'],
      Policies: { PasswordPolicy: { MinimumLength: 12, RequireLowercase: true, RequireNumbers: true, RequireSymbols: false, RequireUppercase: true } },
      MfaConfiguration: 'OFF',
    }));
    const poolId = pool.UserPool!.Id!;
    const client = await c.send(new CreateUserPoolClientCommand({
      UserPoolId: poolId,
      ClientName: `${prefix}-app`,
      GenerateSecret: false,
      ExplicitAuthFlows: ['ALLOW_USER_PASSWORD_AUTH', 'ALLOW_REFRESH_TOKEN_AUTH', 'ALLOW_USER_SRP_AUTH'],
    }));
    made(`${name} pool=${poolId} client=${client.UserPoolClient!.ClientId}`);
  } catch (e) { fail(name, e); }
}

async function sesConfigSet() {
  console.log('\n=== SES ===');
  const ses = new SESv2Client({ region });
  const cfgSet = `${prefix}-default`;
  try { await ses.send(new GetConfigurationSetCommand({ ConfigurationSetName: cfgSet })); skip(cfgSet); return; } catch {}
  try {
    await ses.send(new CreateConfigurationSetCommand({
      ConfigurationSetName: cfgSet,
      DeliveryOptions: { TlsPolicy: 'REQUIRE' },
      ReputationOptions: { ReputationMetricsEnabled: true },
      SendingOptions: { SendingEnabled: true },
    }));
    made(cfgSet);
  } catch (e) { fail(cfgSet, e); }
}

async function logGroups() {
  console.log('\n=== CloudWatch Logs ===');
  const logs = new CloudWatchLogsClient({ region });
  for (const lg of ['/thinksync/api', '/thinksync/agents', '/thinksync/bot']) {
    try {
      const out = await logs.send(new DescribeLogGroupsCommand({ logGroupNamePrefix: lg }));
      if (out.logGroups?.some((g) => g.logGroupName === lg)) { skip(lg); continue; }
    } catch {}
    try {
      await logs.send(new CreateLogGroupCommand({ logGroupName: lg }));
      await logs.send(new PutRetentionPolicyCommand({ logGroupName: lg, retentionInDays: 30 }));
      made(lg);
    } catch (e) { fail(lg, e); }
  }
}

async function main() {
  console.log(`Provisioning ThinkSync resources in region=${region} env=${env} prefix=${prefix}`);
  await s3Buckets();
  await sqsQueues();
  await kinesisStream();
  await kmsKey();
  await cognitoPool();
  await sesConfigSet();
  await logGroups();
  console.log('\nDone. Heavy resources (RDS/DocDB/ElastiCache/ECS/CloudFront) require `terraform apply`.');
}

main().catch((e) => { console.error(e); process.exit(2); });

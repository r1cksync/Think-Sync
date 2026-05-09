# Operations runbook

Things you will run when something is on fire (or about to be).

## Deploy

```powershell
# Backend + frontend (build images, push to ECR, force new ECS deployment)
./infra/scripts/deploy.ps1 -Service backend -Environment prod
./infra/scripts/deploy.ps1 -Service frontend -Environment prod
```

## Database migrations

```powershell
cd backend
npx prisma migrate deploy
```

For destructive migrations: take a manual RDS snapshot first.

```powershell
aws rds create-db-snapshot --db-instance-identifier thinksync-prod-pg --db-snapshot-identifier thinksync-prod-pg-pre-<changeId>
```

## A meeting is stuck "Processing"

1. Check the bot:
   ```powershell
   aws logs tail /ecs/thinksync-prod/bot --follow --filter-pattern "<meetingId>"
   ```
2. Confirm Kinesis is receiving:
   ```powershell
   aws kinesis describe-stream-summary --stream-name thinksync-prod-audio
   ```
3. Look at transcribe streaming errors in API logs:
   ```powershell
   aws logs filter-log-events --log-group /ecs/thinksync-prod/api --filter-pattern "transcribe stream failed"
   ```
4. Re-finalize manually if transcript is intact:
   ```powershell
   aws sqs send-message --queue-url $env:ANALYTICS_QUEUE_URL --message-body '{"type":"analytics.finalize","meetingId":"<id>"}'
   ```

## Agent runs failing

```powershell
# Check the DLQ depth
aws sqs get-queue-attributes --queue-url $env:AGENT_DLQ_URL --attribute-names ApproximateNumberOfMessages
# Replay the DLQ
aws sqs start-message-move-task --source-arn (aws sqs get-queue-attributes --queue-url $env:AGENT_DLQ_URL --attribute-names QueueArn --query "Attributes.QueueArn" --output text)
```

The `retry-doctor` meta-agent runs nightly and re-queues recoverable failures with adjusted prompts.

## Rotate Cognito JWT keys

Cognito keys auto-rotate. The backend uses `aws-jwt-verify` which fetches the JWKS dynamically. No action required.

## Rotate integration OAuth tokens

```powershell
# Bulk-refresh tokens that are within 24h of expiry:
aws sqs send-message --queue-url $env:OAUTH_REFRESH_QUEUE_URL --message-body '{"orgId":"*"}'
```

## Bedrock throttling

If `ThrottlingException` appears in logs, request a quota increase or enable provisioned throughput:

```powershell
aws bedrock create-provisioned-model-throughput --model-id anthropic.claude-3-5-sonnet-20240620-v1:0 --commitment-duration OneMonth --model-units 1
```

## Restore from backup

RDS:
```powershell
aws rds restore-db-instance-from-db-snapshot --db-instance-identifier thinksync-prod-pg-restored --db-snapshot-identifier <snap-id>
```
DocumentDB has continuous backups; point-in-time restore via console.

## Burn-down checklist before going home

- [ ] CloudWatch alarms green
- [ ] SQS DLQ depths == 0
- [ ] No agent runs in `RUNNING` state older than 1 h
- [ ] No meetings in `LIVE` state with last-event > 30 min
- [ ] Bedrock spend under daily budget alert

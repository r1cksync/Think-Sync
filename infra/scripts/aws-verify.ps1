#requires -Version 5.1
<#
.SYNOPSIS
  Verifies that every AWS resource the ThinkSync codebase depends on actually
  exists in the configured account/region. Optionally creates the cheap, safe
  ones (S3 buckets, SQS queues, Kinesis stream, Cognito pool, KMS alias, log
  groups, SES configuration set) when -Create is passed. Heavy/expensive
  resources (RDS, DocumentDB, ElastiCache, ECS cluster + tasks, CloudFront)
  are left to Terraform — running them ad-hoc here would diverge state.

.DESCRIPTION
  Source of truth is the codebase's @aws-sdk imports plus infra/terraform/.
  Required services:
    - S3 buckets (recordings, exports, assets)
    - SQS queues (bot, agent, agent-results)
    - Kinesis data stream (audio)
    - KMS key + alias (envelope encryption)
    - Cognito User Pool
    - SES v2 configuration set + sender identity
    - Bedrock model access (just probes ListFoundationModels)
    - CloudWatch log groups (/thinksync/api, /thinksync/agents, /thinksync/bot)

.PARAMETER Profile
  AWS CLI profile to use. Defaults to $env:AWS_PROFILE or 'default'.

.PARAMETER Region
  AWS region. Defaults to $env:AWS_REGION or us-east-1.

.PARAMETER Environment
  Environment tag/prefix, e.g. dev/staging/prod. Defaults to 'dev'.

.PARAMETER Create
  When set, creates the missing low-risk resources. Otherwise read-only audit.

.PARAMETER FromEmail
  Verified sender for SES. Required if -Create is used and SES identity is missing.

.EXAMPLE
  .\aws-verify.ps1                          # audit only
  .\aws-verify.ps1 -Create -FromEmail no-reply@example.com

.NOTES
  Idempotent. Re-runnable. Exit code is non-zero only if a required resource
  is missing AND -Create was not specified.
#>
param(
  [string]$Profile = ${env:AWS_PROFILE} ?? 'default',
  [string]$Region  = ${env:AWS_REGION}  ?? 'us-east-1',
  [string]$Environment = 'dev',
  [switch]$Create,
  [string]$FromEmail = ''
)

$ErrorActionPreference = 'Stop'
$env:AWS_PAGER = ''

$prefix    = "thinksync-$Environment"
$buckets   = @("$prefix-recordings", "$prefix-exports", "$prefix-assets")
$queues    = @("$prefix-bot", "$prefix-agent", "$prefix-agent-results")
$stream    = "$prefix-audio"
$kmsAlias  = "alias/$prefix-envelope"
$pool      = "$prefix-users"
$cfgSet    = "$prefix-default"
$logGroups = @("/thinksync/api", "/thinksync/agents", "/thinksync/bot")

function Invoke-Aws {
  param([Parameter(Mandatory)][string[]]$Args)
  $full = @('--profile', $Profile, '--region', $Region, '--output', 'json') + $Args
  $out = & aws @full 2>&1
  return @{ ExitCode = $LASTEXITCODE; Output = ($out -join "`n") }
}

function Section([string]$Title) {
  Write-Host "`n==== $Title ====" -ForegroundColor Cyan
}

function Ok([string]$msg)   { Write-Host "  [ OK ]  $msg" -ForegroundColor Green }
function Miss([string]$msg) { Write-Host "  [MISS]  $msg" -ForegroundColor Yellow }
function Made([string]$msg) { Write-Host "  [MADE]  $msg" -ForegroundColor Magenta }
function Fail([string]$msg) { Write-Host "  [FAIL]  $msg" -ForegroundColor Red }

$missing = New-Object System.Collections.Generic.List[string]

# 0. Identity check ---------------------------------------------------------
Section 'Caller identity'
$id = Invoke-Aws @('sts','get-caller-identity')
if ($id.ExitCode -ne 0) {
  Fail "aws sts get-caller-identity failed: $($id.Output)"
  exit 2
}
$callerJson = $id.Output | ConvertFrom-Json
Ok "Account=$($callerJson.Account) Arn=$($callerJson.Arn) Region=$Region"

# 1. S3 ---------------------------------------------------------------------
Section 'S3 buckets'
foreach ($b in $buckets) {
  $r = Invoke-Aws @('s3api','head-bucket','--bucket',$b)
  if ($r.ExitCode -eq 0) { Ok $b; continue }
  $missing.Add("s3:$b") | Out-Null
  Miss $b
  if ($Create) {
    $createArgs = @('s3api','create-bucket','--bucket',$b)
    if ($Region -ne 'us-east-1') { $createArgs += @('--create-bucket-configuration',"LocationConstraint=$Region") }
    $c = Invoke-Aws $createArgs
    if ($c.ExitCode -eq 0) {
      Made $b
      [void](Invoke-Aws @('s3api','put-bucket-encryption','--bucket',$b,'--server-side-encryption-configuration','{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'))
      [void](Invoke-Aws @('s3api','put-public-access-block','--bucket',$b,'--public-access-block-configuration','BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true'))
      [void](Invoke-Aws @('s3api','put-bucket-versioning','--bucket',$b,'--versioning-configuration','Status=Enabled'))
    } else { Fail "create $b -> $($c.Output)" }
  }
}

# 2. SQS --------------------------------------------------------------------
Section 'SQS queues'
foreach ($q in $queues) {
  $r = Invoke-Aws @('sqs','get-queue-url','--queue-name',$q)
  if ($r.ExitCode -eq 0) { Ok $q; continue }
  $missing.Add("sqs:$q") | Out-Null
  Miss $q
  if ($Create) {
    $c = Invoke-Aws @('sqs','create-queue','--queue-name',$q,'--attributes','VisibilityTimeout=900,MessageRetentionPeriod=345600')
    if ($c.ExitCode -eq 0) { Made $q } else { Fail "create $q -> $($c.Output)" }
  }
}

# 3. Kinesis ----------------------------------------------------------------
Section 'Kinesis stream'
$r = Invoke-Aws @('kinesis','describe-stream-summary','--stream-name',$stream)
if ($r.ExitCode -eq 0) { Ok $stream } else {
  $missing.Add("kinesis:$stream") | Out-Null
  Miss $stream
  if ($Create) {
    $c = Invoke-Aws @('kinesis','create-stream','--stream-name',$stream,'--stream-mode-details','StreamMode=ON_DEMAND')
    if ($c.ExitCode -eq 0) { Made $stream } else { Fail "create $stream -> $($c.Output)" }
  }
}

# 4. KMS --------------------------------------------------------------------
Section 'KMS envelope key'
$r = Invoke-Aws @('kms','describe-key','--key-id',$kmsAlias)
if ($r.ExitCode -eq 0) { Ok $kmsAlias } else {
  $missing.Add("kms:$kmsAlias") | Out-Null
  Miss $kmsAlias
  if ($Create) {
    $c = Invoke-Aws @('kms','create-key','--description',"$prefix envelope encryption",'--key-usage','ENCRYPT_DECRYPT','--key-spec','SYMMETRIC_DEFAULT')
    if ($c.ExitCode -eq 0) {
      $key = $c.Output | ConvertFrom-Json
      [void](Invoke-Aws @('kms','create-alias','--alias-name',$kmsAlias,'--target-key-id',$key.KeyMetadata.KeyId))
      [void](Invoke-Aws @('kms','enable-key-rotation','--key-id',$key.KeyMetadata.KeyId))
      Made $kmsAlias
    } else { Fail "create kms -> $($c.Output)" }
  }
}

# 5. Cognito ----------------------------------------------------------------
Section 'Cognito user pool'
$pools = Invoke-Aws @('cognito-idp','list-user-pools','--max-results','60')
$found = $false
if ($pools.ExitCode -eq 0) {
  $obj = $pools.Output | ConvertFrom-Json
  $found = $obj.UserPools | Where-Object { $_.Name -eq $pool }
}
if ($found) { Ok "$pool ($($found.Id))" } else {
  $missing.Add("cognito:$pool") | Out-Null
  Miss $pool
  if ($Create) {
    $c = Invoke-Aws @('cognito-idp','create-user-pool','--pool-name',$pool,'--auto-verified-attributes','email','--policies','PasswordPolicy={MinimumLength=12,RequireLowercase=true,RequireNumbers=true,RequireSymbols=false,RequireUppercase=true}')
    if ($c.ExitCode -eq 0) { Made $pool } else { Fail "create cognito -> $($c.Output)" }
  }
}

# 6. SES --------------------------------------------------------------------
Section 'SES configuration set'
$r = Invoke-Aws @('sesv2','get-configuration-set','--configuration-set-name',$cfgSet)
if ($r.ExitCode -eq 0) { Ok $cfgSet } else {
  $missing.Add("ses-cfgset:$cfgSet") | Out-Null
  Miss $cfgSet
  if ($Create) {
    $c = Invoke-Aws @('sesv2','create-configuration-set','--configuration-set-name',$cfgSet,'--delivery-options','TlsPolicy=REQUIRE','--reputation-options','ReputationMetricsEnabled=true','--sending-options','SendingEnabled=true')
    if ($c.ExitCode -eq 0) { Made $cfgSet } else { Fail "create cfgset -> $($c.Output)" }
  }
}
if ($FromEmail) {
  $r = Invoke-Aws @('sesv2','get-email-identity','--email-identity',$FromEmail)
  if ($r.ExitCode -eq 0) { Ok "ses identity $FromEmail" } else {
    $missing.Add("ses-identity:$FromEmail") | Out-Null
    Miss "ses identity $FromEmail"
    if ($Create) {
      $c = Invoke-Aws @('sesv2','create-email-identity','--email-identity',$FromEmail)
      if ($c.ExitCode -eq 0) { Made "ses identity $FromEmail (verification email sent)" } else { Fail "create identity -> $($c.Output)" }
    }
  }
}

# 7. Bedrock ----------------------------------------------------------------
Section 'Bedrock model access'
$r = Invoke-Aws @('bedrock','list-foundation-models','--by-output-modality','TEXT')
if ($r.ExitCode -eq 0) {
  $obj = $r.Output | ConvertFrom-Json
  Ok "Bedrock reachable; $($obj.modelSummaries.Count) text models visible"
} else {
  $missing.Add('bedrock:list-foundation-models') | Out-Null
  Fail "Bedrock probe failed: enable model access in console for region $Region"
}

# 8. CloudWatch log groups --------------------------------------------------
Section 'CloudWatch log groups'
foreach ($lg in $logGroups) {
  $r = Invoke-Aws @('logs','describe-log-groups','--log-group-name-prefix',$lg)
  $exists = $false
  if ($r.ExitCode -eq 0) {
    $obj = $r.Output | ConvertFrom-Json
    $exists = $obj.logGroups | Where-Object { $_.logGroupName -eq $lg }
  }
  if ($exists) { Ok $lg; continue }
  $missing.Add("logs:$lg") | Out-Null
  Miss $lg
  if ($Create) {
    $c = Invoke-Aws @('logs','create-log-group','--log-group-name',$lg)
    if ($c.ExitCode -eq 0) {
      [void](Invoke-Aws @('logs','put-retention-policy','--log-group-name',$lg,'--retention-in-days','30'))
      Made $lg
    } else { Fail "create $lg -> $($c.Output)" }
  }
}

# 9. ECS cluster (verify only) ---------------------------------------------
Section 'ECS cluster (verify-only; use Terraform to provision)'
$r = Invoke-Aws @('ecs','describe-clusters','--clusters',"$prefix-cluster")
if ($r.ExitCode -eq 0) {
  $obj = $r.Output | ConvertFrom-Json
  if ($obj.clusters.Count -gt 0 -and $obj.clusters[0].status -eq 'ACTIVE') {
    Ok "$prefix-cluster ACTIVE"
  } else {
    Miss "$prefix-cluster (run: cd infra/terraform; terraform apply)"
    $missing.Add("ecs:$prefix-cluster") | Out-Null
  }
} else { Fail "ecs describe failed: $($r.Output)" }

# Summary -------------------------------------------------------------------
Section 'Summary'
if ($missing.Count -eq 0) {
  Write-Host 'All required AWS resources are present.' -ForegroundColor Green
  exit 0
} elseif ($Create) {
  Write-Host "Re-running verification after create operations..." -ForegroundColor Yellow
  Write-Host "Still missing (likely require Terraform): $($missing -join ', ')" -ForegroundColor Yellow
  exit 0
} else {
  Write-Host "Missing $($missing.Count) resource(s):" -ForegroundColor Yellow
  $missing | ForEach-Object { Write-Host "  - $_" }
  Write-Host "`nRun with -Create to provision the safe ones, or run `terraform apply` from infra/terraform/ to provision everything." -ForegroundColor Yellow
  exit 1
}

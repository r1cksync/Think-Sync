<#
.SYNOPSIS
  Reads `terraform output` and writes/merges per-service env files.
#>
[CmdletBinding()]
param(
  [string]$Environment = "dev",
  [string]$Region = "us-east-1"
)

$ErrorActionPreference = "Stop"
$root  = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$tfDir = Join-Path $root "infra\terraform"

Push-Location $tfDir
try {
  $json = terraform output -json | ConvertFrom-Json
} finally {
  Pop-Location
}

function Get-Out([string]$name) {
  if ($json.$name) { return $json.$name.value } else { return "" }
}

# Resolve RDS connection JSON from Secrets Manager
$rdsSecretArn = Get-Out "rds_connection_secret_arn"
$rdsConn = $null
if ($rdsSecretArn) {
  $rdsConn = (aws secretsmanager get-secret-value --secret-id $rdsSecretArn --region $Region --query SecretString --output text) | ConvertFrom-Json
}
$docSecretArn = Get-Out "documentdb_secret_arn"
$docConn = $null
if ($docSecretArn) {
  $docConn = (aws secretsmanager get-secret-value --secret-id $docSecretArn --region $Region --query SecretString --output text) | ConvertFrom-Json
}

$shared = @{
  AWS_REGION                = $Region
  ENVIRONMENT               = $Environment
  RECORDINGS_BUCKET         = Get-Out "recordings_bucket"
  EXPORTS_BUCKET            = Get-Out "exports_bucket"
  ASSETS_BUCKET             = Get-Out "assets_bucket"
  AUDIO_STREAM_NAME         = Get-Out "audio_stream_name"
  AUDIO_STREAM_ARN          = Get-Out "audio_stream_arn"
  BOT_QUEUE_URL             = Get-Out "bot_queue_url"
  AGENT_QUEUE_URL           = Get-Out "agent_queue_url"
  AGENT_RESULTS_QUEUE_URL   = Get-Out "agent_results_queue_url"
  COGNITO_USER_POOL_ID      = Get-Out "cognito_user_pool_id"
  COGNITO_USER_POOL_ARN     = Get-Out "cognito_user_pool_arn"
  COGNITO_CLIENT_ID         = Get-Out "cognito_client_id"
  COGNITO_DOMAIN            = Get-Out "cognito_domain"
  BEDROCK_MODEL_ID          = Get-Out "bedrock_model_id"
  REDIS_URL                 = "redis://$(Get-Out 'redis_endpoint'):6379"
  FRONTEND_URL              = Get-Out "frontend_url"
  API_URL                   = Get-Out "api_url"
}
if ($rdsConn) { $shared["DATABASE_URL"]   = $rdsConn.url }
if ($docConn) { $shared["DOCUMENTDB_URI"] = $docConn.uri }

function Merge-Env([string]$path, [hashtable]$values) {
  $existing = @{}
  if (Test-Path $path) {
    Get-Content $path | ForEach-Object {
      if ($_ -match "^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$") { $existing[$matches[1]] = $matches[2] }
    }
  }
  foreach ($k in $values.Keys) { $existing[$k] = $values[$k] }
  $lines = $existing.GetEnumerator() | Sort-Object Name | ForEach-Object { "$($_.Key)=$($_.Value)" }
  $dir = Split-Path $path -Parent
  if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
  Set-Content -Path $path -Value $lines -Encoding UTF8
  Write-Host "Wrote $path ($($values.Count) values merged)" -ForegroundColor Green
}

Merge-Env (Join-Path $root "backend\.env")        $shared
Merge-Env (Join-Path $root "bot\.env")            $shared
Merge-Env (Join-Path $root "agents\.env")         $shared

# Frontend gets the NEXT_PUBLIC_ subset only.
$pub = @{
  NEXT_PUBLIC_API_URL              = $shared["API_URL"]
  NEXT_PUBLIC_COGNITO_USER_POOL_ID = $shared["COGNITO_USER_POOL_ID"]
  NEXT_PUBLIC_COGNITO_CLIENT_ID    = $shared["COGNITO_CLIENT_ID"]
  NEXT_PUBLIC_COGNITO_DOMAIN       = $shared["COGNITO_DOMAIN"]
  NEXT_PUBLIC_AWS_REGION           = $Region
  NEXT_PUBLIC_ENVIRONMENT          = $Environment
}
Merge-Env (Join-Path $root "frontend\.env.local") $pub

Write-Host "Environment files written. Now fill in third-party secrets — see ENV_SETUP.md." -ForegroundColor Yellow

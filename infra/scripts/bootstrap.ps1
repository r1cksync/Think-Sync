<#
.SYNOPSIS
  ThinkSync AWS bootstrap. Creates Terraform state backend (S3 + DynamoDB),
  then `terraform init && terraform apply`. Idempotent.

.PARAMETER Environment
  dev | staging | prod

.PARAMETER Region
  AWS region to deploy into. Default: us-east-1.
#>
[CmdletBinding()]
param(
  [string]$Environment = "dev",
  [string]$Region = "us-east-1",
  [string]$AppUrl = "http://localhost:3000"
)

$ErrorActionPreference = "Stop"
$tfDir = Join-Path $PSScriptRoot "..\terraform"
$bucket = "thinksync-tfstate"
$table  = "thinksync-tfstate-lock"

function Test-AwsCli {
  try { aws sts get-caller-identity | Out-Null }
  catch { throw "AWS CLI not configured. Run 'aws configure' first." }
}

function Ensure-StateBucket {
  Write-Host "Ensuring Terraform state bucket '$bucket'..." -ForegroundColor Cyan
  $existing = aws s3api list-buckets --query "Buckets[?Name=='$bucket'].Name" --output text
  if (-not $existing) {
    if ($Region -eq "us-east-1") {
      aws s3api create-bucket --bucket $bucket --region $Region | Out-Null
    } else {
      aws s3api create-bucket --bucket $bucket --region $Region --create-bucket-configuration "LocationConstraint=$Region" | Out-Null
    }
    aws s3api put-bucket-versioning --bucket $bucket --versioning-configuration Status=Enabled | Out-Null
    aws s3api put-bucket-encryption --bucket $bucket --server-side-encryption-configuration '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}' | Out-Null
    aws s3api put-public-access-block --bucket $bucket --public-access-block-configuration "BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true" | Out-Null
    Write-Host "  Created." -ForegroundColor Green
  } else {
    Write-Host "  Exists." -ForegroundColor DarkGray
  }
}

function Ensure-LockTable {
  Write-Host "Ensuring Terraform lock table '$table'..." -ForegroundColor Cyan
  $exists = aws dynamodb list-tables --query "TableNames[?@=='$table']" --output text
  if (-not $exists) {
    aws dynamodb create-table --table-name $table `
      --attribute-definitions AttributeName=LockID,AttributeType=S `
      --key-schema AttributeName=LockID,KeyType=HASH `
      --billing-mode PAY_PER_REQUEST --region $Region | Out-Null
    aws dynamodb wait table-exists --table-name $table --region $Region
    Write-Host "  Created." -ForegroundColor Green
  } else {
    Write-Host "  Exists." -ForegroundColor DarkGray
  }
}

Test-AwsCli
Ensure-StateBucket
Ensure-LockTable

Push-Location $tfDir
try {
  terraform init -upgrade
  terraform apply -auto-approve `
    -var "environment=$Environment" `
    -var "aws_region=$Region" `
    -var "app_url=$AppUrl"
  Write-Host "Capturing outputs..." -ForegroundColor Cyan
  & (Join-Path $PSScriptRoot "write-env.ps1") -Environment $Environment -Region $Region
} finally {
  Pop-Location
}
Write-Host "Bootstrap complete." -ForegroundColor Green

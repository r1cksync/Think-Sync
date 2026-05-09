terraform {
  required_version = ">= 1.5.0"
  required_providers {
    aws    = { source = "hashicorp/aws", version = "~> 5.50" }
    random = { source = "hashicorp/random", version = "~> 3.6" }
  }
  backend "s3" {
    # Pre-create this bucket+table out-of-band:
    bucket         = "thinksync-tfstate"
    key            = "global/terraform.tfstate"
    region         = "us-east-1"
    dynamodb_table = "thinksync-tfstate-lock"
    encrypt        = true
  }
}

provider "aws" {
  region = var.aws_region
  default_tags {
    tags = {
      Project     = "ThinkSync"
      Environment = var.environment
      ManagedBy   = "Terraform"
    }
  }
}

resource "random_password" "rds" { length = 32 special = false }
resource "random_password" "docdb" { length = 32 special = false }

module "vpc" {
  source      = "./modules/vpc"
  name        = "thinksync-${var.environment}"
  cidr        = "10.20.0.0/16"
  azs         = var.azs
  environment = var.environment
}

module "s3" {
  source      = "./modules/s3"
  name_prefix = "thinksync-${var.environment}"
}

module "kinesis" {
  source = "./modules/kinesis"
  name   = "thinksync-${var.environment}"
}

module "sqs" {
  source = "./modules/sqs"
  name   = "thinksync-${var.environment}"
}

module "secrets" {
  source      = "./modules/secrets_manager"
  name_prefix = "thinksync/${var.environment}"
}

module "cognito" {
  source       = "./modules/cognito"
  name         = "thinksync-${var.environment}"
  callback_url = var.app_url
}

module "rds" {
  source             = "./modules/rds"
  name               = "thinksync-${var.environment}"
  vpc_id             = module.vpc.vpc_id
  subnet_ids         = module.vpc.private_subnet_ids
  master_password    = random_password.rds.result
  allowed_sg_ids     = [module.vpc.app_sg_id]
}

module "documentdb" {
  source           = "./modules/documentdb"
  name             = "thinksync-${var.environment}"
  vpc_id           = module.vpc.vpc_id
  subnet_ids       = module.vpc.private_subnet_ids
  master_password  = random_password.docdb.result
  allowed_sg_ids   = [module.vpc.app_sg_id]
}

module "elasticache" {
  source         = "./modules/elasticache"
  name           = "thinksync-${var.environment}"
  vpc_id         = module.vpc.vpc_id
  subnet_ids     = module.vpc.private_subnet_ids
  allowed_sg_ids = [module.vpc.app_sg_id]
}

module "transcribe" {
  source = "./modules/transcribe"
  name   = "thinksync-${var.environment}"
}

module "kms" {
  source = "./modules/kms"
  name   = "thinksync-${var.environment}"
}

module "ses" {
  source     = "./modules/ses"
  name       = "thinksync-${var.environment}"
  domain     = var.ses_domain
  from_email = var.ses_from_email
}

module "bedrock" {
  source = "./modules/bedrock"
  name   = "thinksync-${var.environment}"
}

module "ecs" {
  source                  = "./modules/ecs"
  name                    = "thinksync-${var.environment}"
  vpc_id                  = module.vpc.vpc_id
  public_subnet_ids       = module.vpc.public_subnet_ids
  private_subnet_ids      = module.vpc.private_subnet_ids
  app_sg_id               = module.vpc.app_sg_id
  database_url_secret_arn = module.rds.connection_secret_arn
  redis_endpoint          = module.elasticache.primary_endpoint
  documentdb_uri_secret   = module.documentdb.connection_secret_arn
  recordings_bucket       = module.s3.recordings_bucket
  exports_bucket          = module.s3.exports_bucket
  audio_stream_name       = module.kinesis.audio_stream_name
  bot_queue_url           = module.sqs.bot_queue_url
  agent_queue_url         = module.sqs.agent_queue_url
  cognito_user_pool_id    = module.cognito.user_pool_id
  cognito_client_id       = module.cognito.client_id
  bedrock_model_id        = module.bedrock.model_id
}

module "cloudfront" {
  source           = "./modules/cloudfront"
  name             = "thinksync-${var.environment}"
  frontend_origin  = module.ecs.frontend_alb_dns
  api_origin       = module.ecs.api_alb_dns
}

module "lambda" {
  source           = "./modules/lambda"
  name             = "thinksync-${var.environment}"
  recordings_bucket = module.s3.recordings_bucket
}

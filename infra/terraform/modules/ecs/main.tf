variable "name"                    { type = string }
variable "vpc_id"                  { type = string }
variable "public_subnet_ids"       { type = list(string) }
variable "private_subnet_ids"      { type = list(string) }
variable "app_sg_id"               { type = string }
variable "database_url_secret_arn" { type = string }
variable "redis_endpoint"          { type = string }
variable "documentdb_uri_secret"   { type = string }
variable "recordings_bucket"       { type = string }
variable "exports_bucket"          { type = string }
variable "audio_stream_name"       { type = string }
variable "bot_queue_url"           { type = string }
variable "agent_queue_url"         { type = string }
variable "cognito_user_pool_id"    { type = string }
variable "cognito_client_id"       { type = string }
variable "bedrock_model_id"        { type = string }

resource "aws_ecs_cluster" "this" {
  name = "${var.name}-cluster"
  setting { name = "containerInsights"  value = "enabled" }
}

resource "aws_cloudwatch_log_group" "api" {
  name              = "/ecs/${var.name}/api"
  retention_in_days = 30
}
resource "aws_cloudwatch_log_group" "frontend" {
  name              = "/ecs/${var.name}/frontend"
  retention_in_days = 30
}
resource "aws_cloudwatch_log_group" "bot" {
  name              = "/ecs/${var.name}/bot"
  retention_in_days = 30
}
resource "aws_cloudwatch_log_group" "agents" {
  name              = "/ecs/${var.name}/agents"
  retention_in_days = 30
}

resource "aws_iam_role" "task_execution" {
  name = "${var.name}-ecs-exec"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{ Effect = "Allow", Principal = { Service = "ecs-tasks.amazonaws.com" }, Action = "sts:AssumeRole" }]
  })
}
resource "aws_iam_role_policy_attachment" "task_execution" {
  role       = aws_iam_role.task_execution.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}

resource "aws_iam_role" "task" {
  name = "${var.name}-task"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{ Effect = "Allow", Principal = { Service = "ecs-tasks.amazonaws.com" }, Action = "sts:AssumeRole" }]
  })
}

resource "aws_iam_role_policy" "task_inline" {
  role = aws_iam_role.task.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      { Effect = "Allow", Action = ["s3:GetObject","s3:PutObject","s3:ListBucket","s3:DeleteObject"], Resource = ["arn:aws:s3:::${var.recordings_bucket}","arn:aws:s3:::${var.recordings_bucket}/*","arn:aws:s3:::${var.exports_bucket}","arn:aws:s3:::${var.exports_bucket}/*"] },
      { Effect = "Allow", Action = ["kinesis:PutRecord","kinesis:PutRecords","kinesis:GetRecords","kinesis:GetShardIterator","kinesis:DescribeStream","kinesis:ListShards"], Resource = "*" },
      { Effect = "Allow", Action = ["sqs:SendMessage","sqs:ReceiveMessage","sqs:DeleteMessage","sqs:GetQueueAttributes"], Resource = "*" },
      { Effect = "Allow", Action = ["transcribe:StartStreamTranscription","transcribe:StartTranscriptionJob","transcribe:GetTranscriptionJob","transcribe:ListTranscriptionJobs"], Resource = "*" },
      { Effect = "Allow", Action = ["comprehend:DetectSentiment","comprehend:DetectEntities","comprehend:DetectKeyPhrases","comprehend:DetectPiiEntities"], Resource = "*" },
      { Effect = "Allow", Action = ["bedrock:InvokeModel","bedrock:InvokeModelWithResponseStream","bedrock:Converse","bedrock:ConverseStream"], Resource = "*" },
      { Effect = "Allow", Action = ["secretsmanager:GetSecretValue"], Resource = "*" },
      { Effect = "Allow", Action = ["ses:SendEmail","ses:SendRawEmail"], Resource = "*" },
      { Effect = "Allow", Action = ["sns:Publish"], Resource = "*" },
      { Effect = "Allow", Action = ["cognito-idp:*"], Resource = "*" },
    ]
  })
}

resource "aws_lb" "api" {
  name               = "${var.name}-api"
  load_balancer_type = "application"
  subnets            = var.public_subnet_ids
  security_groups    = [var.app_sg_id]
}

resource "aws_lb" "frontend" {
  name               = "${var.name}-fe"
  load_balancer_type = "application"
  subnets            = var.public_subnet_ids
  security_groups    = [var.app_sg_id]
}

# Task definitions and services for api/frontend/bot/agents are intentionally
# left as TODOs below — wire them up after the container images exist in ECR.

output "frontend_alb_dns" { value = aws_lb.frontend.dns_name }
output "api_alb_dns"      { value = aws_lb.api.dns_name }
output "cluster_name"     { value = aws_ecs_cluster.this.name }
output "task_role_arn"    { value = aws_iam_role.task.arn }
output "exec_role_arn"    { value = aws_iam_role.task_execution.arn }

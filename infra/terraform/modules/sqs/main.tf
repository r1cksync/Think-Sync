variable "name" { type = string }

resource "aws_sqs_queue" "bot_dlq" {
  name                      = "${var.name}-bot-dlq"
  message_retention_seconds = 1209600
}
resource "aws_sqs_queue" "bot" {
  name                      = "${var.name}-bot"
  visibility_timeout_seconds = 3600
  message_retention_seconds = 345600
  redrive_policy            = jsonencode({ deadLetterTargetArn = aws_sqs_queue.bot_dlq.arn, maxReceiveCount = 5 })
}

resource "aws_sqs_queue" "agent_dlq" {
  name                      = "${var.name}-agent-dlq"
  message_retention_seconds = 1209600
}
resource "aws_sqs_queue" "agent" {
  name                      = "${var.name}-agent"
  visibility_timeout_seconds = 600
  message_retention_seconds = 345600
  redrive_policy            = jsonencode({ deadLetterTargetArn = aws_sqs_queue.agent_dlq.arn, maxReceiveCount = 5 })
}
resource "aws_sqs_queue" "agent_results" {
  name                       = "${var.name}-agent-results"
  visibility_timeout_seconds = 60
}

resource "aws_sqs_queue" "analytics" {
  name                       = "${var.name}-analytics"
  visibility_timeout_seconds = 600
}

output "bot_queue_url"           { value = aws_sqs_queue.bot.url }
output "bot_queue_arn"           { value = aws_sqs_queue.bot.arn }
output "agent_queue_url"         { value = aws_sqs_queue.agent.url }
output "agent_queue_arn"         { value = aws_sqs_queue.agent.arn }
output "agent_results_queue_url" { value = aws_sqs_queue.agent_results.url }
output "analytics_queue_url"     { value = aws_sqs_queue.analytics.url }

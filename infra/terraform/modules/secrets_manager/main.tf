variable "name_prefix" { type = string }

locals {
  providers_secrets = [
    "jira", "linear", "asana", "clickup", "monday", "trello", "slack",
    "microsoft_365", "google_workspace", "github", "gitlab", "notion",
    "confluence", "salesforce", "hubspot", "zendesk", "intercom",
    "freshdesk", "stripe", "quickbooks", "twilio", "pagerduty",
  ]
}

resource "aws_secretsmanager_secret" "integrations" {
  for_each = toset(local.providers_secrets)
  name     = "${var.name_prefix}/integrations/${each.value}"
}

resource "aws_secretsmanager_secret" "third_party" {
  for_each = toset([
    "openai", "anthropic", "stripe", "sentry-dsn", "posthog", "resend",
  ])
  name = "${var.name_prefix}/third_party/${each.value}"
}

output "integration_secret_arns" {
  value = { for k, s in aws_secretsmanager_secret.integrations : k => s.arn }
}
output "third_party_secret_arns" {
  value = { for k, s in aws_secretsmanager_secret.third_party : k => s.arn }
}

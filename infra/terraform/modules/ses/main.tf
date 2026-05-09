variable "name" { type = string }
variable "domain" {
  type    = string
  default = ""
  description = "Verified sending domain. Leave blank to skip domain identity creation."
}
variable "from_email" {
  type    = string
  default = ""
  description = "Verified sender address. Leave blank to skip email identity creation."
}

# v2 SES configuration set with click/open tracking off and a dedicated event
# destination wired into CloudWatch metrics for bounce/complaint visibility.
resource "aws_sesv2_configuration_set" "this" {
  configuration_set_name = "${var.name}-default"

  delivery_options {
    tls_policy = "REQUIRE"
  }

  reputation_options {
    reputation_metrics_enabled = true
  }

  sending_options {
    sending_enabled = true
  }
}

resource "aws_sesv2_configuration_set_event_destination" "cw" {
  configuration_set_name = aws_sesv2_configuration_set.this.configuration_set_name
  event_destination_name = "${var.name}-cw"

  event_destination {
    enabled = true
    matching_event_types = ["SEND", "DELIVERY", "BOUNCE", "COMPLAINT", "REJECT"]

    cloud_watch_destination {
      dimension_configuration {
        default_dimension_value = var.name
        dimension_name          = "ConfigurationSet"
        dimension_value_source  = "MESSAGE_TAG"
      }
    }
  }
}

resource "aws_sesv2_email_identity" "domain" {
  count          = var.domain == "" ? 0 : 1
  email_identity = var.domain
}

resource "aws_sesv2_email_identity" "sender" {
  count          = var.from_email == "" ? 0 : 1
  email_identity = var.from_email
}

output "configuration_set" { value = aws_sesv2_configuration_set.this.configuration_set_name }
output "domain_identity"   { value = try(aws_sesv2_email_identity.domain[0].email_identity, "") }
output "sender_identity"   { value = try(aws_sesv2_email_identity.sender[0].email_identity, "") }

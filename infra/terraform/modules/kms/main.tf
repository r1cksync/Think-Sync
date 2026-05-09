variable "name" { type = string }
variable "alias" { type = string default = "envelope" }

resource "aws_kms_key" "envelope" {
  description              = "${var.name} envelope encryption key for OAuth tokens, secrets, and PII columns"
  deletion_window_in_days  = 30
  enable_key_rotation      = true
  customer_master_key_spec = "SYMMETRIC_DEFAULT"
  key_usage                = "ENCRYPT_DECRYPT"
  multi_region             = false
  tags = {
    Name = "${var.name}-envelope"
  }
}

resource "aws_kms_alias" "envelope" {
  name          = "alias/${var.name}-${var.alias}"
  target_key_id = aws_kms_key.envelope.key_id
}

output "key_id"   { value = aws_kms_key.envelope.key_id }
output "key_arn"  { value = aws_kms_key.envelope.arn }
output "alias"    { value = aws_kms_alias.envelope.name }

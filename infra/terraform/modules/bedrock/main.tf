variable "name" { type = string }

# Bedrock model access is gated per-account in the AWS console. This module
# captures the canonical model id we target. After enabling access in the
# console (Bedrock → Model access), Terraform doesn't need to do anything.

output "model_id"      { value = "anthropic.claude-3-5-sonnet-20240620-v1:0" }
output "fast_model_id" { value = "anthropic.claude-3-haiku-20240307-v1:0" }
output "embed_model_id" { value = "amazon.titan-embed-text-v2:0" }

variable "name" { type = string }

resource "aws_kinesis_stream" "audio" {
  name             = "${var.name}-audio"
  retention_period = 24
  stream_mode_details { stream_mode = "ON_DEMAND" }
  encryption_type = "KMS"
  kms_key_id      = "alias/aws/kinesis"
}

resource "aws_kinesis_stream" "events" {
  name             = "${var.name}-events"
  retention_period = 24
  stream_mode_details { stream_mode = "ON_DEMAND" }
  encryption_type = "KMS"
  kms_key_id      = "alias/aws/kinesis"
}

output "audio_stream_name"  { value = aws_kinesis_stream.audio.name }
output "audio_stream_arn"   { value = aws_kinesis_stream.audio.arn }
output "events_stream_name" { value = aws_kinesis_stream.events.name }
output "events_stream_arn"  { value = aws_kinesis_stream.events.arn }

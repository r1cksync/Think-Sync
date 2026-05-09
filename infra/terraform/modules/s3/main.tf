variable "name_prefix" { type = string }

locals { buckets = ["recordings", "exports", "assets", "transcripts", "agent-traces"] }

resource "aws_s3_bucket" "this" {
  for_each      = toset(local.buckets)
  bucket        = "${var.name_prefix}-${each.value}"
  force_destroy = false
}

resource "aws_s3_bucket_versioning" "this" {
  for_each = aws_s3_bucket.this
  bucket   = each.value.id
  versioning_configuration { status = "Enabled" }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "this" {
  for_each = aws_s3_bucket.this
  bucket   = each.value.id
  rule { apply_server_side_encryption_by_default { sse_algorithm = "AES256" } }
}

resource "aws_s3_bucket_public_access_block" "this" {
  for_each                = aws_s3_bucket.this
  bucket                  = each.value.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_lifecycle_configuration" "recordings" {
  bucket = aws_s3_bucket.this["recordings"].id
  rule {
    id     = "transition-old-recordings"
    status = "Enabled"
    transition { days = 30  storage_class = "STANDARD_IA" }
    transition { days = 90  storage_class = "GLACIER" }
    expiration { days = 730 }
  }
}

output "recordings_bucket"     { value = aws_s3_bucket.this["recordings"].bucket }
output "exports_bucket"        { value = aws_s3_bucket.this["exports"].bucket }
output "assets_bucket"         { value = aws_s3_bucket.this["assets"].bucket }
output "transcripts_bucket"    { value = aws_s3_bucket.this["transcripts"].bucket }
output "agent_traces_bucket"   { value = aws_s3_bucket.this["agent-traces"].bucket }

variable "name"              { type = string }
variable "recordings_bucket" { type = string }

resource "aws_iam_role" "lambda_exec" {
  name = "${var.name}-lambda-exec"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{ Effect = "Allow", Principal = { Service = "lambda.amazonaws.com" }, Action = "sts:AssumeRole" }]
  })
}
resource "aws_iam_role_policy_attachment" "basic" {
  role       = aws_iam_role.lambda_exec.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

# Placeholder Lambda for post-recording processing. The actual deployment
# package is built in CI and uploaded with `aws lambda update-function-code`.
resource "aws_lambda_function" "post_recording" {
  function_name = "${var.name}-post-recording"
  role          = aws_iam_role.lambda_exec.arn
  handler       = "index.handler"
  runtime       = "nodejs20.x"
  filename      = "${path.module}/empty.zip"
  source_code_hash = filebase64sha256("${path.module}/empty.zip")
  environment { variables = { RECORDINGS_BUCKET = var.recordings_bucket } }
  lifecycle { ignore_changes = [filename, source_code_hash] }
}

output "post_recording_arn" { value = aws_lambda_function.post_recording.arn }

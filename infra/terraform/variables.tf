variable "aws_region" { type = string  default = "us-east-1" }
variable "environment" { type = string  default = "dev" }
variable "app_url" { type = string  default = "http://localhost:3000" }
variable "azs" { type = list(string)  default = ["us-east-1a", "us-east-1b", "us-east-1c"] }
variable "ses_domain" { type = string  default = "" }
variable "ses_from_email" { type = string  default = "" }

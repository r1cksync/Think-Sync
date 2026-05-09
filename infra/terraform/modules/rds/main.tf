variable "name"            { type = string }
variable "vpc_id"          { type = string }
variable "subnet_ids"      { type = list(string) }
variable "master_password" { type = string  sensitive = true }
variable "allowed_sg_ids"  { type = list(string) }

resource "aws_db_subnet_group" "this" {
  name       = "${var.name}-rds"
  subnet_ids = var.subnet_ids
}

resource "aws_security_group" "rds" {
  name   = "${var.name}-rds"
  vpc_id = var.vpc_id
  ingress {
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = var.allowed_sg_ids
  }
  egress {
    from_port = 0  to_port = 0  protocol = "-1"  cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_db_instance" "this" {
  identifier              = "${var.name}-pg"
  engine                  = "postgres"
  engine_version          = "16.3"
  instance_class          = "db.t4g.medium"
  allocated_storage       = 50
  max_allocated_storage   = 500
  db_name                 = "thinksync"
  username                = "thinksync"
  password                = var.master_password
  db_subnet_group_name    = aws_db_subnet_group.this.name
  vpc_security_group_ids  = [aws_security_group.rds.id]
  publicly_accessible     = false
  storage_encrypted       = true
  backup_retention_period = 14
  deletion_protection     = false
  skip_final_snapshot     = true
  apply_immediately       = true
}

resource "aws_secretsmanager_secret" "conn" { name = "${var.name}/rds/connection" }
resource "aws_secretsmanager_secret_version" "conn" {
  secret_id = aws_secretsmanager_secret.conn.id
  secret_string = jsonencode({
    host = aws_db_instance.this.address
    port = aws_db_instance.this.port
    db   = aws_db_instance.this.db_name
    user = aws_db_instance.this.username
    pass = var.master_password
    url  = "postgresql://${aws_db_instance.this.username}:${var.master_password}@${aws_db_instance.this.address}:${aws_db_instance.this.port}/${aws_db_instance.this.db_name}"
  })
}

output "endpoint"               { value = aws_db_instance.this.address }
output "connection_secret_arn"  { value = aws_secretsmanager_secret.conn.arn }

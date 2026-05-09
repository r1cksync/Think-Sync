variable "name"            { type = string }
variable "vpc_id"          { type = string }
variable "subnet_ids"      { type = list(string) }
variable "master_password" { type = string  sensitive = true }
variable "allowed_sg_ids"  { type = list(string) }

resource "aws_docdb_subnet_group" "this" {
  name       = "${var.name}-docdb"
  subnet_ids = var.subnet_ids
}

resource "aws_security_group" "docdb" {
  name   = "${var.name}-docdb"
  vpc_id = var.vpc_id
  ingress { from_port = 27017  to_port = 27017  protocol = "tcp"  security_groups = var.allowed_sg_ids }
  egress  { from_port = 0      to_port = 0      protocol = "-1"   cidr_blocks = ["0.0.0.0/0"] }
}

resource "aws_docdb_cluster" "this" {
  cluster_identifier      = "${var.name}-docdb"
  master_username         = "thinksync"
  master_password         = var.master_password
  db_subnet_group_name    = aws_docdb_subnet_group.this.name
  vpc_security_group_ids  = [aws_security_group.docdb.id]
  storage_encrypted       = true
  backup_retention_period = 7
  skip_final_snapshot     = true
}

resource "aws_docdb_cluster_instance" "this" {
  count              = 1
  identifier         = "${var.name}-docdb-${count.index}"
  cluster_identifier = aws_docdb_cluster.this.id
  instance_class     = "db.t3.medium"
}

resource "aws_secretsmanager_secret" "conn" { name = "${var.name}/docdb/connection" }
resource "aws_secretsmanager_secret_version" "conn" {
  secret_id = aws_secretsmanager_secret.conn.id
  secret_string = jsonencode({
    host = aws_docdb_cluster.this.endpoint
    user = aws_docdb_cluster.this.master_username
    pass = var.master_password
    uri  = "mongodb://${aws_docdb_cluster.this.master_username}:${var.master_password}@${aws_docdb_cluster.this.endpoint}:27017/?tls=true&retryWrites=false"
  })
}

output "endpoint"              { value = aws_docdb_cluster.this.endpoint }
output "connection_secret_arn" { value = aws_secretsmanager_secret.conn.arn }

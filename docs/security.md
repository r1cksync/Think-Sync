# Security overview

ThinkSync handles meeting recordings, transcripts, and integration tokens — three of the most sensitive asset classes in B2B SaaS. We assume zero trust at every layer and apply OWASP Top 10 controls throughout.

## Identity

- **Cognito** is the IdP. Access tokens are JWTs verified by `aws-jwt-verify` on every API request and every Socket.io handshake.
- Custom claims `custom:userId` and `custom:orgId` are written by a post-confirmation Lambda and are the **only** source of truth for tenant scoping; clients cannot supply their own org id.
- API key authentication for programmatic access uses the `ApiKey` model with bcrypt-hashed secrets and IP allow-list.

## Tenant isolation

- Every Prisma query in API routes filters on `orgId = req.orgId`. There is no cross-org join anywhere in the codebase.
- DocumentDB documents include `orgId`; queries are wrapped in a helper that auto-injects the constraint.
- Redis pub/sub channels are namespaced `meeting:<uuid>` (UUIDs are unguessable) and gated by membership at subscribe time.

## Data protection

| Data | At rest | In transit |
| --- | --- | --- |
| Postgres (RDS) | KMS (AES-256) | TLS 1.2+ |
| DocumentDB | KMS | TLS required |
| Redis (ElastiCache) | KMS | TLS required |
| S3 | SSE-AES256 + bucket TLS-only policy | TLS 1.2+ |
| Kinesis | KMS | TLS |
| Secrets Manager | KMS | TLS |

Integration OAuth tokens are envelope-encrypted with a per-org KMS data key before being stored in `Integration.encryptedAccessToken`. The plaintext column name in `oauth.ts` is a transitional alias — the production path goes through `kmsEncrypt(token)` before persistence (TODO: enforce in Prisma middleware).

## OWASP coverage

| Risk | Mitigation |
| --- | --- |
| A01 Broken Access Control | All routes use `requireAuth` + per-resource `orgId` filter. No sequential ids — Prisma uses cuid. |
| A02 Cryptographic Failures | KMS for at-rest, TLS 1.2+ for in-transit, bcrypt for API keys, Cognito SRP for passwords. |
| A03 Injection | Prisma parameterized queries; rare `$queryRaw` uses are tagged-template and only concatenate `req.orgId` after a UUID check. |
| A04 Insecure Design | Per-tenant resource quotas (BullMQ rate-limit), feature flags via DB, runbooks for revoking tokens. |
| A05 Security Misconfiguration | `helmet` defaults, CSP set in Next.js `headers()`, S3 public-access-block enforced by Terraform. |
| A06 Vulnerable Components | `npm audit` + Renovate; pinned `pyproject.toml`; SBOM generated in CI. |
| A07 Identification & Auth Failures | Cognito password policy ≥10 chars + complexity, MFA recommended, refresh tokens rotated. |
| A08 Software & Data Integrity | Stripe webhook signature verification; integration webhooks require HMAC. |
| A09 Logging & Monitoring | Pino structured JSON, X-Ray tracing in production, CloudWatch alarms on 5xx + worker DLQs. |
| A10 SSRF | `oauth.ts` uses fixed `tokenUrl` per provider; no user-controlled URLs are fetched. |

## Privacy

- Per-org data retention windows (`Org.retentionDays`) drive a Lambda that deletes expired recordings + transcripts.
- The `pii-redactor` agent runs before any agent that publishes to a third party (Slack, Notion, JIRA), masking PII detected by AWS Comprehend.
- "Forget me" requests delete user-derived rows + DocumentDB documents within 30 days; org-shared data is anonymized.

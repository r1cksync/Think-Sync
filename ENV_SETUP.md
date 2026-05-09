# ThinkSync — Environment Setup

Everything **AWS-native** is auto-provisioned by Terraform and auto-written into
your `.env` files by `infra/scripts/write-env.ps1`. The values below are the
**third-party** secrets you have to obtain manually and paste in.

> All secrets should also be stored in AWS Secrets Manager under
> `thinksync/<env>/integrations/<provider>` and `thinksync/<env>/third_party/<key>`.
> The `infra/terraform/modules/secrets_manager` module pre-creates the empty
> entries; you put values into them with:
>
> ```powershell
> aws secretsmanager put-secret-value `
>   --secret-id thinksync/dev/third_party/stripe `
>   --secret-string (Get-Content stripe.json -Raw)
> ```

---

## 1. Run the bootstrap

```powershell
cd "e:\thinksync aws"
./infra/scripts/bootstrap.ps1 -Environment dev -Region us-east-1 -AppUrl http://localhost:3000
```

This will:
1. create the Terraform state bucket + lock table,
2. `terraform apply` the full stack (VPC, RDS, DocumentDB, ElastiCache, S3, SQS, Kinesis, Cognito, Bedrock access, ECS, CloudFront, Lambda, Secrets Manager entries),
3. write merged `.env` files into `backend/.env`, `bot/.env`, `agents/.env`, `frontend/.env.local`.

> **Bedrock model access** must be enabled manually once per account in the AWS
> console (Bedrock → Model access → Anthropic Claude 3.5 Sonnet, Claude 3 Haiku, Titan Embed v2).
> Terraform cannot do this for you — it requires accepting Anthropic's EULA.

---

## 2. Third-party providers — what to copy where

For every provider, you'll fill in:
- the `.env` file of any service that talks to it (mostly `agents/.env` and `backend/.env`),
- the corresponding Secrets Manager entry so production reads it from there.

### 2.1 Stripe (billing)
1. Dashboard → Developers → API keys. Copy the **Restricted key** scoped to `read+write` for `customers, subscriptions, invoices, prices, products`.
2. Webhooks → add endpoint `https://<API_URL>/webhooks/stripe` and grab the signing secret.
3. Variables:
   ```
   STRIPE_SECRET_KEY=sk_live_...
   STRIPE_WEBHOOK_SECRET=whsec_...
   STRIPE_PRICE_PRO=price_...
   STRIPE_PRICE_TEAM=price_...
   ```

### 2.2 JIRA (Atlassian Cloud)
1. https://id.atlassian.com/manage-profile/security/api-tokens → Create API token.
2. Variables (per-org, stored in Secrets Manager when an org connects via OAuth — the values below are only for development single-tenant testing):
   ```
   JIRA_SITE_URL=https://your-site.atlassian.net
   JIRA_EMAIL=you@example.com
   JIRA_API_TOKEN=...
   JIRA_DEFAULT_PROJECT=TS
   ```
3. For multi-tenant production, register an Atlassian Connect app and use the OAuth 2.0 (3LO) flow handled by `backend/src/services/oauth.ts`.

### 2.3 Linear
1. Settings → API → Create personal API key.
2. ```
   LINEAR_API_KEY=lin_api_...
   LINEAR_DEFAULT_TEAM_ID=TEAM_...
   ```
3. Multi-tenant: register an OAuth app at https://linear.app/settings/api/applications.

### 2.4 Slack
1. https://api.slack.com/apps → Create app → from manifest. Use the manifest below:
   ```yaml
   display_information: { name: ThinkSync }
   features:
     bot_user: { display_name: ThinkSync, always_online: true }
   oauth_config:
     redirect_urls: [ "https://<API_URL>/integrations/slack/callback" ]
     scopes:
       bot: [ "channels:read", "chat:write", "chat:write.public", "im:write", "users:read", "users:read.email" ]
   ```
2. Install to workspace, copy **Bot User OAuth Token**, **Client ID**, **Client Secret**, **Signing Secret**.
3. ```
   SLACK_CLIENT_ID=...
   SLACK_CLIENT_SECRET=...
   SLACK_SIGNING_SECRET=...
   SLACK_BOT_TOKEN=xoxb-...
   ```

### 2.5 Microsoft 365 (Teams + Outlook)
1. https://portal.azure.com → App registrations → New registration.
2. Redirect URI (Web): `https://<API_URL>/integrations/microsoft/callback`.
3. API permissions (Microsoft Graph delegated): `OnlineMeetings.ReadWrite`, `Calendars.ReadWrite`, `Mail.Send`, `User.Read`, `Chat.ReadWrite`, `ChannelMessage.Send`.
4. Certificates & secrets → New client secret.
5. ```
   MS_TENANT_ID=common
   MS_CLIENT_ID=...
   MS_CLIENT_SECRET=...
   ```

### 2.6 Google Workspace (Meet + Calendar + Gmail)
1. https://console.cloud.google.com → APIs & Services → OAuth consent screen → External, Production.
2. Enable APIs: Google Calendar, Google Meet REST, Gmail.
3. Credentials → Create OAuth Client (Web). Authorized redirect: `https://<API_URL>/integrations/google/callback`.
4. ```
   GOOGLE_CLIENT_ID=...
   GOOGLE_CLIENT_SECRET=...
   ```

### 2.7 Zoom
1. https://marketplace.zoom.us → Develop → Build App → **OAuth (Server-to-Server OAuth or User-managed)**.
2. Scopes: `meeting:read`, `meeting:write`, `recording:read`, `user:read`.
3. Redirect URL: `https://<API_URL>/integrations/zoom/callback`.
4. ```
   ZOOM_CLIENT_ID=...
   ZOOM_CLIENT_SECRET=...
   ZOOM_BOT_EMAIL=bot@yourdomain.com
   ZOOM_BOT_PASSWORD=...
   ```

### 2.8 GitHub
1. https://github.com/settings/apps → New GitHub App. Permissions: `Issues: Read & write`, `Pull requests: Read & write`, `Contents: Read`.
2. Generate a private key (`.pem`) and copy the App ID + Client ID + Client Secret.
3. ```
   GITHUB_APP_ID=...
   GITHUB_CLIENT_ID=...
   GITHUB_CLIENT_SECRET=...
   GITHUB_PRIVATE_KEY_BASE64=...
   ```

### 2.9 GitLab
```
GITLAB_CLIENT_ID=...
GITLAB_CLIENT_SECRET=...
```

### 2.10 Notion
1. https://www.notion.so/my-integrations → New integration.
2. Capabilities: read+update+insert content, read user info.
3. ```
   NOTION_CLIENT_ID=...
   NOTION_CLIENT_SECRET=...
   ```

### 2.11 Confluence — uses the same Atlassian OAuth flow as JIRA above.

### 2.12 Salesforce
1. Setup → App Manager → New Connected App. OAuth: Enable, scopes `api`, `refresh_token`, `offline_access`.
2. Callback URL: `https://<API_URL>/integrations/salesforce/callback`.
3. ```
   SFDC_CLIENT_ID=...
   SFDC_CLIENT_SECRET=...
   ```

### 2.13 HubSpot
```
HUBSPOT_CLIENT_ID=...
HUBSPOT_CLIENT_SECRET=...
```

### 2.14 Asana / ClickUp / Monday / Trello / Zendesk / Intercom / Freshdesk
Each provider has a developer console with an "OAuth app" or "API key" section. Drop their `CLIENT_ID` / `CLIENT_SECRET` (or `API_KEY`) into the matching Secrets Manager entry created by Terraform under `thinksync/<env>/integrations/<provider>`.

### 2.15 LLM fallbacks
Bedrock is the default. Optional fallbacks:
```
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-ant-...
```

### 2.16 Observability
```
SENTRY_DSN=https://...@sentry.io/...
POSTHOG_API_KEY=phc_...
```

### 2.17 Email transport
SES is the default. To use Resend instead:
```
RESEND_API_KEY=re_...
```

---

## 3. Verifying everything

```powershell
# Check that Bedrock is enabled for your account
aws bedrock list-foundation-models --by-provider Anthropic --region us-east-1 --query "modelSummaries[].modelId"

# Verify Cognito user pool
aws cognito-idp describe-user-pool --user-pool-id (Get-Content backend\.env | Select-String COGNITO_USER_POOL_ID).Line.Split("=")[1]

# Verify the audio stream is hot
aws kinesis describe-stream --stream-name (Get-Content backend\.env | Select-String AUDIO_STREAM_NAME).Line.Split("=")[1]
```

If any of these fail, re-run `./infra/scripts/bootstrap.ps1`.

---

## 4. Local development

After AWS provisioning, you can run everything locally — services point to AWS resources but run on your laptop:

```powershell
npm install
npm run dev         # turbo dev across frontend + backend
# in another terminal:
cd bot     ; npm run dev
cd agents  ; uvicorn thinksync_agents.main:app --reload --port 8081
```

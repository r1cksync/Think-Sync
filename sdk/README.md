# @thinksync/sdk

Official TypeScript / JavaScript client for the [ThinkSync](https://thinksync.app) v1 API.

```bash
npm install @thinksync/sdk
```

## Quick start

```ts
import { ThinkSync } from '@thinksync/sdk';

const ts = new ThinkSync({ apiKey: process.env.THINKSYNC_API_KEY! });

// List meetings (paginated automatically)
for await (const m of ts.meetings.iter()) {
  console.log(m.id, m.title);
}

// Trigger an agent and wait for the result
const run = await ts.agents.run('sales-call-coach', {
  meetingId: 'b2f6…',
  input: { focus: 'objection_handling' },
});
const finished = await ts.agents.waitForRun(run.id);
console.log(finished.output);
```

## Webhook verification

```ts
import { ThinkSync } from '@thinksync/sdk';

app.post('/webhooks/thinksync', express.raw({ type: 'application/json' }), (req, res) => {
  const ok = ThinkSync.verifyWebhook(
    req.body.toString('utf8'),
    req.header('thinksync-signature')!,
    process.env.THINKSYNC_WEBHOOK_SECRET!,
  );
  if (!ok) return res.status(400).send('bad signature');
  // …handle event
  res.status(204).end();
});
```

## Auth

API keys are issued under **Settings → API keys**. Tokens start with `tsk_` and
carry a scope set (`org:read`, `org:write`). The SDK includes the `X-Org-Id`
header automatically when you pass `orgId` to the constructor.

## Errors

Non-2xx responses throw `ThinkSyncError` with `status`, `code`, and a parsed
`detail` payload — no need to inspect raw `Response` objects.

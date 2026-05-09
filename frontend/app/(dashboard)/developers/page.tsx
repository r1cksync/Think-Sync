'use client';

import { useState } from 'react';
import { Copy, Code2, Webhook, Key, Sparkles } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';

const SAMPLES = {
  curl: `curl https://api.thinksync.app/v1/meetings \\
  -H "Authorization: Bearer $THINKSYNC_TOKEN" \\
  -H "x-org-id: $ORG_ID"`,
  node: `import { ThinkSync } from '@thinksync/sdk';

const ts = new ThinkSync({ token: process.env.THINKSYNC_TOKEN, orgId: process.env.ORG_ID });
const meetings = await ts.meetings.list({ limit: 25 });
console.log(meetings);`,
  python: `from thinksync import ThinkSync

ts = ThinkSync(token=os.environ["THINKSYNC_TOKEN"], org_id=os.environ["ORG_ID"])
for m in ts.meetings.list(limit=25):
    print(m.title, m.scheduled_start)`,
  webhook: `// Verify an inbound webhook (Express)
import { verifySignature } from '@thinksync/webhooks';

app.post('/hooks/thinksync', express.raw({ type: 'application/json' }), (req, res) => {
  const sig = req.header('x-thinksync-signature') ?? '';
  if (!verifySignature(process.env.WEBHOOK_SECRET!, req.body.toString('utf8'), sig)) {
    return res.status(401).end();
  }
  const event = JSON.parse(req.body.toString('utf8'));
  // ...
  res.json({ ok: true });
});`,
};

const ENDPOINTS = [
  { method: 'GET', path: '/v1/meetings', desc: 'List meetings, paginated, filterable by status, owner, date range.' },
  { method: 'GET', path: '/v1/meetings/{id}', desc: 'Full meeting payload: chapters, transcript, action items, analytics.' },
  { method: 'POST', path: '/v1/meetings/{id}/agents/{slug}/run', desc: 'Trigger a specialized agent against a meeting.' },
  { method: 'POST', path: '/v1/meetings/{id}/share-links', desc: 'Issue a tokenised share link with optional password + expiry.' },
  { method: 'GET', path: '/v1/action-items', desc: 'Org-wide commitments with filters: open / mine / overdue.' },
  { method: 'PATCH', path: '/v1/action-items/{id}', desc: 'Mark complete or change status.' },
  { method: 'POST', path: '/v1/agents/{slug}/run', desc: 'Trigger an arbitrary agent run with custom inputs.' },
  { method: 'GET', path: '/v1/agent-runs/{id}', desc: 'Inspect run state, output, and timeline events.' },
];

const EVENTS = [
  { event: 'meeting.created', body: '{ meetingId, orgId, title, scheduledStart }' },
  { event: 'meeting.finalized', body: '{ meetingId, durationSec, participants[] }' },
  { event: 'meeting.recap_ready', body: '{ meetingId, summaryUrl, chapters[], actionItems[] }' },
  { event: 'action_item.created', body: '{ id, meetingId, title, ownerEmail, dueAt }' },
  { event: 'action_item.completed', body: '{ id, meetingId, completedBy, completedAt }' },
  { event: 'agent_run.succeeded', body: '{ runId, slug, meetingId, output }' },
  { event: 'agent_run.failed', body: '{ runId, slug, meetingId, errorMessage }' },
  { event: 'comment.created', body: '{ commentId, meetingId, authorId, body }' },
];

export default function DevelopersPage() {
  const [tab, setTab] = useState<keyof typeof SAMPLES>('curl');

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight flex items-center gap-3">
          <Code2 className="h-7 w-7" />Developers
        </h1>
        <p className="text-muted-foreground mt-1">Public REST API, signed webhooks, and SDKs for Node and Python.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <QuickLink icon={Key} title="API keys" href="/settings/api-keys" body="Create a personal access token under Settings → API keys." />
        <QuickLink icon={Webhook} title="Webhooks" href="/settings/webhooks" body="Receive HMAC-SHA256 signed callbacks on key events." />
        <QuickLink icon={Sparkles} title="Status" href="https://status.thinksync.app" body="Uptime and incident history for the public API." />
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Quickstart</CardTitle><CardDescription>Authenticated requests in three lines.</CardDescription></CardHeader>
        <CardContent>
          <Tabs value={tab} onValueChange={(v) => setTab(v as keyof typeof SAMPLES)}>
            <TabsList>
              <TabsTrigger value="curl">cURL</TabsTrigger>
              <TabsTrigger value="node">Node.js</TabsTrigger>
              <TabsTrigger value="python">Python</TabsTrigger>
              <TabsTrigger value="webhook">Webhook</TabsTrigger>
            </TabsList>
            {(Object.keys(SAMPLES) as Array<keyof typeof SAMPLES>).map((k) => (
              <TabsContent key={k} value={k}>
                <CodeBlock code={SAMPLES[k]} />
              </TabsContent>
            ))}
          </Tabs>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Endpoints</CardTitle><CardDescription>Base URL: <code className="font-mono text-xs">https://api.thinksync.app</code></CardDescription></CardHeader>
        <CardContent className="p-0">
          <ul className="divide-y">
            {ENDPOINTS.map((e) => (
              <li key={e.path + e.method} className="p-4 flex items-start gap-3">
                <Badge variant="outline" className={`font-mono text-[10px] shrink-0 ${
                  e.method === 'GET' ? 'border-emerald-500/30 text-emerald-500' :
                  e.method === 'POST' ? 'border-blue-500/30 text-blue-500' :
                  e.method === 'PATCH' ? 'border-amber-500/30 text-amber-500' : ''
                }`}>{e.method}</Badge>
                <code className="font-mono text-sm shrink-0 w-72">{e.path}</code>
                <p className="text-sm text-muted-foreground flex-1">{e.desc}</p>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Webhook events</CardTitle><CardDescription>All payloads are signed with <code className="font-mono text-xs">x-thinksync-signature: sha256=…</code></CardDescription></CardHeader>
        <CardContent className="p-0">
          <ul className="divide-y">
            {EVENTS.map((e) => (
              <li key={e.event} className="p-4 flex items-start gap-4">
                <code className="font-mono text-sm shrink-0 w-56">{e.event}</code>
                <code className="font-mono text-xs text-muted-foreground flex-1 break-all">{e.body}</code>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}

function CodeBlock({ code }: { code: string }) {
  return (
    <div className="relative mt-3">
      <pre className="bg-muted rounded-lg p-4 text-xs overflow-x-auto"><code>{code}</code></pre>
      <Button
        variant="outline" size="sm"
        className="absolute top-2 right-2"
        onClick={() => { navigator.clipboard.writeText(code); toast.success('Copied'); }}
      ><Copy className="h-3.5 w-3.5" /></Button>
    </div>
  );
}

function QuickLink({ icon: Icon, title, body, href }: { icon: any; title: string; body: string; href: string }) {
  return (
    <a href={href}>
      <Card className="h-full hover:border-thinksync-violet/40 hover:bg-muted/30 transition-all">
        <CardContent className="p-5 flex items-start gap-3">
          <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-thinksync-violet/10 to-thinksync-aqua/10 flex items-center justify-center shrink-0">
            <Icon className="h-4 w-4 text-thinksync-violet" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="font-medium">{title}</h3>
            <p className="text-xs text-muted-foreground mt-0.5">{body}</p>
          </div>
        </CardContent>
      </Card>
    </a>
  );
}

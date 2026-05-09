'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Plus, Trash2, Copy, Webhook as WebhookIcon, Check, X } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { formatRelative } from '@/lib/utils';

const EVENTS = [
  'meeting.created',
  'meeting.finalized',
  'meeting.recap_ready',
  'action_item.created',
  'action_item.completed',
  'agent_run.succeeded',
  'agent_run.failed',
  'comment.created',
];

interface Hook {
  id: string;
  url: string;
  events: string[];
  active: boolean;
  createdAt: string;
  secret?: string;
}

interface Delivery {
  id: string;
  event: string;
  statusCode: number | null;
  attempt: number;
  succeededAt: string | null;
  failedAt: string | null;
  createdAt: string;
}

export default function WebhooksSettingsPage() {
  const [hooks, setHooks] = useState<Hook[]>([]);
  const [draftUrl, setDraftUrl] = useState('');
  const [draftEvents, setDraftEvents] = useState<string[]>(['meeting.finalized']);
  const [open, setOpen] = useState(false);
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);
  const [drawerHookId, setDrawerHookId] = useState<string | null>(null);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);

  useEffect(() => { load(); }, []);
  async function load() {
    const { data } = await api.get('/api/settings/webhooks');
    setHooks(data.items ?? data);
  }

  async function create() {
    if (!draftUrl.trim() || draftEvents.length === 0) return;
    try {
      const { data } = await api.post('/api/settings/webhooks', { url: draftUrl, events: draftEvents });
      setRevealedSecret(data.secret);
      setHooks((h) => [data, ...h]);
      setDraftUrl('');
      setDraftEvents(['meeting.finalized']);
    } catch {
      toast.error('Could not create webhook');
    }
  }

  async function toggle(id: string, active: boolean) {
    await api.patch(`/api/settings/webhooks/${id}`, { active });
    setHooks((h) => h.map((x) => (x.id === id ? { ...x, active } : x)));
  }

  async function remove(id: string) {
    if (!confirm('Delete this webhook? Pending deliveries will be discarded.')) return;
    await api.delete(`/api/settings/webhooks/${id}`);
    setHooks((h) => h.filter((x) => x.id !== id));
  }

  async function openDeliveries(id: string) {
    setDrawerHookId(id);
    const { data } = await api.get(`/api/settings/webhooks/${id}/deliveries`);
    setDeliveries(data.items ?? data);
  }

  async function replay(deliveryId: string) {
    try {
      await api.post(`/api/settings/webhooks/deliveries/${deliveryId}/replay`);
      toast.success('Re-queued');
    } catch {
      toast.error('Replay failed');
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Webhooks</h1>
          <p className="text-muted-foreground mt-1">Get notified on your own infrastructure when meetings finalize, agents fire, or recaps are ready.</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="mr-2 h-4 w-4" />New webhook</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Create webhook</DialogTitle></DialogHeader>
            <div className="space-y-4">
              <div>
                <Label className="text-xs">Endpoint URL</Label>
                <Input value={draftUrl} onChange={(e) => setDraftUrl(e.target.value)} placeholder="https://example.com/hooks/thinksync" />
              </div>
              <div>
                <Label className="text-xs mb-2 block">Events</Label>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  {EVENTS.map((ev) => (
                    <label key={ev} className="flex items-center gap-2 cursor-pointer">
                      <Checkbox
                        checked={draftEvents.includes(ev)}
                        onCheckedChange={(v) => setDraftEvents((arr) => v ? [...arr, ev] : arr.filter((e) => e !== ev))}
                      />
                      <span className="font-mono text-xs">{ev}</span>
                    </label>
                  ))}
                </div>
              </div>
              <Button className="w-full" onClick={create}>Create</Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {revealedSecret && (
        <Card className="border-thinksync-violet/40 bg-thinksync-violet/5">
          <CardContent className="p-4">
            <p className="text-sm font-medium mb-2">Save this signing secret. We will not show it again.</p>
            <div className="flex items-center gap-2">
              <code className="flex-1 text-xs font-mono bg-background border rounded px-3 py-2 break-all">{revealedSecret}</code>
              <Button variant="outline" size="sm" onClick={() => { navigator.clipboard.writeText(revealedSecret); toast.success('Copied'); }}>
                <Copy className="h-3.5 w-3.5" />
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setRevealedSecret(null)}>Dismiss</Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle className="text-sm">Active webhooks</CardTitle></CardHeader>
        <CardContent className="p-0">
          {hooks.length === 0 ? (
            <p className="text-sm text-muted-foreground p-6 text-center">No webhooks yet.</p>
          ) : (
            <div className="divide-y">
              {hooks.map((h) => (
                <motion.div key={h.id} layout className="flex items-start gap-3 p-4">
                  <div className="h-9 w-9 rounded-lg bg-muted flex items-center justify-center shrink-0">
                    <WebhookIcon className="h-4 w-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <code className="text-sm font-mono truncate block">{h.url}</code>
                    <div className="flex flex-wrap items-center gap-1 mt-1">
                      {h.events.map((e) => (
                        <Badge key={e} variant="outline" className="text-[10px]">{e}</Badge>
                      ))}
                    </div>
                    <div className="text-xs text-muted-foreground mt-2">Created {formatRelative(h.createdAt)}</div>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="sm" onClick={() => openDeliveries(h.id)}>Deliveries</Button>
                    <Button variant="ghost" size="sm" onClick={() => toggle(h.id, !h.active)}>
                      {h.active ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <X className="h-3.5 w-3.5 text-muted-foreground" />}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => remove(h.id)}>
                      <Trash2 className="h-3.5 w-3.5 text-red-500" />
                    </Button>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!drawerHookId} onOpenChange={(v) => !v && setDrawerHookId(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>Recent deliveries</DialogTitle></DialogHeader>
          <ScrollArea className="h-96">
            {deliveries.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">No deliveries yet.</p>
            ) : (
              <div className="space-y-2">
                {deliveries.map((d) => {
                  const ok = !!d.succeededAt;
                  const failed = !!d.failedAt;
                  return (
                    <div key={d.id} className="flex items-center gap-3 p-3 border rounded-lg text-sm">
                      <span className={`h-2 w-2 rounded-full ${ok ? 'bg-emerald-500' : failed ? 'bg-red-500' : 'bg-amber-500'}`} />
                      <code className="font-mono text-xs flex-1 truncate">{d.event}</code>
                      <Badge variant="outline" className="text-[10px]">{d.statusCode ?? '—'}</Badge>
                      <span className="text-xs text-muted-foreground">attempt {d.attempt}</span>
                      <span className="text-xs text-muted-foreground">{formatRelative(d.createdAt)}</span>
                      {failed && <Button size="sm" variant="outline" onClick={() => replay(d.id)}>Replay</Button>}
                    </div>
                  );
                })}
              </div>
            )}
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </div>
  );
}

'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Plus, Trash2, Copy } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { formatRelative } from '@/lib/utils';

interface Key {
  id: string;
  name: string;
  prefix: string;
  lastUsedAt: string | null;
  createdAt: string;
  token?: string;
}

export default function ApiKeysSettingsPage() {
  const [keys, setKeys] = useState<Key[]>([]);
  const [name, setName] = useState('');
  const [reveal, setReveal] = useState<string | null>(null);

  useEffect(() => { load(); }, []);
  async function load() {
    const { data } = await api.get('/api/settings/api-keys');
    setKeys(data.items ?? data);
  }

  async function create() {
    if (!name.trim()) return;
    const { data } = await api.post('/api/settings/api-keys', { name });
    setReveal(data.token);
    setKeys((k) => [data, ...k]);
    setName('');
  }

  async function revoke(id: string) {
    if (!confirm('Revoke this key? Existing requests using it will fail immediately.')) return;
    await api.delete(`/api/settings/api-keys/${id}`);
    setKeys((k) => k.filter((x) => x.id !== id));
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">API keys</h1>
          <p className="text-muted-foreground mt-1">Bearer tokens for the public REST API. Treat them like passwords.</p>
        </div>
        <Dialog>
          <DialogTrigger asChild><Button><Plus className="mr-2 h-4 w-4" />New key</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Create API key</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div><Label className="text-xs">Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="prod-server-1" /></div>
              <Button className="w-full" onClick={create}>Generate</Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {reveal && (
        <Card className="border-thinksync-violet/40 bg-thinksync-violet/5">
          <CardContent className="p-4">
            <p className="text-sm font-medium mb-2">Copy this token now — it will never be shown again.</p>
            <div className="flex items-center gap-2">
              <code className="flex-1 text-xs font-mono bg-background border rounded px-3 py-2 break-all">{reveal}</code>
              <Button variant="outline" size="sm" onClick={() => { navigator.clipboard.writeText(reveal); toast.success('Copied'); }}>
                <Copy className="h-3.5 w-3.5" />
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setReveal(null)}>Dismiss</Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle className="text-sm">Active keys</CardTitle></CardHeader>
        <CardContent className="p-0">
          {keys.length === 0 ? (
            <p className="text-sm text-muted-foreground p-6 text-center">No keys yet.</p>
          ) : (
            <div className="divide-y">
              {keys.map((k) => (
                <motion.div key={k.id} layout className="flex items-center gap-3 p-4">
                  <div className="flex-1 min-w-0">
                    <div className="font-medium">{k.name}</div>
                    <code className="text-xs font-mono text-muted-foreground">{k.prefix}…</code>
                    <div className="text-xs text-muted-foreground mt-1">
                      Last used {k.lastUsedAt ? formatRelative(k.lastUsedAt) : 'never'} · created {formatRelative(k.createdAt)}
                    </div>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => revoke(k.id)}>
                    <Trash2 className="h-3.5 w-3.5 text-red-500" />
                  </Button>
                </motion.div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

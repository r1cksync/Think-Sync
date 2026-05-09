'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, ExternalLink, Plug } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { api } from '@/lib/api';

interface Integration {
  slug: string;
  name: string;
  category: string;
  description: string;
  iconUrl?: string;
  connected: boolean;
  connectedAt?: string;
}

const CATEGORY_LABEL: Record<string, string> = {
  comms: 'Communication',
  pm: 'Project management',
  crm: 'CRM',
  eng: 'Engineering',
  knowledge: 'Knowledge',
  support: 'Support',
  calendar: 'Calendar',
  storage: 'Storage',
};

export default function IntegrationsPage() {
  const [items, setItems] = useState<Integration[] | null>(null);
  const [filter, setFilter] = useState<string>('all');

  useEffect(() => {
    api.get('/api/integrations').then(({ data }) => setItems(data.items ?? data));
  }, []);

  async function connect(slug: string) {
    try {
      const { data } = await api.post(`/api/integrations/${slug}/oauth/start`);
      window.location.href = data.url;
    } catch {
      toast.error('Could not start OAuth flow');
    }
  }

  async function disconnect(slug: string) {
    if (!confirm(`Disconnect ${slug}? Agent runs that depend on it will fall back to dry-run mode.`)) return;
    try {
      await api.delete(`/api/integrations/${slug}`);
      setItems((arr) => arr!.map((i) => (i.slug === slug ? { ...i, connected: false } : i)));
      toast.success('Disconnected');
    } catch {
      toast.error('Could not disconnect');
    }
  }

  const categories = Array.from(new Set(items?.map((i) => i.category) ?? []));
  const filtered = items?.filter((i) => filter === 'all' || i.category === filter);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight">Integrations</h1>
        <p className="text-muted-foreground mt-1">Connect the tools your team already uses. Agents fan out automatically.</p>
      </div>

      {!items ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-32 w-full" />)}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {(['all', ...categories] as const).map((c) => (
              <button
                key={c}
                onClick={() => setFilter(c)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                  filter === c ? 'bg-thinksync-violet text-white border-thinksync-violet' : 'border-border hover:bg-muted'
                }`}
              >
                {c === 'all' ? 'All' : (CATEGORY_LABEL[c] ?? c)}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered!.map((i, idx) => (
              <motion.div key={i.slug} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: idx * 0.02 }}>
                <Card className="h-full">
                  <CardHeader className="flex flex-row items-start gap-3 pb-3">
                    <div className="h-10 w-10 rounded-lg bg-muted flex items-center justify-center shrink-0">
                      {i.iconUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={i.iconUrl} alt={i.name} className="h-6 w-6" />
                      ) : (
                        <Plug className="h-5 w-5" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <CardTitle className="text-base flex items-center gap-2">
                        {i.name}
                        {i.connected && <Check className="h-4 w-4 text-emerald-500" />}
                      </CardTitle>
                      <Badge variant="outline" className="text-[10px] mt-1">{CATEGORY_LABEL[i.category] ?? i.category}</Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <CardDescription className="mb-4 line-clamp-2 min-h-[2.5rem]">{i.description}</CardDescription>
                    <div className="flex items-center justify-between">
                      {i.connected ? (
                        <>
                          <span className="text-xs text-muted-foreground">Connected</span>
                          <Button variant="outline" size="sm" onClick={() => disconnect(i.slug)}>Disconnect</Button>
                        </>
                      ) : (
                        <Button size="sm" onClick={() => connect(i.slug)} className="ml-auto">
                          Connect <ExternalLink className="ml-1 h-3 w-3" />
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

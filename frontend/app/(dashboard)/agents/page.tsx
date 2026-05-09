'use client';

import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { useState } from 'react';
import { api } from '@/lib/api';
import { AGENT_REGISTRY } from '@thinksync/shared';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Search } from 'lucide-react';

const CATEGORIES = ['all', 'project_management', 'communication', 'crm', 'engineering', 'knowledge', 'people', 'sales', 'support', 'finance', 'compliance', 'analytics', 'productivity', 'meta'];

export default function AgentsPage() {
  const [cat, setCat] = useState('all');
  const [q, setQ] = useState('');
  const { data: enabled } = useQuery({
    queryKey: ['agent-configs'],
    queryFn: async () => (await api.get<{ items: { slug: string; enabled: boolean }[] }>('/api/agents')).data.items,
  });
  const enabledMap = new Map((enabled ?? []).map((c) => [c.slug, c.enabled]));

  const filtered = AGENT_REGISTRY.filter((a) => {
    if (cat !== 'all' && a.category !== cat) return false;
    if (q && !`${a.name} ${a.description}`.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="p-8 max-w-7xl">
      <header className="mb-8">
        <h1 className="font-display text-3xl font-bold">Agents</h1>
        <p className="text-muted-foreground mt-1">{AGENT_REGISTRY.length} specialized AI agents. Flip the switch on any of them.</p>
      </header>

      <div className="mb-6 space-y-3">
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search agents…" className="pl-10" />
        </div>
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              onClick={() => setCat(c)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors capitalize ${
                cat === c ? 'bg-primary text-primary-foreground border-primary' : 'bg-background hover:bg-muted'
              }`}
            >
              {c.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((a, i) => (
          <motion.div
            key={a.slug}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.02 }}
            className="rounded-2xl border p-5 hover:shadow-md transition-shadow"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <div className="text-xs font-mono uppercase text-muted-foreground mb-1">{a.category.replace('_', ' ')}</div>
                <h3 className="font-semibold">{a.name}</h3>
              </div>
              <ToggleAgent slug={a.slug} initial={enabledMap.get(a.slug) ?? a.defaultEnabled ?? false} />
            </div>
            <p className="mt-3 text-sm text-muted-foreground line-clamp-3">{a.description}</p>
            {a.requiredIntegrations.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1">
                {a.requiredIntegrations.map((r) => <Badge key={r} variant="outline">{r}</Badge>)}
              </div>
            )}
          </motion.div>
        ))}
      </div>
    </div>
  );
}

function ToggleAgent({ slug, initial }: { slug: string; initial: boolean }) {
  const [on, setOn] = useState(initial);
  async function toggle() {
    const next = !on;
    setOn(next);
    try { await api.put(`/api/agents/${slug}`, { enabled: next }); } catch { setOn(!next); }
  }
  return (
    <button
      onClick={toggle}
      className={`relative h-6 w-11 rounded-full transition-colors ${on ? 'bg-primary' : 'bg-muted'}`}
    >
      <motion.span
        animate={{ x: on ? 22 : 2 }}
        transition={{ type: 'spring', stiffness: 500, damping: 30 }}
        className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow"
      />
    </button>
  );
}

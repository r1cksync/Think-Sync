'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Shield, Filter, Download, Search, ChevronRight, User, Settings as Cog, Key, Webhook, FileLock2 } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';
import { formatRelative } from '@/lib/utils';

interface AuditEvent {
  id: string;
  actorId: string | null;
  actorName?: string | null;
  action: string;
  target: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

const ACTION_ICON: Record<string, any> = {
  'auth.login': User,
  'auth.logout': User,
  'settings.update': Cog,
  'apikey.create': Key,
  'apikey.revoke': Key,
  'webhook.create': Webhook,
  'webhook.delete': Webhook,
  'security.update': FileLock2,
};

const ACTION_TONE: Record<string, string> = {
  create: 'bg-emerald-500/15 text-emerald-500',
  update: 'bg-blue-500/15 text-blue-500',
  delete: 'bg-red-500/15 text-red-500',
  revoke: 'bg-red-500/15 text-red-500',
  login: 'bg-muted',
  logout: 'bg-muted',
};

function toneFor(action: string) {
  for (const k of Object.keys(ACTION_TONE)) if (action.endsWith(k)) return ACTION_TONE[k];
  return 'bg-muted';
}

export default function AuditLogPage() {
  const [events, setEvents] = useState<AuditEvent[] | null>(null);
  const [query, setQuery] = useState('');
  const [actorFilter, setActorFilter] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.get('/api/settings/audit', { params: { limit: 200 } })
      .then(({ data }) => { if (active) setEvents(data.items); })
      .catch(() => { if (active) setEvents([]); });
    return () => { active = false; };
  }, []);

  function exportCsv() {
    if (!events?.length) return;
    const header = ['timestamp', 'actor', 'action', 'target', 'metadata'];
    const rows = events.map((e) => [
      e.createdAt,
      e.actorName ?? e.actorId ?? 'system',
      e.action,
      e.target,
      JSON.stringify(e.metadata).replace(/"/g, '""'),
    ]);
    const csv = [header, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `audit-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const filtered = (events ?? []).filter((e) => {
    if (actorFilter && (e.actorId ?? 'system') !== actorFilter) return false;
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return e.action.toLowerCase().includes(q) || e.target.toLowerCase().includes(q) || JSON.stringify(e.metadata).toLowerCase().includes(q);
  });

  const actors = Array.from(new Set((events ?? []).map((e) => e.actorId ?? 'system')));

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight flex items-center gap-2">
            <Shield className="h-7 w-7 text-thinksync-violet" />Audit log
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Every privileged action in your workspace, immutable for {events?.length ? '90 days' : '—'}.
          </p>
        </div>
        <Button variant="outline" onClick={exportCsv} disabled={!events?.length}>
          <Download className="mr-2 h-4 w-4" />Export CSV
        </Button>
      </div>

      <Card>
        <CardContent className="p-3 flex items-center gap-2 flex-wrap">
          <Search className="h-4 w-4 text-muted-foreground ml-1" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by action, target, or metadata…"
            className="border-0 shadow-none focus-visible:ring-0 flex-1 min-w-[200px]"
          />
          {actors.length > 1 && (
            <div className="flex items-center gap-1 text-xs">
              <Filter className="h-3.5 w-3.5 text-muted-foreground" />
              <select
                value={actorFilter ?? ''}
                onChange={(e) => setActorFilter(e.target.value || null)}
                className="bg-transparent border rounded-md px-2 py-1 text-xs"
              >
                <option value="">All actors</option>
                {actors.map((a) => <option key={a} value={a}>{a.slice(0, 8)}</option>)}
              </select>
            </div>
          )}
        </CardContent>
      </Card>

      {events === null ? (
        <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-14" />)}</div>
      ) : filtered.length === 0 ? (
        <Card><CardContent className="p-12 text-center text-sm text-muted-foreground">
          {events.length === 0 ? 'No audit events yet.' : 'No events match your filter.'}
        </CardContent></Card>
      ) : (
        <Card><CardContent className="p-0 divide-y">
          {filtered.map((e, idx) => {
            const Icon = ACTION_ICON[e.action] ?? ChevronRight;
            return (
              <motion.div
                key={e.id}
                initial={{ opacity: 0, x: -4 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: Math.min(idx * 0.015, 0.4) }}
                className="flex items-start gap-3 px-4 py-3 hover:bg-muted/40"
              >
                <div className="h-8 w-8 rounded-md bg-muted flex items-center justify-center mt-0.5 shrink-0">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge className={toneFor(e.action)}>{e.action}</Badge>
                    <span className="text-sm font-mono truncate">{e.target}</span>
                  </div>
                  {Object.keys(e.metadata ?? {}).length > 0 && (
                    <p className="text-xs text-muted-foreground font-mono mt-1 truncate">
                      {JSON.stringify(e.metadata)}
                    </p>
                  )}
                </div>
                <div className="text-xs text-muted-foreground text-right shrink-0">
                  <p>{formatRelative(e.createdAt)}</p>
                  <p className="font-mono mt-0.5">{e.actorName ?? (e.actorId ? e.actorId.slice(0, 8) : 'system')}</p>
                </div>
              </motion.div>
            );
          })}
        </CardContent></Card>
      )}
    </div>
  );
}

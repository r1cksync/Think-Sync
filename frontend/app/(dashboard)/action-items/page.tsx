'use client';

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Link from 'next/link';
import { CheckCircle2, Circle, Clock, Filter, ArrowUpRight } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { api } from '@/lib/api';

interface ActionItem {
  id: string;
  title: string;
  description: string | null;
  ownerEmail: string | null;
  dueAt: string | null;
  completedAt: string | null;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  meetingId: string;
  meetingTitle: string;
  externalUrl: string | null;
}

const PRIO_COLOR: Record<string, string> = {
  URGENT: 'bg-red-500/15 text-red-500 border-red-500/30',
  HIGH: 'bg-orange-500/15 text-orange-500 border-orange-500/30',
  MEDIUM: 'bg-amber-500/15 text-amber-500 border-amber-500/30',
  LOW: 'bg-muted text-muted-foreground',
};

export default function ActionItemsPage() {
  const [items, setItems] = useState<ActionItem[] | null>(null);
  const [filter, setFilter] = useState<'all' | 'open' | 'mine' | 'overdue'>('open');
  const [q, setQ] = useState('');

  useEffect(() => { load(); }, [filter]);
  async function load() {
    const { data } = await api.get('/api/action-items', { params: { filter } });
    setItems(data.items ?? data);
  }

  async function toggle(item: ActionItem) {
    const completed = !item.completedAt;
    setItems((arr) => arr!.map((x) => (x.id === item.id ? { ...x, completedAt: completed ? new Date().toISOString() : null } : x)));
    try {
      await api.patch(`/api/action-items/${item.id}`, { completed });
    } catch {
      toast.error('Could not update');
      load();
    }
  }

  const visible = items?.filter((i) => !q || `${i.title} ${i.meetingTitle} ${i.ownerEmail ?? ''}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Action items</h1>
          <p className="text-muted-foreground mt-1">Every commitment your team made, across every meeting.</p>
        </div>
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" className="max-w-xs" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Filter className="h-4 w-4 text-muted-foreground" />
        {(['all', 'open', 'mine', 'overdue'] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium border capitalize transition-colors ${
              filter === f ? 'bg-thinksync-violet text-white border-thinksync-violet' : 'border-border hover:bg-muted'
            }`}
          >{f}</button>
        ))}
      </div>

      {!items ? (
        <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-16" />)}</div>
      ) : visible!.length === 0 ? (
        <Card><CardContent className="p-12 text-center text-muted-foreground">Nothing here. Beautiful.</CardContent></Card>
      ) : (
        <Card><CardContent className="p-0">
          <ul className="divide-y">
            <AnimatePresence initial={false}>
              {visible!.map((it) => {
                const overdue = it.dueAt && !it.completedAt && new Date(it.dueAt) < new Date();
                return (
                  <motion.li
                    key={it.id}
                    layout
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0, height: 0 }}
                    className="flex items-start gap-3 p-4 hover:bg-muted/30"
                  >
                    <button onClick={() => toggle(it)} className="mt-0.5 shrink-0" aria-label="Toggle complete">
                      {it.completedAt
                        ? <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                        : <Circle className="h-5 w-5 text-muted-foreground hover:text-foreground" />}
                    </button>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className={`font-medium ${it.completedAt ? 'line-through text-muted-foreground' : ''}`}>{it.title}</p>
                        <Badge variant="outline" className={`text-[10px] ${PRIO_COLOR[it.priority]}`}>{it.priority}</Badge>
                        {overdue && <Badge variant="outline" className="text-[10px] bg-red-500/10 text-red-500 border-red-500/30">Overdue</Badge>}
                      </div>
                      <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1">
                        {it.ownerEmail && <span>{it.ownerEmail}</span>}
                        {it.dueAt && <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{new Date(it.dueAt).toLocaleDateString()}</span>}
                        <Link href={`/meetings/${it.meetingId}#action-${it.id}`} className="hover:text-foreground inline-flex items-center gap-1">
                          {it.meetingTitle}<ArrowUpRight className="h-3 w-3" />
                        </Link>
                        {it.externalUrl && (
                          <a href={it.externalUrl} target="_blank" rel="noreferrer" className="hover:text-foreground inline-flex items-center gap-1">
                            Tracker<ArrowUpRight className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        </CardContent></Card>
      )}
    </div>
  );
}

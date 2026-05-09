'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { CheckCircle2, XCircle, Loader2, Clock, ChevronRight } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';
import { formatRelative } from '@/lib/utils';

interface AgentRun {
  id: string;
  agentSlug: string;
  status: 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED';
  meetingId: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  output: any;
  error: string | null;
}

const STATUS_ICON = {
  PENDING: Clock,
  RUNNING: Loader2,
  SUCCEEDED: CheckCircle2,
  FAILED: XCircle,
  CANCELLED: XCircle,
};

const STATUS_CLASS = {
  PENDING: 'text-muted-foreground',
  RUNNING: 'text-blue-500 animate-spin',
  SUCCEEDED: 'text-emerald-500',
  FAILED: 'text-red-500',
  CANCELLED: 'text-muted-foreground',
};

export default function AgentRunsPage() {
  const [runs, setRuns] = useState<AgentRun[] | null>(null);
  const [filter, setFilter] = useState<'all' | 'failed' | 'running'>('all');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const { data } = await api.get('/api/agents/runs');
        if (!cancelled) setRuns(data.items ?? data);
      } catch {
        if (!cancelled) setRuns([]);
      }
    }
    load();
    const t = setInterval(load, 5_000);
    return () => { cancelled = true; clearInterval(t); };
  }, []);

  const filtered = runs?.filter((r) => {
    if (filter === 'failed') return r.status === 'FAILED';
    if (filter === 'running') return r.status === 'PENDING' || r.status === 'RUNNING';
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Agent runs</h1>
          <p className="text-muted-foreground mt-1">Live status of every agent execution across your workspace.</p>
        </div>
        <div className="flex gap-2">
          {(['all', 'running', 'failed'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                filter === f
                  ? 'bg-thinksync-violet text-white border-thinksync-violet'
                  : 'border-border hover:bg-muted'
              }`}
            >
              {f === 'all' ? 'All' : f === 'running' ? 'Active' : 'Failures'}
            </button>
          ))}
        </div>
      </div>

      {!runs ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-20 w-full" />)}
        </div>
      ) : filtered!.length === 0 ? (
        <Card className="p-12 text-center text-muted-foreground">
          No runs match this filter yet. Trigger an agent on any meeting to see it here.
        </Card>
      ) : (
        <ScrollArea className="h-[calc(100vh-220px)] pr-3">
          <div className="space-y-2">
            {filtered!.map((run, i) => {
              const Icon = STATUS_ICON[run.status];
              return (
                <motion.div
                  key={run.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.02 }}
                >
                  <Link href={run.meetingId ? `/meetings/${run.meetingId}` : '#'}>
                    <Card className="p-4 hover:border-thinksync-violet/40 hover:bg-muted/30 transition-all group">
                      <div className="flex items-center gap-4">
                        <Icon className={`h-5 w-5 shrink-0 ${STATUS_CLASS[run.status]}`} />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="font-medium font-mono text-sm">{run.agentSlug}</span>
                            <Badge variant="outline" className="text-[10px]">{run.status}</Badge>
                          </div>
                          {run.error ? (
                            <p className="text-xs text-red-500/80 line-clamp-1">{run.error}</p>
                          ) : run.output ? (
                            <p className="text-xs text-muted-foreground line-clamp-1">
                              {summarizeOutput(run.output)}
                            </p>
                          ) : (
                            <p className="text-xs text-muted-foreground italic">queued…</p>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground shrink-0">
                          {formatRelative(run.finishedAt ?? run.startedAt ?? new Date().toISOString())}
                        </div>
                        <ChevronRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                    </Card>
                  </Link>
                </motion.div>
              );
            })}
          </div>
        </ScrollArea>
      )}
    </div>
  );
}

function summarizeOutput(output: any): string {
  if (!output) return '';
  if (typeof output === 'string') return output.slice(0, 160);
  if (output.summary) return String(output.summary).slice(0, 160);
  if (output.title) return String(output.title).slice(0, 160);
  if (Array.isArray(output)) return `${output.length} items`;
  return JSON.stringify(output).slice(0, 160);
}

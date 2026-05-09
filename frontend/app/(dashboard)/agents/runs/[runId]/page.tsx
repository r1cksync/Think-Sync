'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowLeft, RotateCw, X, CheckCircle2, XCircle, Clock, Cpu, DollarSign, Hash, Sparkles } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { formatRelative } from '@/lib/utils';

interface Run {
  id: string;
  agentSlug: string;
  status: 'QUEUED' | 'RUNNING' | 'AWAITING_HUMAN' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED';
  trigger: string;
  input: unknown;
  output: unknown;
  errorMessage: string | null;
  costUsd: number;
  tokensIn: number;
  tokensOut: number;
  startedAt: string;
  finishedAt: string | null;
  meeting: { id: string; title: string; scheduledStart: string } | null;
}

const STATUS_COLOR: Record<Run['status'], string> = {
  QUEUED: 'bg-muted text-muted-foreground',
  RUNNING: 'bg-blue-500/15 text-blue-500 border-blue-500/30',
  AWAITING_HUMAN: 'bg-amber-500/15 text-amber-500 border-amber-500/30',
  SUCCEEDED: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30',
  FAILED: 'bg-red-500/15 text-red-500 border-red-500/30',
  CANCELLED: 'bg-muted text-muted-foreground',
};

export default function AgentRunDetailPage() {
  const { runId } = useParams<{ runId: string }>();
  const [run, setRun] = useState<Run | null>(null);

  useEffect(() => {
    let active = true;
    async function tick() {
      try {
        const { data } = await api.get(`/api/agents/runs/${runId}`);
        if (active) setRun(data);
      } catch { /* ignore */ }
    }
    tick();
    const interval = setInterval(() => {
      if (run && (run.status === 'SUCCEEDED' || run.status === 'FAILED' || run.status === 'CANCELLED')) return;
      tick();
    }, 4_000);
    return () => { active = false; clearInterval(interval); };
  }, [runId, run?.status]);

  async function cancel() {
    try {
      await api.post(`/api/agents/runs/${runId}/cancel`);
      toast.success('Cancellation requested');
    } catch {
      toast.error('Could not cancel');
    }
  }

  async function retry() {
    try {
      const { data } = await api.post(`/api/agents/runs/${runId}/retry`);
      toast.success('Retry queued');
      window.location.href = `/agents/runs/${data.id}`;
    } catch {
      toast.error('Retry failed');
    }
  }

  if (!run) return <div className="space-y-3"><Skeleton className="h-12" /><Skeleton className="h-64" /></div>;

  const durationMs = (run.finishedAt ? new Date(run.finishedAt).getTime() : Date.now()) - new Date(run.startedAt).getTime();
  const cancellable = ['QUEUED', 'RUNNING', 'AWAITING_HUMAN'].includes(run.status);

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <Link href="/agents/runs" className="text-xs text-muted-foreground inline-flex items-center gap-1 mb-3 hover:text-foreground">
          <ArrowLeft className="h-3 w-3" />Back to runs
        </Link>
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="font-display text-3xl font-semibold tracking-tight flex items-center gap-3">
              <Sparkles className="h-7 w-7 text-thinksync-violet" />
              {run.agentSlug}
            </h1>
            <div className="flex items-center gap-3 mt-2 text-sm text-muted-foreground flex-wrap">
              <Badge variant="outline" className={STATUS_COLOR[run.status]}>{run.status}</Badge>
              <span className="font-mono text-xs">{run.id}</span>
              <span>·</span>
              <span>triggered: {run.trigger}</span>
              {run.meeting && (
                <>
                  <span>·</span>
                  <Link href={`/meetings/${run.meeting.id}`} className="hover:text-foreground">{run.meeting.title}</Link>
                </>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {cancellable && <Button variant="outline" onClick={cancel}><X className="mr-2 h-4 w-4" />Cancel</Button>}
            {(run.status === 'FAILED' || run.status === 'CANCELLED') && <Button onClick={retry}><RotateCw className="mr-2 h-4 w-4" />Retry</Button>}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat icon={Clock} label="Duration" value={formatDuration(durationMs)} />
        <Stat icon={Cpu} label="Tokens in/out" value={`${run.tokensIn.toLocaleString()} / ${run.tokensOut.toLocaleString()}`} />
        <Stat icon={DollarSign} label="Cost" value={`$${run.costUsd.toFixed(4)}`} />
        <Stat icon={Hash} label="Started" value={formatRelative(run.startedAt)} />
      </div>

      {run.errorMessage && (
        <Card className="border-red-500/30 bg-red-500/5">
          <CardContent className="p-4 flex items-start gap-3">
            <XCircle className="h-5 w-5 text-red-500 mt-0.5" />
            <div>
              <p className="font-medium">Error</p>
              <p className="text-sm text-muted-foreground mt-1 font-mono whitespace-pre-wrap">{run.errorMessage}</p>
            </div>
          </CardContent>
        </Card>
      )}

      <Tabs defaultValue="output">
        <TabsList>
          <TabsTrigger value="output"><CheckCircle2 className="mr-1 h-3.5 w-3.5" />Output</TabsTrigger>
          <TabsTrigger value="input">Input</TabsTrigger>
        </TabsList>
        <TabsContent value="output" className="mt-4">
          <Card><CardContent className="p-0">
            {run.output ? (
              <pre className="text-xs font-mono p-4 overflow-x-auto whitespace-pre-wrap break-all max-h-[60vh]">{JSON.stringify(run.output, null, 2)}</pre>
            ) : (
              <p className="text-sm text-muted-foreground p-8 text-center">
                {run.status === 'RUNNING' ? 'Working…' : run.status === 'QUEUED' ? 'Waiting to start' : 'No output recorded'}
              </p>
            )}
          </CardContent></Card>
        </TabsContent>
        <TabsContent value="input" className="mt-4">
          <Card><CardContent className="p-0">
            <pre className="text-xs font-mono p-4 overflow-x-auto whitespace-pre-wrap break-all max-h-[60vh]">{JSON.stringify(run.input, null, 2)}</pre>
          </CardContent></Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Stat({ icon: Icon, label, value }: { icon: any; label: string; value: string }) {
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
      <Card><CardContent className="p-4">
        <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
          <Icon className="h-3.5 w-3.5" />{label}
        </div>
        <p className="font-mono text-sm">{value}</p>
      </CardContent></Card>
    </motion.div>
  );
}

function formatDuration(ms: number): string {
  if (ms < 1_000) return `${ms}ms`;
  if (ms < 60_000) return `${(ms / 1_000).toFixed(1)}s`;
  if (ms < 3_600_000) return `${Math.floor(ms / 60_000)}m ${Math.floor((ms % 60_000) / 1_000)}s`;
  return `${Math.floor(ms / 3_600_000)}h ${Math.floor((ms % 3_600_000) / 60_000)}m`;
}

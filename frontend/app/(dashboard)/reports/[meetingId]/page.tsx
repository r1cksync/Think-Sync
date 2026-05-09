'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Check, X } from 'lucide-react';
import { api } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn, formatDuration } from '@/lib/utils';

const TABS = ['Notes', 'Transcript', 'Deep Dive', 'Coaching', 'Highlights', 'Chapters'] as const;
type Tab = (typeof TABS)[number];

export default function ReportPage() {
  const { meetingId } = useParams<{ meetingId: string }>();
  const [tab, setTab] = useState<Tab>('Notes');
  const { data, isLoading } = useQuery({
    queryKey: ['report', meetingId],
    queryFn: async () => (await api.get(`/api/reports/${meetingId}`)).data,
  });

  if (isLoading || !data) return <div className="p-12 text-muted-foreground">Loading report…</div>;
  const r = data;

  return (
    <div className="max-w-6xl mx-auto p-8">
      <header className="mb-8">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="font-display text-3xl font-bold">{r.title}</h1>
            <div className="mt-2 text-sm text-muted-foreground flex flex-wrap gap-3">
              <span>{new Date(r.actualStart ?? r.scheduledStart).toLocaleString()}</span>
              <span>·</span>
              <span>{r.platform.replace('_', ' ')}</span>
              <span>·</span>
              <span>{formatDuration(r.durationSec ?? 0)}</span>
              <span>·</span>
              <span>{r.participants.map((p: any) => p.displayName).join(', ')}</span>
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm">Download</Button>
            <Button size="sm">Share</Button>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-3 gap-3 mb-6">
        <ScoreCard label="Read Score" v={r.analytics?.readScore ?? 0} />
        <ScoreCard label="Engagement" v={r.analytics?.engagement ?? 0} />
        <ScoreCard label="Sentiment" v={r.analytics?.sentiment ?? 0} />
      </div>

      <div className="border-b mb-6">
        <div className="flex gap-6 overflow-x-auto">
          {TABS.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cn(
                'pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap',
                tab === t ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {tab === 'Notes' && <NotesTab data={r} />}
      {tab === 'Transcript' && <TranscriptTab data={r} />}
      {tab === 'Deep Dive' && <DeepDiveTab data={r} />}
      {tab === 'Coaching' && <CoachingTab data={r} />}
      {tab === 'Highlights' && <HighlightsTab data={r} />}
      {tab === 'Chapters' && <ChaptersTab data={r} />}
    </div>
  );
}

function ScoreCard({ label, v }: { label: string; v: number }) {
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl glass p-5">
      <div className="text-sm text-muted-foreground">{label}</div>
      <div className="mt-2 flex items-baseline gap-2">
        <span className="text-3xl font-display font-bold tabular-nums">{v}</span>
        <Badge variant={v >= 70 ? 'success' : v >= 40 ? 'warning' : 'destructive'}>
          {v >= 70 ? 'GOOD' : v >= 40 ? 'OK' : 'LOW'}
        </Badge>
      </div>
    </motion.div>
  );
}

function NotesTab({ data }: { data: any }) {
  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-lg font-display font-bold mb-3">Summary</h2>
        <div className="rounded-2xl border p-6 leading-relaxed text-sm whitespace-pre-line">
          {data.analytics?.summary ?? 'Summary is being generated…'}
        </div>
      </section>
      <section>
        <h2 className="text-lg font-display font-bold mb-3">Action items</h2>
        <ul className="space-y-2">
          {(data.actionItems ?? []).map((a: any) => (
            <li key={a.id} className="flex gap-3 p-3 rounded-xl border">
              <span className="text-xs font-mono text-muted-foreground w-12 shrink-0">
                {Math.floor(a.startMs / 60000)}:{String(Math.floor((a.startMs % 60000) / 1000)).padStart(2, '0')}
              </span>
              <span className="text-sm">{a.text}</span>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2 className="text-lg font-display font-bold mb-3">Key questions</h2>
        <ul className="space-y-3">
          {(data.keyQuestions ?? []).map((q: any) => (
            <li key={q.id} className="rounded-xl border p-4">
              <div className="font-medium text-sm">{q.text}</div>
              {q.proposedAnswer && (
                <div className="mt-2 rounded-lg bg-muted/40 p-3 text-sm text-muted-foreground">
                  <span className="font-medium text-foreground">Proposed: </span>
                  {q.proposedAnswer}
                  <div className="mt-2 flex gap-2">
                    <Button size="sm" variant="ghost"><Check className="h-3 w-3" /> Accept</Button>
                    <Button size="sm" variant="ghost"><X className="h-3 w-3" /> Reject</Button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function TranscriptTab({ data }: { data: any }) {
  return (
    <div className="space-y-3">
      {(data.transcript ?? []).map((c: any) => (
        <div key={c.id} className="flex gap-3">
          <div className="font-mono text-xs text-muted-foreground w-12 shrink-0 pt-0.5">
            {Math.floor(c.startMs / 60000)}:{String(Math.floor((c.startMs % 60000) / 1000)).padStart(2, '0')}
          </div>
          <div>
            <div className="font-medium text-sm">{c.speaker}</div>
            <div className="text-sm text-muted-foreground">{c.text}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

function DeepDiveTab({ data }: { data: any }) {
  const standings = data.standings ?? [];
  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-lg font-display font-bold mb-3">Participation</h2>
        <div className="space-y-2">
          {(data.participants ?? []).map((p: any) => {
            const pct = data.durationSec ? Math.round((p.talkSeconds / data.durationSec) * 100) : 0;
            return (
              <div key={p.id} className="flex items-center gap-3">
                <div className="w-32 text-sm">{p.displayName}</div>
                <div className="flex-1 h-3 rounded-full bg-muted overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-thinksync-violet to-thinksync-azure" style={{ width: `${pct}%` }} />
                </div>
                <div className="w-12 text-right text-sm tabular-nums">{pct}%</div>
              </div>
            );
          })}
        </div>
      </section>
      <section>
        <h2 className="text-lg font-display font-bold mb-3">Standings</h2>
        <div className="space-y-3">
          {standings.map((s: any) => (
            <StandingBar key={s.metric} metric={s.metric} value={s.value} />
          ))}
        </div>
      </section>
    </div>
  );
}

function StandingBar({ metric, value }: { metric: string; value: number }) {
  return (
    <div className="grid grid-cols-[140px_1fr_50px] gap-3 items-center">
      <div className="text-sm font-medium capitalize">{metric.replace('_', ' ')}</div>
      <div className="h-2 rounded-full bg-muted relative overflow-hidden">
        <div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-thinksync-violet to-thinksync-aqua" style={{ width: `${value}%` }} />
      </div>
      <div className="text-right text-sm tabular-nums">{value}</div>
    </div>
  );
}

function CoachingTab({ data }: { data: any }) {
  return (
    <div className="space-y-4">
      {(data.coaching ?? []).map((c: any) => (
        <div key={c.id} className="rounded-xl border p-4">
          <h3 className="font-semibold text-sm">{c.title}</h3>
          <p className="text-sm text-muted-foreground mt-1">{c.body}</p>
        </div>
      ))}
      {(data.coaching ?? []).length === 0 && <div className="text-muted-foreground text-sm">Coaching insights are generated 1–2 minutes after the meeting ends.</div>}
    </div>
  );
}

function HighlightsTab({ data }: { data: any }) {
  return (
    <div className="space-y-3">
      {(data.highlights ?? []).map((h: any) => (
        <div key={h.id} className="rounded-xl border p-4 flex items-start gap-3">
          <Badge variant="secondary" className="mt-0.5">{h.kind.toLowerCase().replace('_', ' ')}</Badge>
          <div className="flex-1">
            <div className="font-mono text-xs text-muted-foreground mb-1">
              {Math.floor(h.startMs / 60000)}:{String(Math.floor((h.startMs % 60000) / 1000)).padStart(2, '0')}
            </div>
            <div className="text-sm">{h.text}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

function ChaptersTab({ data }: { data: any }) {
  return (
    <div className="space-y-3">
      {(data.chapters ?? []).map((ch: any) => (
        <div key={ch.id} className="rounded-xl border p-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-semibold">{ch.title}</h3>
            <span className="font-mono text-xs text-muted-foreground">
              {Math.floor(ch.startMs / 60000)}:{String(Math.floor((ch.startMs % 60000) / 1000)).padStart(2, '0')}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">{ch.description}</p>
          {ch.bullets?.length > 0 && (
            <ul className="mt-3 space-y-1 text-sm text-muted-foreground list-disc pl-5">
              {ch.bullets.map((b: string, i: number) => <li key={i}>{b}</li>)}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}

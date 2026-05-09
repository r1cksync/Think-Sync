'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { FileText, Download, Calendar, Sparkles, ArrowRight } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { api } from '@/lib/api';
import { formatRelative } from '@/lib/utils';

interface Report {
  id: string;
  title: string;
  meetingId: string;
  meetingTitle: string;
  scheduledStart: string;
  durationSec: number | null;
  summary: string;
  readScore: number | null;
  sentiment: number | null;
  participants: number;
  actionItemCount: number;
}

export default function ReportsPage() {
  const [q, setQ] = useState('');
  const { data, isLoading } = useQuery({
    queryKey: ['reports', q],
    queryFn: async () => (await api.get<{ items: Report[] }>('/api/reports', { params: { q } })).data,
  });

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Reports</h1>
          <p className="text-muted-foreground mt-1">AI-generated recaps for every meeting in your workspace.</p>
        </div>
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search recaps…" className="max-w-xs" />
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-32" />)}
        </div>
      ) : !data?.items.length ? (
        <Card><CardContent className="p-12 text-center text-muted-foreground">
          No reports yet — your next finalized meeting will appear here.
        </CardContent></Card>
      ) : (
        <div className="space-y-3">
          {data.items.map((r, i) => (
            <motion.div key={r.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
              <Link href={`/meetings/${r.meetingId}`}>
                <Card className="hover:border-thinksync-violet/40 hover:bg-muted/30 transition-all group">
                  <CardContent className="p-5">
                    <div className="flex items-start gap-4">
                      <div className="h-10 w-10 rounded-lg bg-gradient-to-br from-thinksync-violet/10 to-thinksync-aqua/10 flex items-center justify-center shrink-0">
                        <FileText className="h-5 w-5 text-thinksync-violet" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <h2 className="font-medium truncate">{r.meetingTitle}</h2>
                          {r.readScore !== null && r.readScore >= 80 && (
                            <Badge variant="outline" className="text-[10px]"><Sparkles className="mr-1 h-2.5 w-2.5" />High signal</Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-3 text-xs text-muted-foreground mb-2">
                          <span className="flex items-center gap-1"><Calendar className="h-3 w-3" />{formatRelative(r.scheduledStart)}</span>
                          <span>{r.participants} participants</span>
                          <span>{r.actionItemCount} action items</span>
                          {r.durationSec && <span>{Math.round(r.durationSec / 60)} min</span>}
                        </div>
                        <p className="text-sm text-muted-foreground line-clamp-2">{r.summary}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <a
                          href={`/api/meetings/${r.meetingId}/export.md`}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Button variant="ghost" size="icon"><Download className="h-4 w-4" /></Button>
                        </a>
                        <ArrowRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}

'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Calendar, Plus, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { api } from '@/lib/api';
import { formatDuration, formatRelative } from '@/lib/utils';
import { useState } from 'react';

interface MeetingRow {
  id: string;
  title: string;
  platform: string;
  status: string;
  scheduledStart: string;
  durationSec: number | null;
  participants: { displayName: string }[];
  analytics: { readScore: number; engagement: number; sentiment: number } | null;
}

export default function MeetingsPage() {
  const [q, setQ] = useState('');
  const { data, isLoading } = useQuery({
    queryKey: ['meetings', q],
    queryFn: async () => (await api.get<{ items: MeetingRow[] }>('/api/meetings', { params: { q } })).data,
  });
  return (
    <div className="p-8 max-w-7xl">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="font-display text-3xl font-bold">Meetings</h1>
          <p className="text-muted-foreground mt-1">Every meeting your bot has joined.</p>
        </div>
        <Button asChild>
          <Link href="/meetings/new">
            <Plus className="h-4 w-4" /> Schedule bot
          </Link>
        </Button>
      </div>
      <div className="relative mb-6 max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search meetings…" className="pl-10" />
      </div>
      {isLoading ? (
        <div className="space-y-3">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-20 rounded-2xl bg-muted/50 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {(data?.items ?? []).map((m, i) => (
            <motion.div
              key={m.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.03 }}
            >
              <Link
                href={m.status === 'IN_PROGRESS' ? `/meetings/${m.id}/live` : `/reports/${m.id}`}
                className="flex items-center gap-4 p-4 rounded-2xl border hover:bg-muted/40 transition-colors group"
              >
                <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-thinksync-violet/20 to-thinksync-aqua/20 flex items-center justify-center">
                  <Calendar className="h-5 w-5 text-thinksync-violet" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold truncate">{m.title}</h3>
                    <Badge variant={m.status === 'IN_PROGRESS' ? 'success' : 'secondary'}>
                      {m.status.toLowerCase().replace('_', ' ')}
                    </Badge>
                  </div>
                  <div className="text-sm text-muted-foreground mt-1">
                    {m.platform.replace('_', ' ')} · {formatRelative(m.scheduledStart)}
                    {m.durationSec ? ` · ${formatDuration(m.durationSec)}` : ''}
                  </div>
                </div>
                {m.analytics && (
                  <div className="hidden md:flex items-center gap-4 text-sm">
                    <Stat label="Read" value={m.analytics.readScore} />
                    <Stat label="Eng" value={m.analytics.engagement} />
                    <Stat label="Sent" value={m.analytics.sentiment} />
                  </div>
                )}
              </Link>
            </motion.div>
          ))}
          {(data?.items ?? []).length === 0 && (
            <div className="text-center py-20 text-muted-foreground">
              No meetings yet. Connect your calendar in Integrations to get started.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="text-right">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="font-semibold tabular-nums">{value}</div>
    </div>
  );
}

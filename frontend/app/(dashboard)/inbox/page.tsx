'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { Bell, Check, CheckCheck, Inbox } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';
import { formatRelative } from '@/lib/utils';

interface Notification {
  id: string;
  kind: string;
  title: string;
  body: string;
  url: string | null;
  readAt: string | null;
  createdAt: string;
}

const KIND_BADGE: Record<string, string> = {
  meeting_finalized: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30',
  agent_run_failed: 'bg-red-500/15 text-red-500 border-red-500/30',
  comment_mention: 'bg-thinksync-violet/15 text-thinksync-violet border-thinksync-violet/30',
  action_item_due: 'bg-amber-500/15 text-amber-500 border-amber-500/30',
};

export default function NotificationsInboxPage() {
  const [items, setItems] = useState<Notification[] | null>(null);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  useEffect(() => { load(); }, []);
  async function load() {
    const { data } = await api.get('/api/notifications', { params: { limit: 100 } });
    setItems(data.items ?? data);
  }

  async function markRead(id: string) {
    setItems((arr) => arr!.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n)));
    await api.post(`/api/notifications/${id}/read`).catch(() => {});
  }

  async function markAllRead() {
    setItems((arr) => arr!.map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })));
    await api.post('/api/notifications/read-all').catch(() => {});
  }

  const visible = items?.filter((n) => filter === 'all' || !n.readAt);
  const unreadCount = items?.filter((n) => !n.readAt).length ?? 0;

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight flex items-center gap-3">
            <Inbox className="h-7 w-7" />
            Inbox
            {unreadCount > 0 && <Badge>{unreadCount}</Badge>}
          </h1>
          <p className="text-muted-foreground mt-1">Mentions, action item reminders, and agent updates.</p>
        </div>
        {unreadCount > 0 && (
          <Button variant="outline" onClick={markAllRead}><CheckCheck className="mr-2 h-4 w-4" />Mark all read</Button>
        )}
      </div>

      <div className="flex gap-2">
        {(['all', 'unread'] as const).map((f) => (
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
        <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-20" />)}</div>
      ) : visible!.length === 0 ? (
        <Card><CardContent className="p-12 text-center text-muted-foreground">
          <Bell className="h-10 w-10 mx-auto mb-3 opacity-30" />
          You're all caught up.
        </CardContent></Card>
      ) : (
        <Card><CardContent className="p-0">
          <ul className="divide-y">
            <AnimatePresence initial={false}>
              {visible!.map((n) => (
                <motion.li key={n.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <NotificationRow n={n} onRead={markRead} />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </CardContent></Card>
      )}
    </div>
  );
}

function NotificationRow({ n, onRead }: { n: Notification; onRead: (id: string) => void }) {
  const Wrapper: React.ComponentType<any> = n.url ? (Link as any) : 'div';
  return (
    <Wrapper href={n.url ?? undefined} className="flex items-start gap-3 p-4 hover:bg-muted/30 group" onClick={() => !n.readAt && onRead(n.id)}>
      <div className={`h-2 w-2 rounded-full mt-2 shrink-0 ${n.readAt ? 'bg-muted-foreground/30' : 'bg-thinksync-violet'}`} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="font-medium">{n.title}</p>
          <Badge variant="outline" className={`text-[10px] ${KIND_BADGE[n.kind] ?? ''}`}>{n.kind.replace(/_/g, ' ')}</Badge>
        </div>
        <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{n.body}</p>
        <p className="text-xs text-muted-foreground mt-1">{formatRelative(n.createdAt)}</p>
      </div>
      {!n.readAt && (
        <button
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); onRead(n.id); }}
          className="opacity-0 group-hover:opacity-100 transition-opacity"
          aria-label="Mark read"
        >
          <Check className="h-4 w-4 text-muted-foreground hover:text-foreground" />
        </button>
      )}
    </Wrapper>
  );
}

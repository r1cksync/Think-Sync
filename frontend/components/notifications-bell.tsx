'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, CheckCheck } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { api } from '@/lib/api';
import { formatRelative, cn } from '@/lib/utils';

interface Notif {
  id: string;
  kind: string;
  title: string;
  body: string;
  url: string | null;
  readAt: string | null;
  createdAt: string;
}

export function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notif[]>([]);
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const { data } = await api.get('/api/notifications');
        if (!cancelled) {
          setItems(data.items);
          setUnread(data.unreadCount);
        }
      } catch {
        /* ignore */
      }
    }
    load();
    const t = setInterval(load, 30_000);
    return () => { cancelled = true; clearInterval(t); };
  }, []);

  async function markAll() {
    await api.post('/api/notifications/read-all');
    setItems((prev) => prev.map((i) => ({ ...i, readAt: i.readAt ?? new Date().toISOString() })));
    setUnread(0);
  }

  async function markOne(id: string) {
    await api.post('/api/notifications/read', { ids: [id] });
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, readAt: new Date().toISOString() } : i)));
    setUnread((u) => Math.max(0, u - 1));
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative">
          <Bell className="h-5 w-5" />
          {unread > 0 && (
            <Badge className="absolute -top-1 -right-1 h-5 min-w-5 px-1 text-xs">{unread > 99 ? '99+' : unread}</Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 p-0">
        <div className="flex items-center justify-between border-b p-3">
          <div className="font-semibold text-sm">Notifications</div>
          <Button variant="ghost" size="sm" onClick={markAll} disabled={unread === 0}>
            <CheckCheck className="mr-1 h-3.5 w-3.5" /> Mark all
          </Button>
        </div>
        <ScrollArea className="h-96">
          <AnimatePresence initial={false}>
            {items.length === 0 ? (
              <div className="text-sm text-muted-foreground text-center p-8">You're all caught up.</div>
            ) : (
              items.map((n) => (
                <motion.div
                  key={n.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className={cn('border-b last:border-0 p-3 hover:bg-muted/40 transition-colors', !n.readAt && 'bg-thinksync-violet/5')}
                  onClick={() => !n.readAt && markOne(n.id)}
                >
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <span className="text-sm font-medium">{n.title}</span>
                    {!n.readAt && <span className="h-2 w-2 rounded-full bg-thinksync-violet shrink-0 mt-1.5" />}
                  </div>
                  <p className="text-xs text-muted-foreground line-clamp-2">{n.body}</p>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>{formatRelative(n.createdAt)}</span>
                    {n.url && (
                      <Link href={n.url} className="text-thinksync-violet hover:underline" onClick={() => setOpen(false)}>
                        Open →
                      </Link>
                    )}
                  </div>
                </motion.div>
              ))
            )}
          </AnimatePresence>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}

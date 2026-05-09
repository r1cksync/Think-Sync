'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search, Calendar, ListChecks, MessageSquare } from 'lucide-react';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command';
import { api } from '@/lib/api';

interface Hit {
  meetings: { id: string; title: string; scheduledStart: string }[];
  actionItems: { id: string; title: string; meetingId: string }[];
  comments: { id: string; body: string; meetingId: string }[];
}

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Hit>({ meetings: [], actionItems: [], comments: [] });
  const router = useRouter();

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((v) => !v);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (q.trim().length < 2) {
      setHits({ meetings: [], actionItems: [], comments: [] });
      return;
    }
    const t = setTimeout(async () => {
      try {
        const { data } = await api.get(`/api/search?q=${encodeURIComponent(q)}`);
        setHits(data);
      } catch {
        /* ignore */
      }
    }, 200);
    return () => clearTimeout(t);
  }, [q]);

  function go(href: string) {
    setOpen(false);
    setQ('');
    router.push(href);
  }

  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <CommandInput
        placeholder="Search meetings, action items, comments…"
        value={q}
        onValueChange={setQ}
      />
      <CommandList>
        <CommandEmpty>
          <div className="flex flex-col items-center gap-2 py-6 text-muted-foreground">
            <Search className="h-5 w-5" />
            <span>Type to search across your workspace</span>
          </div>
        </CommandEmpty>

        {hits.meetings.length > 0 && (
          <CommandGroup heading="Meetings">
            {hits.meetings.map((m) => (
              <CommandItem key={m.id} onSelect={() => go(`/meetings/${m.id}`)}>
                <Calendar className="mr-2 h-4 w-4" />
                <span className="flex-1">{m.title}</span>
                <span className="text-xs text-muted-foreground">{new Date(m.scheduledStart).toLocaleDateString()}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {hits.actionItems.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Action items">
              {hits.actionItems.map((a) => (
                <CommandItem key={a.id} onSelect={() => go(`/meetings/${a.meetingId}#action-${a.id}`)}>
                  <ListChecks className="mr-2 h-4 w-4" />
                  <span>{a.title}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}
        {hits.comments.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Comments">
              {hits.comments.map((c) => (
                <CommandItem key={c.id} onSelect={() => go(`/meetings/${c.meetingId}#comment-${c.id}`)}>
                  <MessageSquare className="mr-2 h-4 w-4" />
                  <span className="line-clamp-1">{c.body}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}
      </CommandList>
    </CommandDialog>
  );
}

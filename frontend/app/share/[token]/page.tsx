'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { Lock, Calendar, Users } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';

interface Shared {
  meeting: {
    id: string;
    title: string;
    platform: string;
    scheduledStart: string;
    analytics?: { summary?: string; sentiment?: string };
    chapters: { id: string; title: string; description: string; startMs: number; endMs: number }[];
    actionItems: { id: string; title: string; ownerEmail?: string; dueAt?: string }[];
    keyQuestions: { id: string; question: string; proposedAnswer?: string }[];
    participants: { displayName: string }[];
  };
  allowChat: boolean;
}

export default function SharePage() {
  const params = useParams<{ token: string }>();
  const [data, setData] = useState<Shared | null>(null);
  const [needsPw, setNeedsPw] = useState(false);
  const [pw, setPw] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  async function load(password?: string) {
    setLoading(true);
    setError(null);
    try {
      const url = `/api/share/${params.token}${password ? `?password=${encodeURIComponent(password)}` : ''}`;
      const res = await fetch(url);
      if (res.status === 401) {
        setNeedsPw(true);
        setLoading(false);
        return;
      }
      if (!res.ok) {
        setError(res.status === 404 ? 'This link has expired or been revoked.' : 'Unable to load.');
        setLoading(false);
        return;
      }
      const body = (await res.json()) as Shared;
      setData(body);
      setNeedsPw(false);
    } catch (e) {
      setError('Network error.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, [params.token]);

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto p-8 space-y-4">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center px-6">
        <Card className="max-w-md w-full text-center"><CardContent className="p-8">
          <h1 className="font-display text-2xl mb-2">Link unavailable</h1>
          <p className="text-muted-foreground">{error}</p>
        </CardContent></Card>
      </div>
    );
  }

  if (needsPw) {
    return (
      <div className="min-h-screen flex items-center justify-center px-6">
        <Card className="max-w-md w-full">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Lock className="h-4 w-4" /> Password protected
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => { e.preventDefault(); load(pw); }} className="space-y-3">
              <Input type="password" placeholder="Enter password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
              <Button type="submit" className="w-full">Unlock</Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!data) return null;
  const { meeting } = data;

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/30">
      <div className="max-w-4xl mx-auto px-6 py-12">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
          <Badge variant="outline" className="mb-3">Shared via ThinkSync</Badge>
          <h1 className="font-display text-4xl font-semibold tracking-tight mb-3">{meeting.title}</h1>
          <div className="flex items-center gap-4 text-sm text-muted-foreground">
            <span className="flex items-center gap-1"><Calendar className="h-3.5 w-3.5" />{new Date(meeting.scheduledStart).toLocaleString()}</span>
            <span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" />{meeting.participants.length} participants</span>
            <Badge variant="secondary">{meeting.platform.replace('_', ' ')}</Badge>
          </div>
        </motion.div>

        {meeting.analytics?.summary && (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="mt-8">
            <Card><CardHeader><CardTitle>Summary</CardTitle></CardHeader>
              <CardContent><p className="text-sm leading-relaxed whitespace-pre-wrap">{meeting.analytics.summary}</p></CardContent>
            </Card>
          </motion.div>
        )}

        {meeting.chapters.length > 0 && (
          <Card className="mt-6"><CardHeader><CardTitle>Chapters</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {meeting.chapters.map((c) => (
                <div key={c.id} className="border-l-2 border-thinksync-violet/40 pl-4">
                  <div className="font-medium">{c.title}</div>
                  <div className="text-xs text-muted-foreground mb-1">{ms(c.startMs)} – {ms(c.endMs)}</div>
                  <p className="text-sm text-muted-foreground">{c.description}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {meeting.actionItems.length > 0 && (
          <Card className="mt-6"><CardHeader><CardTitle>Action items</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {meeting.actionItems.map((a) => (
                <div key={a.id} className="flex items-start gap-2 text-sm">
                  <input type="checkbox" disabled className="mt-1" />
                  <div>
                    <div>{a.title}</div>
                    {(a.ownerEmail || a.dueAt) && (
                      <div className="text-xs text-muted-foreground">
                        {a.ownerEmail}{a.ownerEmail && a.dueAt ? ' · ' : ''}{a.dueAt && `due ${new Date(a.dueAt).toLocaleDateString()}`}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
      <footer className="text-center py-8 text-xs text-muted-foreground">
        Powered by <a href="/" className="text-thinksync-violet hover:underline">ThinkSync</a>
      </footer>
    </div>
  );
}

function ms(n: number): string {
  const s = Math.floor(n / 1000);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Calendar, Users, Sparkles, ListChecks, MessageSquare, Share2, Download,
  CheckCircle2, FileText, Clock,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { initials, formatRelative } from '@/lib/utils';

interface Meeting {
  id: string;
  title: string;
  platform: string;
  status: string;
  scheduledStart: string;
  durationSec: number | null;
  analytics: any;
  participants: { id: string; displayName: string; email: string | null }[];
  chapters: { id: string; title: string; description: string; startMs: number; endMs: number }[];
  actionItems: { id: string; title: string; ownerEmail: string | null; dueAt: string | null; completedAt: string | null }[];
  keyQuestions: { id: string; question: string; proposedAnswer: string | null }[];
}

interface Comment {
  id: string;
  body: string;
  authorId: string;
  anchorMs: number | null;
  createdAt: string;
}

export default function MeetingDetailPage() {
  const { meetingId } = useParams<{ meetingId: string }>();
  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [draft, setDraft] = useState('');
  const [shareLinks, setShareLinks] = useState<any[]>([]);

  useEffect(() => {
    api.get(`/api/meetings/${meetingId}`).then(({ data }) => setMeeting(data));
    api.get(`/api/meetings/${meetingId}/comments`).then(({ data }) => setComments(data.items));
    api.get(`/api/meetings/${meetingId}/share-links`).then(({ data }) => setShareLinks(data.items)).catch(() => {});
  }, [meetingId]);

  async function postComment() {
    if (!draft.trim()) return;
    try {
      const { data } = await api.post(`/api/meetings/${meetingId}/comments`, { body: draft });
      setComments((c) => [...c, data]);
      setDraft('');
    } catch {
      toast.error('Could not post comment');
    }
  }

  async function createShareLink(opts: { password?: string; allowChat: boolean; expiresInDays?: number }) {
    try {
      const { data } = await api.post(`/api/meetings/${meetingId}/share-links`, opts);
      setShareLinks((s) => [data, ...s]);
      navigator.clipboard.writeText(data.url);
      toast.success('Share link copied to clipboard');
    } catch {
      toast.error('Could not create share link');
    }
  }

  if (!meeting) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">{meeting.title}</h1>
          <div className="flex items-center gap-3 mt-2 text-sm text-muted-foreground">
            <span className="flex items-center gap-1"><Calendar className="h-3.5 w-3.5" />{new Date(meeting.scheduledStart).toLocaleString()}</span>
            <span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" />{meeting.participants.length}</span>
            <Badge variant="outline">{meeting.platform.replace('_', ' ')}</Badge>
            <Badge variant={meeting.status === 'COMPLETED' ? 'secondary' : 'default'}>{meeting.status}</Badge>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" asChild>
            <a href={`/api/meetings/${meetingId}/export.md`} target="_blank" rel="noreferrer"><Download className="mr-2 h-4 w-4" />Markdown</a>
          </Button>
          <ShareDialog onCreate={createShareLink} existing={shareLinks} />
        </div>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <Tabs defaultValue="summary">
            <TabsList>
              <TabsTrigger value="summary"><Sparkles className="mr-1 h-3.5 w-3.5" />Summary</TabsTrigger>
              <TabsTrigger value="actions"><ListChecks className="mr-1 h-3.5 w-3.5" />Action items</TabsTrigger>
              <TabsTrigger value="chapters"><FileText className="mr-1 h-3.5 w-3.5" />Chapters</TabsTrigger>
              <TabsTrigger value="questions">Questions</TabsTrigger>
            </TabsList>

            <TabsContent value="summary" className="mt-4">
              <Card><CardContent className="prose prose-sm dark:prose-invert max-w-none p-6">
                <p className="whitespace-pre-wrap">{meeting.analytics?.summary ?? 'Recap is being generated…'}</p>
              </CardContent></Card>
            </TabsContent>

            <TabsContent value="actions" className="mt-4">
              <Card><CardContent className="p-4 space-y-2">
                {meeting.actionItems.length === 0 && <p className="text-sm text-muted-foreground">No action items yet.</p>}
                {meeting.actionItems.map((a) => (
                  <div key={a.id} id={`action-${a.id}`} className="flex items-start gap-3 p-3 rounded-lg hover:bg-muted/40">
                    <CheckCircle2 className={`h-5 w-5 mt-0.5 ${a.completedAt ? 'text-emerald-500' : 'text-muted-foreground'}`} />
                    <div className="flex-1">
                      <p className={a.completedAt ? 'line-through text-muted-foreground' : ''}>{a.title}</p>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground mt-1">
                        {a.ownerEmail && <span>{a.ownerEmail}</span>}
                        {a.dueAt && <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{new Date(a.dueAt).toLocaleDateString()}</span>}
                      </div>
                    </div>
                  </div>
                ))}
              </CardContent></Card>
            </TabsContent>

            <TabsContent value="chapters" className="mt-4 space-y-3">
              {meeting.chapters.map((c) => (
                <Card key={c.id}><CardContent className="p-4">
                  <div className="flex items-baseline justify-between mb-2">
                    <h3 className="font-medium">{c.title}</h3>
                    <span className="text-xs text-muted-foreground font-mono">{ms(c.startMs)} – {ms(c.endMs)}</span>
                  </div>
                  <p className="text-sm text-muted-foreground">{c.description}</p>
                </CardContent></Card>
              ))}
            </TabsContent>

            <TabsContent value="questions" className="mt-4 space-y-3">
              {meeting.keyQuestions.map((q) => (
                <Card key={q.id}><CardContent className="p-4">
                  <p className="font-medium mb-2">Q: {q.question}</p>
                  {q.proposedAnswer && <p className="text-sm text-muted-foreground">A: {q.proposedAnswer}</p>}
                </CardContent></Card>
              ))}
            </TabsContent>
          </Tabs>
        </div>

        <aside className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-sm">Participants</CardTitle></CardHeader>
            <CardContent className="space-y-2 p-4 pt-0">
              {meeting.participants.map((p) => (
                <div key={p.id} className="flex items-center gap-2 text-sm">
                  <Avatar className="h-7 w-7"><AvatarFallback className="text-xs">{initials(p.displayName)}</AvatarFallback></Avatar>
                  <div className="flex-1 truncate"><div className="font-medium truncate">{p.displayName}</div>{p.email && <div className="text-xs text-muted-foreground truncate">{p.email}</div>}</div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-sm flex items-center gap-2"><MessageSquare className="h-4 w-4" />Discussion</CardTitle></CardHeader>
            <CardContent className="p-4 pt-0">
              <ScrollArea className="h-64 mb-3 pr-3">
                <AnimatePresence initial={false}>
                  {comments.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-4">Be the first to comment.</p>
                  ) : (
                    <div className="space-y-3">
                      {comments.map((c) => (
                        <motion.div key={c.id} id={`comment-${c.id}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-sm">
                          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">{formatRelative(c.createdAt)}</div>
                          <p className="whitespace-pre-wrap">{c.body}</p>
                          <Separator className="mt-3" />
                        </motion.div>
                      ))}
                    </div>
                  )}
                </AnimatePresence>
              </ScrollArea>
              <Textarea value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add a comment…" rows={2} />
              <Button size="sm" className="mt-2 w-full" onClick={postComment} disabled={!draft.trim()}>Post</Button>
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function ms(n: number): string {
  const s = Math.floor(n / 1000);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function ShareDialog({ onCreate, existing }: { onCreate: (o: { password?: string; allowChat: boolean; expiresInDays?: number }) => void; existing: any[] }) {
  const [pwd, setPwd] = useState('');
  const [chat, setChat] = useState(false);
  const [days, setDays] = useState('30');
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button><Share2 className="mr-2 h-4 w-4" />Share</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Share this meeting</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div>
            <Label className="text-xs">Password (optional)</Label>
            <Input type="password" value={pwd} onChange={(e) => setPwd(e.target.value)} placeholder="Leave blank for unprotected link" />
          </div>
          <div>
            <Label className="text-xs">Expires in (days)</Label>
            <Input type="number" min={1} max={365} value={days} onChange={(e) => setDays(e.target.value)} />
          </div>
          <div className="flex items-center justify-between">
            <Label htmlFor="chat" className="text-sm">Allow comments from viewers</Label>
            <Switch id="chat" checked={chat} onCheckedChange={setChat} />
          </div>
          <Button className="w-full" onClick={() => onCreate({ password: pwd || undefined, allowChat: chat, expiresInDays: Number(days) })}>
            Create link
          </Button>
          {existing.length > 0 && (
            <div className="pt-2 border-t">
              <p className="text-xs font-medium mb-2">Existing links</p>
              <ul className="space-y-1 max-h-32 overflow-auto">
                {existing.map((l) => (
                  <li key={l.id} className="text-xs flex justify-between gap-2">
                    <span className="truncate text-muted-foreground">{l.url}</span>
                    <span>{l.viewCount} views</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

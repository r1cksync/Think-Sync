'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { getSocket } from '@/lib/socket';
import { Badge } from '@/components/ui/badge';

interface TranscriptChunk { id: string; speaker: string; text: string; startMs: number; }
interface AgentSuggestion { id: string; agent: string; title: string; body: string; }

export default function LiveMeetingPage() {
  const { meetingId } = useParams<{ meetingId: string }>();
  const [chunks, setChunks] = useState<TranscriptChunk[]>([]);
  const [suggestions, setSuggestions] = useState<AgentSuggestion[]>([]);
  const [scores, setScores] = useState({ read: 0, engagement: 0, sentiment: 0 });

  useEffect(() => {
    const socket = getSocket();
    socket.emit('meeting:subscribe', { meetingId });
    socket.on('transcript:chunk', (c: TranscriptChunk) => setChunks((prev) => [...prev.slice(-200), c]));
    socket.on('agent:suggestion', (s: AgentSuggestion) => setSuggestions((prev) => [s, ...prev].slice(0, 50)));
    socket.on('analytics:tick', (s: { read: number; engagement: number; sentiment: number }) => setScores(s));
    return () => {
      socket.emit('meeting:unsubscribe', { meetingId });
      socket.off('transcript:chunk');
      socket.off('agent:suggestion');
      socket.off('analytics:tick');
    };
  }, [meetingId]);

  return (
    <div className="grid lg:grid-cols-[1fr_380px] h-screen">
      <div className="flex flex-col">
        <header className="border-b p-6 flex items-center justify-between">
          <div>
            <Badge variant="success" className="mb-2"><span className="h-1.5 w-1.5 rounded-full bg-current mr-1 animate-glow" /> LIVE</Badge>
            <h1 className="font-display text-2xl font-bold">Live transcript</h1>
          </div>
          <div className="flex gap-6 text-sm">
            <ScorePill label="Read" v={scores.read} />
            <ScorePill label="Engagement" v={scores.engagement} />
            <ScorePill label="Sentiment" v={scores.sentiment} />
          </div>
        </header>
        <div className="flex-1 overflow-y-auto p-6 space-y-3">
          <AnimatePresence initial={false}>
            {chunks.map((c) => (
              <motion.div
                key={c.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="flex gap-3"
              >
                <div className="font-mono text-xs text-muted-foreground w-12 pt-1">
                  {Math.floor(c.startMs / 60000)}:{String(Math.floor((c.startMs % 60000) / 1000)).padStart(2, '0')}
                </div>
                <div className="flex-1">
                  <div className="font-medium text-sm">{c.speaker}</div>
                  <div className="text-sm text-muted-foreground">{c.text}</div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
      <aside className="border-l bg-card/30 backdrop-blur flex flex-col">
        <header className="border-b p-6">
          <h2 className="font-display text-lg font-bold">Agent suggestions</h2>
          <p className="text-xs text-muted-foreground mt-1">Live, while you talk.</p>
        </header>
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          <AnimatePresence initial={false}>
            {suggestions.map((s) => (
              <motion.div
                key={s.id}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                className="rounded-xl glass p-4"
              >
                <div className="text-xs font-mono uppercase text-muted-foreground mb-1">{s.agent}</div>
                <h3 className="font-semibold text-sm mb-1">{s.title}</h3>
                <p className="text-xs text-muted-foreground">{s.body}</p>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </aside>
    </div>
  );
}

function ScorePill({ label, v }: { label: string; v: number }) {
  return (
    <div className="text-center">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="font-semibold text-lg tabular-nums">{v}</div>
    </div>
  );
}

'use client';

import { motion, useScroll, useTransform } from 'framer-motion';
import { useRef } from 'react';

const STAGES = [
  { title: 'Bot joins the call', body: 'Headless ThinkSync bot connects to Meet, Zoom, or Teams in seconds — no plugins, no installs.', tone: 'from-thinksync-violet to-thinksync-azure' },
  { title: 'Real-time transcription', body: 'Amazon Transcribe streams turn-by-turn diarized text. Comprehend layers PII, sentiment, and entities.', tone: 'from-thinksync-azure to-thinksync-aqua' },
  { title: 'Live analytics', body: 'Read Score, Engagement, Sentiment, Charisma, Bias — all updated every 5 seconds while you speak.', tone: 'from-thinksync-aqua to-thinksync-amber' },
  { title: 'Agents fan out', body: '60+ LangGraph agents file JIRA tickets, draft RFCs, log to Salesforce, and post Slack recaps automatically.', tone: 'from-thinksync-amber to-thinksync-rose' },
];

export function ProductScrollSection() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end end'] });
  return (
    <section id="product" ref={ref} className="relative" style={{ height: `${STAGES.length * 100}vh` }}>
      <div className="sticky top-0 h-screen flex items-center overflow-hidden">
        <div className="container grid lg:grid-cols-2 gap-12 items-center">
          <div className="space-y-6">
            <h2 className="font-display text-4xl md:text-6xl font-bold tracking-tight">
              From <span className="gradient-text">"got it"</span> to shipped — automatically.
            </h2>
            <p className="text-lg text-muted-foreground max-w-xl">
              Watch a meeting flow through ThinkSync. Every stage runs in parallel, fed by AWS Kinesis streams, Bedrock models, and a fleet of LangGraph agents.
            </p>
          </div>
          <div className="relative h-[480px] perspective-1000">
            {STAGES.map((stage, i) => {
              const start = i / STAGES.length;
              const end = (i + 1) / STAGES.length;
              const opacity = useTransform(scrollYProgress, [start - 0.05, start, end, end + 0.05], [0, 1, 1, 0]);
              const y = useTransform(scrollYProgress, [start, end], [60, -60]);
              const rotate = useTransform(scrollYProgress, [start, end], [-6, 6]);
              return (
                <motion.div
                  key={stage.title}
                  style={{ opacity, y, rotate }}
                  className="absolute inset-0 preserve-3d"
                >
                  <div className={`h-full rounded-3xl bg-gradient-to-br ${stage.tone} p-px shadow-2xl`}>
                    <div className="h-full rounded-3xl bg-background/90 backdrop-blur-xl p-10 flex flex-col justify-between">
                      <div className="text-xs font-mono uppercase tracking-[0.3em] text-muted-foreground">
                        Stage {i + 1} of {STAGES.length}
                      </div>
                      <div>
                        <h3 className="font-display text-3xl md:text-4xl font-bold mb-4">{stage.title}</h3>
                        <p className="text-muted-foreground text-lg">{stage.body}</p>
                      </div>
                      <div className="flex gap-1.5">
                        {STAGES.map((_, j) => (
                          <div key={j} className={`h-1 flex-1 rounded-full ${j <= i ? 'bg-foreground' : 'bg-muted'}`} />
                        ))}
                      </div>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

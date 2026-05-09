'use client';

import { useEffect, useRef } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { Sparkles, Mic, BarChart3, Bot, GitMerge, ScrollText, Zap } from 'lucide-react';

const STEPS = [
  { icon: Mic, title: 'Bot joins your meeting', body: 'Across Google Meet, Zoom, and Teams. Captures HD audio at 16kHz mono and streams it to AWS Transcribe.' },
  { icon: ScrollText, title: 'Live transcript with diarization', body: 'Speaker-labelled, sub-second latency, with smart vocabularies for product, sales, and engineering jargon.' },
  { icon: Sparkles, title: 'Live coaching cards appear', body: 'Claude 3 Haiku watches the conversation and surfaces objection responses, talk-time alerts, and next-best questions.' },
  { icon: BarChart3, title: 'Analytics finalize at end', body: 'Chapters, highlights, action items, key questions, sentiment, and per-participant standings — all in under a minute.' },
  { icon: Bot, title: '60+ agents fire on triggers', body: 'JIRA tasks, Slack recaps, Notion notes, Salesforce calls, GitHub issues, hiring scorecards — your existing tools, on autopilot.' },
  { icon: GitMerge, title: 'Cross-meeting memory', body: 'Decisions, commitments, and dependencies persist. ThinkSync nudges you when a prior commitment is overdue or contradicted.' },
  { icon: Zap, title: 'You ship, they review, you sleep', body: 'A weekly digest summarizes what changed across your org. Less status-meeting overhead, more deep work.' },
];

export function ProductTimelineSection() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const lineHeight = useTransform(scrollYProgress, [0, 1], ['0%', '100%']);

  return (
    <section ref={ref} className="relative py-32 max-w-6xl mx-auto px-6">
      <div className="text-center mb-20">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
        >
          <span className="inline-block px-3 py-1 rounded-full text-xs font-medium bg-thinksync-violet/10 text-thinksync-violet mb-3">
            How it works
          </span>
          <h2 className="font-display text-4xl md:text-5xl font-bold tracking-tight">
            From "join meeting" to "task created"
            <span className="block text-muted-foreground">in under 90 seconds.</span>
          </h2>
        </motion.div>
      </div>

      <div className="relative">
        <div className="absolute left-1/2 top-0 -translate-x-1/2 w-px h-full bg-border md:block hidden" />
        <motion.div
          style={{ height: lineHeight }}
          className="absolute left-1/2 top-0 -translate-x-1/2 w-px bg-gradient-to-b from-thinksync-violet to-thinksync-aqua md:block hidden"
        />

        <div className="space-y-16 md:space-y-24">
          {STEPS.map((step, i) => {
            const Icon = step.icon;
            const left = i % 2 === 0;
            return (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 40 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-100px' }}
                transition={{ duration: 0.6, ease: 'easeOut' }}
                className={`relative flex flex-col md:flex-row items-center gap-8 ${left ? '' : 'md:flex-row-reverse'}`}
              >
                <div className="md:w-1/2 md:px-8">
                  <div className="glass-strong rounded-2xl p-6 shadow-xl">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-thinksync-violet to-thinksync-aqua flex items-center justify-center text-white">
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Step {String(i + 1).padStart(2, '0')}</span>
                    </div>
                    <h3 className="font-display text-xl font-semibold mb-2">{step.title}</h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">{step.body}</p>
                  </div>
                </div>
                <div className="hidden md:block absolute left-1/2 -translate-x-1/2 h-4 w-4 rounded-full bg-background border-2 border-thinksync-violet shadow-[0_0_24px_rgba(124,58,237,0.5)]" />
                <div className="md:w-1/2" />
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

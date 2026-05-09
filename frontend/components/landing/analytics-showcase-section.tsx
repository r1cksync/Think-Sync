'use client';

import { motion } from 'framer-motion';

const METRICS = [
  { label: 'Read Score', value: 82, hue: 263 },
  { label: 'Engagement', value: 82, hue: 195 },
  { label: 'Sentiment', value: 82, hue: 170 },
  { label: 'Charisma', value: 76, hue: 330 },
  { label: 'Bias', value: 50, hue: 45 },
  { label: 'Participation', value: 98, hue: 20 },
];

export function AnalyticsShowcaseSection() {
  return (
    <section id="analytics" className="relative py-32 overflow-hidden">
      <div className="absolute inset-0 mesh-bg opacity-20" />
      <div className="container relative">
        <div className="mx-auto max-w-3xl text-center mb-16">
          <h2 className="font-display text-4xl md:text-6xl font-bold tracking-tight">
            The metrics that <span className="gradient-text">read.ai</span> made famous — done right.
          </h2>
          <p className="mt-6 text-lg text-muted-foreground">
            Read Score, Engagement, Sentiment, Charisma, Bias, Microphone Off %, Camera Off %, Participation, and a real-time time-series chart — across every meeting and across your entire org.
          </p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {METRICS.map((m, i) => (
            <motion.div
              key={m.label}
              initial={{ opacity: 0, scale: 0.95 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true, margin: '-10%' }}
              transition={{ duration: 0.5, delay: i * 0.05 }}
              className="rounded-2xl glass p-6"
            >
              <div className="text-sm text-muted-foreground mb-2">{m.label}</div>
              <div className="flex items-baseline gap-1 mb-3">
                <span className="text-4xl font-bold font-display">{m.value}</span>
                <span className="text-xs text-muted-foreground">/100</span>
              </div>
              <div className="h-2 rounded-full bg-muted overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  whileInView={{ width: `${m.value}%` }}
                  viewport={{ once: true }}
                  transition={{ duration: 1.2, delay: 0.2 + i * 0.05, ease: 'easeOut' }}
                  className="h-full rounded-full"
                  style={{ background: `linear-gradient(90deg, hsl(${m.hue} 90% 65%), hsl(${(m.hue + 60) % 360} 90% 65%))` }}
                />
              </div>
            </motion.div>
          ))}
        </div>

        <motion.div
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8 }}
          className="mt-10 rounded-3xl glass p-8"
        >
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-4 text-sm">
              <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-thinksync-violet" /> Read Score 82</span>
              <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-thinksync-azure" /> Engagement 82</span>
              <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-thinksync-rose" /> Sentiment 82</span>
            </div>
          </div>
          <svg viewBox="0 0 800 200" className="w-full h-48">
            <defs>
              <linearGradient id="g1" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="hsl(263 87% 70%)" stopOpacity="0.4" />
                <stop offset="100%" stopColor="hsl(263 87% 70%)" stopOpacity="0" />
              </linearGradient>
            </defs>
            <motion.path
              initial={{ pathLength: 0 }}
              whileInView={{ pathLength: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 2, ease: 'easeInOut' }}
              d="M0,140 C80,90 160,170 240,80 C320,30 400,150 480,70 C560,30 640,120 720,60 L800,90"
              stroke="hsl(263 87% 70%)"
              strokeWidth="2.5"
              fill="none"
            />
            <path d="M0,140 C80,90 160,170 240,80 C320,30 400,150 480,70 C560,30 640,120 720,60 L800,90 L800,200 L0,200 Z" fill="url(#g1)" />
          </svg>
        </motion.div>
      </div>
    </section>
  );
}

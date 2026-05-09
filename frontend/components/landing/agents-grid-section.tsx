'use client';

import { motion, useInView } from 'framer-motion';
import { useRef } from 'react';
import { AGENT_REGISTRY } from '@thinksync/shared';

export function AgentsGridSection() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: '-20%' });
  return (
    <section id="agents" ref={ref} className="relative py-32 overflow-hidden">
      <div className="container">
        <div className="mx-auto max-w-3xl text-center mb-16">
          <motion.h2
            initial={{ opacity: 0, y: 30 }}
            animate={inView ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.8 }}
            className="font-display text-4xl md:text-6xl font-bold tracking-tight"
          >
            <span className="gradient-text">{AGENT_REGISTRY.length}+</span> AI agents, one fluent fabric.
          </motion.h2>
          <motion.p
            initial={{ opacity: 0, y: 30 }}
            animate={inView ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.8, delay: 0.1 }}
            className="mt-6 text-lg text-muted-foreground"
          >
            Every agent is a LangGraph workflow with its own reasoning, retry, and rollback. Toggle one. Toggle them all.
          </motion.p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {AGENT_REGISTRY.slice(0, 32).map((agent, i) => (
            <motion.div
              key={agent.slug}
              initial={{ opacity: 0, y: 20 }}
              animate={inView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.5, delay: i * 0.02 }}
              whileHover={{ y: -4, scale: 1.02 }}
              className="group relative rounded-2xl glass p-5 cursor-pointer"
            >
              <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-thinksync-violet/10 to-thinksync-aqua/10 opacity-0 group-hover:opacity-100 transition-opacity" />
              <div className="relative">
                <div className="text-xs font-mono uppercase tracking-wider text-muted-foreground mb-2">
                  {agent.category.replace('_', ' ')}
                </div>
                <h3 className="font-semibold text-base mb-1">{agent.name}</h3>
                <p className="text-xs text-muted-foreground line-clamp-2">{agent.description}</p>
              </div>
            </motion.div>
          ))}
        </div>
        <div className="mt-12 text-center text-sm text-muted-foreground">
          + {Math.max(0, AGENT_REGISTRY.length - 32)} more agents available in the dashboard.
        </div>
      </div>
    </section>
  );
}

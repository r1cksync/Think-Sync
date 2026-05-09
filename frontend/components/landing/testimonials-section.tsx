'use client';

import { motion } from 'framer-motion';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';

const QUOTES = [
  {
    name: 'Diana Park',
    title: 'VP of Engineering, Stripe-scale fintech',
    body:
      "ThinkSync replaced our note-taker, project-manager bot, and half of our scrum ceremonies. The JIRA agent alone saves my staff engineers 3 hours a week each.",
  },
  {
    name: 'Marcus Reyes',
    title: 'Head of Sales, Series-C SaaS',
    body:
      "The deal-coach agent flags objections in real time and pre-fills the Salesforce call log. My AEs went from 22% close rate to 31% in a quarter.",
  },
  {
    name: 'Priya Iyer',
    title: 'COO, public-company turnaround',
    body:
      "The cross-meeting memory is the killer feature. ThinkSync caught a contradiction between two separate decisions taken five days apart and surfaced it in the weekly digest.",
  },
];

export function TestimonialsSection() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    const el = ref.current;
    const handle = () => {
      const cards = el.querySelectorAll('.tilt-card');
      const rect = el.getBoundingClientRect();
      const t = Math.max(0, Math.min(1, 1 - rect.top / window.innerHeight));
      cards.forEach((c, i) => {
        const o = (i - 1) * 6;
        (c as HTMLElement).style.transform = `translateY(${(1 - t) * 30}px) rotateZ(${o}deg)`;
      });
    };
    window.addEventListener('scroll', handle, { passive: true });
    handle();
    return () => window.removeEventListener('scroll', handle);
  }, []);

  return (
    <section className="relative py-32 max-w-7xl mx-auto px-6">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.6 }}
        className="text-center mb-16"
      >
        <span className="inline-block px-3 py-1 rounded-full text-xs font-medium bg-thinksync-aqua/10 text-thinksync-aqua mb-3">
          Loved by leaders
        </span>
        <h2 className="font-display text-4xl md:text-5xl font-bold tracking-tight">
          Used by teams that ship
          <span className="block text-muted-foreground">on absurd deadlines.</span>
        </h2>
      </motion.div>
      <div ref={ref} className="grid md:grid-cols-3 gap-6">
        {QUOTES.map((q, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: i * 0.1, duration: 0.5 }}
            className="tilt-card glass-strong rounded-2xl p-7 transition-transform duration-700 will-change-transform"
          >
            <p className="text-sm leading-relaxed">"{q.body}"</p>
            <div className="mt-6 pt-4 border-t">
              <div className="font-medium text-sm">{q.name}</div>
              <div className="text-xs text-muted-foreground">{q.title}</div>
            </div>
          </motion.div>
        ))}
      </div>
      <div className="text-center mt-12">
        <Link href="/signup">
          <Button size="lg" className="bg-gradient-to-r from-thinksync-violet to-thinksync-aqua text-white">
            Try it free for 14 days <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </Link>
      </div>
    </section>
  );
}

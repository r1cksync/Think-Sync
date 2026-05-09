'use client';

import { motion } from 'framer-motion';
import Link from 'next/link';
import { Button } from '@/components/ui/button';

export function CtaSection() {
  return (
    <section className="relative py-32 overflow-hidden">
      <div className="container">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8 }}
          className="relative rounded-[2.5rem] bg-gradient-to-br from-thinksync-violet via-thinksync-azure to-thinksync-aqua p-px overflow-hidden"
        >
          <div className="rounded-[2.5rem] bg-background/95 backdrop-blur-xl p-12 md:p-20 text-center">
            <motion.h2
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
              className="font-display text-4xl md:text-6xl font-bold tracking-tight"
            >
              Stop taking notes. <span className="gradient-text">Start shipping decisions.</span>
            </motion.h2>
            <p className="mt-6 text-lg text-muted-foreground max-w-2xl mx-auto">
              The first 5 meetings on us. No credit card. No catch.
            </p>
            <div className="mt-10 flex flex-col sm:flex-row gap-4 justify-center">
              <Button asChild size="xl">
                <Link href="/login">Start free</Link>
              </Button>
              <Button asChild size="xl" variant="outline">
                <Link href="#pricing">See pricing</Link>
              </Button>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

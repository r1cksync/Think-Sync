'use client';

import Link from 'next/link';
import { motion, useScroll, useTransform } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { NAV_LINKS, SITE } from '@/lib/constants';

export function LandingNav() {
  const { scrollY } = useScroll();
  const bg = useTransform(scrollY, [0, 100], ['rgba(0,0,0,0)', 'rgba(11,11,20,0.7)']);
  const blur = useTransform(scrollY, [0, 100], ['blur(0px)', 'blur(16px)']);
  return (
    <motion.header
      style={{ backgroundColor: bg, backdropFilter: blur, WebkitBackdropFilter: blur as never }}
      className="fixed top-0 inset-x-0 z-50 border-b border-transparent"
    >
      <div className="container flex h-16 items-center justify-between">
        <Link href="/" className="flex items-center gap-2 font-display text-lg font-bold">
          <span className="h-7 w-7 rounded-lg bg-gradient-to-br from-thinksync-violet to-thinksync-aqua" />
          {SITE.name}
        </Link>
        <nav className="hidden md:flex items-center gap-8 text-sm text-muted-foreground">
          {NAV_LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="hover:text-foreground transition-colors">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-3">
          <Button asChild variant="ghost" size="sm">
            <Link href="/login">Sign in</Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/login">Get started</Link>
          </Button>
        </div>
      </div>
    </motion.header>
  );
}

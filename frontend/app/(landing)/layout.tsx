'use client';

import { useSmoothScroll } from '@/lib/use-smooth-scroll';
import { LandingNav } from '@/components/landing/landing-nav';
import { LandingFooter } from '@/components/landing/landing-footer';

export default function LandingLayout({ children }: { children: React.ReactNode }) {
  useSmoothScroll();
  return (
    <>
      <LandingNav />
      <main>{children}</main>
      <LandingFooter />
    </>
  );
}

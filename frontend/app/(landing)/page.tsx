import { HeroSection } from '@/components/landing/hero-section';
import { ProductScrollSection } from '@/components/landing/product-scroll-section';
import { AgentsGridSection } from '@/components/landing/agents-grid-section';
import { AnalyticsShowcaseSection } from '@/components/landing/analytics-showcase-section';
import { IntegrationsSection } from '@/components/landing/integrations-section';
import { PricingSection } from '@/components/landing/pricing-section';
import { CtaSection } from '@/components/landing/cta-section';

export default function LandingPage() {
  return (
    <>
      <HeroSection />
      <ProductScrollSection />
      <AgentsGridSection />
      <AnalyticsShowcaseSection />
      <IntegrationsSection />
      <PricingSection />
      <CtaSection />
    </>
  );
}

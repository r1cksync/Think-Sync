'use client';

import { motion } from 'framer-motion';
import Link from 'next/link';
import { Button } from '@/components/ui/button';

const PLANS = [
  { name: 'Free', price: 0, blurb: 'For solo operators kicking the tires.', features: ['5 meetings / month', '5 AI agents', 'Email recap', 'Community support'], cta: 'Start free', highlight: false },
  { name: 'Pro', price: 29, blurb: 'Everything an individual creator needs.', features: ['Unlimited meetings', '60+ AI agents', 'All integrations', 'Priority support', 'Custom agent prompts'], cta: 'Upgrade to Pro', highlight: true },
  { name: 'Team', price: 79, blurb: 'For teams shipping at velocity.', features: ['Everything in Pro', 'Shared workspace', 'Org-wide analytics', 'Role-based access', 'SAML SSO'], cta: 'Start Team trial', highlight: false },
  { name: 'Enterprise', price: null, blurb: 'For regulated, scaled organizations.', features: ['Everything in Team', 'Dedicated VPC', 'Custom retention', 'SOC2 + HIPAA', 'White-glove onboarding'], cta: 'Contact sales', highlight: false },
];

export function PricingSection() {
  return (
    <section id="pricing" className="relative py-32">
      <div className="container">
        <div className="mx-auto max-w-3xl text-center mb-16">
          <h2 className="font-display text-4xl md:text-6xl font-bold tracking-tight">Pricing that scales with you.</h2>
          <p className="mt-6 text-lg text-muted-foreground">No per-bot fees. No per-agent fees. Cancel anytime.</p>
        </div>
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          {PLANS.map((plan, i) => (
            <motion.div
              key={plan.name}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: i * 0.08 }}
              className={`relative rounded-3xl p-8 ${plan.highlight ? 'bg-gradient-to-br from-thinksync-violet to-thinksync-azure text-white shadow-2xl shadow-thinksync-violet/30 scale-[1.02]' : 'glass'}`}
            >
              {plan.highlight && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-white text-thinksync-violet text-xs font-bold px-3 py-1">
                  MOST POPULAR
                </div>
              )}
              <h3 className="text-2xl font-display font-bold">{plan.name}</h3>
              <p className={`mt-2 text-sm ${plan.highlight ? 'text-white/80' : 'text-muted-foreground'}`}>{plan.blurb}</p>
              <div className="mt-6 flex items-baseline gap-1">
                {plan.price === null ? (
                  <span className="text-4xl font-bold">Custom</span>
                ) : (
                  <>
                    <span className="text-5xl font-bold">${plan.price}</span>
                    <span className={plan.highlight ? 'text-white/70' : 'text-muted-foreground'}>/mo</span>
                  </>
                )}
              </div>
              <ul className={`mt-6 space-y-2 text-sm ${plan.highlight ? 'text-white/90' : ''}`}>
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <span className="mt-1 h-1.5 w-1.5 rounded-full bg-current opacity-70" />
                    {f}
                  </li>
                ))}
              </ul>
              <Button asChild className="mt-8 w-full" variant={plan.highlight ? 'glass' : 'default'}>
                <Link href="/login">{plan.cta}</Link>
              </Button>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

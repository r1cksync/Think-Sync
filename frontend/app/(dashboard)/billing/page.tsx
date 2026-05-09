'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CreditCard, Download, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { api } from '@/lib/api';

interface Invoice {
  id: string;
  stripeInvoiceId: string;
  amountCents: number;
  currency: string;
  status: string;
  periodStart: string;
  periodEnd: string;
  hostedInvoiceUrl: string | null;
  createdAt: string;
}

const PLANS = [
  { id: 'free', name: 'Free', price: 0, blurb: '5 meetings/mo · 30-day retention', cta: null, priceId: null },
  { id: 'pro', name: 'Pro', price: 24, blurb: 'Unlimited meetings · all 60+ agents', cta: 'Upgrade', priceId: process.env.NEXT_PUBLIC_STRIPE_PRICE_PRO },
  { id: 'team', name: 'Team', price: 39, blurb: 'Per seat · admin controls · SSO', cta: 'Upgrade', priceId: process.env.NEXT_PUBLIC_STRIPE_PRICE_TEAM },
  { id: 'enterprise', name: 'Enterprise', price: null, blurb: 'Custom · dedicated VPC · SLAs', cta: 'Contact sales', priceId: null },
];

export default function BillingPage() {
  const [loading, setLoading] = useState<string | null>(null);
  const { data, isLoading } = useQuery<{ items: Invoice[] }>({
    queryKey: ['invoices'],
    queryFn: async () => (await api.get('/api/billing/invoices')).data,
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('billing') === 'success') toast.success('Subscription updated.');
    if (params.get('billing') === 'cancel') toast.info('Checkout cancelled.');
  }, []);

  async function checkout(priceId: string) {
    setLoading(priceId);
    try {
      const { data } = await api.post('/api/billing/checkout', { priceId });
      window.location.href = data.url;
    } catch (err: any) {
      toast.error(err?.response?.data?.error ?? 'Could not start checkout');
    } finally {
      setLoading(null);
    }
  }

  async function portal() {
    setLoading('portal');
    try {
      const { data } = await api.post('/api/billing/portal', {});
      window.location.href = data.url;
    } catch (err: any) {
      toast.error(err?.response?.data?.error ?? 'Could not open billing portal');
    } finally {
      setLoading(null);
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-display font-bold">Billing</h1>
        <p className="text-muted-foreground">Manage your plan, payment method, and invoices.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {PLANS.map((p) => (
          <Card key={p.id} className="relative">
            {p.id === 'pro' && (
              <Badge className="absolute -top-3 left-1/2 -translate-x-1/2 bg-thinksync-violet text-white">
                <Sparkles className="mr-1 h-3 w-3" /> Most popular
              </Badge>
            )}
            <CardHeader>
              <CardTitle>{p.name}</CardTitle>
              <CardDescription>{p.blurb}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="text-3xl font-bold">
                {p.price === null ? 'Custom' : `$${p.price}`}
                {p.price !== null && p.price > 0 && <span className="text-base font-normal text-muted-foreground">/mo</span>}
              </div>
              {p.cta && p.priceId ? (
                <Button onClick={() => checkout(p.priceId!)} disabled={loading === p.priceId} className="w-full">
                  {loading === p.priceId ? 'Loading...' : p.cta}
                </Button>
              ) : p.cta ? (
                <Button variant="outline" className="w-full" asChild>
                  <a href="mailto:sales@thinksync.ai">{p.cta}</a>
                </Button>
              ) : (
                <Button variant="outline" className="w-full" disabled>Current plan</Button>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Payment & invoices</CardTitle>
            <CardDescription>Open the Stripe customer portal to update card, address, or download invoices.</CardDescription>
          </div>
          <Button onClick={portal} disabled={loading === 'portal'} variant="outline">
            <CreditCard className="mr-2 h-4 w-4" /> Open portal
          </Button>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Period</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground">Loading…</TableCell></TableRow>
              )}
              {!isLoading && (data?.items ?? []).length === 0 && (
                <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground">No invoices yet.</TableCell></TableRow>
              )}
              {data?.items.map((inv) => (
                <TableRow key={inv.id}>
                  <TableCell>{new Date(inv.createdAt).toLocaleDateString()}</TableCell>
                  <TableCell>
                    {new Date(inv.periodStart).toLocaleDateString()} – {new Date(inv.periodEnd).toLocaleDateString()}
                  </TableCell>
                  <TableCell>
                    {(inv.amountCents / 100).toLocaleString(undefined, { style: 'currency', currency: inv.currency.toUpperCase() })}
                  </TableCell>
                  <TableCell><Badge variant={inv.status === 'paid' ? 'default' : 'outline'}>{inv.status}</Badge></TableCell>
                  <TableCell className="text-right">
                    {inv.hostedInvoiceUrl && (
                      <Button asChild size="sm" variant="ghost">
                        <a href={inv.hostedInvoiceUrl} target="_blank" rel="noreferrer"><Download className="mr-2 h-4 w-4" /> View</a>
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

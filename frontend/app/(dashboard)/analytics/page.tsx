'use client';

import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, AreaChart, Area, CartesianGrid } from 'recharts';
import { api } from '@/lib/api';

export default function AnalyticsPage() {
  const { data } = useQuery({
    queryKey: ['org-analytics'],
    queryFn: async () => (await api.get('/api/analytics/overview')).data,
  });
  const series = data?.series ?? [];
  const totals = data?.totals ?? { meetings: 0, hours: 0, agentRuns: 0, automations: 0 };

  return (
    <div className="p-8 max-w-7xl">
      <header className="mb-8">
        <h1 className="font-display text-3xl font-bold">Analytics</h1>
        <p className="text-muted-foreground mt-1">Org-wide signal across every meeting.</p>
      </header>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        {[
          ['Meetings', totals.meetings],
          ['Hours analyzed', totals.hours],
          ['Agent runs', totals.agentRuns],
          ['Automations fired', totals.automations],
        ].map(([label, value], i) => (
          <motion.div key={label as string} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="rounded-2xl border p-5">
            <div className="text-sm text-muted-foreground">{label as string}</div>
            <div className="text-3xl font-display font-bold mt-1 tabular-nums">{value as number}</div>
          </motion.div>
        ))}
      </div>

      <div className="rounded-2xl border p-6 mb-8">
        <h2 className="font-display font-bold mb-4">Engagement & Sentiment over time</h2>
        <ResponsiveContainer width="100%" height={280}>
          <AreaChart data={series}>
            <defs>
              <linearGradient id="eng" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="hsl(263 87% 70%)" stopOpacity={0.5} />
                <stop offset="100%" stopColor="hsl(263 87% 70%)" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="sent" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="hsl(195 90% 60%)" stopOpacity={0.5} />
                <stop offset="100%" stopColor="hsl(195 90% 60%)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" />
            <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={12} />
            <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
            <Tooltip contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }} />
            <Area type="monotone" dataKey="engagement" stroke="hsl(263 87% 70%)" fill="url(#eng)" strokeWidth={2} />
            <Area type="monotone" dataKey="sentiment" stroke="hsl(195 90% 60%)" fill="url(#sent)" strokeWidth={2} />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="rounded-2xl border p-6">
        <h2 className="font-display font-bold mb-4">Read Score trend</h2>
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={series}>
            <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" />
            <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={12} />
            <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} domain={[0, 100]} />
            <Tooltip contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }} />
            <Line type="monotone" dataKey="readScore" stroke="hsl(330 90% 65%)" strokeWidth={2.5} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const TABS = ['Profile', 'Organization', 'Members', 'Billing', 'Webhooks', 'API Keys'] as const;

export default function SettingsPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Profile');
  return (
    <div className="p-8 max-w-5xl">
      <h1 className="font-display text-3xl font-bold mb-8">Settings</h1>
      <div className="grid grid-cols-[200px_1fr] gap-8">
        <nav className="space-y-1">
          {TABS.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium ${tab === t ? 'bg-muted' : 'text-muted-foreground hover:text-foreground'}`}
            >
              {t}
            </button>
          ))}
        </nav>
        <div className="rounded-2xl border p-6">
          {tab === 'Profile' && (
            <div className="space-y-4">
              <h2 className="font-display font-bold text-lg">Profile</h2>
              <Input placeholder="Full name" />
              <Input placeholder="Email" type="email" />
              <Button>Save changes</Button>
            </div>
          )}
          {tab !== 'Profile' && (
            <div className="text-sm text-muted-foreground">{tab} configuration UI coming up — backed by /api/settings.</div>
          )}
        </div>
      </div>
    </div>
  );
}

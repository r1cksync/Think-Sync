'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { api } from '@/lib/api';

interface Prefs {
  emailRecap: boolean;
  emailFollowups: boolean;
  emailWeeklyDigest: boolean;
  inAppMentions: boolean;
  inAppAgentResults: boolean;
}

const ROWS: { key: keyof Prefs; label: string; help: string; group: 'email' | 'inapp' }[] = [
  { key: 'emailRecap', label: 'Meeting recap email', help: 'Send a recap with chapters, decisions, and action items 5 minutes after each meeting.', group: 'email' },
  { key: 'emailFollowups', label: 'Action item follow-ups', help: 'Email me when an action item I own is approaching its due date.', group: 'email' },
  { key: 'emailWeeklyDigest', label: 'Weekly digest', help: 'A Monday-morning summary of the past week across all my meetings.', group: 'email' },
  { key: 'inAppMentions', label: '@mentions', help: 'Notify me when I am mentioned in a comment on a recap.', group: 'inapp' },
  { key: 'inAppAgentResults', label: 'Agent results', help: 'Notify me when an agent run finishes (JIRA tasks created, Slack posts, etc).', group: 'inapp' },
];

export default function NotificationsSettingsPage() {
  const [prefs, setPrefs] = useState<Prefs | null>(null);

  useEffect(() => {
    api.get('/api/notifications/preferences').then(({ data }) => setPrefs(data));
  }, []);

  async function update(key: keyof Prefs, value: boolean) {
    if (!prefs) return;
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    try {
      await api.put('/api/notifications/preferences', { [key]: value });
      toast.success('Preferences saved');
    } catch {
      toast.error('Failed to save');
      setPrefs(prefs);
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight">Notifications</h1>
        <p className="text-muted-foreground mt-1">Choose what we email you, and what shows up in your in-app inbox.</p>
      </div>

      {!prefs ? (
        <Card><CardContent className="p-6 space-y-3"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-1/2" /></CardContent></Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Email</CardTitle>
            <CardDescription>Sent to your work email. Unsubscribing here also stops one-off emails sent by agents you trigger.</CardDescription>
          </CardHeader>
          <CardContent className="divide-y">
            {ROWS.filter((r) => r.group === 'email').map((row) => (
              <div key={row.key} className="flex items-start justify-between gap-6 py-4">
                <div>
                  <Label htmlFor={row.key} className="font-medium">{row.label}</Label>
                  <p className="text-sm text-muted-foreground mt-1">{row.help}</p>
                </div>
                <Switch id={row.key} checked={prefs[row.key]} onCheckedChange={(v) => update(row.key, v)} />
              </div>
            ))}
            <Separator />
            <div className="pt-6">
              <h3 className="font-semibold mb-2">In-app</h3>
            </div>
            {ROWS.filter((r) => r.group === 'inapp').map((row) => (
              <div key={row.key} className="flex items-start justify-between gap-6 py-4">
                <div>
                  <Label htmlFor={row.key} className="font-medium">{row.label}</Label>
                  <p className="text-sm text-muted-foreground mt-1">{row.help}</p>
                </div>
                <Switch id={row.key} checked={prefs[row.key]} onCheckedChange={(v) => update(row.key, v)} />
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

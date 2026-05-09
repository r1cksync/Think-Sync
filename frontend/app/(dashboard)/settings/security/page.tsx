'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Shield, Lock, Globe, FileText, Save } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { api } from '@/lib/api';

interface SecurityConfig {
  ssoEnabled: boolean;
  ssoMetadataUrl: string;
  scimEnabled: boolean;
  scimToken: string | null;
  ipAllowList: string[];
  enforceSso: boolean;
  auditRetentionDays: number;
  sessionTimeoutMinutes: number;
}

export default function SecuritySettingsPage() {
  const [cfg, setCfg] = useState<SecurityConfig | null>(null);
  const [ipDraft, setIpDraft] = useState('');

  useEffect(() => { load(); }, []);
  async function load() {
    try {
      const { data } = await api.get('/api/settings/security');
      setCfg(data);
      setIpDraft((data.ipAllowList ?? []).join('\n'));
    } catch {
      // sane defaults if route not yet wired
      setCfg({
        ssoEnabled: false, ssoMetadataUrl: '', scimEnabled: false, scimToken: null,
        ipAllowList: [], enforceSso: false, auditRetentionDays: 365, sessionTimeoutMinutes: 480,
      });
    }
  }

  async function save() {
    if (!cfg) return;
    const ipAllowList = ipDraft.split('\n').map((l) => l.trim()).filter(Boolean);
    try {
      await api.put('/api/settings/security', { ...cfg, ipAllowList });
      toast.success('Security settings saved');
    } catch {
      toast.error('Save failed');
    }
  }

  async function rotateScimToken() {
    if (!confirm('Rotate the SCIM bearer token? Existing IdP sync jobs will fail until you update them.')) return;
    try {
      const { data } = await api.post('/api/settings/security/scim/rotate');
      setCfg((c) => c ? { ...c, scimToken: data.token } : c);
      toast.success('Token rotated. Copy it now.');
    } catch {
      toast.error('Rotation failed');
    }
  }

  if (!cfg) return null;

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight">Security & SSO</h1>
        <p className="text-muted-foreground mt-1">SAML, SCIM, IP allow-list, and audit retention.</p>
      </div>

      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2"><Shield className="h-4 w-4" />SAML SSO</CardTitle>
            <CardDescription>Federate authentication via your IdP (Okta, Azure AD, Google Workspace, JumpCloud).</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <Label htmlFor="sso">Enable SAML</Label>
              <Switch id="sso" checked={cfg.ssoEnabled} onCheckedChange={(v) => setCfg({ ...cfg, ssoEnabled: v })} />
            </div>
            <div>
              <Label className="text-xs">IdP metadata URL</Label>
              <Input value={cfg.ssoMetadataUrl} onChange={(e) => setCfg({ ...cfg, ssoMetadataUrl: e.target.value })} placeholder="https://idp.example.com/app/saml/metadata" />
            </div>
            <div className="flex items-center justify-between">
              <div>
                <Label htmlFor="enforce">Require SSO for all users</Label>
                <p className="text-xs text-muted-foreground">Disables password login org-wide. Service accounts use API keys.</p>
              </div>
              <Switch id="enforce" checked={cfg.enforceSso} onCheckedChange={(v) => setCfg({ ...cfg, enforceSso: v })} disabled={!cfg.ssoEnabled} />
            </div>
          </CardContent>
        </Card>
      </motion.div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2"><FileText className="h-4 w-4" />SCIM provisioning</CardTitle>
          <CardDescription>Auto-provision and de-provision users from your directory.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <Label htmlFor="scim">Enable SCIM endpoint</Label>
            <Switch id="scim" checked={cfg.scimEnabled} onCheckedChange={(v) => setCfg({ ...cfg, scimEnabled: v })} />
          </div>
          {cfg.scimEnabled && (
            <>
              <div>
                <Label className="text-xs">SCIM endpoint URL</Label>
                <code className="block text-xs font-mono bg-muted rounded px-3 py-2 mt-1">https://api.thinksync.app/scim/v2</code>
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-xs">Bearer token</Label>
                  <code className="block text-xs font-mono">{cfg.scimToken ?? '—'}</code>
                </div>
                <Button variant="outline" size="sm" onClick={rotateScimToken}>Rotate</Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2"><Globe className="h-4 w-4" />IP allow-list</CardTitle>
          <CardDescription>Restrict the dashboard and public API to specific CIDRs. Leave empty to allow all.</CardDescription>
        </CardHeader>
        <CardContent>
          <Textarea
            rows={5}
            value={ipDraft}
            onChange={(e) => setIpDraft(e.target.value)}
            placeholder="10.0.0.0/8&#10;192.168.1.0/24&#10;203.0.113.42/32"
            className="font-mono text-sm"
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2"><Lock className="h-4 w-4" />Sessions & audit</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label className="text-xs">Session timeout (minutes)</Label>
              <Input type="number" min={15} max={43_200} value={cfg.sessionTimeoutMinutes} onChange={(e) => setCfg({ ...cfg, sessionTimeoutMinutes: Number(e.target.value) })} />
            </div>
            <div>
              <Label className="text-xs">Audit log retention (days)</Label>
              <Input type="number" min={30} max={2555} value={cfg.auditRetentionDays} onChange={(e) => setCfg({ ...cfg, auditRetentionDays: Number(e.target.value) })} />
              <p className="text-[10px] text-muted-foreground mt-1">Enterprise plans support up to 7 years.</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2">
        <Badge variant="outline">SOC 2 Type II</Badge>
        <Badge variant="outline">GDPR</Badge>
        <Badge variant="outline">HIPAA-ready</Badge>
        <Button onClick={save}><Save className="mr-2 h-4 w-4" />Save</Button>
      </div>
    </div>
  );
}

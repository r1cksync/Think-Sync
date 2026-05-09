'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { api } from '@/lib/api';

export default function SignupPage() {
  const router = useRouter();
  const [step, setStep] = useState<'form' | 'confirm'>('form');
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [orgName, setOrgName] = useState('');
  const [code, setCode] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post('/api/auth/signup', { email, password, fullName: name, orgName });
      toast.success('Check your email for the verification code');
      setStep('confirm');
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Signup failed');
    } finally {
      setLoading(false);
    }
  }

  async function confirm(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post('/api/auth/confirm', { email, code });
      toast.success('Email confirmed — sign in to continue');
      router.push('/login');
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Invalid code');
    } finally {
      setLoading(false);
    }
  }

  async function resend() {
    try {
      await api.post('/api/auth/resend-code', { email });
      toast.success('Code resent');
    } catch {
      toast.error('Could not resend code');
    }
  }

  return (
    <div className="relative min-h-screen flex items-center justify-center p-6 overflow-hidden">
      <div className="absolute inset-0 mesh-bg opacity-30" />
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
        <Card className="w-full max-w-md glass-strong">
          <CardHeader className="text-center">
            <Link href="/" className="mx-auto flex items-center gap-2 font-display text-xl font-bold mb-2">
              <span className="h-8 w-8 rounded-lg bg-gradient-to-br from-thinksync-violet to-thinksync-aqua" />
              ThinkSync
            </Link>
            <CardTitle>{step === 'form' ? 'Create your account' : 'Verify your email'}</CardTitle>
            <CardDescription>
              {step === 'form'
                ? 'Start with 5 free meetings — no credit card required.'
                : `We sent a 6-digit code to ${email}.`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {step === 'form' ? (
              <form onSubmit={submit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Full name</Label>
                  <Input id="name" value={name} onChange={(e) => setName(e.target.value)} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="org">Organization name</Label>
                  <Input id="org" value={orgName} onChange={(e) => setOrgName(e.target.value)} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Work email</Label>
                  <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <Input id="password" type="password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required />
                  <p className="text-xs text-muted-foreground">At least 10 characters with one number, one upper- and one lower-case letter.</p>
                </div>
                <Button type="submit" size="lg" className="w-full" disabled={loading}>
                  {loading ? 'Creating account...' : 'Create account'}
                </Button>
                <p className="text-center text-sm text-muted-foreground">
                  Already have an account? <Link className="underline" href="/login">Sign in</Link>
                </p>
              </form>
            ) : (
              <form onSubmit={confirm} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="code">Verification code</Label>
                  <Input id="code" inputMode="numeric" pattern="[0-9]*" value={code} onChange={(e) => setCode(e.target.value)} required />
                </div>
                <Button type="submit" size="lg" className="w-full" disabled={loading}>
                  {loading ? 'Confirming...' : 'Confirm email'}
                </Button>
                <button type="button" onClick={resend} className="block w-full text-center text-sm text-muted-foreground underline">
                  Resend code
                </button>
              </form>
            )}
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}

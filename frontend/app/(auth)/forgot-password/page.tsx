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

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');

  async function request(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post('/api/auth/forgot-password', { email });
      toast.success('Check your email for a reset code');
      setStep('reset');
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Could not start reset');
    } finally {
      setLoading(false);
    }
  }

  async function reset(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post('/api/auth/reset-password', { email, code, password });
      toast.success('Password reset — sign in with your new password');
      router.push('/login');
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Reset failed');
    } finally {
      setLoading(false);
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
            <CardTitle>{step === 'request' ? 'Reset your password' : 'Set a new password'}</CardTitle>
            <CardDescription>
              {step === 'request'
                ? "Enter your email and we'll send a reset code."
                : `Enter the code we sent to ${email} and a new password.`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {step === 'request' ? (
              <form onSubmit={request} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                </div>
                <Button type="submit" size="lg" className="w-full" disabled={loading}>
                  {loading ? 'Sending...' : 'Send reset code'}
                </Button>
                <p className="text-center text-sm text-muted-foreground">
                  Remembered it? <Link className="underline" href="/login">Sign in</Link>
                </p>
              </form>
            ) : (
              <form onSubmit={reset} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="code">Reset code</Label>
                  <Input id="code" inputMode="numeric" pattern="[0-9]*" value={code} onChange={(e) => setCode(e.target.value)} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">New password</Label>
                  <Input id="password" type="password" minLength={10} value={password} onChange={(e) => setPassword(e.target.value)} required />
                </div>
                <Button type="submit" size="lg" className="w-full" disabled={loading}>
                  {loading ? 'Resetting...' : 'Reset password'}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}

'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { CalendarDays, BarChart3, Users, Plug, Bot, FileText, Settings, LayoutDashboard, CreditCard } from 'lucide-react';
import { useAuth } from '@/lib/store';
import { cn, initials } from '@/lib/utils';
import { CommandPalette } from '@/components/command-palette';
import { NotificationsBell } from '@/components/notifications-bell';

const NAV = [
  { href: '/meetings', label: 'Meetings', icon: CalendarDays },
  { href: '/reports', label: 'Reports', icon: FileText },
  { href: '/analytics', label: 'Analytics', icon: BarChart3 },
  { href: '/agents', label: 'Agents', icon: Bot },
  { href: '/integrations', label: 'Integrations', icon: Plug },
  { href: '/members', label: 'Members', icon: Users },
  { href: '/billing', label: 'Billing', icon: CreditCard },
  { href: '/settings', label: 'Settings', icon: Settings },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, clear } = useAuth();

  useEffect(() => {
    if (typeof window !== 'undefined' && !window.localStorage.getItem('thinksync.token')) {
      router.replace('/login');
    }
  }, [router]);

  return (
    <div className="flex min-h-screen">
      <aside className="hidden lg:flex w-64 flex-col border-r bg-card/50 backdrop-blur sticky top-0 h-screen">
        <div className="p-6">
          <Link href="/meetings" className="flex items-center gap-2 font-display text-lg font-bold">
            <span className="h-7 w-7 rounded-lg bg-gradient-to-br from-thinksync-violet to-thinksync-aqua" />
            ThinkSync
          </Link>
        </div>
        <nav className="flex-1 px-3 space-y-1">
          {NAV.map((item) => {
            const active = pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
                  active ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
                {active && (
                  <motion.span layoutId="nav-indicator" className="ml-auto h-1.5 w-1.5 rounded-full bg-primary" />
                )}
              </Link>
            );
          })}
        </nav>
        <div className="p-4 border-t">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-full bg-gradient-to-br from-thinksync-violet to-thinksync-azure flex items-center justify-center text-white text-sm font-semibold">
              {user ? initials(user.fullName) : '··'}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium truncate">{user?.fullName ?? 'Signed in'}</div>
              <button onClick={() => { clear(); router.push('/login'); }} className="text-xs text-muted-foreground hover:text-foreground">
                Sign out
              </button>
            </div>
          </div>
        </div>
      </aside>
      <main className="flex-1 min-w-0">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-end gap-2 border-b bg-background/80 backdrop-blur px-6">
          <button
            onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }))}
            className="hidden md:flex items-center gap-2 rounded-md border bg-muted/40 px-3 py-1.5 text-xs text-muted-foreground hover:bg-muted transition-colors"
          >
            <span>Search…</span>
            <kbd className="rounded bg-background px-1.5 py-0.5 text-[10px] font-mono border">⌘K</kbd>
          </button>
          <NotificationsBell />
        </header>
        <div className="p-6">{children}</div>
      </main>
      <CommandPalette />
    </div>
  );
}

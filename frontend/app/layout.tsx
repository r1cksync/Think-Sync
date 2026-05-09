import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import { Providers } from '@/components/providers';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-mono', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'ThinkSync — AI meeting intelligence', template: '%s · ThinkSync' },
  description:
    'ThinkSync joins your meetings, transcribes and analyzes them in real time, and drives 60+ AI agents to automate every follow-through.',
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? 'https://thinksync.ai'),
  openGraph: { type: 'website', siteName: 'ThinkSync' },
  twitter: { card: 'summary_large_image', creator: '@thinksync' },
  icons: { icon: '/favicon.ico' },
};

export const viewport: Viewport = {
  themeColor: [{ media: '(prefers-color-scheme: dark)', color: '#0B0B14' }, { media: '(prefers-color-scheme: light)', color: '#F5F5FA' }],
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${mono.variable}`} suppressHydrationWarning>
      <body className="min-h-screen font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

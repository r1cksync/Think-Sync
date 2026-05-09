import Link from 'next/link';
import { SITE } from '@/lib/constants';

const COLS = [
  { title: 'Product', links: [['Agents', '#agents'], ['Analytics', '#analytics'], ['Integrations', '#integrations'], ['Pricing', '#pricing']] },
  { title: 'Company', links: [['About', '/about'], ['Blog', '/blog'], ['Careers', '/careers'], ['Contact', '/contact']] },
  { title: 'Legal', links: [['Privacy', '/privacy'], ['Terms', '/terms'], ['Security', '/security'], ['DPA', '/dpa']] },
];

export function LandingFooter() {
  return (
    <footer className="border-t bg-background">
      <div className="container py-16 grid md:grid-cols-4 gap-10">
        <div>
          <Link href="/" className="flex items-center gap-2 font-display text-lg font-bold">
            <span className="h-7 w-7 rounded-lg bg-gradient-to-br from-thinksync-violet to-thinksync-aqua" />
            {SITE.name}
          </Link>
          <p className="mt-4 text-sm text-muted-foreground max-w-xs">{SITE.description}</p>
        </div>
        {COLS.map((c) => (
          <div key={c.title}>
            <h4 className="font-semibold mb-4">{c.title}</h4>
            <ul className="space-y-2 text-sm text-muted-foreground">
              {c.links.map(([label, href]) => (
                <li key={label}>
                  <Link href={href as string} className="hover:text-foreground">{label}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t">
        <div className="container py-6 flex flex-col md:flex-row items-center justify-between text-xs text-muted-foreground">
          <span>© {new Date().getFullYear()} ThinkSync, Inc. All rights reserved.</span>
          <span className="font-mono">v0.1.0 · Built on AWS</span>
        </div>
      </div>
    </footer>
  );
}

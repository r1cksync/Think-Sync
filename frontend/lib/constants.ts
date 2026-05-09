export const SITE = {
  name: 'ThinkSync',
  tagline: 'Meetings that finish themselves.',
  description:
    'ThinkSync joins your Google Meet, Zoom, and Teams calls, transcribes and analyzes them in real time, and drives 60+ AI agents that turn every conversation into shipped work.',
} as const;

export const NAV_LINKS = [
  { href: '#product', label: 'Product' },
  { href: '#agents', label: 'Agents' },
  { href: '#analytics', label: 'Analytics' },
  { href: '#integrations', label: 'Integrations' },
  { href: '#pricing', label: 'Pricing' },
] as const;

export const STAT_CARDS = [
  { label: 'Meetings analyzed', value: '12.4M+' },
  { label: 'AI agents shipped', value: '60+' },
  { label: 'Hours saved monthly', value: '4.2M' },
  { label: 'Integrations', value: '40+' },
] as const;

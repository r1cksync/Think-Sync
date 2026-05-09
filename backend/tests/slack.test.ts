import { describe, it, expect } from 'vitest';
import { _internal } from '../src/services/slack';

const { buildSummaryBlocks } = _internal;

describe('Slack summary blocks', () => {
  const base = {
    meetingId: 'm1',
    title: 'Q2 Planning',
    durationSec: 2700,
    participantCount: 5,
    topThemes: ['Revenue targets', 'Hiring plan'],
    actionItems: [
      { title: 'Draft OKRs', assigneeName: 'Alex' },
      { title: 'Update forecast', assigneeName: null },
    ],
    recapUrl: 'https://app.thinksync.io/m/1',
  };

  it('renders header / fields / themes / actions / button', () => {
    const blocks = buildSummaryBlocks(base);
    expect(blocks[0].type).toBe('header');
    expect(blocks.find((b) => b.type === 'actions')).toBeTruthy();
    const text = JSON.stringify(blocks);
    expect(text).toContain('Q2 Planning');
    expect(text).toContain('45 min');
    expect(text).toContain('Draft OKRs');
    expect(text).toContain('Revenue targets');
  });

  it('truncates more than 8 action items with overflow note', () => {
    const many = { ...base, actionItems: Array.from({ length: 12 }, (_, i) => ({ title: `t${i}`, assigneeName: null })) };
    const blocks = buildSummaryBlocks(many);
    expect(JSON.stringify(blocks)).toContain('_+4 more_');
  });

  it('omits themes block when empty', () => {
    const blocks = buildSummaryBlocks({ ...base, topThemes: [] });
    expect(JSON.stringify(blocks)).not.toContain('Top themes');
  });

  it('truncates header to 150 chars', () => {
    const blocks = buildSummaryBlocks({ ...base, title: 'x'.repeat(300) });
    const header = blocks[0] as { text: { text: string } };
    expect(header.text.text.length).toBeLessThanOrEqual(150);
  });
});

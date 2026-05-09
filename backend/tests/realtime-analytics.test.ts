import { describe, it, expect } from 'vitest';
import { _internal } from '../src/services/realtime-analytics';

const { sentimentFromText, engagementFromWindow, readScore, detectMonologueSpeaker } = _internal;

const u = (speaker: string, text: string, durMs: number, isPartial = false) => ({
  speakerLabel: speaker,
  text,
  startMs: 0,
  endMs: durMs,
  isPartial,
  receivedAt: Date.now(),
});

describe('realtime analytics scoring', () => {
  it('returns neutral 50 for empty window', () => {
    expect(sentimentFromText([])).toBe(50);
  });

  it('skews positive when positive words dominate', () => {
    const w = [u('A', 'great absolutely love excellent', 1000), u('B', 'yes agree perfect', 1000)];
    expect(sentimentFromText(w)).toBeGreaterThan(80);
  });

  it('skews negative when negative words dominate', () => {
    const w = [u('A', 'no never terrible awful frustrating', 1000), u('B', "don't can't won't", 1000)];
    expect(sentimentFromText(w)).toBeLessThan(20);
  });

  it('engagement rewards multi-speaker activity', () => {
    const solo = Array.from({ length: 20 }, () => u('A', 'word '.repeat(10), 1500));
    const multi = [
      ...Array.from({ length: 8 }, () => u('A', 'word '.repeat(10), 1500)),
      ...Array.from({ length: 8 }, () => u('B', 'word '.repeat(10), 1500)),
      ...Array.from({ length: 4 }, () => u('C', 'word '.repeat(10), 1500)),
    ];
    expect(engagementFromWindow(multi)).toBeGreaterThan(engagementFromWindow(solo));
  });

  it('engagement is 0 for empty window', () => {
    expect(engagementFromWindow([])).toBe(0);
  });

  it('readScore is high when speakers are balanced', () => {
    const balanced = [u('A', 'x', 5000), u('B', 'x', 5000), u('C', 'x', 5000)];
    const skewed = [u('A', 'x', 50000), u('B', 'x', 1000)];
    expect(readScore(balanced)).toBeGreaterThan(readScore(skewed));
  });

  it('detects monologue when one speaker exceeds 75% over >30s', () => {
    const w = [u('A', 'x', 40000), u('B', 'x', 5000)];
    expect(detectMonologueSpeaker(w)).toBe('A');
  });

  it('does not flag monologue under 30s total', () => {
    const w = [u('A', 'x', 8000), u('B', 'x', 1000)];
    expect(detectMonologueSpeaker(w)).toBeNull();
  });
});

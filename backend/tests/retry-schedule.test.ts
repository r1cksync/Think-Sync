import { describe, it, expect } from 'vitest';

// Pure helper: replicates the exponential backoff policy used by the dispatcher.
const RETRY_DELAYS_SEC = [60, 300, 900, 3_600, 14_400, 86_400];

function nextRetry(attempt: number): number | null {
  if (attempt >= RETRY_DELAYS_SEC.length) return null;
  return RETRY_DELAYS_SEC[attempt];
}

describe('webhook retry schedule', () => {
  it('returns the right delay per attempt', () => {
    expect(nextRetry(0)).toBe(60);
    expect(nextRetry(1)).toBe(300);
    expect(nextRetry(2)).toBe(900);
    expect(nextRetry(3)).toBe(3600);
    expect(nextRetry(4)).toBe(14_400);
    expect(nextRetry(5)).toBe(86_400);
  });

  it('returns null after exhausting retries', () => {
    expect(nextRetry(6)).toBeNull();
    expect(nextRetry(99)).toBeNull();
  });

  it('grows monotonically', () => {
    for (let i = 1; i < RETRY_DELAYS_SEC.length; i++) {
      expect(RETRY_DELAYS_SEC[i]).toBeGreaterThan(RETRY_DELAYS_SEC[i - 1]);
    }
  });

  it('caps at 24 hours', () => {
    expect(RETRY_DELAYS_SEC[RETRY_DELAYS_SEC.length - 1]).toBe(86_400);
  });
});

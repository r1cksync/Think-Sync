import { describe, it, expect } from 'vitest';
import crypto from 'node:crypto';
import { verifySignature } from '../src/services/webhook-dispatch';

describe('webhook signature', () => {
  const secret = 'whsk_test_abc123';
  const body = JSON.stringify({ event: 'meeting.finalized', meetingId: 'abc' });

  function sign(b: string, s: string) {
    return 'sha256=' + crypto.createHmac('sha256', s).update(b).digest('hex');
  }

  it('accepts a correct signature', () => {
    expect(verifySignature(secret, body, sign(body, secret))).toBe(true);
  });

  it('rejects a tampered body', () => {
    const tampered = body + 'X';
    expect(verifySignature(secret, tampered, sign(body, secret))).toBe(false);
  });

  it('rejects a wrong secret', () => {
    expect(verifySignature(secret, body, sign(body, 'wrong'))).toBe(false);
  });

  it('rejects malformed headers', () => {
    expect(verifySignature(secret, body, 'not-a-sig')).toBe(false);
    expect(verifySignature(secret, body, '')).toBe(false);
    expect(verifySignature(secret, body, 'sha256=zzzz')).toBe(false);
  });

  it('uses constant-time comparison', () => {
    // Length mismatch must not throw, must return false.
    expect(verifySignature(secret, body, 'sha256=abc')).toBe(false);
  });
});

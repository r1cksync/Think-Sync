import { describe, it, expect, vi } from 'vitest';
import { ThinkSync, ThinkSyncError } from '../src/index';

function fakeFetch(handler: (url: string, init: RequestInit) => Promise<Response> | Response) {
  return vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => handler(String(url), init ?? {}));
}

describe('ThinkSync SDK', () => {
  it('attaches Authorization, X-Org-Id, and JSON body', async () => {
    const fetch = fakeFetch(async (url, init) => {
      expect(url).toBe('https://api.thinksync.app/v1/agents/sales-call-coach/run');
      expect((init.headers as Headers).get('Authorization')).toBe('Bearer tsk_abc');
      expect((init.headers as Headers).get('X-Org-Id')).toBe('org_1');
      expect(JSON.parse(init.body as string)).toEqual({ input: { foo: 1 } });
      return new Response(JSON.stringify({ id: 'run_1', agentSlug: 'sales-call-coach', status: 'QUEUED', trigger: 'api', input: {}, output: null, errorMessage: null, startedAt: '2026-05-01T00:00:00Z', finishedAt: null }), { status: 202 });
    });
    const ts = new ThinkSync({ apiKey: 'tsk_abc', orgId: 'org_1', fetch: fetch as unknown as typeof globalThis.fetch });
    const run = await ts.agents.run('sales-call-coach', { input: { foo: 1 } });
    expect(run.id).toBe('run_1');
  });

  it('throws ThinkSyncError on non-2xx', async () => {
    const fetch = fakeFetch(async () => new Response(JSON.stringify({ error: 'invalid_token' }), { status: 401 }));
    const ts = new ThinkSync({ apiKey: 'tsk_x', fetch: fetch as unknown as typeof globalThis.fetch });
    await expect(ts.meetings.list()).rejects.toBeInstanceOf(ThinkSyncError);
  });

  it('paginates via iter()', async () => {
    let call = 0;
    const fetch = fakeFetch(async () => {
      call += 1;
      if (call === 1) return new Response(JSON.stringify({ items: [{ id: 'a' }, { id: 'b' }], nextCursor: 'c2' }), { status: 200 });
      return new Response(JSON.stringify({ items: [{ id: 'c' }], nextCursor: null }), { status: 200 });
    });
    const ts = new ThinkSync({ apiKey: 'tsk_x', fetch: fetch as unknown as typeof globalThis.fetch });
    const ids: string[] = [];
    for await (const m of ts.meetings.iter()) ids.push(m.id);
    expect(ids).toEqual(['a', 'b', 'c']);
  });

  it('verifies a valid webhook signature', async () => {
    const { createHmac } = await import('node:crypto');
    const body = '{"event":"meeting.ready"}';
    const t = Math.floor(Date.now() / 1000);
    const sig = createHmac('sha256', 'whsec').update(`${t}.${body}`).digest('hex');
    expect(await ThinkSync.verifyWebhook(body, `t=${t},v1=${sig}`, 'whsec')).toBe(true);
    expect(await ThinkSync.verifyWebhook(body, `t=${t},v1=${'0'.repeat(sig.length)}`, 'whsec')).toBe(false);
  });

  it('rejects requests without apiKey', () => {
    expect(() => new ThinkSync({ apiKey: '' })).toThrow();
  });
});

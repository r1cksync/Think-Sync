/**
 * ThinkSync v1 SDK — minimal, promise-based, zero runtime deps.
 *
 *   import { ThinkSync } from '@thinksync/sdk';
 *   const ts = new ThinkSync({ apiKey: process.env.THINKSYNC_API_KEY! });
 *   const meetings = await ts.meetings.list();
 */

export interface ClientOptions {
  /** Bearer token issued under Settings → API keys (starts with `tsk_`). */
  apiKey: string;
  /** Override the API host. Defaults to `https://api.thinksync.app`. */
  baseUrl?: string;
  /** Override the org context (only needed for multi-org users). */
  orgId?: string;
  /** Custom fetch impl (for Node <18 / tests / proxies). */
  fetch?: typeof fetch;
  /** Request timeout in ms. Defaults to 30s. */
  timeoutMs?: number;
}

export class ThinkSyncError extends Error {
  constructor(public status: number, public code: string, message: string, public detail?: unknown) {
    super(message);
    this.name = 'ThinkSyncError';
  }
}

interface RequestInitWithBody extends Omit<RequestInit, 'body'> { body?: unknown }

class HttpClient {
  constructor(private opts: Required<Pick<ClientOptions, 'apiKey' | 'baseUrl' | 'timeoutMs'>> & ClientOptions) {}

  async request<T>(method: string, path: string, init: RequestInitWithBody = {}): Promise<T> {
    const url = `${this.opts.baseUrl}${path}`;
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${this.opts.apiKey}`);
    headers.set('Accept', 'application/json');
    if (this.opts.orgId) headers.set('X-Org-Id', this.opts.orgId);
    if (init.body !== undefined) headers.set('Content-Type', 'application/json');

    const f = this.opts.fetch ?? fetch;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.opts.timeoutMs);
    try {
      const res = await f(url, {
        method,
        headers,
        body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
        signal: controller.signal,
      });
      const text = await res.text();
      const parsed = text ? JSON.parse(text) : null;
      if (!res.ok) {
        throw new ThinkSyncError(res.status, parsed?.error ?? 'http_error', parsed?.message ?? res.statusText, parsed);
      }
      return parsed as T;
    } finally {
      clearTimeout(timer);
    }
  }
}

// ---- Types (kept minimal — extend as the API stabilizes) -------------------

export interface Meeting {
  id: string;
  title: string;
  status: 'SCHEDULED' | 'LIVE' | 'PROCESSING' | 'READY' | 'FAILED' | 'CANCELLED';
  platform: 'GOOGLE_MEET' | 'ZOOM' | 'TEAMS';
  scheduledStart: string | null;
  durationSec: number | null;
}

export interface ActionItem {
  id: string;
  title: string;
  description: string | null;
  status: 'OPEN' | 'IN_PROGRESS' | 'DONE' | 'DROPPED';
  dueDate: string | null;
  assigneeName: string | null;
}

export interface AgentRun {
  id: string;
  agentSlug: string;
  status: 'QUEUED' | 'RUNNING' | 'AWAITING_HUMAN' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED';
  trigger: string;
  input: unknown;
  output: unknown;
  errorMessage: string | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface Page<T> { items: T[]; nextCursor: string | null }

// ---- Resource namespaces ---------------------------------------------------

class MeetingsResource {
  constructor(private http: HttpClient) {}
  list(params: { limit?: number; cursor?: string; status?: string } = {}): Promise<Page<Meeting>> {
    const q = new URLSearchParams();
    if (params.limit) q.set('limit', String(params.limit));
    if (params.cursor) q.set('cursor', params.cursor);
    if (params.status) q.set('status', params.status);
    const qs = q.toString();
    return this.http.request('GET', `/v1/meetings${qs ? `?${qs}` : ''}`);
  }
  get(id: string): Promise<Meeting & { analytics: unknown; chapters: unknown[]; actionItems: ActionItem[]; keyQuestions: unknown[] }> {
    return this.http.request('GET', `/v1/meetings/${encodeURIComponent(id)}`);
  }
  /** Iterate all pages lazily. */
  async *iter(params: { status?: string } = {}): AsyncGenerator<Meeting> {
    let cursor: string | undefined;
    do {
      const page: Page<Meeting> = await this.list({ ...params, cursor });
      for (const m of page.items) yield m;
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
  }
}

class ActionItemsResource {
  constructor(private http: HttpClient) {}
  list(params: { status?: 'OPEN' | 'IN_PROGRESS' | 'DONE' | 'DROPPED' | 'all' } = {}): Promise<{ items: ActionItem[] }> {
    const qs = params.status ? `?status=${params.status}` : '';
    return this.http.request('GET', `/v1/action-items${qs}`);
  }
  update(id: string, body: { status: ActionItem['status'] }): Promise<ActionItem> {
    return this.http.request('PATCH', `/v1/action-items/${encodeURIComponent(id)}`, { body });
  }
}

class AgentsResource {
  constructor(private http: HttpClient) {}
  /** Trigger an agent run. Returns 202 with the queued run object. */
  run(slug: string, body: { meetingId?: string; input: unknown }): Promise<AgentRun> {
    return this.http.request('POST', `/v1/agents/${encodeURIComponent(slug)}/run`, { body });
  }
  getRun(id: string): Promise<AgentRun> {
    return this.http.request('GET', `/v1/agent-runs/${encodeURIComponent(id)}`);
  }
  /** Poll until the run reaches a terminal state. */
  async waitForRun(id: string, opts: { intervalMs?: number; timeoutMs?: number } = {}): Promise<AgentRun> {
    const interval = opts.intervalMs ?? 2_000;
    const deadline = Date.now() + (opts.timeoutMs ?? 5 * 60_000);
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const run = await this.getRun(id);
      if (run.status === 'SUCCEEDED' || run.status === 'FAILED' || run.status === 'CANCELLED') return run;
      if (Date.now() > deadline) throw new ThinkSyncError(408, 'timeout', `Run ${id} did not finish before timeout`);
      await new Promise((r) => setTimeout(r, interval));
    }
  }
}

// ---- Top-level client -------------------------------------------------------

export class ThinkSync {
  readonly meetings: MeetingsResource;
  readonly actionItems: ActionItemsResource;
  readonly agents: AgentsResource;

  constructor(opts: ClientOptions) {
    if (!opts.apiKey) throw new Error('ThinkSync: apiKey is required');
    const http = new HttpClient({
      apiKey: opts.apiKey,
      baseUrl: (opts.baseUrl ?? 'https://api.thinksync.app').replace(/\/$/, ''),
      timeoutMs: opts.timeoutMs ?? 30_000,
      orgId: opts.orgId,
      fetch: opts.fetch,
    });
    this.meetings = new MeetingsResource(http);
    this.actionItems = new ActionItemsResource(http);
    this.agents = new AgentsResource(http);
  }

  /**
   * Verify a webhook signature. ThinkSync signs payloads as
   * `t=<unix>,v1=<hmac-sha256>` — the same scheme as Stripe.
   *
   * Available in Node.js environments only (uses `node:crypto`).
   */
  static async verifyWebhook(rawBody: string, header: string, secret: string, toleranceSec = 300): Promise<boolean> {
    const parts = Object.fromEntries(header.split(',').map((kv) => kv.split('='))) as { t?: string; v1?: string };
    if (!parts.t || !parts.v1) return false;
    const ts = Number(parts.t);
    if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > toleranceSec) return false;
    const crypto = await import('node:crypto');
    const expected = crypto.createHmac('sha256', secret).update(`${parts.t}.${rawBody}`).digest('hex');
    if (expected.length !== parts.v1.length) return false;
    const a = new Uint8Array(Buffer.from(expected, 'utf8'));
    const b = new Uint8Array(Buffer.from(parts.v1, 'utf8'));
    return crypto.timingSafeEqual(a, b);
  }
}

export default ThinkSync;

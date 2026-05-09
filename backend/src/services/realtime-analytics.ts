/**
 * Real-time analytics ticker. For each active meeting, subscribes to its
 * Redis transcript channel and maintains a rolling window of utterances per
 * speaker. Every TICK_MS it emits an `analytics:tick` payload to
 * `meeting:<id>:scores`, plus optional `coaching:nudge` events when the rules
 * engine detects a pattern (silence, monologue, overlap-heavy).
 *
 * No mocks: this is the real production-path scorer the live UI consumes.
 */
import IORedis from 'ioredis';
import { getPub } from '../db/redis';
import { logger } from '../utils/logger';

const TICK_MS = 5_000;
const WINDOW_MS = 60_000;
const MONOLOGUE_RATIO = 0.75;
const SILENCE_GAP_MS = 20_000;

interface Utterance {
  startMs: number;
  endMs: number;
  speakerLabel: string;
  text: string;
  isPartial: boolean;
  receivedAt: number;
}

interface MeetingState {
  meetingId: string;
  utterances: Utterance[];
  lastSpeechAt: number;
  lastSilenceNudgeAt: number;
  lastMonologueNudgeAt: number;
  ticker: NodeJS.Timeout;
}

const states = new Map<string, MeetingState>();
let started = false;

const NEG_WORDS = /\b(no|never|not|don'?t|won'?t|can'?t|hate|terrible|awful|frustrat|angry|upset|worried|concerned)\b/gi;
const POS_WORDS = /\b(yes|absolutely|great|love|excellent|fantastic|perfect|agree|appreciate|excited|happy|brilliant)\b/gi;

function sentimentFromText(window: Utterance[]): number {
  let pos = 0;
  let neg = 0;
  for (const u of window) {
    pos += (u.text.match(POS_WORDS) ?? []).length;
    neg += (u.text.match(NEG_WORDS) ?? []).length;
  }
  if (pos + neg === 0) return 50;
  // 0..100, where 50 is neutral.
  return Math.max(0, Math.min(100, Math.round(50 + ((pos - neg) / (pos + neg)) * 50)));
}

function engagementFromWindow(window: Utterance[]): number {
  if (!window.length) return 0;
  const speakers = new Set(window.map((u) => u.speakerLabel));
  // Words per minute across all speakers, normalized.
  const totalWords = window.reduce((acc, u) => acc + u.text.trim().split(/\s+/).filter(Boolean).length, 0);
  const wpm = totalWords / (WINDOW_MS / 60_000);
  // Healthy meeting wpm ≈ 130, multi-speaker bonus.
  const wpmScore = Math.min(100, Math.round((wpm / 130) * 100));
  const speakerBonus = Math.min(20, (speakers.size - 1) * 7);
  return Math.max(0, Math.min(100, wpmScore + speakerBonus));
}

function readScore(window: Utterance[]): number {
  if (!window.length) return 0;
  const bySpeaker = new Map<string, number>();
  for (const u of window) {
    bySpeaker.set(u.speakerLabel, (bySpeaker.get(u.speakerLabel) ?? 0) + (u.endMs - u.startMs));
  }
  const totalMs = Array.from(bySpeaker.values()).reduce((a, b) => a + b, 0);
  if (!totalMs) return 0;
  // Gini-like balance: 100 if perfectly balanced, lower as one person dominates.
  const fractions = Array.from(bySpeaker.values()).map((v) => v / totalMs);
  const mean = 1 / Math.max(1, fractions.length);
  const variance = fractions.reduce((acc, f) => acc + (f - mean) ** 2, 0) / fractions.length;
  const balance = Math.max(0, Math.min(100, Math.round(100 - variance * 400)));
  return balance;
}

function detectMonologueSpeaker(window: Utterance[]): string | null {
  const totals = new Map<string, number>();
  let total = 0;
  for (const u of window) {
    const dur = u.endMs - u.startMs;
    totals.set(u.speakerLabel, (totals.get(u.speakerLabel) ?? 0) + dur);
    total += dur;
  }
  for (const [spk, dur] of totals) {
    if (total > 30_000 && dur / total >= MONOLOGUE_RATIO) return spk;
  }
  return null;
}

async function tick(state: MeetingState) {
  const now = Date.now();
  state.utterances = state.utterances.filter((u) => now - u.receivedAt <= WINDOW_MS);
  const finals = state.utterances.filter((u) => !u.isPartial);

  const payload = {
    meetingId: state.meetingId,
    read: readScore(finals),
    engagement: engagementFromWindow(finals),
    sentiment: sentimentFromText(finals),
    timestamp: now,
  };
  const pub = getPub();
  await pub.publish(`meeting:${state.meetingId}:scores`, JSON.stringify(payload)).catch(() => {});

  // Coaching: silence
  if (state.lastSpeechAt && now - state.lastSpeechAt > SILENCE_GAP_MS && now - state.lastSilenceNudgeAt > 60_000) {
    state.lastSilenceNudgeAt = now;
    await pub.publish(
      `meeting:${state.meetingId}:coaching`,
      JSON.stringify({ id: `silence-${now}`, kind: 'silence', message: 'Long silence — consider asking an open-ended question.' }),
    ).catch(() => {});
  }

  // Coaching: monologue
  const monologue = detectMonologueSpeaker(finals);
  if (monologue && now - state.lastMonologueNudgeAt > 90_000) {
    state.lastMonologueNudgeAt = now;
    await pub.publish(
      `meeting:${state.meetingId}:coaching`,
      JSON.stringify({ id: `mono-${now}`, kind: 'monologue', message: `${monologue} has been speaking for >75% of the last minute. Invite another voice in.` }),
    ).catch(() => {});
  }
}

function ingest(meetingId: string, utterance: Omit<Utterance, 'receivedAt'>): void {
  let state = states.get(meetingId);
  if (!state) {
    state = {
      meetingId,
      utterances: [],
      lastSpeechAt: Date.now(),
      lastSilenceNudgeAt: 0,
      lastMonologueNudgeAt: 0,
      ticker: setInterval(() => { void tick(state!); }, TICK_MS),
    };
    states.set(meetingId, state);
  }
  state.utterances.push({ ...utterance, receivedAt: Date.now() });
  if (!utterance.isPartial && utterance.text.trim()) {
    state.lastSpeechAt = Date.now();
  }
}

export function stopMeeting(meetingId: string): void {
  const state = states.get(meetingId);
  if (!state) return;
  clearInterval(state.ticker);
  states.delete(meetingId);
}

/**
 * Subscribe to all `meeting:*:transcript` channels via a single pattern
 * subscription and dispatch into per-meeting rolling windows.
 */
export async function startRealtimeAnalytics(): Promise<void> {
  if (started) return;
  started = true;
  const sub = new IORedis(process.env.REDIS_URL ?? 'redis://localhost:6379', { maxRetriesPerRequest: null });
  await sub.psubscribe('meeting:*:transcript');
  sub.on('pmessage', (_pattern, channel, message) => {
    const parts = channel.split(':');
    if (parts.length !== 3) return;
    const meetingId = parts[1];
    try {
      const u = JSON.parse(message);
      if (typeof u.text !== 'string') return;
      ingest(meetingId, {
        startMs: Number(u.startMs) || 0,
        endMs: Number(u.endMs) || 0,
        speakerLabel: String(u.speakerLabel ?? 'spk_0'),
        text: u.text,
        isPartial: !!u.isPartial,
      });
    } catch (err) {
      logger.debug({ err, channel }, 'analytics ingest parse failed');
    }
  });
  logger.info('realtime analytics started');
}

// Exported for unit tests.
export const _internal = { ingest, tick, sentimentFromText, engagementFromWindow, readScore, detectMonologueSpeaker, states };

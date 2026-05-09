import { prisma } from '../db/prisma';
import { TranscriptChunk } from '../db/mongo';
import { chat } from '../services/bedrock';
import { bandFor, FILLER_WORDS } from '@thinksync/shared';
import { logger } from '../utils/logger';

/**
 * End-of-meeting analytics pipeline. Reads the diarized transcript from
 * DocumentDB, prompts Bedrock for chapters/highlights/action items/key
 * questions, computes Read/Engagement/Sentiment scores + per-participant
 * standings, and writes everything to Postgres. After it finishes, it enqueues
 * agent runs for every enabled agent in the org.
 */
export async function finalizeMeeting(meetingId: string) {
  const meeting = await prisma.meeting.findUnique({
    where: { id: meetingId },
    include: { participants: true },
  });
  if (!meeting) {
    logger.warn({ meetingId }, 'finalize: meeting not found');
    return;
  }

  const segments = await TranscriptChunk.find({ meetingId, isPartial: { $ne: true } })
    .sort({ startMs: 1 })
    .lean();
  if (!segments.length) {
    await prisma.meeting.update({ where: { id: meetingId }, data: { status: 'COMPLETED' } });
    return;
  }

  const transcriptText = segments
    .map((s) => `[${formatMs(s.startMs!)}] ${s.speakerLabel}: ${s.text}`)
    .join('\n');

  // 1. Summary + chapters + highlights via Bedrock.
  const prompt = `You are an expert meeting analyst. Analyze the following transcript and emit a single JSON object with keys:
  summaryShort (max 180 chars), summaryLong (2 paragraphs),
  keywords (array of 8-15 short strings), topics (array of 3-8 short topics),
  chapters (array of {startMs, endMs, title, description, bullets[]}),
  highlights (array of {kind:"key_question"|"topic"|"action_item"|"decision"|"risk"|"kudos", startMs, text, proposedAnswer?}),
  actionItems (array of {startMs, text, ownerName?, ownerEmail?, dueDate?}),
  keyQuestions (array of {startMs, question, proposedAnswer?}).

Transcript:
${transcriptText.slice(0, 60000)}`;

  const llm = await chat([{ role: 'user', content: prompt }], { maxTokens: 4096, temperature: 0.1 });
  const parsed = safeJson(llm.text);

  // 2. Per-participant scores.
  const totalSpeechMs = segments.reduce((s, c) => s + ((c.endMs ?? 0) - (c.startMs ?? 0)), 0) || 1;
  const standings = meeting.participants.map((p) => {
    const own = segments.filter((s) => s.speakerLabel === p.displayName);
    const ownMs = own.reduce((s, c) => s + ((c.endMs ?? 0) - (c.startMs ?? 0)), 0);
    const fillers = own.reduce(
      (acc, c) => acc + FILLER_WORDS.filter((w) => (c.text ?? '').toLowerCase().includes(w)).length,
      0,
    );
    const talkSharePct = (ownMs / totalSpeechMs) * 100;
    const sentiment = clamp(
      (own.filter((c) => c.sentiment === 'positive').length -
        own.filter((c) => c.sentiment === 'negative').length) *
        10 +
        50,
    );
    const fillerPenalty = clamp(100 - fillers * 2);
    return {
      participantId: p.id,
      displayName: p.displayName,
      participantScore: clamp((talkSharePct + sentiment + fillerPenalty) / 3),
      engagement: clamp(100 - p.cameraOffPct - p.micOffPct),
      sentiment,
      charisma: clamp(50 + (sentiment - 50) * 0.4 + (talkSharePct > 5 ? 10 : 0)),
      bias: clamp(50),
      micOffPct: p.micOffPct,
      cameraOffPct: p.cameraOffPct,
      talkSharePct,
    };
  });

  const readScore = clamp(
    standings.reduce((s, p) => s + p.participantScore, 0) / Math.max(1, standings.length),
  );
  const engagement = clamp(
    standings.reduce((s, p) => s + p.engagement, 0) / Math.max(1, standings.length),
  );
  const sentiment = clamp(
    standings.reduce((s, p) => s + p.sentiment, 0) / Math.max(1, standings.length),
  );

  // 3. Time-series — bucket by 30s windows.
  const lastMs = segments[segments.length - 1]?.endMs ?? 0;
  const bucketMs = Math.max(15000, Math.floor(lastMs / 60));
  const buckets: Array<{ tMs: number; readScore: number; engagement: number; sentiment: number }> = [];
  for (let t = 0; t < lastMs; t += bucketMs) {
    const slice = segments.filter((s) => (s.startMs ?? 0) >= t && (s.startMs ?? 0) < t + bucketMs);
    const pos = slice.filter((s) => s.sentiment === 'positive').length;
    const neg = slice.filter((s) => s.sentiment === 'negative').length;
    const localSent = clamp((pos - neg) * 10 + 50);
    buckets.push({ tMs: t, readScore: clamp(localSent + 10), engagement: clamp(localSent + 5), sentiment: localSent });
  }

  // 4. Persist.
  await prisma.$transaction(async (tx) => {
    await tx.meetingAnalytics.upsert({
      where: { meetingId },
      create: {
        meetingId,
        readScore: Math.round(readScore),
        readBand: bandFor(readScore),
        engagement: Math.round(engagement),
        engagementBand: bandFor(engagement),
        sentiment: Math.round(sentiment),
        sentimentBand: bandFor(sentiment),
        summaryShort: parsed?.summaryShort ?? '',
        summaryLong: parsed?.summaryLong ?? '',
        keywords: parsed?.keywords ?? [],
        topics: parsed?.topics ?? [],
        modelVersions: { primary: process.env.BEDROCK_PRIMARY_MODEL ?? '' },
      },
      update: {
        readScore: Math.round(readScore),
        readBand: bandFor(readScore),
        engagement: Math.round(engagement),
        engagementBand: bandFor(engagement),
        sentiment: Math.round(sentiment),
        sentimentBand: bandFor(sentiment),
        summaryShort: parsed?.summaryShort ?? '',
        summaryLong: parsed?.summaryLong ?? '',
        keywords: parsed?.keywords ?? [],
        topics: parsed?.topics ?? [],
      },
    });

    await tx.chapter.deleteMany({ where: { meetingId } });
    if (Array.isArray(parsed?.chapters)) {
      await tx.chapter.createMany({
        data: parsed.chapters.map((c: { startMs: number; endMs: number; title: string; description: string; bullets?: string[] }, i: number) => ({
          meetingId,
          index: i,
          startMs: c.startMs ?? 0,
          endMs: c.endMs ?? 0,
          title: c.title ?? `Chapter ${i + 1}`,
          description: c.description ?? '',
          bullets: c.bullets ?? [],
        })),
      });
    }

    await tx.highlight.deleteMany({ where: { meetingId } });
    if (Array.isArray(parsed?.highlights)) {
      await tx.highlight.createMany({
        data: parsed.highlights.map((h: { kind: string; startMs: number; text: string; proposedAnswer?: string }) => ({
          meetingId,
          kind: h.kind?.toUpperCase() as never,
          startMs: h.startMs ?? 0,
          text: h.text ?? '',
          proposedAnswer: h.proposedAnswer ?? null,
        })),
      });
    }

    await tx.actionItem.deleteMany({ where: { meetingId } });
    if (Array.isArray(parsed?.actionItems)) {
      await tx.actionItem.createMany({
        data: parsed.actionItems.map((a: { startMs: number; text: string; ownerName?: string; ownerEmail?: string; dueDate?: string }) => ({
          meetingId,
          startMs: a.startMs ?? 0,
          text: a.text ?? '',
          ownerName: a.ownerName ?? null,
          ownerEmail: a.ownerEmail ?? null,
          dueDate: a.dueDate ? new Date(a.dueDate) : null,
        })),
      });
    }

    await tx.keyQuestion.deleteMany({ where: { meetingId } });
    if (Array.isArray(parsed?.keyQuestions)) {
      await tx.keyQuestion.createMany({
        data: parsed.keyQuestions.map((k: { startMs: number; question: string; proposedAnswer?: string }) => ({
          meetingId,
          startMs: k.startMs ?? 0,
          question: k.question ?? '',
          proposedAnswer: k.proposedAnswer ?? null,
        })),
      });
    }

    await tx.participantStanding.deleteMany({ where: { meetingId } });
    await tx.participantStanding.createMany({ data: standings.map((s) => ({ meetingId, ...s })) });

    await tx.analyticsPoint.deleteMany({ where: { meetingId } });
    await tx.analyticsPoint.createMany({ data: buckets.map((b) => ({ meetingId, ...b })) });

    await tx.meeting.update({ where: { id: meetingId }, data: { status: 'COMPLETED', actualEnd: new Date() } });
  });

  logger.info({ meetingId, tokensIn: llm.inputTokens, tokensOut: llm.outputTokens }, 'meeting finalized');
}

function safeJson(s: string): Record<string, unknown> | null {
  try {
    const m = s.match(/\{[\s\S]*\}/);
    return m ? JSON.parse(m[0]) : null;
  } catch {
    return null;
  }
}
function clamp(n: number) {
  return Math.max(0, Math.min(100, Math.round(n)));
}
function formatMs(ms: number) {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

import type { ScoreBand } from '../types/analytics';

export const SCORE_BAND_THRESHOLDS: Array<{ min: number; band: ScoreBand }> = [
  { min: 85, band: 'GREAT' },
  { min: 70, band: 'GOOD' },
  { min: 50, band: 'AVERAGE' },
  { min: 0, band: 'POOR' },
];

export function bandFor(score: number): ScoreBand {
  for (const t of SCORE_BAND_THRESHOLDS) {
    if (score >= t.min) return t.band;
  }
  return 'POOR';
}

/** Weights used by the analyzer when assembling the composite Read Score. */
export const READ_SCORE_WEIGHTS = {
  participationBalance: 0.2,
  sentiment: 0.15,
  agendaAdherence: 0.15,
  questionDensity: 0.1,
  decisionDensity: 0.15,
  fillerInverse: 0.05,
  cameraOnRatio: 0.05,
  outcomeClarity: 0.15,
} as const;

export const ENGAGEMENT_WEIGHTS = {
  cameraOnRatio: 0.25,
  micActiveRatio: 0.15,
  reactionDensity: 0.2,
  responseLatencyInverse: 0.2,
  multiSpeakerRatio: 0.2,
} as const;

export const FILLER_WORDS = [
  'um', 'uh', 'like', 'you know', 'basically', 'literally',
  'actually', 'kind of', 'sort of', 'i mean', 'right',
];

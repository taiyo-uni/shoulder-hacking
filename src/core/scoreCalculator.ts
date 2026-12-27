import type { ScoreBreakdown, ScoreConfig, ScoreRank } from './types';

export function determineRank(totalScore: number, scoring: ScoreConfig): ScoreRank {
  if (totalScore >= scoring.rankThresholds.S) return 'S';
  if (totalScore >= scoring.rankThresholds.A) return 'A';
  if (totalScore >= scoring.rankThresholds.B) return 'B';
  return 'C';
}

export function calculateScoreBreakdown(params: {
  cleared: boolean;
  remainingTimeSec: number;
  closeCallCount: number;
  feintSeeThroughCount: number;
  scoring: ScoreConfig;
}): ScoreBreakdown {
  const { cleared, remainingTimeSec, closeCallCount, feintSeeThroughCount, scoring } = params;

  const basePoints = cleared ? scoring.clearBasePoints : 0;
  const timeBonus = cleared ? Math.floor(Math.max(0, remainingTimeSec)) * scoring.timeBonusPerSecond : 0;
  const closeCallPoints = closeCallCount * scoring.closeCallBonus;
  const feintSeeThroughPoints = feintSeeThroughCount * scoring.feintSeeThroughBonus;
  const totalScore = basePoints + timeBonus + closeCallPoints + feintSeeThroughPoints;

  return {
    basePoints,
    timeBonus,
    closeCallCount,
    closeCallPoints,
    feintSeeThroughCount,
    feintSeeThroughPoints,
    totalScore,
    rank: determineRank(totalScore, scoring),
  };
}

import type {
  GameMode,
  MatchEndReason,
  ScoreBreakdown,
  ScoreBreakdownItem,
  ScoreConfig,
  ScoreRank,
} from './types';

function pickRank(totalScore: number, thresholds: { S: number; A: number; B: number }): ScoreRank {
  if (totalScore >= thresholds.S) return 'S';
  if (totalScore >= thresholds.A) return 'A';
  if (totalScore >= thresholds.B) return 'B';
  return 'C';
}

export function calculateMatchScore(params: {
  mode: GameMode;
  playerWon: boolean;
  endReason: MatchEndReason;
  remainingTimeSec: number;
  closeCallCount: number;
  feintSeeThroughCount: number;
  feintSuccessCount: number;
  missCount: number;
  scoring: ScoreConfig;
}): ScoreBreakdown {
  const {
    mode,
    playerWon,
    endReason,
    remainingTimeSec,
    closeCallCount,
    feintSeeThroughCount,
    feintSuccessCount,
    missCount,
    scoring,
  } = params;

  const items: ScoreBreakdownItem[] = [];
  const wholeSec = Math.floor(Math.max(0, remainingTimeSec));

  if (mode === 'ATTACK') {
    if (playerWon) {
      items.push({ label: 'クリア基本点', points: scoring.clearBasePoints });
      items.push({
        label: `タイムボーナス（残り ${wholeSec}秒）`,
        points: wholeSec * scoring.timeBonusPerSecond,
      });
    }
    if (closeCallCount > 0 || playerWon) {
      items.push({
        label: `ギリギリ回避 ×${closeCallCount}`,
        points: closeCallCount * scoring.closeCallBonus,
      });
    }
    if (feintSeeThroughCount > 0 || playerWon) {
      items.push({
        label: `フェイント見破り ×${feintSeeThroughCount}`,
        points: feintSeeThroughCount * scoring.feintSeeThroughBonus,
      });
    }

    const totalScore = items.reduce((sum, item) => sum + item.points, 0);
    return {
      items,
      totalScore,
      rank: pickRank(totalScore, scoring.attackRankThresholds),
    };
  }

  // DEFEND mode
  if (playerWon) {
    items.push({ label: '防衛基本点', points: scoring.clearBasePoints });
    items.push({
      label: `タイムボーナス（残り ${wholeSec}秒）`,
      points: wholeSec * scoring.timeBonusPerSecond,
    });
    if (endReason === 'CAUGHT_PEEKING') {
      items.push({ label: '現行犯キャッチボーナス', points: scoring.catchBonus });
    } else if (endReason === 'WORK_COMPLETE') {
      items.push({ label: '作業完遂ボーナス', points: scoring.workClearBonus });
    }
    if (missCount === 0) {
      items.push({ label: '空振りなしボーナス', points: scoring.noMissBonus });
    }
  } else {
    items.push({ label: `空振り回数（${missCount}回）`, points: 0 });
  }

  if (feintSuccessCount > 0) {
    items.push({
      label: `フェイント成功 ×${feintSuccessCount}`,
      points: feintSuccessCount * scoring.defendFeintSuccessBonus,
    });
  }

  const totalScore = items.reduce((sum, item) => sum + item.points, 0);
  return {
    items,
    totalScore,
    rank: pickRank(totalScore, scoring.defendRankThresholds),
  };
}

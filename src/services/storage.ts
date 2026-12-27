import type { GameMode } from '../core/types';

const BEST_SCORE_KEY_PREFIX = 'shoulder_hacking_best_';

function makeKey(stageId: string, mode: GameMode): string {
  return `${BEST_SCORE_KEY_PREFIX}${stageId}_${mode}`;
}

export function getBestScore(stageId: string, mode: GameMode): number {
  try {
    const raw = window.localStorage.getItem(makeKey(stageId, mode));
    if (!raw) return 0;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function saveBestScore(stageId: string, mode: GameMode, score: number): boolean {
  const currentBest = getBestScore(stageId, mode);
  if (score <= currentBest) {
    return false;
  }

  try {
    window.localStorage.setItem(makeKey(stageId, mode), String(score));
  } catch {
    // プライベートモード等で保存できない場合も継続する
  }
  return true;
}

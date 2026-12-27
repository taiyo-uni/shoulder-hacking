const BEST_SCORE_KEY_PREFIX = 'shoulder_hacking_best_score_';

export function getBestScore(stageId: string): number {
  try {
    const raw = window.localStorage.getItem(`${BEST_SCORE_KEY_PREFIX}${stageId}`);
    if (!raw) return 0;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function saveBestScore(stageId: string, score: number): boolean {
  const currentBest = getBestScore(stageId);
  if (score <= currentBest) {
    return false;
  }

  try {
    window.localStorage.setItem(`${BEST_SCORE_KEY_PREFIX}${stageId}`, String(score));
  } catch {
    // プライベートモード等で保存できない場合もゲームは継続する
  }
  return true;
}

import cafeSafeUrl from '../assets/cafe_safe.jpg';
import type { GameMode, MatchEndReason, MatchResult } from '../core/types';
import styles from './ResultScreen.module.css';

interface ResultScreenProps {
  result: MatchResult;
  countermeasures: [string, string];
  bestScore: number;
  isNewRecord: boolean;
  onRetry: (mode: GameMode) => void;
  onBackToTitle: () => void;
}

const END_REASON_LABEL: Record<MatchEndReason, string> = {
  HACK_COMPLETE: 'パスワード解析完了',
  CAUGHT_PEEKING: '覗き見の現行犯',
  WORK_COMPLETE: 'セキュリティ作業を完遂',
  MISS_LIMIT: '空振り3回で警戒解除',
  TIMEOUT: '時間切れ',
};

export function ResultScreen({
  result,
  countermeasures,
  bestScore,
  isNewRecord,
  onRetry,
  onBackToTitle,
}: ResultScreenProps) {
  const isAttack = result.mode === 'ATTACK';
  const modeLabel = isAttack ? 'ATTACK // 覗き見側' : 'DEFEND // 気づく側';
  const heading = result.playerWon
    ? isAttack
      ? 'ACCESS GRANTED'
      : 'THREAT NEUTRALIZED'
    : isAttack
      ? 'ACCESS DENIED'
      : 'BREACH DETECTED';

  const handleShareX = () => {
    const pageUrl = typeof window !== 'undefined' ? window.location.href : '';
    const outcomeText = result.playerWon ? '勝利' : `敗北（${END_REASON_LABEL[result.endReason]}）`;
    const detailLine = isAttack
      ? `解析率: ${Math.floor(result.attackerProgress)}% / ギリギリ回避: ${result.closeCallCount}回`
      : `作業進捗: ${Math.floor(result.defenderWorkProgress)}% / 相手解析率: ${Math.floor(result.attackerProgress)}%`;
    const shareText = `「カフェでのショルダーハッキング」${isAttack ? 'ATTACK' : 'DEFEND'}モードで${outcomeText}！\nスコア: ${result.score.totalScore.toLocaleString()}点（ランク ${result.score.rank}）\n${detailLine}\n#ショルダーハッキング`;

    const intentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(pageUrl)}`;
    window.open(intentUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <section
      className={`${styles.container} ${result.playerWon ? styles.winTheme : styles.loseTheme}`}
      aria-label="結果画面"
    >
      <img src={cafeSafeUrl} alt="" draggable={false} className={styles.backdrop} />
      <div className={result.playerWon ? styles.shadeWin : styles.shadeLose} />

      <div className={styles.headerBlock}>
        <span className={styles.badge}>{modeLabel}</span>
        <h1 className={result.playerWon ? styles.winHeading : styles.loseHeading}>{heading}</h1>
        <p className={styles.reasonText}>{END_REASON_LABEL[result.endReason]}</p>
        {isNewRecord && result.playerWon && <span className={styles.newRecord}>NEW RECORD</span>}
      </div>

      {isAttack ? (
        <div className={styles.card}>
          <span className={styles.cardLabel}>EXTRACTED PASSWORD</span>
          <div className={styles.passwordValue}>{result.revealedPassword}</div>
        </div>
      ) : (
        <div className={styles.statsRow}>
          <div className={styles.statBox}>
            <span className={styles.cardLabel}>作業進捗</span>
            <span className={styles.statVal}>{Math.floor(result.defenderWorkProgress)}%</span>
          </div>
          <div className={styles.statBox}>
            <span className={styles.cardLabel}>AI解析率</span>
            <span className={styles.statValOrange}>{Math.floor(result.attackerProgress)}%</span>
          </div>
          <div className={styles.statBox}>
            <span className={styles.cardLabel}>空振り</span>
            <span className={styles.statVal}>{result.missCount}回</span>
          </div>
        </div>
      )}

      <div className={styles.scoreCard}>
        <div className={styles.scoreTop}>
          <div>
            <span className={styles.cardLabel}>TOTAL SCORE</span>
            <div className={styles.totalScore}>{result.score.totalScore.toLocaleString()}</div>
          </div>
          <div className={styles.rankBadge} data-rank={result.score.rank}>
            <span className={styles.rankLabel}>RANK</span>
            <span className={styles.rankValue}>{result.score.rank}</span>
          </div>
        </div>

        <ul className={styles.breakdown}>
          {result.score.items.map((item) => (
            <li key={item.label}>
              <span>{item.label}</span>
              <span>{item.points > 0 ? `+${item.points.toLocaleString()}` : '0'}</span>
            </li>
          ))}
        </ul>

        <div className={styles.bestRow}>
          <span>BEST ({result.mode})</span>
          <span>{bestScore.toLocaleString()}</span>
        </div>
      </div>

      <div className={styles.memoCard}>
        <span className={styles.memoTitle}>SECURITY ADVISORY // 現実の対策メモ</span>
        <p>{countermeasures[0]}</p>
        <p>{countermeasures[1]}</p>
      </div>

      <div className={styles.actions}>
        <button type="button" id="btn-back-title" className={styles.subButton} onClick={onBackToTitle}>
          タイトル
        </button>
        <button type="button" id="btn-share-x" className={styles.subButton} onClick={handleShareX}>
          Xシェア
        </button>
        <button
          type="button"
          id="btn-retry"
          className={styles.retryButton}
          onClick={() => onRetry(result.mode)}
        >
          リトライ
        </button>
      </div>
    </section>
  );
}

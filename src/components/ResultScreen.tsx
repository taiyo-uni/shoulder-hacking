import { SCENE_IMAGES } from '../assets/sceneImages';
import type { GameResult } from '../core/types';
import styles from './ResultScreen.module.css';

interface ResultScreenProps {
  result: GameResult;
  countermeasures: [string, string];
  bestScore: number;
  isNewRecord: boolean;
  onRetry: () => void;
}

export function ResultScreen({
  result,
  countermeasures,
  bestScore,
  isNewRecord,
  onRetry,
}: ResultScreenProps) {
  const handleShareX = () => {
    const pageUrl = typeof window !== 'undefined' ? window.location.href : '';
    const shareText = result.cleared
      ? `「カフェでのショルダーハッキング」クリア！\nスコア: ${result.score.totalScore.toLocaleString()}点（ランク ${result.score.rank}）\nギリギリ回避: ${result.score.closeCallCount}回\n#ショルダーハッキング`
      : `「カフェでのショルダーハッキング」失敗（${result.failReason === 'CAUGHT' ? '目が合った' : '時間切れ'}）\n到達率: ${Math.floor(result.progress)}%\nギリギリ回避: ${result.score.closeCallCount}回\n#ショルダーハッキング`;

    const intentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(pageUrl)}`;
    window.open(intentUrl, '_blank', 'noopener,noreferrer');
  };

  if (result.cleared) {
    return (
      <section className={`${styles.container} ${styles.clearTheme}`} aria-label="クリア結果画面">
        <img src={SCENE_IMAGES.SAFE} alt="" draggable={false} className={styles.backdrop} />
        <div className={styles.backdropShade} />

        <div className={styles.headerBlock}>
          <span className={styles.badge}>INTEL ACQUIRED // MISSION COMPLETE</span>
          <h1 className={styles.clearHeading}>ACCESS GRANTED</h1>
          {isNewRecord && <span className={styles.newRecord}>NEW RECORD</span>}
        </div>

        <div className={styles.card}>
          <span className={styles.cardLabel}>EXTRACTED PASSWORD</span>
          <div className={styles.passwordValue}>{result.revealedPassword}</div>
        </div>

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
            <li>
              <span>クリア基本点</span>
              <span>+{result.score.basePoints.toLocaleString()}</span>
            </li>
            <li>
              <span>タイムボーナス（残り {Math.floor(result.remainingTimeSec)}秒）</span>
              <span>+{result.score.timeBonus.toLocaleString()}</span>
            </li>
            <li>
              <span>ギリギリ回避 ×{result.score.closeCallCount}</span>
              <span>+{result.score.closeCallPoints.toLocaleString()}</span>
            </li>
            <li>
              <span>フェイント見破り ×{result.score.feintSeeThroughCount}</span>
              <span>+{result.score.feintSeeThroughPoints.toLocaleString()}</span>
            </li>
          </ul>
          <div className={styles.bestRow}>
            <span>BEST RECORD</span>
            <span>{bestScore.toLocaleString()}</span>
          </div>
        </div>

        <div className={styles.memoCard}>
          <span className={styles.memoTitle}>SECURITY ADVISORY // 現実の対策メモ</span>
          <p>{countermeasures[0]}</p>
          <p>{countermeasures[1]}</p>
        </div>

        <div className={styles.actions}>
          <button type="button" id="btn-share-x" className={styles.shareButton} onClick={handleShareX}>
            Xでシェア
          </button>
          <button type="button" id="btn-retry" className={styles.retryButton} onClick={onRetry}>
            リトライ
          </button>
        </div>
      </section>
    );
  }

  const reasonLabel = result.failReason === 'CAUGHT' ? '目が合った' : '時間切れ';
  const failBackdrop = result.failReason === 'CAUGHT' ? SCENE_IMAGES.DANGER : SCENE_IMAGES.SAFE;

  return (
    <section className={`${styles.container} ${styles.failTheme}`} aria-label="失敗結果画面">
      <img src={failBackdrop} alt="" draggable={false} className={styles.backdrop} />
      <div className={styles.backdropShadeFail} />

      <div className={styles.headerBlock}>
        <span className={styles.badge}>OPERATION ABORTED // MISSION FAILED</span>
        <h1 className={styles.failHeading}>ACCESS DENIED</h1>
        <p className={styles.reasonText}>失敗理由：{reasonLabel}</p>
      </div>

      <div className={styles.failStatsCard}>
        <div className={styles.failStat}>
          <span className={styles.cardLabel}>到達率</span>
          <span className={styles.failProgress}>{Math.floor(result.progress)}%</span>
        </div>
        <div className={styles.failStat}>
          <span className={styles.cardLabel}>ギリギリ回避</span>
          <span className={styles.failMeta}>{result.score.closeCallCount}回</span>
        </div>
        <div className={styles.failStat}>
          <span className={styles.cardLabel}>フェイント見破り</span>
          <span className={styles.failMeta}>{result.score.feintSeeThroughCount}回</span>
        </div>
      </div>

      <div className={styles.card}>
        <span className={styles.cardLabel}>DECRYPTED FRAGMENT</span>
        <div className={styles.passwordValue}>{result.revealedPassword}</div>
      </div>

      <div className={styles.memoCard}>
        <span className={styles.memoTitle}>SECURITY ADVISORY // 現実の対策メモ</span>
        <p>{countermeasures[0]}</p>
        <p>{countermeasures[1]}</p>
      </div>

      <div className={styles.actions}>
        <button type="button" id="btn-share-x" className={styles.shareButton} onClick={handleShareX}>
          Xでシェア
        </button>
        <button type="button" id="btn-retry" className={styles.retryButton} onClick={onRetry}>
          リトライ
        </button>
      </div>
    </section>
  );
}

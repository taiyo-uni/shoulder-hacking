import styles from './TitleScreen.module.css';

interface TitleScreenProps {
  stageNumber: number;
  stageTitle: string;
  bestScore: number;
  onStart: () => void;
}

export function TitleScreen({ stageNumber, stageTitle, bestScore, onStart }: TitleScreenProps) {
  return (
    <section className={styles.container} aria-label="タイトル画面">
      <div className={styles.camHeader}>
        <span className={styles.recDot} aria-hidden="true" />
        <span>CAM-01 // CAFE_NORTH</span>
        <span className={styles.stageTag}>STAGE {String(stageNumber).padStart(2, '0')}</span>
      </div>

      <div className={styles.hero}>
        <div className={styles.emblem} aria-hidden="true">
          <svg viewBox="0 0 120 80" width="120" height="80">
            <rect x="24" y="16" width="72" height="44" rx="4" fill="none" stroke="currentColor" strokeWidth="2.5" />
            <path d="M12 64h96" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            <path
              d="M36 38c8-10 20-15 24-15s16 5 24 15c-8 10-20 15-24 15s-16-5-24-15Z"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
            />
            <circle cx="60" cy="38" r="6" fill="currentColor" />
            <line x1="18" y1="8" x2="34" y2="8" stroke="currentColor" strokeWidth="2" opacity="0.6" />
            <line x1="18" y1="8" x2="18" y2="20" stroke="currentColor" strokeWidth="2" opacity="0.6" />
            <line x1="102" y1="8" x2="86" y2="8" stroke="currentColor" strokeWidth="2" opacity="0.6" />
            <line x1="102" y1="8" x2="102" y2="20" stroke="currentColor" strokeWidth="2" opacity="0.6" />
          </svg>
        </div>

        <h1 className={styles.title}>
          SHOULDER
          <br />
          <span>HACK</span>
        </h1>
        <p className={styles.subtitle}>{stageTitle}</p>

        <p className={styles.rule}>
          右へドラッグで隣のPCを覗き見し、光る箇所に指（視線）を合わせ続けろ。タイピング音が止まったら即座に手を離せ。
        </p>

        {bestScore > 0 && (
          <div className={styles.bestScore}>
            <span className={styles.bestLabel}>BEST SCORE</span>
            <span className={styles.bestValue}>{bestScore.toLocaleString()}</span>
          </div>
        )}
      </div>

      <div className={styles.footer}>
        <button type="button" id="btn-start-mission" className={styles.startButton} onClick={onStart}>
          <span className={styles.startMain}>ミッション開始</span>
          <span className={styles.startSub}>TAP TO ACTIVATE AUDIO &amp; START</span>
        </button>
      </div>
    </section>
  );
}

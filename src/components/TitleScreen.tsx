import { useEffect } from 'react';
import { preloadSceneImages, SCENE_IMAGES } from '../assets/sceneImages';
import styles from './TitleScreen.module.css';

interface TitleScreenProps {
  stageNumber: number;
  stageTitle: string;
  bestScore: number;
  onStart: () => void;
}

export function TitleScreen({ stageNumber, stageTitle, bestScore, onStart }: TitleScreenProps) {
  useEffect(() => {
    preloadSceneImages();
  }, []);

  return (
    <section className={styles.container} aria-label="タイトル画面">
      {/* タイトル画面表示中に背景兼プリロードとして SAFE 画像を配置 */}
      <img src={SCENE_IMAGES.SAFE} alt="" draggable={false} className={styles.backdrop} />
      <div className={styles.backdropShade} />

      <div className={styles.camHeader}>
        <span className={styles.signalDot} aria-hidden="true" />
        <span>AR_OPTIC // FIELD_OPS</span>
        <span className={styles.stageTag}>STAGE {String(stageNumber).padStart(2, '0')}</span>
      </div>

      <div className={styles.heroCard}>
        <span className={`${styles.corner} ${styles.cTL}`} aria-hidden="true" />
        <span className={`${styles.corner} ${styles.cTR}`} aria-hidden="true" />
        <span className={`${styles.corner} ${styles.cBL}`} aria-hidden="true" />
        <span className={`${styles.corner} ${styles.cBR}`} aria-hidden="true" />

        <div className={styles.emblem} aria-hidden="true">
          <svg viewBox="0 0 120 74" width="108" height="66">
            <path d="M18 20V10h12M102 20V10H90M18 54v10h12M102 54v10H90" fill="none" stroke="#22d3ee" strokeWidth="2" />
            <path
              d="M34 37c9-11 19-16 26-16s17 5 26 16c-9 11-19 16-26 16s-17-5-26-16Z"
              fill="none"
              stroke="#22d3ee"
              strokeWidth="1.8"
            />
            <circle cx="60" cy="37" r="8" fill="none" stroke="#f97316" strokeWidth="1.8" />
            <circle cx="60" cy="37" r="2.5" fill="#f97316" />
          </svg>
        </div>

        <h1 className={styles.title}>
          SHOULDER
          <br />
          <span>HACK</span>
        </h1>
        <p className={styles.subtitle}>{stageTitle}</p>

        <p className={styles.rule}>
          ドラッグで隣のPCへズームし、オレンジのAR枠に視線を合わせ続けろ。タイピング音が止まったら即座に手を離せ。
        </p>

        {bestScore > 0 && (
          <div className={styles.bestScore}>
            <span className={styles.bestLabel}>BEST RECORD</span>
            <span className={styles.bestValue}>{bestScore.toLocaleString()}</span>
          </div>
        )}
      </div>

      <div className={styles.footer}>
        <button type="button" id="btn-start-mission" className={styles.startButton} onClick={onStart}>
          <span className={styles.startMain}>ミッション開始</span>
          <span className={styles.startSub}>INITIALIZE AR OPTICS &amp; AUDIO</span>
        </button>
      </div>
    </section>
  );
}

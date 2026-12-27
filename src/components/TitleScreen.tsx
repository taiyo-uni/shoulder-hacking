import cafeSafeUrl from '../assets/cafe_safe.jpg';
import type { GameMode } from '../core/types';
import styles from './TitleScreen.module.css';

interface TitleScreenProps {
  stageNumber: number;
  stageTitle: string;
  bestScores: Record<GameMode, number>;
  onStartMode: (mode: GameMode) => void;
}

export function TitleScreen({
  stageNumber,
  stageTitle,
  bestScores,
  onStartMode,
}: TitleScreenProps) {
  return (
    <section className={styles.container} aria-label="タイトル画面">
      <img src={cafeSafeUrl} alt="" draggable={false} className={styles.backdrop} />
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

        <h1 className={styles.title}>
          SHOULDER
          <br />
          <span>HACK</span>
        </h1>
        <p className={styles.subtitle}>{stageTitle}</p>
        <p className={styles.modePrompt}>プレイする役割を選択（対AI・オフライン）</p>
      </div>

      <div className={styles.modeList}>
        <button
          type="button"
          id="btn-mode-attack"
          className={`${styles.modeButton} ${styles.attackButton}`}
          onClick={() => onStartMode('ATTACK')}
        >
          <div className={styles.modeTop}>
            <span className={styles.modeBadge}>ATTACK</span>
            {bestScores.ATTACK > 0 && (
              <span className={styles.bestInline}>
                BEST {bestScores.ATTACK.toLocaleString()}
              </span>
            )}
          </div>
          <span className={styles.modeTitle}>覗き見側でプレイ</span>
          <span className={styles.modeDesc}>
            右ドラッグで隣席PCへ視線を移動し、3箇所のターゲットを解析。
          </span>
        </button>

        <button
          type="button"
          id="btn-mode-defend"
          className={`${styles.modeButton} ${styles.defendButton}`}
          onClick={() => onStartMode('DEFEND')}
        >
          <div className={styles.modeTop}>
            <span className={styles.modeBadge}>DEFEND</span>
            {bestScores.DEFEND > 0 && (
              <span className={styles.bestInline}>
                BEST {bestScores.DEFEND.toLocaleString()}
              </span>
            )}
          </div>
          <span className={styles.modeTitle}>気づく側でプレイ</span>
          <span className={styles.modeDesc}>
            作業を進めつつ左端の気配を察知し、覗き見の瞬間を捉えろ。
          </span>
        </button>
      </div>
    </section>
  );
}

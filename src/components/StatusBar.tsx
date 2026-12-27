import styles from './StatusBar.module.css';

interface StatusBarProps {
  remainingTimeSec: number;
  progress: number;
  revealedPassword: string;
  isMuted: boolean;
  onToggleMute: () => void;
}

function formatTimer(seconds: number): string {
  const clamped = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function StatusBar({
  remainingTimeSec,
  progress,
  revealedPassword,
  isMuted,
  onToggleMute,
}: StatusBarProps) {
  const isTimeLow = remainingTimeSec <= 10;
  const roundedProgress = Math.floor(progress);

  return (
    <header className={styles.hudWrapper}>
      <div className={styles.hudPanel}>
        {/* シアンの細い角括弧フレーム（四隅） */}
        <span className={`${styles.corner} ${styles.topLeft}`} aria-hidden="true" />
        <span className={`${styles.corner} ${styles.topRight}`} aria-hidden="true" />
        <span className={`${styles.corner} ${styles.bottomLeft}`} aria-hidden="true" />
        <span className={`${styles.corner} ${styles.bottomRight}`} aria-hidden="true" />

        <div className={styles.topRow}>
          <div className={`${styles.timerBox} ${isTimeLow ? styles.timerDanger : ''}`}>
            <span className={styles.label}>OPTIC // T-MINUS</span>
            <span className={styles.timerValue} data-testid="timer-value">
              {formatTimer(remainingTimeSec)}
            </span>
          </div>

          <div className={styles.passwordInline} aria-label={`解析中のパスワード ${revealedPassword}`}>
            <span className={styles.label}>EXTRACTED</span>
            <div className={styles.passwordChars}>
              {revealedPassword.split('').map((ch, idx) => {
                const isRevealed = ch !== '*';
                return (
                  <span
                    key={idx}
                    className={`${styles.charCell} ${isRevealed ? styles.charRevealed : ''}`}
                  >
                    {ch}
                  </span>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            id="btn-toggle-mute"
            className={styles.muteButton}
            onClick={onToggleMute}
            aria-label={isMuted ? 'サウンドをオンにする' : 'サウンドをミュートにする'}
          >
            {isMuted ? 'AUDIO: OFF' : 'AUDIO: ON'}
          </button>
        </div>

        <div className={styles.progressBlock}>
          <div className={styles.progressMeta}>
            <span className={styles.label}>DECRYPT_STREAM</span>
            <span className={styles.percentValue}>{roundedProgress}%</span>
          </div>
          <div
            className={styles.gaugeTrack}
            role="progressbar"
            aria-valuenow={roundedProgress}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className={styles.gaugeFill} style={{ width: `${Math.min(100, progress)}%` }} />
          </div>
        </div>
      </div>
    </header>
  );
}

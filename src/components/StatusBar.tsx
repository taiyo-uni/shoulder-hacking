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
    <header className={styles.container}>
      <div className={styles.topRow}>
        <div className={`${styles.timerBox} ${isTimeLow ? styles.timerDanger : ''}`}>
          <span className={styles.label}>TIME</span>
          <span className={styles.timerValue} data-testid="timer-value">
            {formatTimer(remainingTimeSec)}
          </span>
        </div>

        <button
          type="button"
          id="btn-toggle-mute"
          className={styles.muteButton}
          onClick={onToggleMute}
          aria-label={isMuted ? 'サウンドをオンにする' : 'サウンドをミュートにする'}
        >
          {isMuted ? 'SOUND OFF' : 'SOUND ON'}
        </button>
      </div>

      <div className={styles.progressBlock}>
        <div className={styles.progressMeta}>
          <span className={styles.label}>DECRYPT PROGRESS</span>
          <span className={styles.percentValue}>{roundedProgress}%</span>
        </div>
        <div className={styles.gaugeTrack} role="progressbar" aria-valuenow={roundedProgress} aria-valuemin={0} aria-valuemax={100}>
          <div className={styles.gaugeFill} style={{ width: `${Math.min(100, progress)}%` }} />
        </div>
      </div>

      <div className={styles.passwordBlock}>
        <span className={styles.label}>TARGET PASSWORD</span>
        <div className={styles.passwordChars} aria-label={`解析中のパスワード ${revealedPassword}`}>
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
    </header>
  );
}

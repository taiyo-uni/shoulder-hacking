import type { MatchSnapshot } from '../core/types';
import styles from './StatusBar.module.css';

interface StatusBarProps {
  snapshot: MatchSnapshot;
  maxMissCount: number;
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
  snapshot,
  maxMissCount,
  isMuted,
  onToggleMute,
}: StatusBarProps) {
  const isTimeLow = snapshot.remainingTimeSec <= 10;
  const isAttack = snapshot.mode === 'ATTACK';
  const progress = isAttack
    ? snapshot.attackerState.hackProgress
    : snapshot.defenderState.workProgress;
  const roundedProgress = Math.floor(progress);
  const remainingLife = Math.max(0, maxMissCount - snapshot.defenderState.missCount);

  return (
    <header className={styles.hudWrapper}>
      <div className={styles.hudPanel}>
        <span className={`${styles.corner} ${styles.topLeft}`} aria-hidden="true" />
        <span className={`${styles.corner} ${styles.topRight}`} aria-hidden="true" />
        <span className={`${styles.corner} ${styles.bottomLeft}`} aria-hidden="true" />
        <span className={`${styles.corner} ${styles.bottomRight}`} aria-hidden="true" />

        <div className={styles.topRow}>
          <div className={`${styles.timerBox} ${isTimeLow ? styles.timerDanger : ''}`}>
            <span className={styles.label}>
              {isAttack ? 'ATTACK // TIME' : 'DEFEND // TIME'}
            </span>
            <span className={styles.timerValue} data-testid="timer-value">
              {formatTimer(snapshot.remainingTimeSec)}
            </span>
          </div>

          {isAttack ? (
            <div
              className={styles.centerBlock}
              aria-label={`解析中のパスワード ${snapshot.attackerState.revealedPassword}`}
            >
              <span className={styles.label}>PASSWORD</span>
              <div className={styles.passwordChars}>
                {snapshot.attackerState.revealedPassword.split('').map((ch, idx) => {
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
          ) : (
            <div
              className={styles.centerBlock}
              aria-label={`空振り残り回数 ${remainingLife}`}
            >
              <span className={styles.label}>ALERT CHANCE</span>
              <div className={styles.lifeRow}>
                {Array.from({ length: maxMissCount }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`${styles.lifePip} ${
                      idx < remainingLife ? styles.lifePipActive : styles.lifePipLost
                    }`}
                  />
                ))}
              </div>
            </div>
          )}

          <button
            type="button"
            id="btn-toggle-mute"
            className={styles.muteButton}
            onClick={onToggleMute}
            aria-label={isMuted ? 'サウンドをオンにする' : 'サウンドをミュートにする'}
          >
            {isMuted ? 'OFF' : 'SND'}
          </button>
        </div>

        <div className={styles.progressBlock}>
          <div className={styles.progressMeta}>
            <span className={styles.label}>
              {isAttack ? 'DECRYPT_PROGRESS' : 'TASK_PROGRESS'}
            </span>
            <span className={`${styles.percentValue} ${isAttack ? styles.accentOrange : ''}`}>
              {roundedProgress}%
            </span>
          </div>
          <div
            className={styles.gaugeTrack}
            role="progressbar"
            aria-valuenow={roundedProgress}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className={`${styles.gaugeFill} ${isAttack ? styles.gaugeOrange : ''}`}
              style={{ width: `${Math.min(100, progress)}%` }}
            />
          </div>
        </div>
      </div>
    </header>
  );
}

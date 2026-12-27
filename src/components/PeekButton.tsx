import type { PointerEvent } from 'react';
import styles from './PeekButton.module.css';

interface PeekButtonProps {
  isPeeking: boolean;
  disabled: boolean;
  onPeekStart: () => void;
  onPeekEnd: () => void;
}

export function PeekButton({ isPeeking, disabled, onPeekStart, onPeekEnd }: PeekButtonProps) {
  const handlePointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (disabled) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // 古いブラウザ等で setPointerCapture が使えない場合は無視
    }
    onPeekStart();
  };

  const handlePointerEnd = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    onPeekEnd();
  };

  return (
    <div className={styles.wrapper}>
      <button
        type="button"
        id="btn-peek"
        disabled={disabled}
        className={`${styles.peekButton} ${isPeeking ? styles.active : ''}`}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onPointerLeave={handlePointerEnd}
        onContextMenu={(e) => e.preventDefault()}
        aria-pressed={isPeeking}
      >
        <span className={styles.modeTag}>
          {isPeeking ? '● PEEKING...' : '○ PRETENDING (スマホを見るフリ)'}
        </span>
        <span className={styles.mainLabel}>
          {isPeeking ? '覗き見中（離すと隠れる）' : '長押しで覗き見（PEEK）'}
        </span>
      </button>
    </div>
  );
}

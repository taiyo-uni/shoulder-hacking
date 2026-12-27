import type { BonusPopup } from '../hooks/useGameSession';
import type { GameSnapshot } from '../core/types';
import { PeekButton } from './PeekButton';
import { StatusBar } from './StatusBar';
import { TargetStage } from './TargetStage';
import styles from './GameScreen.module.css';

interface GameScreenProps {
  snapshot: GameSnapshot;
  isMuted: boolean;
  bonusPopup: BonusPopup | null;
  onPeekStart: () => void;
  onPeekEnd: () => void;
  onToggleMute: () => void;
}

export function GameScreen({
  snapshot,
  isMuted,
  bonusPopup,
  onPeekStart,
  onPeekEnd,
  onToggleMute,
}: GameScreenProps) {
  const pulseDurationSec = Math.max(0.32, 60 / snapshot.heartbeatBpm);

  return (
    <section
      className={`${styles.screen} ${
        snapshot.displayTargetState === 'WARNING' && !snapshot.isCaughtFlashing ? styles.warningPulse : ''
      } ${snapshot.isCaughtFlashing ? styles.caughtFlash : ''}`}
      style={{ '--heartbeat-duration': `${pulseDurationSec}s` } as React.CSSProperties}
      aria-label="プレイ画面"
    >
      <StatusBar
        remainingTimeSec={snapshot.remainingTimeSec}
        progress={snapshot.progress}
        revealedPassword={snapshot.revealedPassword}
        isMuted={isMuted}
        onToggleMute={onToggleMute}
      />

      <TargetStage
        displayTargetState={snapshot.displayTargetState}
        playerState={snapshot.playerState}
        isCaughtFlashing={snapshot.isCaughtFlashing}
        bonusPopup={bonusPopup}
      />

      <PeekButton
        isPeeking={snapshot.playerState === 'PEEKING'}
        disabled={snapshot.isCaughtFlashing}
        onPeekStart={onPeekStart}
        onPeekEnd={onPeekEnd}
      />
    </section>
  );
}

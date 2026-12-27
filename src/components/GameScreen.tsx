import type { FocusTargetSpec, GameSnapshot, GazePoint } from '../core/types';
import type { BonusPopup } from '../hooks/useGameSession';
import { FirstPersonStage } from './FirstPersonStage';
import { StatusBar } from './StatusBar';
import styles from './GameScreen.module.css';

interface GameScreenProps {
  snapshot: GameSnapshot;
  focusTargets: FocusTargetSpec[];
  isMuted: boolean;
  bonusPopup: BonusPopup | null;
  onInputChange: (isTouching: boolean, targetPan: number, gaze: GazePoint | null) => void;
  onToggleMute: () => void;
}

export function GameScreen({
  snapshot,
  focusTargets,
  isMuted,
  bonusPopup,
  onInputChange,
  onToggleMute,
}: GameScreenProps) {
  return (
    <section className={styles.screen} aria-label="プレイ画面">
      <StatusBar
        remainingTimeSec={snapshot.remainingTimeSec}
        progress={snapshot.progress}
        revealedPassword={snapshot.revealedPassword}
        isMuted={isMuted}
        onToggleMute={onToggleMute}
      />

      <FirstPersonStage
        snapshot={snapshot}
        focusTargets={focusTargets}
        bonusPopup={bonusPopup}
        onInputChange={onInputChange}
      />
    </section>
  );
}

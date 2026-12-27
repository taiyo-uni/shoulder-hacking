import type {
  CameraZoomConfig,
  FaceFrameSpec,
  FocusTargetSpec,
  GameSnapshot,
} from '../core/types';
import type { BonusPopup, InputUpdatePayload } from '../hooks/useGameSession';
import { FirstPersonStage } from './FirstPersonStage';
import { StatusBar } from './StatusBar';
import styles from './GameScreen.module.css';

interface GameScreenProps {
  snapshot: GameSnapshot;
  camera: CameraZoomConfig;
  faceFrame: FaceFrameSpec;
  focusTargets: FocusTargetSpec[];
  isMuted: boolean;
  bonusPopup: BonusPopup | null;
  onInputChange: (payload: InputUpdatePayload) => void;
  onToggleMute: () => void;
}

export function GameScreen({
  snapshot,
  camera,
  faceFrame,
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
        camera={camera}
        faceFrame={faceFrame}
        focusTargets={focusTargets}
        bonusPopup={bonusPopup}
        onInputChange={onInputChange}
      />
    </section>
  );
}

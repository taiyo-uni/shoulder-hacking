import type { FocusTargetSpec, MatchSnapshot } from '../core/types';
import type { AttackInputPayload, BonusPopup } from '../hooks/useGameSession';
import { AttackStage } from './AttackStage';
import { DefendStage } from './DefendStage';
import { StatusBar } from './StatusBar';
import styles from './GameScreen.module.css';

interface GameScreenProps {
  snapshot: MatchSnapshot;
  focusTargets: FocusTargetSpec[];
  maxMissCount: number;
  feintCooldownMaxSec: number;
  isMuted: boolean;
  bonusPopup: BonusPopup | null;
  onAttackInput: (payload: AttackInputPayload) => void;
  onLookBackPan: (pan: number, isDragging: boolean) => void;
  onTapNode: (nodeId: number) => void;
  onFeint: () => void;
  onToggleMute: () => void;
}

export function GameScreen({
  snapshot,
  focusTargets,
  maxMissCount,
  feintCooldownMaxSec,
  isMuted,
  bonusPopup,
  onAttackInput,
  onLookBackPan,
  onTapNode,
  onFeint,
  onToggleMute,
}: GameScreenProps) {
  return (
    <section className={styles.screen} aria-label="プレイ画面">
      <StatusBar
        snapshot={snapshot}
        maxMissCount={maxMissCount}
        isMuted={isMuted}
        onToggleMute={onToggleMute}
      />

      {snapshot.mode === 'ATTACK' ? (
        <AttackStage
          snapshot={snapshot}
          focusTargets={focusTargets}
          bonusPopup={bonusPopup}
          onInput={onAttackInput}
        />
      ) : (
        <DefendStage
          snapshot={snapshot}
          feintCooldownMaxSec={feintCooldownMaxSec}
          bonusPopup={bonusPopup}
          onLookBackPan={onLookBackPan}
          onTapNode={onTapNode}
          onFeint={onFeint}
        />
      )}
    </section>
  );
}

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
  isMuted: boolean;
  bonusPopup: BonusPopup | null;
  onAttackInput: (payload: AttackInputPayload) => void;
  onTapNode: (nodeId: number) => void;
  onLookBack: () => void;
  onFeint: () => void;
  onToggleMute: () => void;
}

export function GameScreen({
  snapshot,
  focusTargets,
  maxMissCount,
  isMuted,
  bonusPopup,
  onAttackInput,
  onTapNode,
  onLookBack,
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
          onTapNode={onTapNode}
          onLookBack={onLookBack}
          onFeint={onFeint}
        />
      )}
    </section>
  );
}

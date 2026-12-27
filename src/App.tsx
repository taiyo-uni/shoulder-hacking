import { GameScreen } from './components/GameScreen';
import { ResultScreen } from './components/ResultScreen';
import { TitleScreen } from './components/TitleScreen';
import { STAGE_1_CONFIG } from './core/stage1Config';
import { useGameSession } from './hooks/useGameSession';
import styles from './App.module.css';

export function App() {
  const {
    snapshot,
    bestScores,
    isNewRecord,
    isMuted,
    bonusPopup,
    startMission,
    returnToTitle,
    sendAttackInput,
    setDefendLookBackPan,
    tapDefendNode,
    triggerFeint,
    toggleMute,
  } = useGameSession(STAGE_1_CONFIG);

  return (
    <div className={styles.viewport}>
      <div className={styles.phoneFrame} onContextMenu={(e) => e.preventDefault()}>
        {snapshot.screen === 'TITLE' && (
          <TitleScreen
            stageNumber={STAGE_1_CONFIG.stageNumber}
            stageTitle={STAGE_1_CONFIG.title}
            bestScores={bestScores}
            onStartMode={startMission}
          />
        )}

        {snapshot.screen === 'PLAYING' && (
          <GameScreen
            snapshot={snapshot}
            focusTargets={STAGE_1_CONFIG.focusTargets}
            maxMissCount={STAGE_1_CONFIG.defendMaxMissCount}
            feintCooldownMaxSec={STAGE_1_CONFIG.defendFeintCooldownSec}
            isMuted={isMuted}
            bonusPopup={bonusPopup}
            onAttackInput={sendAttackInput}
            onLookBackPan={setDefendLookBackPan}
            onTapNode={tapDefendNode}
            onFeint={triggerFeint}
            onToggleMute={toggleMute}
          />
        )}

        {snapshot.screen === 'RESULT' && snapshot.result && (
          <ResultScreen
            result={snapshot.result}
            countermeasures={STAGE_1_CONFIG.countermeasures}
            bestScore={bestScores[snapshot.result.mode]}
            isNewRecord={isNewRecord}
            onRetry={startMission}
            onBackToTitle={returnToTitle}
          />
        )}
      </div>
    </div>
  );
}

export default App;

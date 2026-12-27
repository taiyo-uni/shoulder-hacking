import { GameScreen } from './components/GameScreen';
import { ResultScreen } from './components/ResultScreen';
import { TitleScreen } from './components/TitleScreen';
import { STAGE_1_CONFIG } from './core/stage1Config';
import { useGameSession } from './hooks/useGameSession';
import styles from './App.module.css';

export function App() {
  const {
    snapshot,
    bestScore,
    isNewRecord,
    isMuted,
    bonusPopup,
    startMission,
    updateInput,
    toggleMute,
  } = useGameSession(STAGE_1_CONFIG);

  return (
    <div className={styles.viewport}>
      <div className={styles.phoneFrame} onContextMenu={(e) => e.preventDefault()}>
        {snapshot.screen === 'TITLE' && (
          <TitleScreen
            stageNumber={STAGE_1_CONFIG.stageNumber}
            stageTitle={STAGE_1_CONFIG.title}
            bestScore={bestScore}
            onStart={startMission}
          />
        )}

        {snapshot.screen === 'PLAYING' && (
          <GameScreen
            snapshot={snapshot}
            camera={STAGE_1_CONFIG.camera}
            faceFrame={STAGE_1_CONFIG.faceFrame}
            focusTargets={STAGE_1_CONFIG.focusTargets}
            isMuted={isMuted}
            bonusPopup={bonusPopup}
            onInputChange={updateInput}
            onToggleMute={toggleMute}
          />
        )}

        {snapshot.screen === 'RESULT' && snapshot.result && (
          <ResultScreen
            result={snapshot.result}
            countermeasures={STAGE_1_CONFIG.countermeasures}
            bestScore={bestScore}
            isNewRecord={isNewRecord}
            onRetry={startMission}
          />
        )}
      </div>
    </div>
  );
}

export default App;

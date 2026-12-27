import { useCallback, useEffect, useRef, useState } from 'react';
import { GameEngine } from '../core/gameEngine';
import type { GameEvent, GameSnapshot, GazePoint, StageConfig } from '../core/types';
import { SoundEngine } from '../services/soundEngine';
import { getBestScore, saveBestScore } from '../services/storage';

export interface BonusPopup {
  id: number;
  label: string;
  points: number;
  variant: 'close-call' | 'feint';
}

export interface UseGameSessionReturn {
  snapshot: GameSnapshot;
  bestScore: number;
  isNewRecord: boolean;
  isMuted: boolean;
  bonusPopup: BonusPopup | null;
  startMission: () => void;
  updateInput: (isTouching: boolean, targetPan: number, gaze: GazePoint | null) => void;
  toggleMute: () => void;
}

export function useGameSession(stageConfig: StageConfig): UseGameSessionReturn {
  const engineRef = useRef<GameEngine | null>(null);
  const soundRef = useRef<SoundEngine | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number | null>(null);
  const popupIdRef = useRef(0);
  const popupTimerRef = useRef<number | null>(null);

  if (!engineRef.current) {
    engineRef.current = new GameEngine(stageConfig);
  }
  if (!soundRef.current) {
    soundRef.current = new SoundEngine();
  }

  const [snapshot, setSnapshot] = useState<GameSnapshot>(() => engineRef.current!.getSnapshot());
  const [bestScore, setBestScore] = useState<number>(() => getBestScore(stageConfig.id));
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [bonusPopup, setBonusPopup] = useState<BonusPopup | null>(null);

  const showBonusPopup = useCallback((popup: Omit<BonusPopup, 'id'>) => {
    popupIdRef.current += 1;
    setBonusPopup({ ...popup, id: popupIdRef.current });

    if (popupTimerRef.current !== null) {
      window.clearTimeout(popupTimerRef.current);
    }
    popupTimerRef.current = window.setTimeout(() => {
      setBonusPopup(null);
    }, 1050);
  }, []);

  const handleEvents = useCallback(
    (events: GameEvent[]) => {
      const sound = soundRef.current;
      const engine = engineRef.current;
      if (!sound || !engine) return;

      for (const event of events) {
        switch (event.type) {
          case 'TARGET_STATE_CHANGED': {
            if (event.targetState === 'SAFE') {
              sound.startTypingLoop();
            } else if (event.targetState === 'WARNING' || event.targetState === 'FEINT') {
              // 予兆時はタイピング音をピタッと止め、微かな衣擦れ音のみ鳴らす
              sound.stopTypingLoop();
              sound.playClothRustle();
            } else if (event.targetState === 'DANGER') {
              sound.stopTypingLoop();
            }
            break;
          }
          case 'TENSION_CHANGED':
            if (event.tensionActive) {
              sound.startTensionHeartbeatLoop(event.heartbeatBpm ?? 138);
            } else {
              sound.stopTensionHeartbeatLoop();
            }
            break;
          case 'CLOSE_CALL':
            sound.playBonusChime(true);
            showBonusPopup({
              label: 'CLOSE CALL!',
              points: event.bonusPoints ?? stageConfig.scoring.closeCallBonus,
              variant: 'close-call',
            });
            break;
          case 'FEINT_SEE_THROUGH':
            sound.playBonusChime(false);
            showBonusPopup({
              label: 'FEINT READ!',
              points: event.bonusPoints ?? stageConfig.scoring.feintSeeThroughBonus,
              variant: 'feint',
            });
            break;
          case 'CHAR_REVEALED':
            sound.playCharRevealed();
            break;
          case 'CAUGHT': {
            const snap = engine.getSnapshot();
            if (snap.screen === 'PLAYING' && snap.isCaughtFlashing) {
              sound.playCaughtAlarm();
            }
            break;
          }
          case 'CLEAR': {
            sound.playClearFanfare();
            const snap = engine.getSnapshot();
            if (snap.result) {
              const total = snap.result.score.totalScore;
              const updated = saveBestScore(stageConfig.id, total);
              setIsNewRecord(updated);
              if (updated) {
                setBestScore(total);
              }
            }
            break;
          }
          case 'TIMEOUT':
            sound.playTimeoutSound();
            setIsNewRecord(false);
            break;
        }
      }
    },
    [showBonusPopup, stageConfig.id, stageConfig.scoring.closeCallBonus, stageConfig.scoring.feintSeeThroughBonus]
  );

  const stopLoop = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    lastFrameTimeRef.current = null;
  }, []);

  const runLoop = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;

    const frame = (timestamp: number) => {
      if (lastFrameTimeRef.current === null) {
        lastFrameTimeRef.current = timestamp;
      }
      const deltaSec = (timestamp - lastFrameTimeRef.current) / 1000;
      lastFrameTimeRef.current = timestamp;

      const events = engine.tick(deltaSec);
      if (events.length > 0) {
        handleEvents(events);
      }

      const nextSnapshot = engine.getSnapshot();
      setSnapshot(nextSnapshot);

      if (nextSnapshot.screen === 'PLAYING') {
        rafIdRef.current = window.requestAnimationFrame(frame);
      } else {
        stopLoop();
      }
    };

    stopLoop();
    rafIdRef.current = window.requestAnimationFrame(frame);
  }, [handleEvents, stopLoop]);

  const startMission = useCallback(() => {
    const engine = engineRef.current;
    const sound = soundRef.current;
    if (!engine || !sound) return;

    sound.unlock();
    sound.stopAllLoops();
    setIsNewRecord(false);
    setBonusPopup(null);

    const events = engine.startGame();
    handleEvents(events);
    setSnapshot(engine.getSnapshot());
    runLoop();
  }, [handleEvents, runLoop]);

  const updateInput = useCallback(
    (isTouching: boolean, targetPan: number, gaze: GazePoint | null) => {
      const engine = engineRef.current;
      if (!engine) return;
      const events = engine.setInputState(isTouching, targetPan, gaze);
      if (events.length > 0) {
        handleEvents(events);
      }
      setSnapshot(engine.getSnapshot());
    },
    [handleEvents]
  );

  const toggleMute = useCallback(() => {
    const sound = soundRef.current;
    const engine = engineRef.current;
    if (!sound || !engine) return;

    setIsMuted((prev) => {
      const next = !prev;
      sound.setMuted(next);
      if (!next) {
        sound.unlock();
        const snap = engine.getSnapshot();
        if (snap.screen === 'PLAYING' && !snap.isCaughtFlashing) {
          if (snap.targetState === 'SAFE') {
            sound.startTypingLoop();
          }
          if (snap.tensionHeartbeatActive) {
            sound.startTensionHeartbeatLoop(snap.heartbeatBpm);
          }
        }
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const handleBlur = () => updateInput(false, 0, null);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleBlur);

    return () => {
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleBlur);
      stopLoop();
      if (popupTimerRef.current !== null) {
        window.clearTimeout(popupTimerRef.current);
      }
      soundRef.current?.dispose();
    };
  }, [stopLoop, updateInput]);

  return {
    snapshot,
    bestScore,
    isNewRecord,
    isMuted,
    bonusPopup,
    startMission,
    updateInput,
    toggleMute,
  };
}

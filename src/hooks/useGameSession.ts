import { useCallback, useEffect, useRef, useState } from 'react';
import { GameEngine } from '../core/gameEngine';
import type { GameEvent, GameSnapshot, NormalizedPoint, StageConfig } from '../core/types';
import { SoundEngine } from '../services/soundEngine';
import { getBestScore, saveBestScore } from '../services/storage';

export interface BonusPopup {
  id: number;
  label: string;
  points: number;
  variant: 'close-call' | 'feint';
}

export interface InputUpdatePayload {
  isTouching: boolean;
  targetPan: number;
  imageGaze: NormalizedPoint | null;
  screenCursor: NormalizedPoint | null;
}

export interface UseGameSessionReturn {
  snapshot: GameSnapshot;
  bestScore: number;
  isNewRecord: boolean;
  isMuted: boolean;
  bonusPopup: BonusPopup | null;
  startMission: () => void;
  updateInput: (payload: InputUpdatePayload) => void;
  toggleMute: () => void;
}

export function useGameSession(stageConfig: StageConfig): UseGameSessionReturn {
  const [engine] = useState<GameEngine>(() => new GameEngine(stageConfig));
  const [sound] = useState<SoundEngine>(() => new SoundEngine());
  const rafIdRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number | null>(null);
  const popupIdRef = useRef(0);
  const popupTimerRef = useRef<number | null>(null);

  const [snapshot, setSnapshot] = useState<GameSnapshot>(() => engine.getSnapshot());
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
      for (const event of events) {
        switch (event.type) {
          case 'TARGET_STATE_CHANGED': {
            if (event.targetState === 'SAFE') {
              sound.startTypingLoop();
            } else if (event.targetState === 'WARNING' || event.targetState === 'FEINT') {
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
              label: 'CLOSE CALL',
              points: event.bonusPoints ?? stageConfig.scoring.closeCallBonus,
              variant: 'close-call',
            });
            break;
          case 'FEINT_SEE_THROUGH':
            sound.playBonusChime(false);
            showBonusPopup({
              label: 'FEINT READ',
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
    [
      engine,
      showBonusPopup,
      sound,
      stageConfig.id,
      stageConfig.scoring.closeCallBonus,
      stageConfig.scoring.feintSeeThroughBonus,
    ]
  );

  const stopLoop = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    lastFrameTimeRef.current = null;
  }, []);

  const runLoop = useCallback(() => {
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
  }, [engine, handleEvents, stopLoop]);

  const startMission = useCallback(() => {
    sound.unlock();
    sound.stopAllLoops();
    setIsNewRecord(false);
    setBonusPopup(null);

    const events = engine.startGame();
    handleEvents(events);
    setSnapshot(engine.getSnapshot());
    runLoop();
  }, [engine, handleEvents, runLoop, sound]);

  const updateInput = useCallback(
    (payload: InputUpdatePayload) => {
      const events = engine.setInputState(payload);
      if (events.length > 0) {
        handleEvents(events);
      }
      setSnapshot(engine.getSnapshot());
    },
    [engine, handleEvents]
  );

  const toggleMute = useCallback(() => {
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
  }, [engine, sound]);

  useEffect(() => {
    const handleBlur = () =>
      updateInput({
        isTouching: false,
        targetPan: 0,
        imageGaze: null,
        screenCursor: null,
      });
    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleBlur);

    return () => {
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleBlur);
      stopLoop();
      if (popupTimerRef.current !== null) {
        window.clearTimeout(popupTimerRef.current);
      }
      sound.dispose();
    };
  }, [sound, stopLoop, updateInput]);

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

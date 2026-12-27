import { useCallback, useEffect, useRef, useState } from 'react';
import { AttackerBot } from '../core/bots/attackerBot';
import { DefenderBot } from '../core/bots/defenderBot';
import { MatchEngine } from '../core/matchEngine';
import type {
  GameMode,
  MatchEvent,
  MatchSnapshot,
  NormalizedPoint,
  StageConfig,
} from '../core/types';
import { SoundEngine } from '../services/soundEngine';
import { getBestScore, saveBestScore } from '../services/storage';

export interface BonusPopup {
  id: number;
  label: string;
  points: number;
  variant: 'close-call' | 'feint';
}

export interface AttackInputPayload {
  isTouching: boolean;
  desiredLeanPan: number;
  gaze: NormalizedPoint | null;
}

export interface UseGameSessionReturn {
  snapshot: MatchSnapshot;
  bestScores: Record<GameMode, number>;
  isNewRecord: boolean;
  isMuted: boolean;
  bonusPopup: BonusPopup | null;
  startMission: (mode: GameMode) => void;
  returnToTitle: () => void;
  sendAttackInput: (payload: AttackInputPayload) => void;
  setDefendLookBackPan: (pan: number, isDragging: boolean) => void;
  tapDefendNode: (nodeId: number) => void;
  triggerFeint: () => void;
  toggleMute: () => void;
}

export function useGameSession(stageConfig: StageConfig): UseGameSessionReturn {
  const [engine] = useState<MatchEngine>(() => new MatchEngine(stageConfig));
  const [defenderBot] = useState<DefenderBot>(() => new DefenderBot(stageConfig));
  const [attackerBot] = useState<AttackerBot>(() => new AttackerBot());
  const [sound] = useState<SoundEngine>(() => new SoundEngine());

  const rafIdRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number | null>(null);
  const popupIdRef = useRef(0);
  const popupTimerRef = useRef<number | null>(null);
  const titleModeRef = useRef<GameMode>('ATTACK');

  const [snapshot, setSnapshot] = useState<MatchSnapshot>(() => engine.getSnapshot());
  const [bestScores, setBestScores] = useState<Record<GameMode, number>>(() => ({
    ATTACK: getBestScore(stageConfig.id, 'ATTACK'),
    DEFEND: getBestScore(stageConfig.id, 'DEFEND'),
  }));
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
    }, 1100);
  }, []);

  const handleEvents = useCallback(
    (events: MatchEvent[]) => {
      const snap = engine.getSnapshot();

      for (const event of events) {
        switch (event.type) {
          case 'DEFENDER_POSTURE_CHANGED': {
            if (snap.mode === 'ATTACK') {
              if (event.posture === 'WORKING') {
                sound.startTypingLoop();
              } else if (event.posture === 'WARNING' || event.posture === 'FEINT') {
                sound.stopTypingLoop();
                sound.playClothRustle(0.07);
              } else if (event.posture === 'LOOKING_BACK') {
                sound.stopTypingLoop();
              }
            } else if (snap.mode === 'DEFEND' && event.posture === 'TURNING') {
              // 防衛側が振り向き始めた衣擦れ音と、AIハッカーの回避反応開始
              sound.playClothRustle(0.06);
              attackerBot.onDefenderStartTurning({
                deepPeekThresholdSec: stageConfig.botDeepPeekThresholdSec,
                shallowEvadeSec: stageConfig.botShallowEvadeSec,
                deepEvadeSec: stageConfig.botDeepEvadeSec,
              });
            }
            break;
          }
          case 'BOT_PRESENCE_STARTED': {
            if (snap.mode === 'DEFEND') {
              // ダミーと本物で同じ微かな衣擦れ音を鳴らし、影の持続時間で見極めさせる
              sound.playClothRustle(0.078);
            }
            break;
          }
          case 'BOT_RETREATED':
            sound.playClothRustle(0.095);
            break;
          case 'NODE_TAPPED':
            sound.playNodeTap();
            break;
          case 'LOOK_BACK_WHIFF':
            sound.playWhiffSound();
            break;
          case 'FEINT_TRIGGERED':
            sound.playFeintCough();
            break;
          case 'DEFEND_FEINT_SUCCESS':
            sound.playBonusChime(false);
            showBonusPopup({
              label: 'FEINT SUCCESS',
              points: event.bonusPoints ?? stageConfig.scoring.defendFeintSuccessBonus,
              variant: 'feint',
            });
            break;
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
          case 'CAUGHT':
            sound.playCaughtAlarm();
            break;
          case 'MATCH_ENDED': {
            sound.stopAllLoops();
            const finalSnap = engine.getSnapshot();
            if (finalSnap.result) {
              if (finalSnap.result.playerWon) {
                sound.playVictoryFanfare();
                const mode = finalSnap.result.mode;
                const total = finalSnap.result.score.totalScore;
                const updated = saveBestScore(stageConfig.id, mode, total);
                setIsNewRecord(updated);
                if (updated) {
                  setBestScores((prev) => ({ ...prev, [mode]: total }));
                }
              } else {
                sound.playDefeatSound();
                setIsNewRecord(false);
              }
            }
            break;
          }
        }
      }
    },
    [
      attackerBot,
      engine,
      showBonusPopup,
      sound,
      stageConfig.botDeepEvadeSec,
      stageConfig.botDeepPeekThresholdSec,
      stageConfig.botShallowEvadeSec,
      stageConfig.id,
      stageConfig.scoring.closeCallBonus,
      stageConfig.scoring.defendFeintSuccessBonus,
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

  const runLoop = useCallback(
    (activeMode: GameMode) => {
      const frame = (timestamp: number) => {
        if (lastFrameTimeRef.current === null) {
          lastFrameTimeRef.current = timestamp;
        }
        const deltaSec = Math.min(0.1, (timestamp - lastFrameTimeRef.current) / 1000);
        lastFrameTimeRef.current = timestamp;

        const preSnap = engine.getSnapshot();
        const collectedEvents: MatchEvent[] = [];

        if (activeMode === 'ATTACK') {
          const botCmd = defenderBot.getNextCommand(
            preSnap.defenderState,
            preSnap.attackerState.hackProgress
          );
          if (botCmd) {
            collectedEvents.push(...engine.applyDefenderCommand(botCmd));
          }
        } else {
          const defenderIsLooking =
            preSnap.defenderState.posture === 'TURNING' ||
            preSnap.defenderState.posture === 'LOOKING_BACK' ||
            preSnap.defenderState.posture === 'STUNNED';
          const { command, motionJustStarted } = attackerBot.update(
            deltaSec,
            defenderIsLooking
          );
          if (motionJustStarted) {
            collectedEvents.push({
              type: 'BOT_PRESENCE_STARTED',
              botMotion: motionJustStarted,
            });
          }
          collectedEvents.push(...engine.applyAttackerCommand(command));
        }

        collectedEvents.push(...engine.tick(deltaSec));

        if (collectedEvents.length > 0) {
          handleEvents(collectedEvents);
        }

        const nextSnap = engine.getSnapshot();
        setSnapshot(nextSnap);

        if (nextSnap.screen === 'PLAYING') {
          rafIdRef.current = window.requestAnimationFrame(frame);
        } else {
          stopLoop();
        }
      };

      stopLoop();
      rafIdRef.current = window.requestAnimationFrame(frame);
    },
    [attackerBot, defenderBot, engine, handleEvents, stopLoop]
  );

  const startMission = useCallback(
    (mode: GameMode) => {
      sound.unlock();
      sound.stopAllLoops();
      setIsNewRecord(false);
      setBonusPopup(null);
      titleModeRef.current = mode;

      if (mode === 'DEFEND') {
        attackerBot.reset();
      }

      const initialWorking =
        mode === 'ATTACK' ? defenderBot.pickInitialWorkingDuration(0) : 999;
      const events = engine.startMatch(mode, initialWorking);
      handleEvents(events);
      setSnapshot(engine.getSnapshot());
      runLoop(mode);
    },
    [attackerBot, defenderBot, engine, handleEvents, runLoop, sound]
  );

  const returnToTitle = useCallback(() => {
    stopLoop();
    sound.stopAllLoops();
    setBonusPopup(null);
    setSnapshot((prev) => ({
      ...prev,
      screen: 'TITLE',
      mode: titleModeRef.current,
      result: null,
    }));
  }, [sound, stopLoop]);

  const sendAttackInput = useCallback(
    (payload: AttackInputPayload) => {
      const snap = engine.getSnapshot();
      if (snap.mode !== 'ATTACK') return;
      const events = engine.applyAttackerCommand(payload);
      if (events.length > 0) {
        handleEvents(events);
      }
      setSnapshot(engine.getSnapshot());
    },
    [engine, handleEvents]
  );

  const setDefendLookBackPan = useCallback(
    (pan: number, isDragging: boolean) => {
      const events = engine.applyDefenderCommand({
        type: 'SET_LOOK_BACK_PAN',
        pan,
        isDragging,
      });
      if (events.length > 0) {
        handleEvents(events);
      }
      setSnapshot(engine.getSnapshot());
    },
    [engine, handleEvents]
  );

  const tapDefendNode = useCallback(
    (nodeId: number) => {
      const events = engine.applyDefenderCommand({ type: 'TAP_NODE', nodeId });
      if (events.length > 0) {
        handleEvents(events);
      }
      setSnapshot(engine.getSnapshot());
    },
    [engine, handleEvents]
  );

  const triggerFeint = useCallback(() => {
    const events = engine.applyDefenderCommand({ type: 'TRIGGER_FEINT' });
    if (events.length > 0) {
      const interrupted = attackerBot.onDefenderFeint(stageConfig.defendFeintSafeLockoutSec);
      if (interrupted) {
        events.push(...engine.recordDefendFeintSuccess());
      }
      handleEvents(events);
    }
    setSnapshot(engine.getSnapshot());
  }, [attackerBot, engine, handleEvents, stageConfig.defendFeintSafeLockoutSec]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      sound.setMuted(next);
      if (!next) {
        sound.unlock();
        const snap = engine.getSnapshot();
        if (snap.screen === 'PLAYING' && !snap.isCaughtFlashing) {
          if (snap.mode === 'ATTACK' && snap.defenderState.posture === 'WORKING') {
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
    const handleBlur = () => {
      const snap = engine.getSnapshot();
      if (snap.screen !== 'PLAYING') return;
      if (snap.mode === 'ATTACK') {
        sendAttackInput({ isTouching: false, desiredLeanPan: 0, gaze: null });
      } else {
        setDefendLookBackPan(0, false);
      }
    };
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
  }, [engine, sendAttackInput, setDefendLookBackPan, sound, stopLoop]);

  return {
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
  };
}

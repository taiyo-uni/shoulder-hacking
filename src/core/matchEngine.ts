import { calculateMatchScore } from './scoreCalculator';
import type {
  AttackerCommand,
  AttackerState,
  DefenderCommand,
  DefenderPosture,
  DefenderState,
  DifficultyPhaseConfig,
  FocusTargetId,
  GameMode,
  MatchEndReason,
  MatchEvent,
  MatchResult,
  MatchSnapshot,
  ScreenState,
  StageConfig,
} from './types';

export type RandomFn = () => number;

/**
 * ATTACK / DEFEND の両モードを共通の attackerState / defenderState で処理する
 * UI・DOM・Web Audio 非依存の統合試合エンジン。
 */
export class MatchEngine {
  private readonly config: StageConfig;
  private readonly random: RandomFn;

  private screen: ScreenState = 'TITLE';
  private mode: GameMode = 'ATTACK';
  private remainingTimeSec: number;

  private attacker: AttackerState;
  private defender: DefenderState;

  private attackerDesiredPan = 0;
  private attackerAutoLockFocus = false;

  private focusElapsedSec = 0;
  private focusDurationSec = 3.0;
  private typingTimerSec = 0;

  private tensionHeartbeatActive = false;
  private isCaughtFlashing = false;
  private caughtDelayElapsedSec = 0;
  private pendingEndReason: MatchEndReason | null = null;
  private pendingPlayerWon = false;

  private warningAwardedCloseCall = false;
  private warningHadExposure = false;
  private feintAbandoned = false;
  private closeCallCount = 0;
  private feintSeeThroughCount = 0;

  private result: MatchResult | null = null;

  constructor(config: StageConfig, random: RandomFn = Math.random) {
    this.config = config;
    this.random = random;
    this.remainingTimeSec = config.timeLimitSec;
    this.attacker = this.createInitialAttackerState();
    this.defender = this.createInitialDefenderState(3.2);
  }

  public startMatch(mode: GameMode, initialWorkingDurationSec: number): MatchEvent[] {
    this.screen = 'PLAYING';
    this.mode = mode;
    this.remainingTimeSec = this.config.timeLimitSec;

    this.attacker = this.createInitialAttackerState();
    this.defender = this.createInitialDefenderState(initialWorkingDurationSec);

    this.attackerDesiredPan = 0;
    this.attackerAutoLockFocus = false;
    this.focusElapsedSec = 0;
    this.focusDurationSec = this.randomRange(
      this.config.focusSwitchMinSec,
      this.config.focusSwitchMaxSec
    );
    this.typingTimerSec = 0;
    this.tensionHeartbeatActive = false;
    this.isCaughtFlashing = false;
    this.caughtDelayElapsedSec = 0;
    this.pendingEndReason = null;
    this.pendingPlayerWon = false;

    this.warningAwardedCloseCall = false;
    this.warningHadExposure = false;
    this.feintAbandoned = false;
    this.closeCallCount = 0;
    this.feintSeeThroughCount = 0;
    this.result = null;

    return [
      { type: 'DEFENDER_POSTURE_CHANGED', posture: 'WORKING' },
      { type: 'TENSION_CHANGED', tensionActive: false, heartbeatBpm: 92 },
    ];
  }

  public applyAttackerCommand(cmd: AttackerCommand): MatchEvent[] {
    if (this.screen !== 'PLAYING' || this.isCaughtFlashing) {
      return [];
    }

    const events: MatchEvent[] = [];
    this.attacker.isTouching = cmd.isTouching;
    this.attackerDesiredPan = cmd.isTouching ? this.clamp01(cmd.desiredLeanPan) : 0;
    this.attacker.gaze =
      cmd.isTouching && cmd.gaze
        ? { x: this.clamp01(cmd.gaze.x), y: this.clamp01(cmd.gaze.y) }
        : null;
    this.attackerAutoLockFocus = Boolean(cmd.autoLockFocus);

    if (!cmd.isTouching && this.defender.posture === 'FEINT') {
      this.feintAbandoned = true;
    }

    this.updateAttackerExposure(events);
    return events;
  }

  public applyDefenderCommand(cmd: DefenderCommand): MatchEvent[] {
    if (this.screen !== 'PLAYING' || this.isCaughtFlashing) {
      return [];
    }

    const events: MatchEvent[] = [];

    if (cmd.type === 'SET_POSTURE') {
      this.transitionDefenderPosture(cmd.posture, cmd.durationSec, events);
      return events;
    }

    if (cmd.type === 'TAP_NODE') {
      if (this.defender.posture !== 'WORKING') return events;
      if (cmd.nodeId !== this.defender.activeNodeId) return events;

      this.defender.workProgress = Math.min(
        100,
        this.defender.workProgress + this.config.defendWorkPerNode
      );
      this.defender.typingCharIndex = (this.defender.typingCharIndex + 4) % 64;
      this.defender.activeNodeId = this.pickNextNodeId(this.defender.activeNodeId);
      events.push({ type: 'NODE_TAPPED' });

      if (this.defender.workProgress >= 100) {
        this.finishMatch(this.mode === 'DEFEND', 'WORK_COMPLETE', events);
      }
      return events;
    }

    if (cmd.type === 'TRIGGER_LOOK_BACK') {
      if (this.defender.posture !== 'WORKING') return events;
      this.transitionDefenderPosture(
        'LOOKING_BACK',
        this.config.defendLookBackDurationSec,
        events
      );
      if (this.attacker.isExposed) {
        this.triggerCatchFlash(this.mode === 'DEFEND', 'CAUGHT_PEEKING', events);
      } else {
        // 空振りカウント +1（硬直は確認演出後または即時に入る）
        this.defender.missCount += 1;
        events.push({ type: 'LOOK_BACK_WHIFF' });
        if (this.defender.missCount >= this.config.defendMaxMissCount) {
          this.triggerCatchFlash(false, 'MISS_LIMIT', events);
        } else {
          this.transitionDefenderPosture('STUNNED', this.config.defendStunDurationSec, events);
        }
      }
      return events;
    }

    if (cmd.type === 'TRIGGER_FEINT') {
      if (this.defender.posture !== 'WORKING' || this.defender.feintCooldownSec > 0) {
        return events;
      }
      this.defender.feintCooldownSec = this.config.defendFeintCooldownSec;
      this.transitionDefenderPosture('FEINT', 0.9, events);
      events.push({ type: 'FEINT_TRIGGERED' });
      return events;
    }

    return events;
  }

  public tick(rawDeltaSec: number): MatchEvent[] {
    if (this.screen !== 'PLAYING') {
      return [];
    }

    const dt = Math.min(Math.max(rawDeltaSec, 0), 0.1);
    const events: MatchEvent[] = [];

    if (this.isCaughtFlashing) {
      this.caughtDelayElapsedSec += dt;
      // 振り返りカメラを素早く左へパン
      this.defender.lookBackCameraPan = Math.min(1, this.defender.lookBackCameraPan + dt * 6);
      if (this.caughtDelayElapsedSec >= this.config.caughtDelaySec) {
        this.finishMatch(this.pendingPlayerWon, this.pendingEndReason ?? 'CAUGHT_PEEKING', events);
      }
      return events;
    }

    this.remainingTimeSec = Math.max(0, this.remainingTimeSec - dt);

    // 攻撃側の無段階カメラ移動（離すと0.18秒で戻る）
    this.updateAttackerLeanPan(dt);
    this.updateAttackerExposure(events);

    // DEFENDモードのフェイントCT & 振り返りカメラ補間
    if (this.defender.feintCooldownSec > 0) {
      this.defender.feintCooldownSec = Math.max(0, this.defender.feintCooldownSec - dt);
    }
    const targetLookBackPan =
      this.defender.posture === 'LOOKING_BACK' || this.defender.posture === 'STUNNED' ? 1 : 0;
    const panRate = targetLookBackPan > this.defender.lookBackCameraPan ? 12 : 6;
    this.defender.lookBackCameraPan +=
      (targetLookBackPan - this.defender.lookBackCameraPan) * (1 - Math.exp(-panRate * dt));
    if (Math.abs(targetLookBackPan - this.defender.lookBackCameraPan) < 0.01) {
      this.defender.lookBackCameraPan = targetLookBackPan;
    }

    // 攻撃側が露出したまま防衛側が LOOKING_BACK なら現行犯キャッチ
    if (this.defender.posture === 'LOOKING_BACK' && this.attacker.isExposed) {
      this.triggerCatchFlash(this.mode === 'DEFEND', 'CAUGHT_PEEKING', events);
      return events;
    }

    // PC画面の文字入力演出（WORKING時のみ進む）
    if (this.defender.posture === 'WORKING') {
      this.typingTimerSec += dt;
      if (this.typingTimerSec >= 0.11) {
        this.typingTimerSec -= 0.11;
        this.defender.typingCharIndex = (this.defender.typingCharIndex + 1) % 64;
      }
    }

    // ATTACKモード用フォーカス対象ローテーション
    if (this.mode === 'ATTACK') {
      this.focusElapsedSec += dt;
      if (this.focusElapsedSec >= this.focusDurationSec) {
        this.switchFocusTarget();
      }
    }

    // 攻撃側の解析進捗更新
    this.attacker.isFocusingTarget = this.checkAttackerFocusing();
    if (this.attacker.isFocusingTarget) {
      const speed =
        this.mode === 'ATTACK'
          ? this.config.attackHackSpeedPerSec
          : this.config.botHackSpeedPerSec;
      this.attacker.hackProgress = Math.min(100, this.attacker.hackProgress + speed * dt);

      const nextRevealed = Math.min(
        this.config.targetPassword.length,
        Math.floor((this.attacker.hackProgress / 100) * this.config.targetPassword.length)
      );
      if (nextRevealed > this.attacker.revealedCount) {
        this.attacker.revealedCount = nextRevealed;
        this.attacker.revealedPassword = this.buildRevealedPassword(nextRevealed);
        if (this.mode === 'ATTACK') {
          events.push({
            type: 'CHAR_REVEALED',
            revealedChar: this.config.targetPassword[nextRevealed - 1],
          });
        }
      }

      // 後半（75%以上）でうっすら鳴る緊張心拍音
      if (this.mode === 'ATTACK' && !this.tensionHeartbeatActive && this.attacker.hackProgress >= 75) {
        this.tensionHeartbeatActive = true;
        events.push({
          type: 'TENSION_CHANGED',
          tensionActive: true,
          heartbeatBpm: this.getCurrentPhase().heartbeatBpm,
        });
      }

      if (this.attacker.hackProgress >= 100) {
        this.finishMatch(this.mode === 'ATTACK', 'HACK_COMPLETE', events);
        return events;
      }
    }

    // 防衛側の状態経過時間更新
    this.defender.stateElapsedSec += dt;
    this.defender.postureProgress =
      this.defender.stateDurationSec > 0
        ? this.clamp01(this.defender.stateElapsedSec / this.defender.stateDurationSec)
        : 0;

    // DEFENDモードの STUNNED / FEINT / LOOKING_BACK 自動復帰
    if (
      this.mode === 'DEFEND' &&
      this.defender.posture !== 'WORKING' &&
      this.defender.stateElapsedSec >= this.defender.stateDurationSec
    ) {
      this.transitionDefenderPosture('WORKING', 999, events);
    }

    if (this.remainingTimeSec <= 0) {
      this.finishMatch(false, 'TIMEOUT', events);
    }

    return events;
  }

  public getSnapshot(): MatchSnapshot {
    const phase = this.getCurrentPhase();
    return {
      screen: this.screen,
      mode: this.mode,
      phaseId: phase.id,
      heartbeatBpm: phase.heartbeatBpm,
      tensionHeartbeatActive: this.tensionHeartbeatActive,
      timeLimitSec: this.config.timeLimitSec,
      remainingTimeSec: this.remainingTimeSec,
      attackerState: { ...this.attacker },
      defenderState: { ...this.defender },
      isCaughtFlashing: this.isCaughtFlashing,
      closeCallCount: this.closeCallCount,
      feintSeeThroughCount: this.feintSeeThroughCount,
      result: this.result,
    };
  }

  private transitionDefenderPosture(
    nextPosture: DefenderPosture,
    durationSec: number,
    events: MatchEvent[]
  ): void {
    const prev = this.defender.posture;

    // ATTACKモードでフェイントを見破って覗き込みを維持し続けたらボーナス
    if (
      this.mode === 'ATTACK' &&
      prev === 'FEINT' &&
      nextPosture === 'WORKING' &&
      !this.feintAbandoned &&
      this.attacker.isExposed
    ) {
      this.feintSeeThroughCount += 1;
      events.push({
        type: 'FEINT_SEE_THROUGH',
        bonusPoints: this.config.scoring.feintSeeThroughBonus,
      });
    }

    this.defender.posture = nextPosture;
    this.defender.stateElapsedSec = 0;
    this.defender.stateDurationSec = durationSec;
    this.defender.postureProgress = 0;

    if (nextPosture === 'WARNING') {
      this.warningAwardedCloseCall = false;
      this.warningHadExposure = this.attacker.isExposed;
    } else if (nextPosture === 'FEINT') {
      this.feintAbandoned = !this.attacker.isExposed;
    }

    events.push({
      type: 'DEFENDER_POSTURE_CHANGED',
      previousPosture: prev,
      posture: nextPosture,
    });
  }

  private updateAttackerLeanPan(dt: number): void {
    if (this.attacker.isTouching) {
      // 無段階ドラッグ時はレスポンスよく追従
      const speed = this.mode === 'ATTACK' ? 20 : 4.5;
      const lerp = 1 - Math.exp(-speed * dt);
      this.attacker.leanPan += (this.attackerDesiredPan - this.attacker.leanPan) * lerp;
      if (Math.abs(this.attackerDesiredPan - this.attacker.leanPan) < 0.004) {
        this.attacker.leanPan = this.attackerDesiredPan;
      }
      return;
    }

    if (this.attacker.leanPan > 0) {
      const returnSpeed = 1 / this.config.cameraReturnSec;
      this.attacker.leanPan = Math.max(0, this.attacker.leanPan - returnSpeed * dt);
    }
  }

  private updateAttackerExposure(events: MatchEvent[]): void {
    const prev = this.attacker.isExposed;
    const next = this.attacker.leanPan > this.config.exposureLeanThreshold;
    this.attacker.isExposed = next;

    if (prev !== next) {
      events.push({ type: 'ATTACKER_EXPOSURE_CHANGED', isExposed: next });
    }

    if (this.mode === 'ATTACK' && this.defender.posture === 'WARNING') {
      if (next) {
        this.warningHadExposure = true;
      } else if (this.warningHadExposure && !this.warningAwardedCloseCall) {
        const remaining = this.defender.stateDurationSec - this.defender.stateElapsedSec;
        if (remaining >= 0 && remaining <= this.config.scoring.closeCallWindowSec) {
          this.warningAwardedCloseCall = true;
          this.closeCallCount += 1;
          events.push({
            type: 'CLOSE_CALL',
            bonusPoints: this.config.scoring.closeCallBonus,
          });
        }
      }
    } else if (this.defender.posture === 'FEINT' && !next) {
      this.feintAbandoned = true;
    }
  }

  private checkAttackerFocusing(): boolean {
    if (this.attackerAutoLockFocus) {
      return this.attacker.leanPan >= this.config.peekActiveLeanThreshold;
    }

    if (!this.attacker.isTouching || !this.attacker.gaze) return false;
    if (this.attacker.leanPan < this.config.peekActiveLeanThreshold) return false;

    const target = this.config.focusTargets.find(
      (t) => t.id === this.attacker.activeFocusTargetId
    );
    if (!target) return false;

    const left = target.x - target.hitPaddingX;
    const right = target.x + target.width + target.hitPaddingX;
    const top = target.y - target.hitPaddingY;
    const bottom = target.y + target.height + target.hitPaddingY;

    return (
      this.attacker.gaze.x >= left &&
      this.attacker.gaze.x <= right &&
      this.attacker.gaze.y >= top &&
      this.attacker.gaze.y <= bottom
    );
  }

  private switchFocusTarget(): void {
    const targets = this.config.focusTargets;
    const candidates = targets.filter((t) => t.id !== this.attacker.activeFocusTargetId);
    const next = candidates[Math.floor(this.random() * candidates.length)] ?? targets[0];
    this.attacker.activeFocusTargetId = next.id as FocusTargetId;
    this.focusElapsedSec = 0;
    this.focusDurationSec = this.randomRange(
      this.config.focusSwitchMinSec,
      this.config.focusSwitchMaxSec
    );
  }

  private triggerCatchFlash(
    playerWon: boolean,
    endReason: MatchEndReason,
    events: MatchEvent[]
  ): void {
    if (this.isCaughtFlashing) return;
    this.isCaughtFlashing = true;
    this.caughtDelayElapsedSec = 0;
    this.pendingPlayerWon = playerWon;
    this.pendingEndReason = endReason;
    this.attacker.isFocusingTarget = false;
    events.push({ type: 'CAUGHT' });
  }

  private finishMatch(
    playerWon: boolean,
    endReason: MatchEndReason,
    events: MatchEvent[]
  ): void {
    this.screen = 'RESULT';
    this.isCaughtFlashing = false;
    this.tensionHeartbeatActive = false;
    this.attacker.isTouching = false;
    this.attacker.isFocusingTarget = false;

    const score = calculateMatchScore({
      mode: this.mode,
      playerWon,
      endReason,
      remainingTimeSec: this.remainingTimeSec,
      closeCallCount: this.closeCallCount,
      feintSeeThroughCount: this.feintSeeThroughCount,
      missCount: this.defender.missCount,
      scoring: this.config.scoring,
    });

    this.result = {
      mode: this.mode,
      playerWon,
      endReason,
      remainingTimeSec: this.remainingTimeSec,
      attackerProgress: this.attacker.hackProgress,
      defenderWorkProgress: this.defender.workProgress,
      revealedPassword: this.attacker.revealedPassword,
      closeCallCount: this.closeCallCount,
      feintSeeThroughCount: this.feintSeeThroughCount,
      missCount: this.defender.missCount,
      score,
    };

    events.push({ type: 'MATCH_ENDED' });
  }

  private getCurrentPhase(): DifficultyPhaseConfig {
    const progress = this.attacker.hackProgress;
    for (const phase of this.config.phases) {
      if (progress >= phase.minProgress && progress < phase.maxProgress) {
        return phase;
      }
    }
    return this.config.phases[this.config.phases.length - 1];
  }

  private createInitialAttackerState(): AttackerState {
    return {
      leanPan: 0,
      isExposed: false,
      isTouching: false,
      gaze: null,
      activeFocusTargetId: this.config.focusTargets[0].id,
      isFocusingTarget: false,
      hackProgress: 0,
      revealedCount: 0,
      revealedPassword: '*'.repeat(this.config.targetPassword.length),
    };
  }

  private createInitialDefenderState(initialDurationSec: number): DefenderState {
    return {
      posture: 'WORKING',
      postureProgress: 0,
      stateElapsedSec: 0,
      stateDurationSec: initialDurationSec,
      workProgress: 0,
      activeNodeId: Math.floor(this.random() * 4),
      missCount: 0,
      feintCooldownSec: 0,
      lookBackCameraPan: 0,
      typingCharIndex: 0,
    };
  }

  private buildRevealedPassword(count: number): string {
    const target = this.config.targetPassword;
    return target.slice(0, count) + '*'.repeat(target.length - count);
  }

  private pickNextNodeId(currentId: number): number {
    const offset = 1 + Math.floor(this.random() * 3);
    return (currentId + offset) % 4;
  }

  private randomRange(min: number, max: number): number {
    return min + this.random() * (max - min);
  }

  private clamp01(value: number): number {
    return Math.min(1, Math.max(0, value));
  }
}

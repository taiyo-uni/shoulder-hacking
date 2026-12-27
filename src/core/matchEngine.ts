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

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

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
  private elapsedPlaySec = 0;

  private attacker: AttackerState;
  private defender: DefenderState;

  private attackerDesiredPan = 0;
  private attackerAutoLockFocus = false;

  // DEFENDモードの左ドラッグ・0.5秒振り向き制御
  private defendDesiredLookBackPan = 0;
  private defendIsDraggingLookBack = false;
  private turnStartPan = 0;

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
    this.elapsedPlaySec = 0;

    this.attacker = this.createInitialAttackerState();
    this.defender = this.createInitialDefenderState(initialWorkingDurationSec);

    this.attackerDesiredPan = 0;
    this.attackerAutoLockFocus = false;
    this.defendDesiredLookBackPan = 0;
    this.defendIsDraggingLookBack = false;
    this.turnStartPan = 0;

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

    if (cmd.botMotion !== undefined) {
      this.attacker.botMotion = cmd.botMotion;
    }
    if (cmd.presenceIntensity !== undefined) {
      this.attacker.presenceIntensity = this.clamp01(cmd.presenceIntensity);
    }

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

    if (cmd.type === 'SET_LOOK_BACK_PAN') {
      if (this.defender.posture !== 'WORKING') {
        this.defendIsDraggingLookBack = false;
        return events;
      }

      this.defendIsDraggingLookBack = cmd.isDragging;
      this.defendDesiredLookBackPan = cmd.isDragging ? this.clamp01(cmd.pan) : 0;

      // 一定以上左へドラッグした時点で0.5秒の振り向きモーションにコミット
      if (
        cmd.isDragging &&
        this.defendDesiredLookBackPan >= this.config.defendLookBackTriggerThreshold
      ) {
        this.startDefenderTurn(events);
      }
      return events;
    }

    if (cmd.type === 'TAP_NODE') {
      if (this.defender.posture !== 'WORKING') return events;
      if (this.defendIsDraggingLookBack) return events;
      if (this.defender.nodeCooldownSec > 0) return events;
      if (cmd.nodeId !== this.defender.activeNodeId) return events;

      const efficiency = this.defender.underPressure
        ? this.config.defendPressureEfficiency
        : 1.0;
      const gain = this.config.defendWorkPerNode * efficiency;

      this.defender.workProgress = Math.min(100, this.defender.workProgress + gain);
      this.defender.nodeCooldownSec = this.config.defendNodeCooldownSec;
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
      this.startDefenderTurn(events);
      return events;
    }

    if (cmd.type === 'TRIGGER_FEINT') {
      if (this.defender.posture !== 'WORKING' || this.defender.feintCooldownSec > 0) {
        return events;
      }
      this.defender.feintCooldownSec = this.config.defendFeintCooldownSec;
      this.defendIsDraggingLookBack = false;
      this.defendDesiredLookBackPan = 0;
      this.transitionDefenderPosture('FEINT', this.config.defendFeintLockSec, events);
      events.push({ type: 'FEINT_TRIGGERED' });
      return events;
    }

    return events;
  }

  public recordDefendFeintSuccess(): MatchEvent[] {
    this.defender.feintSuccessCount += 1;
    this.attacker.botMotion = 'IDLE';
    this.attacker.presenceIntensity = 0;
    this.attacker.isTouching = false;
    this.attacker.leanPan = 0;
    this.attacker.isExposed = false;
    this.attacker.peekElapsedSec = 0;
    this.attacker.isAccelerated = false;
    this.attackerDesiredPan = 0;
    this.defender.underPressure = false;

    return [
      { type: 'BOT_RETREATED' },
      {
        type: 'DEFEND_FEINT_SUCCESS',
        bonusPoints: this.config.scoring.defendFeintSuccessBonus,
      },
    ];
  }

  public tick(rawDeltaSec: number): MatchEvent[] {
    if (this.screen !== 'PLAYING') {
      return [];
    }

    const dt = Math.min(Math.max(rawDeltaSec, 0), 0.1);
    const events: MatchEvent[] = [];

    this.elapsedPlaySec += dt;

    if (this.isCaughtFlashing) {
      this.caughtDelayElapsedSec += dt;
      this.defender.lookBackCameraPan = Math.min(1, this.defender.lookBackCameraPan + dt * 7);
      if (this.caughtDelayElapsedSec >= this.config.caughtDelaySec) {
        this.finishMatch(this.pendingPlayerWon, this.pendingEndReason ?? 'CAUGHT_PEEKING', events);
      }
      return events;
    }

    this.remainingTimeSec = Math.max(0, this.remainingTimeSec - dt);

    // 攻撃側の移動更新
    this.updateAttackerLeanPan(dt);
    this.updateAttackerExposure(events);

    // DEFENDモードの各種クールダウン
    if (this.defender.feintCooldownSec > 0) {
      this.defender.feintCooldownSec = Math.max(0, this.defender.feintCooldownSec - dt);
    }
    if (this.defender.nodeCooldownSec > 0) {
      this.defender.nodeCooldownSec = Math.max(0, this.defender.nodeCooldownSec - dt);
    }

    // 防衛側の状態経過時間を先に進める
    this.defender.stateElapsedSec += dt;
    this.defender.postureProgress =
      this.defender.stateDurationSec > 0
        ? this.clamp01(this.defender.stateElapsedSec / this.defender.stateDurationSec)
        : 0;

    // DEFENDモードのカメラ補間と0.5秒振り向き完了判定
    if (this.mode === 'DEFEND') {
      if (this.defender.posture === 'TURNING') {
        const eased = easeInOutCubic(this.defender.postureProgress);
        this.defender.lookBackCameraPan =
          this.turnStartPan + (1 - this.turnStartPan) * eased;

        // 0.5秒の振り向きが完了した瞬間に視認・キャッチ判定を実行
        if (this.defender.stateElapsedSec >= this.defender.stateDurationSec) {
          this.executeLookBackVerdict(events);
          if (this.isCaughtFlashing) {
            return events;
          }
        }
      } else if (
        this.defender.posture === 'LOOKING_BACK' ||
        this.defender.posture === 'STUNNED'
      ) {
        this.defender.lookBackCameraPan = 1;
      } else if (this.defendIsDraggingLookBack && this.defender.posture === 'WORKING') {
        // コミット閾値未満のわずかな予備ドラッグ追従
        const previewTarget = Math.min(0.18, this.defendDesiredLookBackPan * 0.75);
        const lerp = 1 - Math.exp(-18 * dt);
        this.defender.lookBackCameraPan +=
          (previewTarget - this.defender.lookBackCameraPan) * lerp;
      } else if (this.defender.lookBackCameraPan > 0) {
        const returnSpeed = 1 / this.config.cameraReturnSec;
        this.defender.lookBackCameraPan = Math.max(
          0,
          this.defender.lookBackCameraPan - returnSpeed * dt
        );
      }
    }

    // DEFENDモード: 覗き見放置によるプレッシャーデバフと1.8倍加速
    if (this.mode === 'DEFEND') {
      const botPeeking = this.attacker.botMotion === 'PEEKING';
      this.defender.underPressure = botPeeking;
      if (botPeeking) {
        this.attacker.peekElapsedSec += dt;
        this.attacker.isAccelerated =
          this.attacker.peekElapsedSec >= this.config.botAccelDelaySec;
      } else {
        this.attacker.peekElapsedSec = 0;
        this.attacker.isAccelerated = false;
      }
    }

    // ATTACKモード: 露出したまま防衛側が LOOKING_BACK なら現行犯キャッチ
    if (
      this.mode === 'ATTACK' &&
      this.defender.posture === 'LOOKING_BACK' &&
      this.attacker.isExposed
    ) {
      this.triggerCatchFlash(false, 'CAUGHT_PEEKING', events);
      return events;
    }

    // PC画面文字入力演出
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
      let speed = this.config.attackHackSpeedPerSec;
      if (this.mode === 'DEFEND') {
        speed =
          this.config.botHackSpeedPerSec *
          (this.attacker.isAccelerated ? this.config.botAccelMultiplier : 1);
      }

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

      if (
        this.mode === 'ATTACK' &&
        !this.tensionHeartbeatActive &&
        this.attacker.hackProgress >= 75
      ) {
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

    // DEFENDモードの STUNNED / FEINT / LOOKING_BACK 自動復帰（TURNINGは上で判定遷移済み）
    if (
      this.mode === 'DEFEND' &&
      this.defender.posture !== 'WORKING' &&
      this.defender.posture !== 'TURNING' &&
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
      elapsedPlaySec: this.elapsedPlaySec,
      attackerState: { ...this.attacker },
      defenderState: { ...this.defender },
      isCaughtFlashing: this.isCaughtFlashing,
      closeCallCount: this.closeCallCount,
      feintSeeThroughCount: this.feintSeeThroughCount,
      result: this.result,
    };
  }

  private startDefenderTurn(events: MatchEvent[]): void {
    this.defendIsDraggingLookBack = false;
    this.defendDesiredLookBackPan = 1;
    this.turnStartPan = this.defender.lookBackCameraPan;
    this.transitionDefenderPosture('TURNING', this.config.defendTurnDurationSec, events);
  }

  private executeLookBackVerdict(events: MatchEvent[]): void {
    this.defendIsDraggingLookBack = false;
    this.defendDesiredLookBackPan = 1;
    this.defender.lookBackCameraPan = 1;

    // 0.5秒経過時点でまだPEEKINGまたは回避動作途中（EVADING）であれば現行犯キャッチ成功！
    // 浅い覗き見（<1.5s）だった場合は0.35sで既にIDLEへ戻り切っているため空振りになる。
    const caught =
      this.mode === 'DEFEND'
        ? this.attacker.botMotion === 'PEEKING' || this.attacker.botMotion === 'EVADING'
        : this.attacker.isExposed;

    if (caught) {
      this.transitionDefenderPosture(
        'LOOKING_BACK',
        this.config.defendLookBackDurationSec,
        events
      );
      this.triggerCatchFlash(this.mode === 'DEFEND', 'CAUGHT_PEEKING', events);
      return;
    }

    // 空振り：2.5秒間硬直＋空振りカウント+1
    this.defender.missCount += 1;
    events.push({ type: 'LOOK_BACK_WHIFF' });
    if (this.defender.missCount >= this.config.defendMaxMissCount) {
      this.triggerCatchFlash(false, 'MISS_LIMIT', events);
    } else {
      this.transitionDefenderPosture('STUNNED', this.config.defendStunDurationSec, events);
    }
  }

  private transitionDefenderPosture(
    nextPosture: DefenderPosture,
    durationSec: number,
    events: MatchEvent[]
  ): void {
    const prev = this.defender.posture;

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
      const speed = this.mode === 'ATTACK' ? 20 : 12;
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
      return this.mode === 'DEFEND'
        ? this.attacker.botMotion === 'PEEKING'
        : this.attacker.leanPan >= this.config.peekActiveLeanThreshold;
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
      feintSuccessCount: this.defender.feintSuccessCount,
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
      feintSuccessCount: this.defender.feintSuccessCount,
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
      botMotion: 'IDLE',
      presenceIntensity: 0,
      peekElapsedSec: 0,
      isAccelerated: false,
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
      nodeCooldownSec: 0,
      missCount: 0,
      feintCooldownSec: 0,
      feintSuccessCount: 0,
      lookBackCameraPan: 0,
      underPressure: false,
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

import { calculateScoreBreakdown } from './scoreCalculator';
import type {
  DifficultyPhaseConfig,
  FailReason,
  FocusTargetId,
  GameEvent,
  GameResult,
  GameSnapshot,
  NormalizedPoint,
  PlayerState,
  ScreenState,
  StageConfig,
  TargetState,
} from './types';

export type RandomFn = () => number;

/**
 * UI / DOM / Web Audio に依存しない純粋なゲームエンジン。
 * カメラズーム覗き込み、9:16 画像空間での視線フォーカス追従、
 * 3箇所のターゲットローテーション、リアルな気配遷移、スコア判定を管理する。
 */
export class GameEngine {
  private readonly config: StageConfig;
  private readonly random: RandomFn;

  private screen: ScreenState = 'TITLE';
  private targetState: TargetState = 'SAFE';
  private playerState: PlayerState = 'IDLE';

  private remainingTimeSec: number;
  private progress = 0;
  private revealedCount = 0;

  // カメラ覗き込み・ポインタ状態
  private cameraPan = 0; // 0 = SAFE(全体表示), 1 = PEEK(PCズーム覗き込み)
  private desiredPan = 0;
  private isTouching = false;
  private imageGaze: NormalizedPoint | null = null;
  private screenCursor: NormalizedPoint | null = null;
  private isFocusingTarget = false;

  // フォーカス対象ローテーション
  private activeFocusTargetId: FocusTargetId;
  private focusElapsedSec = 0;
  private focusDurationSec = 3.0;

  // 後半緊張心拍音（予兆とは無関係・75%以上で常時ON）
  private tensionHeartbeatActive = false;

  private stateElapsedSec = 0;
  private stateDurationSec = 3.2;

  private caughtDelayElapsedSec = 0;
  private isCaughtFlashing = false;

  // ボーナス判定フラグ
  private warningAwardedCloseCall = false;
  private warningHadExposure = false;
  private feintAbandoned = false;

  private closeCallCount = 0;
  private feintSeeThroughCount = 0;
  private result: GameResult | null = null;

  constructor(config: StageConfig, random: RandomFn = Math.random) {
    this.config = config;
    this.random = random;
    this.remainingTimeSec = config.timeLimitSec;
    this.activeFocusTargetId = config.focusTargets[0].id;
  }

  public startGame(): GameEvent[] {
    this.screen = 'PLAYING';
    this.targetState = 'SAFE';
    this.playerState = 'IDLE';
    this.remainingTimeSec = this.config.timeLimitSec;
    this.progress = 0;
    this.revealedCount = 0;

    this.cameraPan = 0;
    this.desiredPan = 0;
    this.isTouching = false;
    this.imageGaze = null;
    this.screenCursor = null;
    this.isFocusingTarget = false;

    this.activeFocusTargetId = this.config.focusTargets[0].id;
    this.focusElapsedSec = 0;
    this.focusDurationSec = this.randomRange(
      this.config.focusSwitchMinSec,
      this.config.focusSwitchMaxSec
    );

    this.tensionHeartbeatActive = false;

    this.stateElapsedSec = 0;
    this.caughtDelayElapsedSec = 0;
    this.isCaughtFlashing = false;
    this.warningAwardedCloseCall = false;
    this.warningHadExposure = false;
    this.feintAbandoned = false;
    this.closeCallCount = 0;
    this.feintSeeThroughCount = 0;
    this.result = null;

    const phase = this.getCurrentPhase();
    this.stateDurationSec = this.randomRange(phase.safeMinSec, phase.safeMaxSec);

    return [
      { type: 'TARGET_STATE_CHANGED', targetState: 'SAFE' },
      { type: 'FOCUS_SWITCHED', focusTargetId: this.activeFocusTargetId },
      { type: 'TENSION_CHANGED', tensionActive: false, heartbeatBpm: phase.heartbeatBpm },
    ];
  }

  public setInputState(params: {
    isTouching: boolean;
    targetPan: number;
    imageGaze: NormalizedPoint | null;
    screenCursor: NormalizedPoint | null;
  }): GameEvent[] {
    if (this.screen !== 'PLAYING' || this.isCaughtFlashing) {
      return [];
    }

    const { isTouching, targetPan, imageGaze, screenCursor } = params;
    const events: GameEvent[] = [];

    this.isTouching = isTouching;
    this.desiredPan = isTouching ? this.clamp01(targetPan) : 0;
    this.imageGaze = isTouching && imageGaze ? imageGaze : null;
    this.screenCursor =
      isTouching && screenCursor
        ? { x: this.clamp01(screenCursor.x), y: this.clamp01(screenCursor.y) }
        : null;

    if (!isTouching && this.targetState === 'FEINT') {
      this.feintAbandoned = true;
    }

    this.updatePlayerExposure(events);
    return events;
  }

  public tick(rawDeltaSec: number): GameEvent[] {
    if (this.screen !== 'PLAYING') {
      return [];
    }

    const dt = Math.min(Math.max(rawDeltaSec, 0), 0.1);
    const events: GameEvent[] = [];

    if (this.isCaughtFlashing) {
      this.caughtDelayElapsedSec += dt;
      if (this.caughtDelayElapsedSec >= this.config.caughtDelaySec) {
        this.finishWithFailure('CAUGHT', events);
      }
      return events;
    }

    this.remainingTimeSec = Math.max(0, this.remainingTimeSec - dt);

    this.updateCameraPan(dt);
    this.updatePlayerExposure(events);

    // 振り向き（DANGER）中にまだ覗き込み状態なら即アウト
    if (
      this.targetState === 'DANGER' &&
      this.cameraPan > this.config.dangerExposurePanThreshold
    ) {
      this.triggerCaught(events);
      return events;
    }

    // フォーカス対象ローテーション
    this.focusElapsedSec += dt;
    if (this.focusElapsedSec >= this.focusDurationSec) {
      this.switchFocusTarget(events);
    }

    // 覗き込み中＆アクティブなオレンジ枠に視線フォーカス円が重なっている間だけ解析進行
    this.isFocusingTarget = this.checkGazeOnActiveTarget();
    if (this.isFocusingTarget) {
      this.progress = Math.min(100, this.progress + this.config.hackSpeedPerSec * dt);
      const nextRevealedCount = this.calculateRevealedCount(this.progress);
      if (nextRevealedCount > this.revealedCount) {
        this.revealedCount = nextRevealedCount;
        events.push({
          type: 'CHAR_REVEALED',
          revealedChar: this.config.targetPassword[nextRevealedCount - 1],
          revealedCount: nextRevealedCount,
        });
      }

      if (!this.tensionHeartbeatActive && this.progress >= 75) {
        this.tensionHeartbeatActive = true;
        events.push({
          type: 'TENSION_CHANGED',
          tensionActive: true,
          heartbeatBpm: this.getCurrentPhase().heartbeatBpm,
        });
      }

      if (this.progress >= 100) {
        this.finishWithClear(events);
        return events;
      }
    }

    if (this.remainingTimeSec <= 0) {
      this.finishWithFailure('TIMEOUT', events);
      return events;
    }

    this.stateElapsedSec += dt;
    if (this.stateElapsedSec >= this.stateDurationSec) {
      this.advanceTargetState(events);
    }

    return events;
  }

  public getSnapshot(): GameSnapshot {
    const phase = this.getCurrentPhase();
    const liveBonusScore =
      this.closeCallCount * this.config.scoring.closeCallBonus +
      this.feintSeeThroughCount * this.config.scoring.feintSeeThroughBonus;

    return {
      screen: this.screen,
      targetState: this.targetState,
      playerState: this.playerState,
      phaseId: phase.id,
      heartbeatBpm: phase.heartbeatBpm,
      tensionHeartbeatActive: this.tensionHeartbeatActive,
      timeLimitSec: this.config.timeLimitSec,
      remainingTimeSec: this.remainingTimeSec,
      progress: this.progress,
      revealedPassword: this.getRevealedPassword(),
      revealedCount: this.revealedCount,
      cameraPan: this.cameraPan,
      isTouching: this.isTouching,
      imageGaze: this.imageGaze,
      screenCursor: this.screenCursor,
      activeFocusTargetId: this.activeFocusTargetId,
      isFocusingTarget: this.isFocusingTarget,
      stateElapsedSec: this.stateElapsedSec,
      stateDurationSec: this.stateDurationSec,
      isCaughtFlashing: this.isCaughtFlashing,
      closeCallCount: this.closeCallCount,
      feintSeeThroughCount: this.feintSeeThroughCount,
      liveBonusScore,
      result: this.result,
    };
  }

  private updateCameraPan(dt: number): void {
    if (this.isTouching) {
      // タッチ・ドラッグ中は滑らかにノートPC方向へズームイン
      const lerp = 1 - Math.exp(-16 * dt);
      this.cameraPan = this.cameraPan + (this.desiredPan - this.cameraPan) * lerp;
      if (Math.abs(this.desiredPan - this.cameraPan) < 0.005) {
        this.cameraPan = this.desiredPan;
      }
      return;
    }

    // 指を離すと約0.18秒で元の全体表示（SAFE）へ戻る
    if (this.cameraPan > 0) {
      const returnSpeed = 1 / this.config.cameraReturnSec;
      this.cameraPan = Math.max(0, this.cameraPan - returnSpeed * dt);
    }
  }

  private updatePlayerExposure(events: GameEvent[]): void {
    const isExposed = this.cameraPan > this.config.dangerExposurePanThreshold;
    const nextPlayerState: PlayerState = isExposed ? 'PEEKING' : 'IDLE';

    if (this.targetState === 'WARNING') {
      if (isExposed) {
        this.warningHadExposure = true;
      } else if (this.warningHadExposure && !this.warningAwardedCloseCall) {
        const remainingWarning = this.stateDurationSec - this.stateElapsedSec;
        if (remainingWarning >= 0 && remainingWarning <= this.config.scoring.closeCallWindowSec) {
          this.warningAwardedCloseCall = true;
          this.closeCallCount += 1;
          events.push({
            type: 'CLOSE_CALL',
            bonusPoints: this.config.scoring.closeCallBonus,
          });
        }
      }
    } else if (this.targetState === 'FEINT' && !isExposed) {
      this.feintAbandoned = true;
    }

    this.playerState = nextPlayerState;
  }

  private checkGazeOnActiveTarget(): boolean {
    if (!this.isTouching || !this.imageGaze) return false;
    if (this.cameraPan < this.config.peekActivePanThreshold) return false;

    const target = this.config.focusTargets.find((t) => t.id === this.activeFocusTargetId);
    if (!target) return false;

    const left = target.x - target.hitPaddingX;
    const right = target.x + target.width + target.hitPaddingX;
    const top = target.y - target.hitPaddingY;
    const bottom = target.y + target.height + target.hitPaddingY;

    return (
      this.imageGaze.x >= left &&
      this.imageGaze.x <= right &&
      this.imageGaze.y >= top &&
      this.imageGaze.y <= bottom
    );
  }

  private switchFocusTarget(events: GameEvent[]): void {
    const targets = this.config.focusTargets;
    const candidates = targets.filter((t) => t.id !== this.activeFocusTargetId);
    const next = candidates[Math.floor(this.random() * candidates.length)] ?? targets[0];
    this.activeFocusTargetId = next.id;
    this.focusElapsedSec = 0;
    this.focusDurationSec = this.randomRange(
      this.config.focusSwitchMinSec,
      this.config.focusSwitchMaxSec
    );
    events.push({ type: 'FOCUS_SWITCHED', focusTargetId: next.id });
  }

  private getCurrentPhase(): DifficultyPhaseConfig {
    for (const phase of this.config.phases) {
      if (this.progress >= phase.minProgress && this.progress < phase.maxProgress) {
        return phase;
      }
    }
    return this.config.phases[this.config.phases.length - 1];
  }

  private advanceTargetState(events: GameEvent[]): void {
    const previousState = this.targetState;
    const phase = this.getCurrentPhase();
    this.stateElapsedSec = 0;

    if (previousState === 'SAFE') {
      const isFeint = phase.feintChance > 0 && this.random() < phase.feintChance;
      this.targetState = isFeint ? 'FEINT' : 'WARNING';
      this.stateDurationSec = phase.warningDurationSec;
      const exposedNow = this.cameraPan > this.config.dangerExposurePanThreshold;
      this.warningAwardedCloseCall = false;
      this.warningHadExposure = exposedNow;
      this.feintAbandoned = !exposedNow;
      events.push({
        type: 'TARGET_STATE_CHANGED',
        previousState,
        targetState: this.targetState,
      });
      return;
    }

    if (previousState === 'WARNING') {
      this.targetState = 'DANGER';
      this.stateDurationSec = this.randomRange(phase.dangerMinSec, phase.dangerMaxSec);
      events.push({
        type: 'TARGET_STATE_CHANGED',
        previousState,
        targetState: 'DANGER',
      });
      if (this.cameraPan > this.config.dangerExposurePanThreshold) {
        this.triggerCaught(events);
      }
      return;
    }

    if (previousState === 'FEINT') {
      if (!this.feintAbandoned && this.cameraPan > this.config.dangerExposurePanThreshold) {
        this.feintSeeThroughCount += 1;
        events.push({
          type: 'FEINT_SEE_THROUGH',
          bonusPoints: this.config.scoring.feintSeeThroughBonus,
        });
      }
      this.targetState = 'SAFE';
      this.stateDurationSec = this.randomRange(phase.safeMinSec, phase.safeMaxSec);
      events.push({
        type: 'TARGET_STATE_CHANGED',
        previousState,
        targetState: 'SAFE',
      });
      return;
    }

    // DANGER -> SAFE
    this.targetState = 'SAFE';
    this.stateDurationSec = this.randomRange(phase.safeMinSec, phase.safeMaxSec);
    events.push({
      type: 'TARGET_STATE_CHANGED',
      previousState,
      targetState: 'SAFE',
    });
  }

  private triggerCaught(events: GameEvent[]): void {
    if (this.isCaughtFlashing) return;
    this.isCaughtFlashing = true;
    this.caughtDelayElapsedSec = 0;
    this.isFocusingTarget = false;
    events.push({ type: 'CAUGHT' });
  }

  private finishWithClear(events: GameEvent[]): void {
    this.screen = 'RESULT';
    this.progress = 100;
    this.revealedCount = this.config.targetPassword.length;
    this.playerState = 'IDLE';
    this.isTouching = false;
    this.isFocusingTarget = false;
    this.tensionHeartbeatActive = false;

    const score = calculateScoreBreakdown({
      cleared: true,
      remainingTimeSec: this.remainingTimeSec,
      closeCallCount: this.closeCallCount,
      feintSeeThroughCount: this.feintSeeThroughCount,
      scoring: this.config.scoring,
    });

    this.result = {
      cleared: true,
      failReason: null,
      progress: 100,
      remainingTimeSec: this.remainingTimeSec,
      revealedPassword: this.config.targetPassword,
      score,
    };

    events.push({ type: 'CLEAR' });
  }

  private finishWithFailure(failReason: FailReason, events: GameEvent[]): void {
    this.screen = 'RESULT';
    this.isCaughtFlashing = false;
    this.playerState = 'IDLE';
    this.isTouching = false;
    this.isFocusingTarget = false;
    this.tensionHeartbeatActive = false;

    const score = calculateScoreBreakdown({
      cleared: false,
      remainingTimeSec: this.remainingTimeSec,
      closeCallCount: this.closeCallCount,
      feintSeeThroughCount: this.feintSeeThroughCount,
      scoring: this.config.scoring,
    });

    this.result = {
      cleared: false,
      failReason,
      progress: this.progress,
      remainingTimeSec: this.remainingTimeSec,
      revealedPassword: this.getRevealedPassword(),
      score,
    };

    events.push({ type: failReason === 'TIMEOUT' ? 'TIMEOUT' : 'CAUGHT' });
  }

  private calculateRevealedCount(progress: number): number {
    const length = this.config.targetPassword.length;
    return Math.min(length, Math.floor((progress / 100) * length));
  }

  private getRevealedPassword(): string {
    const target = this.config.targetPassword;
    return target.slice(0, this.revealedCount) + '*'.repeat(target.length - this.revealedCount);
  }

  private randomRange(min: number, max: number): number {
    return min + this.random() * (max - min);
  }

  private clamp01(value: number): number {
    return Math.min(1, Math.max(0, value));
  }
}

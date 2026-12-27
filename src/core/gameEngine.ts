import { calculateScoreBreakdown } from './scoreCalculator';
import type {
  DifficultyPhaseConfig,
  FailReason,
  FocusTargetId,
  GameEvent,
  GameResult,
  GameSnapshot,
  GazePoint,
  PlayerState,
  ScreenState,
  StageConfig,
  TargetState,
} from './types';

export type RandomFn = () => number;

/**
 * UI / DOM / Web Audio に依存しない純粋なゲームエンジン。
 * カメラパン、視線フォーカス追従、3箇所のターゲットローテーション、
 * ターゲットのリアルな気配遷移、スコア判定をすべてここで管理する。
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

  // 1人称カメラ・操作状態
  private cameraPan = 0; // 0 = SAFE(自分), 1 = PEEK(隣席PC)
  private desiredPan = 0;
  private isTouching = false;
  private gaze: GazePoint | null = null;
  private isFocusingTarget = false;

  // フォーカス対象ローテーション
  private activeFocusTargetId: FocusTargetId;
  private focusElapsedSec = 0;
  private focusDurationSec = 3.0;

  // PC画面リアルタイム入力演出用カウンタ
  private typingTimerSec = 0;
  private typingCharIndex = 0;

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
    this.gaze = null;
    this.isFocusingTarget = false;

    this.activeFocusTargetId = this.config.focusTargets[0].id;
    this.focusElapsedSec = 0;
    this.focusDurationSec = this.randomRange(
      this.config.focusSwitchMinSec,
      this.config.focusSwitchMaxSec
    );

    this.typingTimerSec = 0;
    this.typingCharIndex = 0;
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

  /**
   * タッチ/ドラッグ中の入力状態を更新する
   * @param isTouching 指またはマウスボタンを押しているか
   * @param targetPan 右ドラッグから算出した目標カメラ位置 (0..1)
   * @param gaze ビューポート内の正規化視線座標 (0..1, 0..1)
   */
  public setInputState(
    isTouching: boolean,
    targetPan: number,
    gaze: GazePoint | null
  ): GameEvent[] {
    if (this.screen !== 'PLAYING' || this.isCaughtFlashing) {
      return [];
    }

    const events: GameEvent[] = [];
    this.isTouching = isTouching;
    this.desiredPan = isTouching ? this.clamp01(targetPan) : 0;
    this.gaze = isTouching && gaze ? { x: this.clamp01(gaze.x), y: this.clamp01(gaze.y) } : null;

    if (!isTouching && this.targetState === 'FEINT') {
      // フェイント中に指を離したら見破りボーナス対象外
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

    // 制限時間カウントダウン
    this.remainingTimeSec = Math.max(0, this.remainingTimeSec - dt);

    // カメラ位置の補間（覗き込み時は機敏に追従、離したときは約0.18秒でSAFEへ戻る）
    this.updateCameraPan(dt);
    this.updatePlayerExposure(events);

    // カメラがまだ右（覗き込み側）にあり、ターゲットがDANGERなら即発覚
    if (
      this.targetState === 'DANGER' &&
      this.cameraPan > this.config.dangerExposurePanThreshold
    ) {
      this.triggerCaught(events);
      return events;
    }

    // PC画面リアルタイム入力カウンタは SAFE 中のみ進行する
    if (this.targetState === 'SAFE') {
      this.typingTimerSec += dt;
      if (this.typingTimerSec >= 0.11) {
        this.typingTimerSec -= 0.11;
        this.typingCharIndex = (this.typingCharIndex + 1) % 64;
      }
    }

    // フォーカス対象ローテーション
    this.focusElapsedSec += dt;
    if (this.focusElapsedSec >= this.focusDurationSec) {
      this.switchFocusTarget(events);
    }

    // 覗き込み成立＆視線フォーカス一致時のみ解析が進む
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

      // 後半（75%以上）に入ったら予兆とは無関係の常時心拍音を有効化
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

    // タイムアップ判定
    if (this.remainingTimeSec <= 0) {
      this.finishWithFailure('TIMEOUT', events);
      return events;
    }

    // ターゲット状態遷移タイマー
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
      gaze: this.gaze,
      activeFocusTargetId: this.activeFocusTargetId,
      isFocusingTarget: this.isFocusingTarget,
      typingCharIndex: this.typingCharIndex,
      stateProgress: this.stateDurationSec > 0 ? this.clamp01(this.stateElapsedSec / this.stateDurationSec) : 0,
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
      // ドラッグ中は滑らかかつレスポンス良く追従
      const lerp = 1 - Math.exp(-18 * dt);
      this.cameraPan = this.cameraPan + (this.desiredPan - this.cameraPan) * lerp;
      if (Math.abs(this.desiredPan - this.cameraPan) < 0.005) {
        this.cameraPan = this.desiredPan;
      }
      return;
    }

    // 指を離したら約 cameraReturnSec (0.18秒) で 0.0 まで直線＋減衰で戻る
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
        // 本物の予兆終了直前 0.25秒以内に安全圏へ退避できたら CLOSE CALL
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
    if (!this.isTouching || !this.gaze) return false;
    if (this.cameraPan < this.config.peekActivePanThreshold) return false;

    const target = this.config.focusTargets.find((t) => t.id === this.activeFocusTargetId);
    if (!target) return false;

    const left = target.x - target.hitPadding;
    const right = target.x + target.width + target.hitPadding;
    const top = target.y - target.hitPadding;
    const bottom = target.y + target.height + target.hitPadding;

    return this.gaze.x >= left && this.gaze.x <= right && this.gaze.y >= top && this.gaze.y <= bottom;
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

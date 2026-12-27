import { calculateScoreBreakdown } from './scoreCalculator';
import type {
  DifficultyPhaseConfig,
  FailReason,
  GameEvent,
  GameResult,
  GameSnapshot,
  PlayerState,
  ScreenState,
  StageConfig,
  TargetState,
} from './types';

export type RandomFn = () => number;

/**
 * UI / DOM / Web Audio に依存しない純粋なゲームエンジン。
 * 将来の iOS アプリ化（React Native / Swift 移植等）を想定し、
 * すべての状態遷移・タイマー・判定をここに集約する。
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

  private stateElapsedSec = 0;
  private stateDurationSec = 3.2;

  private caughtDelayElapsedSec = 0;
  private isCaughtFlashing = false;

  // ボーナス判定用フラグ（1回の予兆/フェイントにつき最大1回）
  private warningAwardedCloseCall = false;
  private feintAbandoned = false;
  private warningHadPeek = false;

  private closeCallCount = 0;
  private feintSeeThroughCount = 0;
  private result: GameResult | null = null;

  constructor(config: StageConfig, random: RandomFn = Math.random) {
    this.config = config;
    this.random = random;
    this.remainingTimeSec = config.timeLimitSec;
  }

  public startGame(): GameEvent[] {
    this.screen = 'PLAYING';
    this.targetState = 'SAFE';
    this.playerState = 'IDLE';
    this.remainingTimeSec = this.config.timeLimitSec;
    this.progress = 0;
    this.revealedCount = 0;
    this.stateElapsedSec = 0;
    this.caughtDelayElapsedSec = 0;
    this.isCaughtFlashing = false;
    this.warningAwardedCloseCall = false;
    this.feintAbandoned = false;
    this.warningHadPeek = false;
    this.closeCallCount = 0;
    this.feintSeeThroughCount = 0;
    this.result = null;

    const phase = this.getCurrentPhase();
    this.stateDurationSec = this.randomRange(phase.safeMinSec, phase.safeMaxSec);

    return [{ type: 'TARGET_STATE_CHANGED', targetState: 'SAFE' }];
  }

  public setPeeking(isPeeking: boolean): GameEvent[] {
    if (this.screen !== 'PLAYING' || this.isCaughtFlashing) {
      return [];
    }

    const nextState: PlayerState = isPeeking ? 'PEEKING' : 'IDLE';
    if (nextState === this.playerState) {
      return [];
    }

    const events: GameEvent[] = [];

    if (!isPeeking) {
      // 指を離した瞬間の判定
      if (this.targetState === 'WARNING' && !this.warningAwardedCloseCall) {
        const remainingWarning = this.stateDurationSec - this.stateElapsedSec;
        if (remainingWarning >= 0 && remainingWarning <= this.config.scoring.closeCallWindowSec) {
          this.warningAwardedCloseCall = true;
          this.closeCallCount += 1;
          events.push({
            type: 'CLOSE_CALL',
            bonusPoints: this.config.scoring.closeCallBonus,
          });
        }
      } else if (this.targetState === 'FEINT') {
        // フェイント中に1度でも離したら見破りボーナス対象外
        this.feintAbandoned = true;
      }
    } else if (this.targetState === 'WARNING') {
      this.warningHadPeek = true;
    }

    this.playerState = nextState;

    // DANGER 中に覗き見開始した瞬間に即発覚
    if (this.playerState === 'PEEKING' && this.targetState === 'DANGER') {
      this.triggerCaught(events);
    }

    return events;
  }

  public tick(rawDeltaSec: number): GameEvent[] {
    if (this.screen !== 'PLAYING') {
      return [];
    }

    // タブ復帰時などの極端なフレーム飛びをクランプ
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

    // 覗き見中かつ DANGER なら即アウト
    if (this.playerState === 'PEEKING' && this.targetState === 'DANGER') {
      this.triggerCaught(events);
      return events;
    }

    // 覗き見中なら解析を進める
    if (this.playerState === 'PEEKING') {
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

      if (this.targetState === 'WARNING') {
        this.warningHadPeek = true;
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
    const displayTargetState = this.targetState === 'FEINT' ? 'WARNING' : this.targetState;
    const liveBonusScore =
      this.closeCallCount * this.config.scoring.closeCallBonus +
      this.feintSeeThroughCount * this.config.scoring.feintSeeThroughBonus;

    return {
      screen: this.screen,
      targetState: this.targetState,
      displayTargetState,
      playerState: this.playerState,
      phaseId: phase.id,
      heartbeatBpm: phase.heartbeatBpm,
      timeLimitSec: this.config.timeLimitSec,
      remainingTimeSec: this.remainingTimeSec,
      progress: this.progress,
      revealedPassword: this.getRevealedPassword(),
      revealedCount: this.revealedCount,
      stateElapsedSec: this.stateElapsedSec,
      stateDurationSec: this.stateDurationSec,
      isCaughtFlashing: this.isCaughtFlashing,
      closeCallCount: this.closeCallCount,
      feintSeeThroughCount: this.feintSeeThroughCount,
      liveBonusScore,
      result: this.result,
    };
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
      this.warningAwardedCloseCall = false;
      this.warningHadPeek = this.playerState === 'PEEKING';
      // フェイント突入時点で覗き見していない場合は見破り対象外
      this.feintAbandoned = this.playerState !== 'PEEKING';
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
      // 切り替わった瞬間にまだ覗き見していれば即発覚
      if (this.playerState === 'PEEKING') {
        this.triggerCaught(events);
      }
      return;
    }

    if (previousState === 'FEINT') {
      if (!this.feintAbandoned && this.playerState === 'PEEKING' && this.warningHadPeek) {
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
    this.playerState = 'PEEKING';
    events.push({ type: 'CAUGHT' });
  }

  private finishWithClear(events: GameEvent[]): void {
    this.screen = 'RESULT';
    this.progress = 100;
    this.revealedCount = this.config.targetPassword.length;
    this.playerState = 'IDLE';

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
}

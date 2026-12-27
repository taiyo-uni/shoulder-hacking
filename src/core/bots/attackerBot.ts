import type { AttackerCommand, AttackerState, DefenderState } from '../types';

export type RandomFn = () => number;

/**
 * DEFEND モード時の相手（覗き見側ハッカー）AIボット。
 * プレイヤーと同じ AttackerCommand を発行するため、将来はオンライン対戦に差し替え可能。
 */
export class AttackerBot {
  private readonly random: RandomFn;
  private isPeeking = false;
  private timerSec = 0;
  private durationSec = 2.6;
  private feintReactTimerSec: number | null = null;

  constructor(random: RandomFn = Math.random) {
    this.random = random;
  }

  public reset(): void {
    this.isPeeking = false;
    this.timerSec = 0;
    this.durationSec = this.randomRange(2.1, 3.6);
    this.feintReactTimerSec = null;
  }

  public onDefenderFeint(): void {
    if (!this.isPeeking || this.feintReactTimerSec !== null) return;
    // フェイントに反応して高確率（約78%）で覗き見を中断する
    if (this.random() < 0.78) {
      this.feintReactTimerSec = this.randomRange(0.22, 0.45);
    }
  }

  public update(
    dt: number,
    _attackerState: AttackerState,
    defenderState: DefenderState
  ): AttackerCommand {
    if (defenderState.posture === 'LOOKING_BACK') {
      // 振り返られた直後は現在の状態を維持（判定はMatchEngineが行う）
      return {
        isTouching: this.isPeeking,
        desiredLeanPan: this.isPeeking ? 1 : 0,
        gaze: null,
        autoLockFocus: this.isPeeking,
      };
    }

    if (this.feintReactTimerSec !== null) {
      this.feintReactTimerSec -= dt;
      if (this.feintReactTimerSec <= 0) {
        this.feintReactTimerSec = null;
        this.isPeeking = false;
        this.timerSec = 0;
        this.durationSec = this.randomRange(2.2, 3.8);
      }
    } else {
      this.timerSec += dt;
      if (this.timerSec >= this.durationSec) {
        this.timerSec = 0;
        this.isPeeking = !this.isPeeking;
        this.durationSec = this.isPeeking
          ? this.randomRange(1.8, 3.5)
          : this.randomRange(2.0, 4.0);
      }
    }

    return {
      isTouching: this.isPeeking,
      desiredLeanPan: this.isPeeking ? 1 : 0,
      gaze: null,
      autoLockFocus: this.isPeeking,
    };
  }

  private randomRange(min: number, max: number): number {
    return min + this.random() * (max - min);
  }
}

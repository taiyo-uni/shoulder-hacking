import type { AttackerCommand, BotMotionType } from '../types';

export type RandomFn = () => number;

/**
 * DEFEND モード時の相手（覗き見側ハッカー）AIボット。
 * - IDLE: スマホ閲覧・無音・影なし
 * - DUMMY (約35%): 姿勢変更・カップ持ちのみ（0.4〜0.6秒ですぐ消える・SAFE扱い）
 * - PEEKING (約65%): 本物の覗き見（3.2〜5.0秒居座る・振り返ると現行犯キャッチ）
 */
export class AttackerBot {
  private readonly random: RandomFn;
  private motion: BotMotionType = 'IDLE';
  private timerSec = 0;
  private durationSec = 2.0;
  private safeLockoutSec = 0;
  private lastMotionWasStart = false;

  constructor(random: RandomFn = Math.random) {
    this.random = random;
  }

  public reset(): void {
    this.motion = 'IDLE';
    this.timerSec = 0;
    // 開始後すぐ心理戦が始まるよう初回待機はやや短め
    this.durationSec = this.randomRange(1.5, 2.5);
    this.safeLockoutSec = 0;
    this.lastMotionWasStart = false;
  }

  /**
   * 防衛側のフェイントに対する反応。
   * PEEKING 中であれば即座に SAFE(IDLE) へ引っ込み、指定秒数は覗き見してこない。
   * @returns フェイントが成功した（覗き見を中断させた）ら true
   */
  public onDefenderFeint(safeLockoutSec: number): boolean {
    if (this.motion !== 'PEEKING') {
      return false;
    }
    this.motion = 'IDLE';
    this.timerSec = 0;
    this.safeLockoutSec = safeLockoutSec;
    this.durationSec = safeLockoutSec + this.randomRange(0.4, 1.3);
    this.lastMotionWasStart = false;
    return true;
  }

  public update(dt: number): { command: AttackerCommand; motionJustStarted: BotMotionType | null } {
    this.lastMotionWasStart = false;
    let started: BotMotionType | null = null;

    if (this.safeLockoutSec > 0) {
      this.safeLockoutSec = Math.max(0, this.safeLockoutSec - dt);
    }

    this.timerSec += dt;
    if (this.timerSec >= this.durationSec) {
      this.timerSec = 0;

      if (this.motion === 'IDLE') {
        if (this.safeLockoutSec > 0) {
          this.durationSec = this.safeLockoutSec + this.randomRange(0.4, 1.2);
        } else {
          // 35%でダミー（0.4〜0.6秒）、65%で本物の覗き見（3.2〜5.0秒）
          const isDummy = this.random() < 0.35;
          if (isDummy) {
            this.motion = 'DUMMY';
            this.durationSec = this.randomRange(0.4, 0.6);
          } else {
            this.motion = 'PEEKING';
            this.durationSec = this.randomRange(3.2, 5.0);
          }
          started = this.motion;
          this.lastMotionWasStart = true;
        }
      } else {
        this.motion = 'IDLE';
        this.durationSec = this.randomRange(1.5, 2.6);
      }
    }

    // 影の強さ：IDLEは0、DUMMYは一瞬だけフワッと出てすぐ消える、PEEKINGはじわっと居座る
    let presenceIntensity = 0;
    if (this.motion === 'DUMMY') {
      const p = Math.min(1, this.timerSec / Math.max(0.01, this.durationSec));
      presenceIntensity = Math.sin(p * Math.PI) * 0.72;
    } else if (this.motion === 'PEEKING') {
      const fadeIn = Math.min(1, this.timerSec / 0.35);
      presenceIntensity = fadeIn;
    }

    const isPeeking = this.motion === 'PEEKING';
    return {
      command: {
        isTouching: isPeeking,
        desiredLeanPan: isPeeking ? 1 : 0,
        gaze: null,
        autoLockFocus: isPeeking,
        botMotion: this.motion,
        presenceIntensity,
      },
      motionJustStarted: this.lastMotionWasStart ? started : null,
    };
  }

  private randomRange(min: number, max: number): number {
    return min + this.random() * (max - min);
  }
}

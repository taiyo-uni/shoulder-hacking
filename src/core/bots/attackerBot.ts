import type { AttackerCommand, BotMotionType } from '../types';

export type RandomFn = () => number;

/**
 * DEFEND モード時の相手（覗き見側ハッカー）AIボット。
 * - IDLE: スマホ閲覧・無音・影なし
 * - DUMMY (約35%): 姿勢変更・カップ持ちのみ（0.4〜0.6秒ですぐ消える・SAFE扱い）
 * - PEEKING (約65%): 本物の覗き見（3.2〜5.0秒居座る）
 * - EVADING: 防衛側の振り向きを察知してスマホへ視線を戻している最中
 *   - 覗き見 1.5秒未満の浅い段階: 約0.35秒で素早く回避完了（0.5秒の振り向きより速く、空振りを誘う）
 *   - 覗き見 1.5秒以上の集中段階: 回避に約0.70秒かかり、0.5秒の振り向きが間に合って現行犯キャッチされる
 */
export class AttackerBot {
  private readonly random: RandomFn;
  private motion: BotMotionType = 'IDLE';
  private timerSec = 0;
  private durationSec = 2.0;
  private peekElapsedSec = 0;
  private evadeElapsedSec = 0;
  private evadeDurationSec = 0.35;
  private safeLockoutSec = 0;

  constructor(random: RandomFn = Math.random) {
    this.random = random;
  }

  public reset(): void {
    this.motion = 'IDLE';
    this.timerSec = 0;
    this.durationSec = this.randomRange(1.5, 2.5);
    this.peekElapsedSec = 0;
    this.evadeElapsedSec = 0;
    this.evadeDurationSec = 0.35;
    this.safeLockoutSec = 0;
  }

  /**
   * 防衛側が振り向きモーション（0.5秒）を開始した瞬間に呼ばれる回避反応
   */
  public onDefenderStartTurning(params: {
    deepPeekThresholdSec: number;
    shallowEvadeSec: number;
    deepEvadeSec: number;
  }): void {
    if (this.motion !== 'PEEKING') {
      return;
    }

    const isDeepPeek = this.peekElapsedSec >= params.deepPeekThresholdSec;
    const baseEvade = isDeepPeek ? params.deepEvadeSec : params.shallowEvadeSec;
    const jitter = (this.random() * 2 - 1) * 0.025;

    this.motion = 'EVADING';
    this.evadeElapsedSec = 0;
    this.evadeDurationSec = Math.max(0.15, baseEvade + jitter);
  }

  /**
   * 防衛側のフェイントに対する反応。
   * PEEKING / EVADING 中であれば即座に SAFE(IDLE) へ引っ込み、指定秒数は覗き見してこない。
   */
  public onDefenderFeint(safeLockoutSec: number): boolean {
    if (this.motion !== 'PEEKING' && this.motion !== 'EVADING') {
      return false;
    }
    this.motion = 'IDLE';
    this.timerSec = 0;
    this.peekElapsedSec = 0;
    this.evadeElapsedSec = 0;
    this.safeLockoutSec = safeLockoutSec;
    this.durationSec = safeLockoutSec + this.randomRange(0.4, 1.3);
    return true;
  }

  public update(
    dt: number,
    defenderIsLookingAtNeighbor = false
  ): { command: AttackerCommand; motionJustStarted: BotMotionType | null } {
    let started: BotMotionType | null = null;

    if (this.safeLockoutSec > 0) {
      this.safeLockoutSec = Math.max(0, this.safeLockoutSec - dt);
    }

    if (this.motion === 'EVADING') {
      this.evadeElapsedSec += dt;
      if (this.evadeElapsedSec >= this.evadeDurationSec) {
        // 振り向き完了より先にスマホへ視線を戻し切った（ごまかし成功）
        this.motion = 'IDLE';
        this.timerSec = 0;
        this.peekElapsedSec = 0;
        this.durationSec = this.randomRange(1.7, 2.8);
      }
    } else {
      if (this.motion === 'PEEKING') {
        this.peekElapsedSec += dt;
      } else {
        this.peekElapsedSec = 0;
      }

      // 防衛側がこちらを向いている最中は IDLE から新規の覗き見を開始しない
      if (!(this.motion === 'IDLE' && defenderIsLookingAtNeighbor)) {
        this.timerSec += dt;
      }

      if (this.timerSec >= this.durationSec) {
        this.timerSec = 0;

        if (this.motion === 'IDLE') {
          if (this.safeLockoutSec > 0 || defenderIsLookingAtNeighbor) {
            this.durationSec = Math.max(0.6, this.safeLockoutSec) + this.randomRange(0.3, 1.0);
          } else {
            // 35%でダミー（0.4〜0.6秒）、65%で本物の覗き見（3.2〜5.0秒）
            const isDummy = this.random() < 0.35;
            if (isDummy) {
              this.motion = 'DUMMY';
              this.durationSec = this.randomRange(0.4, 0.6);
            } else {
              this.motion = 'PEEKING';
              this.peekElapsedSec = 0;
              this.durationSec = this.randomRange(3.2, 5.0);
            }
            started = this.motion;
          }
        } else {
          this.motion = 'IDLE';
          this.peekElapsedSec = 0;
          this.durationSec = this.randomRange(1.5, 2.6);
        }
      }
    }

    let presenceIntensity = 0;
    let desiredLeanPan = 0;

    if (this.motion === 'DUMMY') {
      const p = Math.min(1, this.timerSec / Math.max(0.01, this.durationSec));
      presenceIntensity = Math.sin(p * Math.PI) * 0.72;
      desiredLeanPan = 0;
    } else if (this.motion === 'PEEKING') {
      presenceIntensity = Math.min(1, this.timerSec / 0.35);
      desiredLeanPan = 1;
    } else if (this.motion === 'EVADING') {
      const evadeProgress = Math.min(
        1,
        this.evadeElapsedSec / Math.max(0.01, this.evadeDurationSec)
      );
      const remain = 1 - evadeProgress;
      presenceIntensity = remain;
      desiredLeanPan = remain;
    }

    return {
      command: {
        isTouching: this.motion === 'PEEKING' || this.motion === 'EVADING',
        desiredLeanPan,
        gaze: null,
        // 回避動作に入った後は解析進行を止める
        autoLockFocus: this.motion === 'PEEKING',
        botMotion: this.motion,
        presenceIntensity,
      },
      motionJustStarted: started,
    };
  }

  private randomRange(min: number, max: number): number {
    return min + this.random() * (max - min);
  }
}

import type {
  DefenderCommand,
  DefenderState,
  DifficultyPhaseConfig,
  StageConfig,
} from '../types';

export type RandomFn = () => number;

/**
 * ATTACK モード時の相手（防衛側ターゲット）AIボット。
 * プレイヤーと同じ DefenderCommand を発行するため、将来は通信相手の入力に差し替え可能。
 */
export class DefenderBot {
  private readonly config: StageConfig;
  private readonly random: RandomFn;

  constructor(config: StageConfig, random: RandomFn = Math.random) {
    this.config = config;
    this.random = random;
  }

  public getNextCommand(
    defenderState: DefenderState,
    attackerProgress: number
  ): DefenderCommand | null {
    if (defenderState.stateElapsedSec < defenderState.stateDurationSec) {
      return null;
    }

    const phase = this.pickPhase(attackerProgress);

    if (defenderState.posture === 'WORKING') {
      const isFeint = phase.feintChance > 0 && this.random() < phase.feintChance;
      return {
        type: 'SET_POSTURE',
        posture: isFeint ? 'FEINT' : 'WARNING',
        durationSec: phase.warningDurationSec,
      };
    }

    if (defenderState.posture === 'WARNING') {
      return {
        type: 'SET_POSTURE',
        posture: 'LOOKING_BACK',
        durationSec: this.randomRange(phase.lookBackMinSec, phase.lookBackMaxSec),
      };
    }

    // FEINT or LOOKING_BACK -> WORKING に戻る
    return {
      type: 'SET_POSTURE',
      posture: 'WORKING',
      durationSec: this.randomRange(phase.safeMinSec, phase.safeMaxSec),
    };
  }

  public pickInitialWorkingDuration(attackerProgress: number): number {
    const phase = this.pickPhase(attackerProgress);
    return this.randomRange(phase.safeMinSec, phase.safeMaxSec);
  }

  private pickPhase(progress: number): DifficultyPhaseConfig {
    for (const phase of this.config.phases) {
      if (progress >= phase.minProgress && progress < phase.maxProgress) {
        return phase;
      }
    }
    return this.config.phases[this.config.phases.length - 1];
  }

  private randomRange(min: number, max: number): number {
    return min + this.random() * (max - min);
  }
}

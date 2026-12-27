export type ScreenState = 'TITLE' | 'PLAYING' | 'RESULT';

/**
 * ターゲット（隣の席の会社員）の内部状態
 * NOTE: FEINT は演出上 WARNING と完全に同じに見えるように扱う
 */
export type TargetState = 'SAFE' | 'WARNING' | 'FEINT' | 'DANGER';

/**
 * プレイヤーの操作状態
 */
export type PlayerState = 'IDLE' | 'PEEKING';

export type FailReason = 'CAUGHT' | 'TIMEOUT';

export type ScoreRank = 'S' | 'A' | 'B' | 'C';

export type DifficultyTierId = 'PHASE_1' | 'PHASE_2' | 'PHASE_3';

export interface DifficultyPhaseConfig {
  id: DifficultyTierId;
  minProgress: number;
  maxProgress: number;
  safeMinSec: number;
  safeMaxSec: number;
  warningDurationSec: number;
  dangerMinSec: number;
  dangerMaxSec: number;
  feintChance: number;
  heartbeatBpm: number;
}

export interface ScoreConfig {
  clearBasePoints: number;
  timeBonusPerSecond: number;
  closeCallBonus: number;
  feintSeeThroughBonus: number;
  closeCallWindowSec: number;
  rankThresholds: {
    S: number;
    A: number;
    B: number;
  };
}

export interface StageConfig {
  id: string;
  stageNumber: number;
  title: string;
  timeLimitSec: number;
  targetPassword: string;
  /** 覗き見1秒あたりの解析進捗（%） */
  hackSpeedPerSec: number;
  /** 発覚後、結果画面に遷移するまでの演出時間（秒） */
  caughtDelaySec: number;
  phases: DifficultyPhaseConfig[];
  scoring: ScoreConfig;
  countermeasures: [string, string];
}

export interface ScoreBreakdown {
  basePoints: number;
  timeBonus: number;
  closeCallCount: number;
  closeCallPoints: number;
  feintSeeThroughCount: number;
  feintSeeThroughPoints: number;
  totalScore: number;
  rank: ScoreRank;
}

export interface GameResult {
  cleared: boolean;
  failReason: FailReason | null;
  progress: number;
  remainingTimeSec: number;
  revealedPassword: string;
  score: ScoreBreakdown;
}

export type GameEventType =
  | 'TARGET_STATE_CHANGED'
  | 'CLOSE_CALL'
  | 'FEINT_SEE_THROUGH'
  | 'CHAR_REVEALED'
  | 'CAUGHT'
  | 'CLEAR'
  | 'TIMEOUT';

export interface GameEvent {
  type: GameEventType;
  targetState?: TargetState;
  previousState?: TargetState;
  bonusPoints?: number;
  revealedChar?: string;
  revealedCount?: number;
}

export interface GameSnapshot {
  screen: ScreenState;
  targetState: TargetState;
  /** UIに公開する見た目上の状態（FEINTをWARNINGとしてマスク） */
  displayTargetState: Exclude<TargetState, 'FEINT'>;
  playerState: PlayerState;
  phaseId: DifficultyTierId;
  heartbeatBpm: number;
  timeLimitSec: number;
  remainingTimeSec: number;
  progress: number;
  revealedPassword: string;
  revealedCount: number;
  /** 現在の状態に入ってからの経過時間 / 持続時間（アニメーション同期用） */
  stateElapsedSec: number;
  stateDurationSec: number;
  /** 失敗演出中（赤フラッシュ中） */
  isCaughtFlashing: boolean;
  /** ボーナス計測 */
  closeCallCount: number;
  feintSeeThroughCount: number;
  liveBonusScore: number;
  result: GameResult | null;
}

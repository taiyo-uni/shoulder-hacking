export type ScreenState = 'TITLE' | 'PLAYING' | 'RESULT';

/**
 * ターゲット（隣の席の会社員）の内部状態
 */
export type TargetState = 'SAFE' | 'WARNING' | 'FEINT' | 'DANGER';

export type PlayerState = 'IDLE' | 'PEEKING';

export type FailReason = 'CAUGHT' | 'TIMEOUT';

export type ScoreRank = 'S' | 'A' | 'B' | 'C';

export type DifficultyTierId = 'PHASE_1' | 'PHASE_2' | 'PHASE_3';

export type FocusTargetId = 'PASSWORD_FIELD' | 'TWO_FA_TOAST' | 'STICKY_NOTE';

export interface FocusTargetSpec {
  id: FocusTargetId;
  label: string;
  /** 覗き込みビューポート正規化座標 (0..1) での当たり判定矩形 */
  x: number;
  y: number;
  width: number;
  height: number;
  /** 視線フォーカス円と判定する半径マージン */
  hitPadding: number;
}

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
  /** 視線フォーカス一致時の1秒あたり解析進捗（%） */
  hackSpeedPerSec: number;
  /** 発覚後、結果画面に遷移するまでの演出時間（秒） */
  caughtDelaySec: number;
  /** 指を離してからカメラが SAFE(0.0) に戻りきる時間（秒） */
  cameraReturnSec: number;
  /** この値を超えて右にカメラがある状態で DANGER になると目が合う */
  dangerExposurePanThreshold: number;
  /** この値以上で覗き込み成立（フォーカス解析が可能） */
  peekActivePanThreshold: number;
  /** フォーカス対象切り替え間隔（秒） */
  focusSwitchMinSec: number;
  focusSwitchMaxSec: number;
  focusTargets: FocusTargetSpec[];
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
  | 'FOCUS_SWITCHED'
  | 'TENSION_CHANGED'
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
  focusTargetId?: FocusTargetId;
  tensionActive?: boolean;
  heartbeatBpm?: number;
}

export interface GazePoint {
  x: number;
  y: number;
}

export interface GameSnapshot {
  screen: ScreenState;
  targetState: TargetState;
  playerState: PlayerState;
  phaseId: DifficultyTierId;
  heartbeatBpm: number;
  /** 後半（75%以上）で常時うっすら鳴る緊張心拍音のON/OFF（予兆とは無関係） */
  tensionHeartbeatActive: boolean;
  timeLimitSec: number;
  remainingTimeSec: number;
  progress: number;
  revealedPassword: string;
  revealedCount: number;
  /** 0.0 (自分のスマホ / SAFE) 〜 1.0 (隣の席PC / PEEK) */
  cameraPan: number;
  isTouching: boolean;
  gaze: GazePoint | null;
  activeFocusTargetId: FocusTargetId;
  isFocusingTarget: boolean;
  /** PC画面のリアルタイム文字入力の進み具合（SAFE中のみ進む） */
  typingCharIndex: number;
  /** 現在の状態に入ってからの経過比率 0.0..1.0（リアルな頭・肩・手の予備動作に使用） */
  stateProgress: number;
  stateElapsedSec: number;
  stateDurationSec: number;
  isCaughtFlashing: boolean;
  closeCallCount: number;
  feintSeeThroughCount: number;
  liveBonusScore: number;
  result: GameResult | null;
}

export type ScreenState = 'TITLE' | 'PLAYING' | 'RESULT';

/**
 * ターゲット（隣の席の会社員）の内部状態
 */
export type TargetState = 'SAFE' | 'WARNING' | 'FEINT' | 'DANGER';

export type PlayerState = 'IDLE' | 'PEEKING';

export type FailReason = 'CAUGHT' | 'TIMEOUT';

export type ScoreRank = 'S' | 'A' | 'B' | 'C';

export type DifficultyTierId = 'PHASE_1' | 'PHASE_2' | 'PHASE_3';

export type FocusTargetId = 'PASSWORD_FIELD' | 'AUTH_HEADER' | 'SESSION_PANEL';

export interface FocusTargetSpec {
  id: FocusTargetId;
  label: string;
  /** 9:16 シーン画像内の正規化座標 (0..1) */
  x: number;
  y: number;
  width: number;
  height: number;
  /** 視線フォーカス円との当たり判定マージン（9:16 画像正規化単位） */
  hitPaddingX: number;
  hitPaddingY: number;
}

export interface CameraZoomConfig {
  /** 覗き込み最大時のズーム倍率 */
  maxScale: number;
  /** 覗き込み最大時のXシフト比率（負値で右側・PC方向へ寄る） */
  panX: number;
  /** 覗き込み最大時のYシフト比率 */
  panY: number;
  /** 覗き込み最大時の傾き角度（deg） */
  tiltDeg: number;
}

export interface FaceFrameSpec {
  code: string;
  x: number;
  y: number;
  width: number;
  height: number;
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
  /** この値を超えて覗き込みが残っている状態で DANGER になると目が合う */
  dangerExposurePanThreshold: number;
  /** この値以上で覗き込み成立（フォーカス解析が可能） */
  peekActivePanThreshold: number;
  /** フォーカス対象切り替え間隔（秒） */
  focusSwitchMinSec: number;
  focusSwitchMaxSec: number;
  camera: CameraZoomConfig;
  faceFrame: FaceFrameSpec;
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

export interface NormalizedPoint {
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
  /** 0.0 (全体表示 / SAFE) 〜 1.0 (隣席PCへズーム覗き込み / PEEK) */
  cameraPan: number;
  isTouching: boolean;
  /** 9:16 画像空間の正規化視線座標（当たり判定用） */
  imageGaze: NormalizedPoint | null;
  /** ビューポート空間の正規化ポインタ座標（シアンフォーカス円描画用） */
  screenCursor: NormalizedPoint | null;
  activeFocusTargetId: FocusTargetId;
  isFocusingTarget: boolean;
  stateElapsedSec: number;
  stateDurationSec: number;
  isCaughtFlashing: boolean;
  closeCallCount: number;
  feintSeeThroughCount: number;
  liveBonusScore: number;
  result: GameResult | null;
}

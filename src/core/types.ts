export type ScreenState = 'TITLE' | 'PLAYING' | 'RESULT';

export type GameMode = 'ATTACK' | 'DEFEND';

export type DifficultyTierId = 'PHASE_1' | 'PHASE_2' | 'PHASE_3';

export type ScoreRank = 'S' | 'A' | 'B' | 'C';

export type FocusTargetId = 'PASSWORD_FIELD' | 'TWO_FA_TOAST' | 'STICKY_NOTE';

export type DefenderPosture =
  | 'WORKING'
  | 'WARNING'
  | 'FEINT'
  | 'TURNING'
  | 'LOOKING_BACK'
  | 'STUNNED';

export type BotMotionType = 'IDLE' | 'DUMMY' | 'PEEKING' | 'EVADING';

export type MatchEndReason =
  | 'HACK_COMPLETE'      // 攻撃側が解析100%達成
  | 'CAUGHT_PEEKING'     // 防衛側が覗き見中の攻撃側を現行犯キャッチ
  | 'WORK_COMPLETE'      // 防衛側が作業進捗100%達成
  | 'MISS_LIMIT'         // 防衛側が空振り3回
  | 'TIMEOUT';           // 制限時間切れ

export interface NormalizedPoint {
  x: number;
  y: number;
}

export interface FocusTargetSpec {
  id: FocusTargetId;
  label: string;
  /** 右エリア（SVG viewBox 430x520）内の正規化座標 (0..1) */
  x: number;
  y: number;
  width: number;
  height: number;
  hitPaddingX: number;
  hitPaddingY: number;
}

export interface DifficultyPhaseConfig {
  id: DifficultyTierId;
  minProgress: number;
  maxProgress: number;
  safeMinSec: number;
  safeMaxSec: number;
  warningDurationSec: number;
  lookBackMinSec: number;
  lookBackMaxSec: number;
  feintChance: number;
  heartbeatBpm: number;
}

export interface ScoreConfig {
  clearBasePoints: number;
  timeBonusPerSecond: number;
  closeCallBonus: number;
  feintSeeThroughBonus: number;
  closeCallWindowSec: number;
  catchBonus: number;
  workClearBonus: number;
  noMissBonus: number;
  defendFeintSuccessBonus: number;
  attackRankThresholds: {
    S: number;
    A: number;
    B: number;
  };
  defendRankThresholds: {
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
  /** ATTACKモード（人間操作）のフォーカス一致時解析速度（%/秒） */
  attackHackSpeedPerSec: number;
  /** DEFENDモード（AIハッカー）の覗き見時基本解析速度（%/秒） */
  botHackSpeedPerSec: number;
  /** DEFENDモードで覗き見を放置して加速するまでの秒数 */
  botAccelDelaySec: number;
  /** DEFENDモードで加速時の倍率 */
  botAccelMultiplier: number;
  /** DEFENDモードでAIハッカーが集中して反応が鈍くなる覗き見経過秒数（1.5秒） */
  botDeepPeekThresholdSec: number;
  /** 浅い覗き見（1.5秒未満）時のAIハッカー回避所要秒数（0.35秒） */
  botShallowEvadeSec: number;
  /** 深い覗き見（1.5秒以上）時のAIハッカー回避所要秒数（0.70秒） */
  botDeepEvadeSec: number;
  /** DEFENDモードのノード1タップあたりの通常作業進捗（%） */
  defendWorkPerNode: number;
  /** DEFENDモードで覗き見放置中の作業効率倍率（0.4 = 40%） */
  defendPressureEfficiency: number;
  /** DEFENDモードの次ノード点灯までの最小間隔（秒） */
  defendNodeCooldownSec: number;
  /** DEFENDモードの空振り硬直時間（秒） */
  defendStunDurationSec: number;
  /** DEFENDモードの最大空振り許容回数 */
  defendMaxMissCount: number;
  /** DEFENDモードのフェイント再使用クールタイム（秒） */
  defendFeintCooldownSec: number;
  /** DEFENDモードのフェイント時の作業停止時間（秒） */
  defendFeintLockSec: number;
  /** DEFENDモードでフェイント成功後にAIが覗き見しない安全時間（秒） */
  defendFeintSafeLockoutSec: number;
  /** DEFENDモードで左ドラッグが振り向きモーションを開始するコミット閾値（0..1） */
  defendLookBackTriggerThreshold: number;
  /** DEFENDモードで振り向き始めてから視認・判定するまでの所要時間（0.5秒） */
  defendTurnDurationSec: number;
  /** DEFENDモードの振り返りカメラ確認演出時間（秒） */
  defendLookBackDurationSec: number;
  /** 覗き込みが発覚対象になる leanPan 閾値 */
  exposureLeanThreshold: number;
  /** ATTACKモードでフォーカス解析が可能になる leanPan 閾値 */
  peekActiveLeanThreshold: number;
  /** 指を離してからカメラが戻る時間（秒） */
  cameraReturnSec: number;
  /** 現行犯キャッチ後の演出待ち時間（秒） */
  caughtDelaySec: number;
  /** フォーカス対象切り替え間隔（秒） */
  focusSwitchMinSec: number;
  focusSwitchMaxSec: number;
  focusTargets: FocusTargetSpec[];
  phases: DifficultyPhaseConfig[];
  scoring: ScoreConfig;
  countermeasures: [string, string];
}

/**
 * 攻撃側（覗き見側）の共通状態（人間・AI同一）
 */
export interface AttackerState {
  leanPan: number; // 0.0 (SAFE / スマホ閲覧) 〜 1.0 (PEEK / 覗き込み)
  isExposed: boolean;
  isTouching: boolean;
  gaze: NormalizedPoint | null;
  activeFocusTargetId: FocusTargetId;
  isFocusingTarget: boolean;
  hackProgress: number;
  revealedCount: number;
  revealedPassword: string;
  /** DEFENDモード用: 現在の行動種別（ダミー含む） */
  botMotion: BotMotionType;
  /** DEFENDモード用: PC画面左端・映り込みの微細な影の強さ (0..1) */
  presenceIntensity: number;
  /** DEFENDモード用: 現在の覗き見継続時間（秒） */
  peekElapsedSec: number;
  /** DEFENDモード用: 2秒以上放置による加速状態か */
  isAccelerated: boolean;
}

/**
 * 防衛側（気づく側）の共通状態（人間・AI同一）
 */
export interface DefenderState {
  posture: DefenderPosture;
  postureProgress: number;
  stateElapsedSec: number;
  stateDurationSec: number;
  workProgress: number;
  activeNodeId: number; // 0..3
  nodeCooldownSec: number;
  missCount: number;
  feintCooldownSec: number;
  feintSuccessCount: number;
  /** 防衛側が左へ振り返るカメラパン（0.0 = PC作業 / 1.0 = 隣席確認） */
  lookBackCameraPan: number;
  /** プレッシャーデバフ中（AIがPEEKING中で作業効率40%） */
  underPressure: boolean;
  typingCharIndex: number;
}

/**
 * 攻撃側からの統一入力コマンド（人間ドラッグ or AttackerBot）
 */
export interface AttackerCommand {
  isTouching: boolean;
  desiredLeanPan: number;
  gaze: NormalizedPoint | null;
  autoLockFocus?: boolean;
  botMotion?: BotMotionType;
  presenceIntensity?: number;
}

/**
 * 防衛側からの統一入力コマンド（人間ドラッグ/タップ or DefenderBot）
 */
export type DefenderCommand =
  | { type: 'SET_POSTURE'; posture: DefenderPosture; durationSec: number }
  | { type: 'TAP_NODE'; nodeId: number }
  | { type: 'SET_LOOK_BACK_PAN'; pan: number; isDragging: boolean }
  | { type: 'TRIGGER_LOOK_BACK' }
  | { type: 'TRIGGER_FEINT' };

export interface ScoreBreakdownItem {
  label: string;
  points: number;
}

export interface ScoreBreakdown {
  items: ScoreBreakdownItem[];
  totalScore: number;
  rank: ScoreRank;
}

export interface MatchResult {
  mode: GameMode;
  playerWon: boolean;
  endReason: MatchEndReason;
  remainingTimeSec: number;
  attackerProgress: number;
  defenderWorkProgress: number;
  revealedPassword: string;
  closeCallCount: number;
  feintSeeThroughCount: number;
  feintSuccessCount: number;
  missCount: number;
  score: ScoreBreakdown;
}

export type MatchEventType =
  | 'DEFENDER_POSTURE_CHANGED'
  | 'ATTACKER_EXPOSURE_CHANGED'
  | 'BOT_PRESENCE_STARTED'
  | 'BOT_RETREATED'
  | 'NODE_TAPPED'
  | 'LOOK_BACK_WHIFF'
  | 'FEINT_TRIGGERED'
  | 'DEFEND_FEINT_SUCCESS'
  | 'CLOSE_CALL'
  | 'FEINT_SEE_THROUGH'
  | 'CHAR_REVEALED'
  | 'TENSION_CHANGED'
  | 'CAUGHT'
  | 'MATCH_ENDED';

export interface MatchEvent {
  type: MatchEventType;
  posture?: DefenderPosture;
  previousPosture?: DefenderPosture;
  isExposed?: boolean;
  botMotion?: BotMotionType;
  bonusPoints?: number;
  revealedChar?: string;
  tensionActive?: boolean;
  heartbeatBpm?: number;
}

export interface MatchSnapshot {
  screen: ScreenState;
  mode: GameMode;
  phaseId: DifficultyTierId;
  heartbeatBpm: number;
  tensionHeartbeatActive: boolean;
  timeLimitSec: number;
  remainingTimeSec: number;
  elapsedPlaySec: number;
  attackerState: AttackerState;
  defenderState: DefenderState;
  isCaughtFlashing: boolean;
  closeCallCount: number;
  feintSeeThroughCount: number;
  result: MatchResult | null;
}

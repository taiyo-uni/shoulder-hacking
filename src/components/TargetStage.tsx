import type { BonusPopup } from '../hooks/useGameSession';
import type { PlayerState } from '../core/types';
import styles from './TargetStage.module.css';

interface TargetStageProps {
  displayTargetState: 'SAFE' | 'WARNING' | 'DANGER';
  playerState: PlayerState;
  isCaughtFlashing: boolean;
  bonusPopup: BonusPopup | null;
}

const STATE_META: Record<'SAFE' | 'WARNING' | 'DANGER', { code: string; label: string }> = {
  SAFE: { code: 'SAFE', label: '作業中 — タイピング継続' },
  WARNING: { code: 'WARNING', label: '予兆 — 手が止まった！' },
  DANGER: { code: 'DANGER', label: '振り向き — 視線警戒！' },
};

export function TargetStage({
  displayTargetState,
  playerState,
  isCaughtFlashing,
  bonusPopup,
}: TargetStageProps) {
  const meta = STATE_META[displayTargetState];
  const isPeeking = playerState === 'PEEKING';

  const stageToneClass =
    displayTargetState === 'DANGER' || isCaughtFlashing
      ? styles.danger
      : displayTargetState === 'WARNING'
        ? styles.warning
        : styles.safe;

  return (
    <main className={`${styles.stage} ${stageToneClass}`}>
      <div className={styles.overlayTop}>
        <span className={styles.camLabel}>LIVE // SEAT B-04</span>
        <span className={styles.statusBadge}>
          [{meta.code}] {meta.label}
        </span>
      </div>

      <div className={styles.scene}>
        {/* 予兆（!）マーカー：WARNING / FEINT 共通 */}
        {displayTargetState === 'WARNING' && !isCaughtFlashing && (
          <div className={styles.alertMark} aria-live="polite">
            !
          </div>
        )}

        {/* 発覚時の警告テキスト */}
        {isCaughtFlashing && (
          <div className={styles.caughtBanner} aria-live="assertive">
            EYES MET!!
          </div>
        )}

        {/* ボーナス演出 */}
        {bonusPopup && (
          <div
            key={bonusPopup.id}
            className={`${styles.bonusPopup} ${
              bonusPopup.variant === 'close-call' ? styles.bonusCloseCall : styles.bonusFeint
            }`}
          >
            <strong>{bonusPopup.label}</strong>
            <span>+{bonusPopup.points}</span>
          </div>
        )}

        {/* ターゲット（隣の席の会社員＋ノートPC）SVGシルエット */}
        <svg
          className={`${styles.svgScene} ${
            displayTargetState === 'WARNING' ? styles.silhouetteTwitch : ''
          }`}
          viewBox="0 0 320 260"
          role="img"
          aria-label={`ターゲットの状態: ${meta.label}`}
        >
          {/* カフェテーブル */}
          <rect x="20" y="196" width="280" height="12" rx="4" fill="#16211c" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.5" />
          <rect x="148" y="208" width="24" height="52" fill="#0d1512" />

          {/* ノートPC（左側・テーブル上） */}
          <g className={styles.laptop}>
            {/* 画面部分 */}
            <polygon
              points="56,128 134,120 144,186 64,192"
              fill={isPeeking ? 'rgba(57, 255, 136, 0.22)' : 'rgba(57, 255, 136, 0.08)'}
              stroke="currentColor"
              strokeWidth="2.5"
            />
            {/* 画面内のテキスト行 */}
            <g opacity={isPeeking ? 0.95 : 0.35}>
              <line x1="70" y1="142" x2="120" y2="137" stroke="#39ff88" strokeWidth="3" strokeLinecap="round" />
              <line x1="72" y1="154" x2="112" y2="150" stroke="#39ff88" strokeWidth="3" strokeLinecap="round" />
              <line x1="74" y1="166" x2="126" y2="161" stroke="#39ff88" strokeWidth="3" strokeLinecap="round" />
              <line x1="76" y1="178" x2="104" y2="175" stroke="#39ff88" strokeWidth="3" strokeLinecap="round" />
            </g>
            {/* キーボードベース */}
            <polygon points="64,192 144,186 176,196 90,196" fill="#0d1713" stroke="currentColor" strokeWidth="2" />
          </g>

          {/* 覗き見中のスキャンライン */}
          {isPeeking && !isCaughtFlashing && (
            <g className={styles.scanBeam}>
              <path
                d="M 285 245 L 70 135 L 138 126 Z"
                fill="rgba(57, 255, 136, 0.11)"
                stroke="rgba(57, 255, 136, 0.45)"
                strokeWidth="1"
                strokeDasharray="5 4"
              />
            </g>
          )}

          {/* コーヒーカップ */}
          <g transform="translate(232, 174)">
            <rect x="0" y="6" width="22" height="16" rx="3" fill="#0e1714" stroke="currentColor" strokeOpacity="0.6" strokeWidth="1.8" />
            <path d="M22 10c6 0 6 8 0 8" fill="none" stroke="currentColor" strokeOpacity="0.6" strokeWidth="1.8" />
            <path d="M6 2c0-4 3-5 3-8" fill="none" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.5" strokeLinecap="round" />
            <path d="M14 2c0-4 3-5 3-8" fill="none" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.5" strokeLinecap="round" />
          </g>

          {/* 会社員の体（シルエット） */}
          <g className={styles.personBody}>
            {/* 胴体・肩 */}
            <path
              d="M150 196 C150 152, 168 122, 204 122 C236 122, 252 152, 256 196 Z"
              fill="#0b1310"
              stroke="currentColor"
              strokeWidth="2.5"
            />
            {/* PCへ向かう腕（作業中のみタイピング位置） */}
            {displayTargetState === 'SAFE' && (
              <path
                d="M174 150 L132 184"
                stroke="currentColor"
                strokeWidth="11"
                strokeLinecap="round"
                className={styles.typingArm}
              />
            )}

            {/* 頭部 */}
            <g
              className={
                displayTargetState === 'DANGER'
                  ? styles.headTurned
                  : displayTargetState === 'WARNING'
                    ? styles.headAlert
                    : styles.headSafe
              }
            >
              <circle cx="198" cy="86" r="30" fill="#0b1310" stroke="currentColor" strokeWidth="2.5" />
              {/* 髪のシルエット */}
              <path
                d="M169 84 C170 55, 224 52, 228 82 C222 66, 186 64, 169 84 Z"
                fill="currentColor"
                fillOpacity="0.28"
              />

              {/* 状態ごとの目・視線表現 */}
              {displayTargetState === 'SAFE' && (
                <path
                  d="M176 86 L186 88"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                  opacity="0.7"
                />
              )}

              {displayTargetState === 'WARNING' && (
                <>
                  <circle cx="182" cy="87" r="3.5" fill="currentColor" />
                  <path
                    d="M173 79 L188 81"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                </>
              )}

              {displayTargetState === 'DANGER' && (
                <>
                  {/* こちらを真っ直ぐ見つめる両目と赤い視線 */}
                  <circle cx="186" cy="86" r="4.5" fill="#ff3855" />
                  <circle cx="208" cy="86" r="4.5" fill="#ff3855" />
                  <circle cx="186" cy="86" r="9" fill="none" stroke="#ff3855" strokeWidth="1.5" opacity="0.65" />
                  <circle cx="208" cy="86" r="9" fill="none" stroke="#ff3855" strokeWidth="1.5" opacity="0.65" />
                  <line x1="186" y1="86" x2="160" y2="240" stroke="#ff3855" strokeWidth="1.5" strokeDasharray="4 4" opacity="0.5" />
                  <line x1="208" y1="86" x2="215" y2="240" stroke="#ff3855" strokeWidth="1.5" strokeDasharray="4 4" opacity="0.5" />
                </>
              )}
            </g>
          </g>
        </svg>
      </div>

      <div className={styles.playerStatus}>
        <span className={isPeeking ? styles.playerPeek : styles.playerIdle}>
          {isPeeking ? 'あなた: PC画面を覗き見中' : 'あなた: スマホを見るフリ（安全）'}
        </span>
      </div>
    </main>
  );
}

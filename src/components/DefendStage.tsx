import type { MatchSnapshot } from '../core/types';
import styles from './DefendStage.module.css';

interface DefendStageProps {
  snapshot: MatchSnapshot;
  onTapNode: (nodeId: number) => void;
  onLookBack: () => void;
  onFeint: () => void;
}

const NODE_LABELS = ['AUTH', 'KEY', 'SYNC', 'LOCK'];

export function DefendStage({
  snapshot,
  onTapNode,
  onLookBack,
  onFeint,
}: DefendStageProps) {
  const { attackerState, defenderState, isCaughtFlashing } = snapshot;

  const pan = defenderState.lookBackCameraPan;
  const lean = attackerState.leanPan; // 0 = スマホ, 1 = こちらへ傾いて覗き込み中
  const isWorking = defenderState.posture === 'WORKING';
  const isStunned = defenderState.posture === 'STUNNED';
  const isFeinting = defenderState.posture === 'FEINT';
  const feintReady = defenderState.feintCooldownSec <= 0 && isWorking;

  // カメラが左（隣席ハッカー側）へパンする演出
  const cameraShiftX = 36 * pan;
  const cameraTiltDeg = -2.2 * pan;

  return (
    <div className={styles.wrapper}>
      <main
        className={`${styles.stage} ${isCaughtFlashing ? styles.catchFlash : ''}`}
        aria-label="DEFENDモード：作業を進めつつ左端の気配に注意"
      >
        <div
          className={styles.world}
          style={{
            transform: `translate3d(${cameraShiftX}%, 0, 0) rotate(${cameraTiltDeg}deg)`,
          }}
        >
          {/* 背景 SVG（カフェの夜・暖色ランプ・左端のAIハッカーシルエット・中央PCの光彩） */}
          <svg
            className={styles.bgSvg}
            viewBox="0 0 430 460"
            preserveAspectRatio="xMidYMid slice"
          >
            <defs>
              <linearGradient id="defBg" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0b1120" />
                <stop offset="58%" stopColor="#131c31" />
                <stop offset="100%" stopColor="#0f172a" />
              </linearGradient>
              <radialGradient id="defLamp" cx="24%" cy="18%" r="48%">
                <stop offset="0%" stopColor="rgba(249, 115, 22, 0.16)" />
                <stop offset="100%" stopColor="rgba(11, 17, 32, 0)" />
              </radialGradient>
              <radialGradient id="defPcGlow" cx="62%" cy="54%" r="46%">
                <stop offset="0%" stopColor="rgba(56, 189, 248, 0.24)" />
                <stop offset="65%" stopColor="rgba(34, 211, 238, 0.06)" />
                <stop offset="100%" stopColor="rgba(11, 17, 32, 0)" />
              </radialGradient>
            </defs>

            <rect width="430" height="460" fill="url(#defBg)" />
            <rect width="430" height="460" fill="url(#defLamp)" />
            <rect width="430" height="460" fill="url(#defPcGlow)" />

            {/* デスク */}
            <rect x="0" y="348" width="430" height="112" fill="#172033" />
            <line x1="0" y1="348" x2="430" y2="348" stroke="rgba(34,211,238,0.18)" strokeWidth="1.5" />

            {/* 左端：隣の席のAIハッカー（周辺視野）
                PEEKING中はわずかにこちらへ傾く（警告アイコン・色変化なし） */}
            <g
              style={{
                transform: `translate(${lean * 22}px, ${-lean * 4}px) rotate(${lean * 11}deg)`,
                transformOrigin: '40px 350px',
              }}
            >
              {/* 胴体・肩 */}
              <path
                d="M-36 390 C-30 278, 8 228, 48 228 C82 228, 98 282, 102 390 Z"
                fill="#0f172a"
                stroke={isCaughtFlashing ? '#22d3ee' : 'rgba(148,163,184,0.24)'}
                strokeWidth="2"
              />
              {/* 頭部 */}
              <circle
                cx="46"
                cy="182"
                r="38"
                fill="#0f172a"
                stroke={isCaughtFlashing ? '#22d3ee' : 'rgba(148,163,184,0.26)'}
                strokeWidth="2"
              />
              <path
                d="M10 182 C10 144, 80 138, 84 176 C68 158, 28 158, 10 182 Z"
                fill="#1e293b"
              />
              {/* 目線（覗き込み時だけ横からこちらを見る） */}
              <circle
                cx={58 + lean * 12}
                cy={186 - lean * 4}
                r="2.8"
                fill={isCaughtFlashing ? '#22d3ee' : '#94a3b8'}
              />
              {/* 手元のスマホ（安全時は下向き） */}
              <g
                style={{
                  transform: `translate(${-lean * 6}px, ${lean * 8}px)`,
                }}
              >
                <rect x="64" y="294" width="22" height="36" rx="4" fill="#1e293b" stroke="rgba(56,189,248,0.3)" strokeWidth="1.5" />
                <rect x="68" y="300" width="14" height="24" rx="2" fill="rgba(56,189,248,0.22)" />
              </g>
            </g>
          </svg>

          {/* 中央〜右：自分のPC作業エリア（光る4つのセキュリティノード） */}
          <div className={`${styles.pcArea} ${isFeinting ? styles.pcFeintShift : ''}`}>
            <div className={styles.pcFrame}>
              <div className={styles.pcHeader}>
                <span>LOCAL_TERMINAL // SEC_OPS</span>
                <span className={styles.pcSub}>
                  {isStunned
                    ? `STUN ${defenderState.stateDurationSec - defenderState.stateElapsedSec > 0 ? (defenderState.stateDurationSec - defenderState.stateElapsedSec).toFixed(1) : '0.0'}s`
                    : isFeinting
                      ? 'FEINT_MOTION'
                      : 'ACTIVE'}
                </span>
              </div>

              <div className={styles.nodeGrid}>
                {NODE_LABELS.map((label, idx) => {
                  const isActive = idx === defenderState.activeNodeId && isWorking;
                  return (
                    <button
                      key={label}
                      type="button"
                      id={`btn-defend-node-${idx}`}
                      disabled={!isWorking}
                      className={`${styles.nodeButton} ${isActive ? styles.nodeActive : ''}`}
                      onClick={() => onTapNode(idx)}
                      aria-label={`セキュリティノード ${label}`}
                    >
                      <span className={styles.nodeDiamond} aria-hidden="true" />
                      <span className={styles.nodeLabel}>{label}</span>
                    </button>
                  );
                })}
              </div>

              <div className={styles.pcHint}>
                {isStunned
                  ? '空振り硬直中…'
                  : '光るノードをタップして作業を進めつつ、左端の気配を見張れ'}
              </div>
            </div>
          </div>
        </div>

        {/* 現行犯キャッチ時の演出 */}
        {isCaughtFlashing && snapshot.result === null && (
          <div className={styles.catchBanner} aria-live="assertive">
            {attackerState.isExposed ? 'TARGET SPOTTED // CAUGHT!' : 'MISS LIMIT REACHED'}
          </div>
        )}
      </main>

      {/* 下部2ボタン：振り返る / フェイント */}
      <footer className={styles.controls}>
        <button
          type="button"
          id="btn-look-back"
          disabled={!isWorking || isCaughtFlashing}
          className={styles.lookBackButton}
          onClick={onLookBack}
        >
          <span className={styles.btnCode}>LOOK BACK</span>
          <span className={styles.btnMain}>振り返る</span>
        </button>

        <button
          type="button"
          id="btn-feint"
          disabled={!feintReady || isCaughtFlashing}
          className={styles.feintButton}
          onClick={onFeint}
        >
          <span className={styles.btnCode}>
            {defenderState.feintCooldownSec > 0
              ? `COOLDOWN ${defenderState.feintCooldownSec.toFixed(1)}s`
              : 'FEINT // READY'}
          </span>
          <span className={styles.btnMain}>フェイント</span>
        </button>
      </footer>
    </div>
  );
}

import { useRef, type PointerEvent } from 'react';
import type { MatchSnapshot } from '../core/types';
import type { BonusPopup } from '../hooks/useGameSession';
import styles from './DefendStage.module.css';

interface DefendStageProps {
  snapshot: MatchSnapshot;
  bonusPopup: BonusPopup | null;
  onLookBackPan: (pan: number, isDragging: boolean) => void;
  onTapNode: (nodeId: number) => void;
  onFeint: () => void;
}

const NODE_LABELS = ['AUTH', 'KEY', 'SYNC', 'LOCK'];

export function DefendStage({
  snapshot,
  bonusPopup,
  onLookBackPan,
  onTapNode,
  onFeint,
}: DefendStageProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const startXRef = useRef<number>(0);
  const isDraggingLeftRef = useRef<boolean>(false);

  const { attackerState, defenderState, isCaughtFlashing } = snapshot;
  const isWorking = defenderState.posture === 'WORKING';
  const isStunned = defenderState.posture === 'STUNNED';
  const isFeinting = defenderState.posture === 'FEINT';
  const feintReady = defenderState.feintCooldownSec <= 0 && isWorking;

  const pan = defenderState.lookBackCameraPan; // 0 = 右(自分PC) / 1 = 左(隣席ハッカー)
  // width: 200% の左半分=隣席(translateX=0%)、右半分=自分PC(translateX=-50%)
  const translateXPercent = -50 * (1 - pan);
  const tiltDeg = -1.8 * pan;

  const presence = attackerState.presenceIntensity;
  const botMotion = attackerState.botMotion;
  const botLean = botMotion === 'PEEKING' ? 1 : botMotion === 'DUMMY' ? 0.28 : 0;

  const showIntroHint = snapshot.elapsedPlaySec < 3.0 && pan < 0.08 && !isCaughtFlashing;

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!isWorking || isCaughtFlashing || !viewportRef.current) return;
    pointerIdRef.current = e.pointerId;
    startXRef.current = e.clientX;
    isDraggingLeftRef.current = false;
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId || !viewportRef.current) return;
    if (!isWorking || isCaughtFlashing) return;

    const dx = startXRef.current - e.clientX; // 左方向ドラッグで正の値
    if (dx > 12 && !isDraggingLeftRef.current) {
      isDraggingLeftRef.current = true;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }

    if (isDraggingLeftRef.current) {
      e.preventDefault();
      const rect = viewportRef.current.getBoundingClientRect();
      const fullDragPx = Math.max(120, rect.width * 0.56);
      const rawPan = Math.min(1, Math.max(0, dx / fullDragPx));
      onLookBackPan(rawPan, true);
    }
  };

  const handlePointerEnd = (e: PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== null && pointerIdRef.current !== e.pointerId) return;
    const wasDragging = isDraggingLeftRef.current;
    pointerIdRef.current = null;
    isDraggingLeftRef.current = false;
    if (wasDragging) {
      onLookBackPan(0, false);
    }
  };

  const handleNodeClick = (nodeId: number) => {
    if (isDraggingLeftRef.current || !isWorking || isCaughtFlashing) return;
    onTapNode(nodeId);
  };

  return (
    <div className={styles.wrapper}>
      <main
        ref={viewportRef}
        className={`${styles.viewport} ${isFeinting ? styles.feintShake : ''} ${
          isCaughtFlashing ? styles.catchFlash : ''
        }`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onContextMenu={(e) => e.preventDefault()}
        aria-label="DEFENDモード：光るノードをタップして作業。左へドラッグすると隣の席を振り返る"
      >
        <div
          className={styles.panoramicWorld}
          style={{
            transform: `translate3d(${translateXPercent}%, 0, 0) rotate(${tiltDeg}deg)`,
          }}
        >
          {/* ============ 左エリア: 隣の席のAIハッカー（通常時は画面外） ============ */}
          <div className={styles.leftZone}>
            <svg
              className={styles.sceneSvg}
              viewBox="0 0 430 520"
              preserveAspectRatio="xMidYMid slice"
            >
              <defs>
                <linearGradient id="defBgLeft" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0b1120" />
                  <stop offset="60%" stopColor="#131c31" />
                  <stop offset="100%" stopColor="#0f172a" />
                </linearGradient>
                <radialGradient id="defLampWarm" cx="35%" cy="18%" r="50%">
                  <stop offset="0%" stopColor="rgba(249, 115, 22, 0.18)" />
                  <stop offset="100%" stopColor="rgba(11, 17, 32, 0)" />
                </radialGradient>
              </defs>

              <rect width="430" height="520" fill="url(#defBgLeft)" />
              <rect width="430" height="520" fill="url(#defLampWarm)" />

              {/* カフェテーブル */}
              <rect x="0" y="344" width="430" height="176" fill="#172033" />
              <line x1="0" y1="344" x2="430" y2="344" stroke="rgba(148,163,184,0.2)" strokeWidth="2" />

              {/* コーヒーカップ */}
              <g transform="translate(278, 304)">
                <rect x="0" y="10" width="38" height="32" rx="6" fill="#1e293b" stroke="rgba(148,163,184,0.34)" strokeWidth="2" />
                <path d="M38 16c10 0 10 16 0 16" fill="none" stroke="rgba(148,163,184,0.34)" strokeWidth="4" />
                <ellipse cx="19" cy="12" rx="17" ry="4" fill="#451a03" />
              </g>

              {/* AIハッカー本体 */}
              <g
                style={{
                  transform: `translate(${botLean * 54}px, ${-botLean * 6}px) rotate(${botLean * 14}deg)`,
                  transformOrigin: '175px 380px',
                  transition: 'transform 0.22s ease-out',
                }}
              >
                {/* 胴体・肩 */}
                <path
                  d="M96 420 C102 278, 134 218, 192 218 C244 218, 268 278, 276 420 Z"
                  fill="#0f172a"
                  stroke={
                    isCaughtFlashing && botMotion === 'PEEKING'
                      ? '#22d3ee'
                      : 'rgba(148,163,184,0.28)'
                  }
                  strokeWidth="2.5"
                />
                {/* 頭部 */}
                <circle
                  cx="192"
                  cy="168"
                  r="50"
                  fill="#0f172a"
                  stroke={
                    isCaughtFlashing && botMotion === 'PEEKING'
                      ? '#22d3ee'
                      : 'rgba(148,163,184,0.3)'
                  }
                  strokeWidth="2.5"
                />
                <path
                  d="M144 168 C144 122, 236 116, 242 162 C222 140, 170 140, 144 168 Z"
                  fill="#1e293b"
                />
                {/* 視線 */}
                {botMotion === 'PEEKING' ? (
                  <>
                    <circle cx="222" cy="166" r="4.2" fill="#f97316" />
                    <circle cx="222" cy="166" r="9" fill="none" stroke="#f97316" strokeWidth="1.5" opacity="0.6" />
                  </>
                ) : (
                  <path
                    d="M206 176 L220 182"
                    stroke="#94a3b8"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />
                )}
                {/* スマホ（SAFE/ダミー時は手元で見ている） */}
                <g
                  style={{
                    transform:
                      botMotion === 'DUMMY'
                        ? 'translate(42px, -18px) rotate(12deg)'
                        : 'translate(0, 0)',
                    transition: 'transform 0.2s ease',
                  }}
                >
                  <rect x="218" y="264" width="32" height="54" rx="5" fill="#1e293b" stroke="rgba(56,189,248,0.45)" strokeWidth="2" />
                  <rect x="224" y="272" width="20" height="36" rx="2" fill="rgba(56,189,248,0.22)" />
                </g>
              </g>
            </svg>

            {/* 空振り時の硬直表示 */}
            {isStunned && !isCaughtFlashing && (
              <div className={styles.stunOverlay}>
                <span className={styles.stunCode}>NO THREAT DETECTED</span>
                <span className={styles.stunTimer}>
                  空振り硬直 {(Math.max(0, defenderState.stateDurationSec - defenderState.stateElapsedSec)).toFixed(1)}s
                </span>
              </div>
            )}
          </div>

          {/* ============ 右エリア: 自分のPC作業画面（初期視界） ============ */}
          <div className={styles.rightZone}>
            <div className={styles.rightBg} />

            {/* 左端のごく薄い影の揺れ（本物=長く居座る / ダミー=0.4-0.6秒ですぐ消える） */}
            <div
              className={styles.edgeShadow}
              style={{
                opacity: presence * 0.75,
                transform: `translateX(${(presence - 1) * 28}px) scaleY(${0.92 + presence * 0.1})`,
              }}
              aria-hidden="true"
            />

            {/* 自分のPC作業端末 */}
            <div
              className={`${styles.pcArea} ${
                defenderState.underPressure ? styles.pcUnderPressure : ''
              }`}
            >
              <div className={styles.pcFrame}>
                {/* PC画面内の暗い面へのぼんやりした映り込み */}
                <div
                  className={styles.screenReflection}
                  style={{
                    opacity: presence * 0.55,
                    transform: `translateX(${presence * 14}px)`,
                  }}
                  aria-hidden="true"
                />

                <div className={styles.pcHeader}>
                  <span>LOCAL_TERMINAL // SEC_OPS</span>
                  <span className={styles.pcSub}>
                    {isFeinting ? 'FEINT...' : defenderState.underPressure ? 'LOW_EFF' : 'ACTIVE'}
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
                        onClick={() => handleNodeClick(idx)}
                        aria-label={`セキュリティノード ${label}`}
                      >
                        <span className={styles.nodeDiamond} aria-hidden="true" />
                        <span className={styles.nodeLabel}>{label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className={styles.pcHint}>
                  光るノードをタップして作業完了（100%）を目指せ
                </div>
              </div>
            </div>

            {/* 開始直後3秒間のみの控えめな操作ガイド */}
            {showIntroHint && (
              <div className={styles.introHint} aria-hidden="true">
                ← 左へドラッグで隣を確認
              </div>
            )}
          </div>
        </div>

        {/* ボーナス演出（フェイント成功） */}
        {bonusPopup && (
          <div key={bonusPopup.id} className={styles.bonusPopup}>
            <strong>{bonusPopup.label}</strong>
            <span>+{bonusPopup.points}</span>
          </div>
        )}

        {/* 現行犯キャッチ / 空振り上限 */}
        {isCaughtFlashing && snapshot.result === null && (
          <div className={styles.catchBanner} aria-live="assertive">
            {botMotion === 'PEEKING' ? 'TARGET CAUGHT!' : 'MISS LIMIT REACHED'}
          </div>
        )}
      </main>

      {/* 下部ボタンは「フェイント」1つ（CT 5.0s） */}
      <footer className={styles.controls}>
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
          <span className={styles.btnMain}>フェイント（咳払い・身じろぎ）</span>
        </button>
      </footer>
    </div>
  );
}

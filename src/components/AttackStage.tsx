import { useRef, type PointerEvent } from 'react';
import type { FocusTargetSpec, MatchSnapshot, NormalizedPoint } from '../core/types';
import type { AttackInputPayload, BonusPopup } from '../hooks/useGameSession';
import styles from './AttackStage.module.css';

interface AttackStageProps {
  snapshot: MatchSnapshot;
  focusTargets: FocusTargetSpec[];
  bonusPopup: BonusPopup | null;
  onInput: (payload: AttackInputPayload) => void;
}

const TYPING_LINES = [
  'const session = auth.init();',
  'await db.connect("prod");',
  'token.verify(user.key);',
  'if (!locked) syncCache();',
  'export default config;',
];

function buildTypedLines(charIndex: number): string[] {
  let remaining = charIndex;
  return TYPING_LINES.map((line) => {
    if (remaining <= 0) return '';
    if (remaining >= line.length) {
      remaining -= line.length;
      return line;
    }
    const slice = line.slice(0, remaining);
    remaining = 0;
    return slice;
  });
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

export function AttackStage({
  snapshot,
  focusTargets,
  bonusPopup,
  onInput,
}: AttackStageProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const dragStartXRef = useRef<number>(0);
  const activePointerIdRef = useRef<number | null>(null);

  const computeGaze = (e: PointerEvent<HTMLDivElement>, rect: DOMRect): NormalizedPoint => ({
    x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
    y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
  });

  // 指の横移動に無段階に追従（途中で止めればチラ見、左へ戻せばそのまま退避）
  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (snapshot.isCaughtFlashing || !viewportRef.current) return;
    e.preventDefault();

    activePointerIdRef.current = e.pointerId;
    dragStartXRef.current = e.clientX;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if unsupported
    }

    const rect = viewportRef.current.getBoundingClientRect();
    const gaze = computeGaze(e, rect);
    onInput({
      isTouching: true,
      desiredLeanPan: snapshot.attackerState.leanPan,
      gaze,
    });
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId || !viewportRef.current) return;
    if (snapshot.isCaughtFlashing) return;
    e.preventDefault();

    const rect = viewportRef.current.getBoundingClientRect();
    const gaze = computeGaze(e, rect);
    const fullDragPx = Math.max(120, rect.width * 0.44);
    const dx = e.clientX - dragStartXRef.current;
    const rawPan = Math.min(1, Math.max(0, dx / fullDragPx));

    // 最大覗き込み時は右へ行き過ぎた分だけアンカーを追従させ、
    // 3箇所を上下左右になぞる遊び幅(約60px)を確保する
    if (dx > fullDragPx + 60) {
      dragStartXRef.current = e.clientX - (fullDragPx + 60);
    }

    onInput({
      isTouching: true,
      desiredLeanPan: rawPan,
      gaze,
    });
  };

  const handlePointerEnd = (e: PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== null && activePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    activePointerIdRef.current = null;
    onInput({ isTouching: false, desiredLeanPan: 0, gaze: null });
  };

  const { attackerState, defenderState, isCaughtFlashing } = snapshot;
  const pan = attackerState.leanPan;
  const translateXPercent = -50 * pan;
  const scale = 1 + 0.068 * pan;
  const rotateDeg = 2.1 * pan;
  const vignetteOpacity = 0.1 + 0.56 * pan;

  const isWorking = defenderState.posture === 'WORKING';
  const isWarning = defenderState.posture === 'WARNING';
  const isFeint = defenderState.posture === 'FEINT';
  const isLookingBack = defenderState.posture === 'LOOKING_BACK';

  const sp = defenderState.postureProgress;
  const turnFactor = isWarning ? easeOutCubic(Math.min(1, sp * 1.05)) : isLookingBack ? 1 : 0;
  const feintReachFactor =
    isFeint && sp > 0.2 ? easeOutCubic(Math.min(1, (sp - 0.2) / 0.55)) : 0;

  const shoulderShiftX = -10 * turnFactor + 9 * feintReachFactor;
  const headShiftX = -15 * turnFactor + 5 * feintReachFactor;
  const headTiltDeg = -11 * turnFactor + 6 * feintReachFactor;

  const typedLines = buildTypedLines(14 + defenderState.typingCharIndex);
  const showActiveFocusUI = pan >= 0.55 && !isCaughtFlashing;

  return (
    <main
      ref={viewportRef}
      className={`${styles.viewport} ${isCaughtFlashing ? styles.caughtFlash : ''}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onContextMenu={(e) => e.preventDefault()}
      aria-label="ATTACKモード：右へドラッグして隣席のPCを覗き見"
    >
      <div
        className={styles.panoramicWorld}
        style={{
          transform: `translate3d(${translateXPercent}%, 0, 0) scale(${scale}) rotate(${rotateDeg}deg)`,
        }}
      >
        {/* ============ 左エリア（SAFE: 自分の席） ============ */}
        <div className={styles.leftZone}>
          <svg className={styles.sceneSvg} viewBox="0 0 430 520" preserveAspectRatio="xMidYMid slice">
            <defs>
              <linearGradient id="atkBgLeft" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0b1120" />
                <stop offset="58%" stopColor="#131c31" />
                <stop offset="100%" stopColor="#0f172a" />
              </linearGradient>
              <radialGradient id="cafeLampWarmLeft" cx="50%" cy="22%" r="48%">
                <stop offset="0%" stopColor="rgba(249, 115, 22, 0.22)" />
                <stop offset="55%" stopColor="rgba(245, 158, 11, 0.06)" />
                <stop offset="100%" stopColor="rgba(11, 17, 32, 0)" />
              </radialGradient>
              <linearGradient id="deskSlateLeft" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1e293b" />
                <stop offset="100%" stopColor="#0f172a" />
              </linearGradient>
            </defs>

            <rect width="430" height="520" fill="url(#atkBgLeft)" />
            <rect width="430" height="520" fill="url(#cafeLampWarmLeft)" />

            {/* 窓枠と夜の街灯 */}
            <rect x="28" y="20" width="160" height="230" fill="rgba(30, 41, 59, 0.38)" stroke="rgba(148,163,184,0.16)" strokeWidth="2" />
            <circle cx="88" cy="112" r="24" fill="rgba(251, 191, 36, 0.1)" />
            <circle cx="145" cy="142" r="14" fill="rgba(34, 211, 238, 0.1)" />
            <circle cx="332" cy="96" r="32" fill="rgba(249, 115, 22, 0.1)" />

            {/* デスク */}
            <rect x="0" y="256" width="430" height="264" fill="url(#deskSlateLeft)" />
            <line x1="0" y1="256" x2="430" y2="256" stroke="rgba(34,211,238,0.18)" strokeWidth="1.5" />

            {/* 自分のコーヒーカップ */}
            <g transform="translate(50, 290)">
              <ellipse cx="38" cy="70" rx="44" ry="13" fill="#0b1120" stroke="rgba(148,163,184,0.22)" strokeWidth="1.5" />
              <rect x="14" y="18" width="48" height="52" rx="10" fill="#1e293b" stroke="rgba(148,163,184,0.34)" strokeWidth="2" />
              <path d="M62 28c14 0 14 26 0 26" fill="none" stroke="rgba(148,163,184,0.34)" strokeWidth="5" />
              <ellipse cx="38" cy="20" rx="22" ry="6" fill="#451a03" />
              <path className={styles.steam} d="M30 8c-3-8 4-14 1-22" fill="none" stroke="rgba(226,232,240,0.24)" strokeWidth="2" strokeLinecap="round" />
              <path className={styles.steamDelayed} d="M46 6c-3-8 4-14 1-22" fill="none" stroke="rgba(226,232,240,0.18)" strokeWidth="2" strokeLinecap="round" />
            </g>

            {/* 自分のスマホ（ダミーSNSタイムライン） */}
            <g transform="translate(178, 224) rotate(-6)">
              <rect x="0" y="0" width="166" height="270" rx="20" fill="#090f1d" stroke="#334155" strokeWidth="4" />
              <rect x="8" y="12" width="150" height="246" rx="12" fill="#0f172a" />
              <rect x="58" y="18" width="50" height="6" rx="3" fill="#1e293b" />
              <rect x="16" y="38" width="134" height="74" rx="8" fill="#1e293b" />
              <circle cx="32" cy="54" r="9" fill="#22d3ee" fillOpacity="0.32" />
              <rect x="48" y="47" width="60" height="6" rx="3" fill="#475569" />
              <rect x="48" y="57" width="42" height="5" rx="2.5" fill="#334155" />
              <rect x="24" y="72" width="118" height="6" rx="3" fill="#334155" />
              <rect x="24" y="84" width="94" height="6" rx="3" fill="#293548" />
              <rect x="16" y="122" width="134" height="86" rx="8" fill="#1e293b" />
              <circle cx="32" cy="138" r="9" fill="#f97316" fillOpacity="0.3" />
              <rect x="48" y="131" width="52" height="6" rx="3" fill="#475569" />
              <rect x="24" y="156" width="118" height="36" rx="5" fill="#0f172a" />
              <path d="M36 184l22-18 18 12 16-10 24 16Z" fill="#25364d" />
              <rect x="16" y="220" width="134" height="24" rx="6" fill="#0b1120" />
              <circle cx="42" cy="232" r="4" fill="#22d3ee" fillOpacity="0.6" />
              <circle cx="83" cy="232" r="4" fill="#334155" />
              <circle cx="124" cy="232" r="4" fill="#334155" />
            </g>

            {pan < 0.2 && (
              <g className={styles.swipeHint} transform="translate(298, 152)">
                <text x="0" y="0" fill="#22d3ee" fontSize="12" fontFamily="monospace" textAnchor="middle">
                  右にドラッグで覗き見 →
                </text>
              </g>
            )}
          </svg>
        </div>

        {/* ============ 右エリア（PEEK: 隣の席・肩越し視界） ============ */}
        <div className={styles.rightZone}>
          <svg className={styles.sceneSvg} viewBox="0 0 430 520" preserveAspectRatio="xMidYMid slice">
            <defs>
              <linearGradient id="atkBgRight" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0b1120" />
                <stop offset="60%" stopColor="#111a2e" />
                <stop offset="100%" stopColor="#0f172a" />
              </linearGradient>
              <radialGradient id="cafeLampWarmRight" cx="72%" cy="18%" r="48%">
                <stop offset="0%" stopColor="rgba(249, 115, 22, 0.16)" />
                <stop offset="65%" stopColor="rgba(245, 158, 11, 0.04)" />
                <stop offset="100%" stopColor="rgba(11, 17, 32, 0)" />
              </radialGradient>
              <radialGradient id="pcGlow" cx="50%" cy="50%" r="55%">
                <stop offset="0%" stopColor="rgba(125, 211, 252, 0.34)" />
                <stop offset="48%" stopColor="rgba(34, 211, 238, 0.12)" />
                <stop offset="100%" stopColor="rgba(11, 17, 32, 0)" />
              </radialGradient>
              <linearGradient id="laptopLcd" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#1e3a5f" />
                <stop offset="50%" stopColor="#132946" />
                <stop offset="100%" stopColor="#0f1f36" />
              </linearGradient>
            </defs>

            <rect width="430" height="520" fill="url(#atkBgRight)" />
            <rect width="430" height="520" fill="url(#cafeLampWarmRight)" />

            {/* 隣席テーブル */}
            <rect x="0" y="330" width="430" height="190" fill="#172033" />
            <line x1="0" y1="330" x2="430" y2="330" stroke="rgba(148,163,184,0.18)" strokeWidth="1.5" />

            {/* ノートPCから漏れる青白い光彩 */}
            <ellipse cx="226" cy="238" rx="170" ry="135" fill="url(#pcGlow)" />

            {/* ノートPC（斜め配置） */}
            <g transform="translate(118, 92)">
              <polygon
                points="0,24 218,0 226,222 10,246"
                fill="#1e293b"
                stroke="#38bdf8"
                strokeOpacity="0.45"
                strokeWidth="3"
              />
              <polygon points="10,32 208,10 216,214 18,236" fill="url(#laptopLcd)" />

              {/* リアルタイム入力中のエディタ（予兆・フェイントで停止） */}
              <g fontFamily="monospace" fontSize="9.5" fill="rgba(186, 230, 253, 0.7)">
                {typedLines.map((line, idx) => (
                  <text key={idx} x="22" y={54 + idx * 14}>
                    {line}
                    {isWorking && idx === 2 && defenderState.typingCharIndex % 2 === 0 ? '▌' : ''}
                  </text>
                ))}
              </g>

              {/* ① PW欄 */}
              <g transform="translate(36, 122)">
                <rect x="0" y="0" width="142" height="52" rx="5" fill="rgba(15, 23, 42, 0.85)" stroke="rgba(34,211,238,0.42)" strokeWidth="1.2" />
                <text x="10" y="16" fontSize="8" fill="#94a3b8" fontFamily="monospace">
                  PASSWORD LOGIN
                </text>
                <rect x="10" y="24" width="122" height="19" rx="3" fill="#0b1120" stroke="rgba(186,230,253,0.28)" />
                <text x="16" y="37" fontSize="11" fill="#e0f2fe" fontFamily="monospace" letterSpacing="2">
                  {attackerState.revealedPassword}
                </text>
              </g>

              {/* ② 2FA通知 */}
              <g transform="translate(114, 18)">
                <rect x="0" y="0" width="94" height="48" rx="5" fill="rgba(15, 23, 42, 0.88)" stroke="rgba(125,211,252,0.4)" strokeWidth="1.2" />
                <text x="8" y="15" fontSize="7.5" fill="#94a3b8" fontFamily="monospace">
                  2FA CODE
                </text>
                <text x="8" y="34" fontSize="15" fontWeight="700" fill="#f0f9ff" fontFamily="monospace" letterSpacing="2">
                  491820
                </text>
              </g>

              {/* キーボード */}
              <polygon points="10,246 226,222 254,268 42,292" fill="#1e293b" stroke="#334155" strokeWidth="2" />
            </g>

            {/* ③ 付箋メモ */}
            <g transform="translate(324, 224) rotate(7)">
              <rect x="0" y="0" width="66" height="68" rx="2" fill="#fde68a" stroke="#ca8a04" strokeWidth="1.5" />
              <rect x="0" y="0" width="66" height="12" fill="rgba(0,0,0,0.08)" />
              <text x="7" y="27" fontSize="8" fill="#422006" fontFamily="monospace" fontWeight="700">
                memo:
              </text>
              <line x1="7" y1="36" x2="54" y2="36" stroke="#713f12" strokeWidth="2" />
              <line x1="7" y1="45" x2="46" y2="45" stroke="#713f12" strokeWidth="2" />
              <line x1="7" y1="54" x2="50" y2="54" stroke="#713f12" strokeWidth="2" />
            </g>

            {/* コーヒーカップ（フェイント時の手の目標） */}
            <g transform="translate(262, 344)">
              <rect x="0" y="8" width="38" height="34" rx="6" fill="#334155" stroke="rgba(226,232,240,0.3)" strokeWidth="2" />
              <path d="M38 14c10 0 10 18 0 18" fill="none" stroke="rgba(226,232,240,0.3)" strokeWidth="4" />
              <ellipse cx="19" cy="10" rx="17" ry="4.5" fill="#451a03" />
            </g>

            {/* ============ 周辺視野（左端）: ターゲット人物 ============ */}
            <g>
              <g
                style={{
                  transform: `translate(${shoulderShiftX}px, 0px)`,
                  transition: isWorking ? 'transform 0.2s ease' : 'none',
                }}
              >
                <path
                  d="M-32 456 C-28 310, 8 242, 62 242 C106 242, 128 308, 134 456 Z"
                  fill="#0f172a"
                  stroke={isLookingBack ? '#ef4444' : 'rgba(56,189,248,0.28)'}
                  strokeWidth="2.5"
                />
                <path d="M34 246 L62 292 L88 246" fill="none" stroke="#1e293b" strokeWidth="2" />
              </g>

              {/* 腕 */}
              <path
                d={
                  isFeint && feintReachFactor > 0
                    ? `M 86 300 L ${156 + feintReachFactor * 114} ${342 + feintReachFactor * 14}`
                    : 'M 86 300 L 156 342'
                }
                stroke="#1e293b"
                strokeWidth="22"
                strokeLinecap="round"
                className={isWorking ? styles.typingArm : ''}
              />
              <circle
                cx={isFeint && feintReachFactor > 0 ? 156 + feintReachFactor * 114 : 156}
                cy={isFeint && feintReachFactor > 0 ? 342 + feintReachFactor * 14 : 342}
                r="10"
                fill="#334155"
                className={isWorking ? styles.typingArm : ''}
              />

              {/* 頭部（予兆で滑らかに回転、WARNING時の色変化・記号はなし） */}
              <g
                style={{
                  transform: `translate(${headShiftX}px, 0px) rotate(${headTiltDeg}deg)`,
                  transformOrigin: '62px 236px',
                  transition: isWorking ? 'transform 0.2s ease' : 'none',
                }}
              >
                <circle
                  cx="62"
                  cy="182"
                  r="52"
                  fill="#0f172a"
                  stroke={isLookingBack ? '#ef4444' : 'rgba(56,189,248,0.32)'}
                  strokeWidth="2.5"
                />
                <path
                  d="M12 182 C12 132, 108 124, 114 176 C96 154, 42 152, 12 182 Z"
                  fill="#1e293b"
                />
                {!isLookingBack ? (
                  <>
                    <path d="M112 178 L120 190 L110 195" fill="#0f172a" stroke="rgba(56,189,248,0.28)" strokeWidth="1.5" />
                    <circle cx={94 - turnFactor * 16} cy={182} r="3.2" fill="#94a3b8" />
                  </>
                ) : (
                  <>
                    <circle cx="46" cy="184" r="5" fill="#ef4444" />
                    <circle cx="78" cy="184" r="5" fill="#ef4444" />
                    <circle cx="46" cy="184" r="10" fill="none" stroke="#ef4444" strokeWidth="1.5" opacity="0.65" />
                    <circle cx="78" cy="184" r="10" fill="none" stroke="#ef4444" strokeWidth="1.5" opacity="0.65" />
                  </>
                )}
              </g>
            </g>
          </svg>

          {/* 極薄シアン認識枠（常時固定・警告変化なし） */}
          <div className={styles.faceFrame} aria-hidden="true">
            <span className={`${styles.cCyan} ${styles.cTL}`} />
            <span className={`${styles.cCyan} ${styles.cTR}`} />
            <span className={`${styles.cCyan} ${styles.cBL}`} />
            <span className={`${styles.cCyan} ${styles.cBR}`} />
          </div>

          {/* 3箇所のフォーカス対象（オレンジ #F97316） */}
          {showActiveFocusUI &&
            focusTargets.map((target) => {
              if (target.id !== attackerState.activeFocusTargetId) return null;
              return (
                <div
                  key={target.id}
                  className={`${styles.focusBox} ${
                    attackerState.isFocusingTarget ? styles.focusBoxLocked : ''
                  }`}
                  style={{
                    left: `${target.x * 100}%`,
                    top: `${target.y * 100}%`,
                    width: `${target.width * 100}%`,
                    height: `${target.height * 100}%`,
                  }}
                >
                  <span className={`${styles.cOrange} ${styles.cTL}`} />
                  <span className={`${styles.cOrange} ${styles.cTR}`} />
                  <span className={`${styles.cOrange} ${styles.cBL}`} />
                  <span className={`${styles.cOrange} ${styles.cBR}`} />
                  <span className={styles.focusTag}>
                    {attackerState.isFocusingTarget ? `LOCK // ${target.label}` : target.label}
                  </span>
                </div>
              );
            })}
        </div>
      </div>

      {/* 覗き込み暗転ビネット */}
      <div className={styles.vignette} style={{ opacity: vignetteOpacity }} />

      {/* シアン半透明の視線フォーカス円 */}
      {attackerState.isTouching && attackerState.gaze && !isCaughtFlashing && (
        <div
          className={`${styles.gazeCursor} ${
            attackerState.isFocusingTarget ? styles.gazeLocked : ''
          }`}
          style={{
            left: `${attackerState.gaze.x * 100}%`,
            top: `${attackerState.gaze.y * 100}%`,
          }}
        />
      )}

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

      {isCaughtFlashing && (
        <div className={styles.caughtBanner} aria-live="assertive">
          COMPROMISED // EYES MET
        </div>
      )}
    </main>
  );
}

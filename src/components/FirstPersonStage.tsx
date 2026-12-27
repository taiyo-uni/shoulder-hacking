import { useRef, type PointerEvent } from 'react';
import type { FocusTargetSpec, GameSnapshot, GazePoint } from '../core/types';
import type { BonusPopup } from '../hooks/useGameSession';
import styles from './FirstPersonStage.module.css';

interface FirstPersonStageProps {
  snapshot: GameSnapshot;
  focusTargets: FocusTargetSpec[];
  bonusPopup: BonusPopup | null;
  onInputChange: (isTouching: boolean, targetPan: number, gaze: GazePoint | null) => void;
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
  const result: string[] = [];
  for (const line of TYPING_LINES) {
    if (remaining <= 0) {
      result.push('');
    } else if (remaining >= line.length) {
      result.push(line);
      remaining -= line.length;
    } else {
      result.push(line.slice(0, remaining));
      remaining = 0;
    }
  }
  return result;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

export function FirstPersonStage({
  snapshot,
  focusTargets,
  bonusPopup,
  onInputChange,
}: FirstPersonStageProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const dragStartXRef = useRef<number>(0);
  const activePointerIdRef = useRef<number | null>(null);
  const hasReachedPeekRef = useRef<boolean>(false);

  const computeGaze = (e: PointerEvent<HTMLDivElement>, rect: DOMRect): GazePoint => ({
    x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
    y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
  });

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (snapshot.isCaughtFlashing || !viewportRef.current) return;
    e.preventDefault();

    activePointerIdRef.current = e.pointerId;
    dragStartXRef.current = e.clientX;
    hasReachedPeekRef.current = snapshot.cameraPan >= 0.85;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if unsupported
    }

    const rect = viewportRef.current.getBoundingClientRect();
    const gaze = computeGaze(e, rect);
    const initialPan = hasReachedPeekRef.current ? 1 : snapshot.cameraPan;
    onInputChange(true, initialPan, gaze);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId || !viewportRef.current) return;
    if (snapshot.isCaughtFlashing) return;
    e.preventDefault();

    const rect = viewportRef.current.getBoundingClientRect();
    const gaze = computeGaze(e, rect);
    const dx = e.clientX - dragStartXRef.current;
    const rawPan = Math.min(1, Math.max(0, dx / Math.max(120, rect.width * 0.36)));

    let targetPan = rawPan;
    if (rawPan >= 0.9) {
      hasReachedPeekRef.current = true;
    }

    if (hasReachedPeekRef.current) {
      // 覗き込み完了後は上下左右のフォーカス移動でカメラが戻らないようホールド
      // 左端の極端な位置まで引き戻したときだけスマホ側へ戻る
      if (gaze.x < 0.1) {
        hasReachedPeekRef.current = false;
        targetPan = 0;
      } else {
        targetPan = 1;
      }
    }

    onInputChange(true, targetPan, gaze);
  };

  const handlePointerEnd = (e: PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== null && activePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    activePointerIdRef.current = null;
    hasReachedPeekRef.current = false;
    onInputChange(false, 0, null);
  };

  // カメラトランスフォーム（右へパン + 微ズーム + わずかな傾き）
  const pan = snapshot.cameraPan;
  const translateXPercent = -50 * pan;
  const scale = 1 + 0.065 * pan;
  const rotateDeg = 2.1 * pan;
  const vignetteOpacity = 0.08 + 0.56 * pan;

  // リアルなターゲット動作パラメータ
  const isSafe = snapshot.targetState === 'SAFE';
  const isWarning = snapshot.targetState === 'WARNING';
  const isFeint = snapshot.targetState === 'FEINT';
  const isDanger = snapshot.targetState === 'DANGER';

  const sp = snapshot.stateProgress;
  // WARNING: 0->1で肩・頭がじわっとこちらを向く
  const warningTurnFactor = isWarning ? easeOutCubic(Math.min(1, sp * 1.05)) : isDanger ? 1 : 0;
  // FEINT: 最初の20%は手が止まるだけ、その後コーヒーカップへ手を伸ばす
  const feintReachFactor =
    isFeint && sp > 0.2 ? easeOutCubic(Math.min(1, (sp - 0.2) / 0.55)) : 0;

  const shoulderShiftX = -10 * warningTurnFactor + 8 * feintReachFactor;
  const headShiftX = -14 * warningTurnFactor + 5 * feintReachFactor;
  const headTiltDeg = -10 * warningTurnFactor + 6 * feintReachFactor;

  const typedLines = buildTypedLines(14 + snapshot.typingCharIndex);
  const showActiveFocusUI = pan >= 0.65 && !snapshot.isCaughtFlashing;

  return (
    <main
      ref={viewportRef}
      className={`${styles.viewport} ${snapshot.isCaughtFlashing ? styles.caughtFlash : ''}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onContextMenu={(e) => e.preventDefault()}
      aria-label="1人称カフェシーン：右にドラッグして隣の席を覗き見"
    >
      {/* 横長1人称ワールド（幅200%） */}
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
              <linearGradient id="cafeBgLeft" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0a100e" />
                <stop offset="100%" stopColor="#050807" />
              </linearGradient>
              <linearGradient id="woodDesk" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1b1815" />
                <stop offset="100%" stopColor="#100e0c" />
              </linearGradient>
            </defs>

            <rect width="430" height="520" fill="url(#cafeBgLeft)" />
            {/* 窓・背景のぼんやりしたカフェ照明 */}
            <circle cx="95" cy="95" r="46" fill="rgba(57, 255, 136, 0.05)" />
            <circle cx="330" cy="118" r="34" fill="rgba(255, 210, 140, 0.04)" />
            <rect x="0" y="250" width="430" height="270" fill="url(#woodDesk)" />
            <line x1="0" y1="250" x2="430" y2="250" stroke="rgba(255,255,255,0.08)" strokeWidth="2" />

            {/* 自分のコーヒーカップ */}
            <g transform="translate(52, 286)">
              <ellipse cx="38" cy="70" rx="44" ry="14" fill="#0d1311" stroke="rgba(255,255,255,0.12)" strokeWidth="1.5" />
              <rect x="14" y="18" width="48" height="52" rx="10" fill="#17201c" stroke="rgba(255,255,255,0.22)" strokeWidth="2" />
              <path d="M62 28c14 0 14 26 0 26" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="5" />
              <ellipse cx="38" cy="20" rx="22" ry="6" fill="#2c1d13" />
              {/* 湯気 */}
              <path className={styles.steam} d="M30 8c-3-8 4-14 1-22" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="2" strokeLinecap="round" />
              <path className={styles.steamDelayed} d="M46 6c-3-8 4-14 1-22" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="2" strokeLinecap="round" />
            </g>

            {/* 自分のスマートフォン（ダミーSNSタイムライン） */}
            <g transform="translate(178, 224) rotate(-6)">
              <rect x="0" y="0" width="166" height="270" rx="20" fill="#0c1110" stroke="#2d3a34" strokeWidth="4" />
              <rect x="8" y="12" width="150" height="246" rx="12" fill="#0f1714" />
              {/* ステータスバー */}
              <rect x="58" y="18" width="50" height="6" rx="3" fill="#24312b" />
              {/* SNS投稿カード1 */}
              <rect x="16" y="38" width="134" height="74" rx="8" fill="#15201c" />
              <circle cx="32" cy="54" r="9" fill="#39ff88" fillOpacity="0.28" />
              <rect x="48" y="47" width="60" height="6" rx="3" fill="#3e5449" />
              <rect x="48" y="57" width="42" height="5" rx="2.5" fill="#283831" />
              <rect x="24" y="72" width="118" height="6" rx="3" fill="#2f4239" />
              <rect x="24" y="84" width="94" height="6" rx="3" fill="#283831" />
              <rect x="24" y="96" width="52" height="6" rx="3" fill="#203028" />
              {/* SNS投稿カード2 */}
              <rect x="16" y="122" width="134" height="86" rx="8" fill="#15201c" />
              <circle cx="32" cy="138" r="9" fill="#ffb020" fillOpacity="0.24" />
              <rect x="48" y="131" width="52" height="6" rx="3" fill="#3e5449" />
              <rect x="24" y="156" width="118" height="36" rx="5" fill="#1d2c26" />
              <path d="M36 184l22-18 18 12 16-10 24 16Z" fill="#2b4238" />
              {/* 下部タブ */}
              <rect x="16" y="220" width="134" height="24" rx="6" fill="#121a17" />
              <circle cx="42" cy="232" r="4" fill="#39ff88" fillOpacity="0.55" />
              <circle cx="83" cy="232" r="4" fill="#2d4037" />
              <circle cx="124" cy="232" r="4" fill="#2d4037" />
            </g>

            {/* 操作ガイド（控えめな矢印） */}
            {pan < 0.25 && (
              <g className={styles.swipeHint} transform="translate(302, 148)">
                <text x="0" y="0" fill="rgba(57, 255, 136, 0.85)" fontSize="12" fontFamily="monospace" textAnchor="middle">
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
              <linearGradient id="cafeBgRight" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#090e0c" />
                <stop offset="100%" stopColor="#040706" />
              </linearGradient>
              <linearGradient id="laptopScreenGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#12211b" />
                <stop offset="100%" stopColor="#0c1512" />
              </linearGradient>
            </defs>

            <rect width="430" height="520" fill="url(#cafeBgRight)" />
            {/* 隣席のテーブル */}
            <rect x="0" y="330" width="430" height="190" fill="#141210" />
            <line x1="0" y1="330" x2="430" y2="330" stroke="rgba(255,255,255,0.09)" strokeWidth="2" />

            {/* 隣の席のノートPC（やや斜めに配置） */}
            <g transform="translate(118, 92)">
              {/* ディスプレイ枠 */}
              <polygon
                points="0,24 218,0 226,222 10,246"
                fill="#181f1c"
                stroke="#32413a"
                strokeWidth="4"
              />
              {/* 液晶画面 */}
              <polygon
                points="10,32 208,10 216,214 18,236"
                fill="url(#laptopScreenGrad)"
              />

              {/* リアルタイム入力中のエディタ背景（予兆・フェイント・DANGERで入力がピタッと止まる） */}
              <g fontFamily="monospace" fontSize="9.5" fill="rgba(57, 255, 136, 0.42)">
                {typedLines.map((line, idx) => (
                  <text key={idx} x="22" y={54 + idx * 14}>
                    {line}
                    {isSafe && idx === 2 && snapshot.typingCharIndex % 2 === 0 ? '▌' : ''}
                  </text>
                ))}
              </g>

              {/* フォーカス対象①：ログインのパスワード欄 */}
              <g transform="translate(36, 122)">
                <rect
                  x="0"
                  y="0"
                  width="142"
                  height="52"
                  rx="6"
                  fill="#0b1310"
                  stroke="rgba(57,255,136,0.35)"
                  strokeWidth="1.5"
                />
                <text x="10" y="16" fontSize="8.5" fill="#7c9a88" fontFamily="monospace">
                  PASSWORD LOGIN
                </text>
                <rect x="10" y="24" width="122" height="19" rx="3" fill="#060b09" stroke="rgba(255,255,255,0.18)" />
                <text x="16" y="37" fontSize="11" fill="#39ff88" fontFamily="monospace" letterSpacing="2">
                  {snapshot.revealedPassword}
                </text>
              </g>

              {/* フォーカス対象②：画面右上の認証コード通知 */}
              <g transform="translate(114, 18)">
                <rect
                  x="0"
                  y="0"
                  width="94"
                  height="48"
                  rx="6"
                  fill="#101b17"
                  stroke="rgba(255,255,255,0.22)"
                  strokeWidth="1.5"
                />
                <text x="8" y="15" fontSize="7.5" fill="#7c9a88" fontFamily="monospace">
                  2FA CODE
                </text>
                <text x="8" y="34" fontSize="15" fontWeight="700" fill="#e7f6ec" fontFamily="monospace" letterSpacing="2">
                  491820
                </text>
              </g>

              {/* キーボードベース */}
              <polygon points="10,246 226,222 254,268 42,292" fill="#121715" stroke="#2c3832" strokeWidth="2" />
            </g>

            {/* フォーカス対象③：PC右横に貼られた付箋メモ */}
            <g transform="translate(324, 224) rotate(7)">
              <rect x="0" y="0" width="66" height="68" rx="2" fill="#c9be7a" stroke="#9e9458" strokeWidth="1.5" />
              <rect x="0" y="0" width="66" height="12" fill="rgba(0,0,0,0.08)" />
              <text x="7" y="27" fontSize="8" fill="#2c2814" fontFamily="monospace" fontWeight="700">
                memo:
              </text>
              <line x1="7" y1="36" x2="54" y2="36" stroke="#4a4424" strokeWidth="2" />
              <line x1="7" y1="45" x2="46" y2="45" stroke="#4a4424" strokeWidth="2" />
              <line x1="7" y1="54" x2="50" y2="54" stroke="#4a4424" strokeWidth="2" />
            </g>

            {/* ターゲットのコーヒーカップ（フェイント時に手が伸びる目標） */}
            <g transform="translate(262, 344)">
              <rect x="0" y="8" width="38" height="34" rx="6" fill="#212925" stroke="rgba(255,255,255,0.22)" strokeWidth="2" />
              <path d="M38 14c10 0 10 18 0 18" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="4" />
              <ellipse cx="19" cy="10" rx="17" ry="4.5" fill="#3a2619" />
            </g>

            {/* ============ 周辺視野（左端）: ターゲット（横顔・肩・腕） ============ */}
            <g className={styles.targetPerson}>
              {/* 胴体・肩 */}
              <g
                style={{
                  transform: `translate(${shoulderShiftX}px, 0px)`,
                  transition: isSafe ? 'transform 0.2s ease' : 'none',
                }}
              >
                <path
                  d="M-32 456 C-28 310, 8 242, 62 242 C106 242, 128 308, 134 456 Z"
                  fill="#0b110f"
                  stroke={isDanger ? '#ff3855' : '#26332d'}
                  strokeWidth="2.5"
                />
                {/* 襟元 */}
                <path d="M34 246 L62 292 L88 246" fill="none" stroke="#1e2a24" strokeWidth="2" />
              </g>

              {/* 腕：SAFE時はタイピング小刻み動作 / WARNINGで停止 / FEINT時はコーヒーへ伸びる */}
              <path
                d={
                  isFeint && feintReachFactor > 0
                    ? `M 86 300 L ${156 + feintReachFactor * 114} ${342 + feintReachFactor * 14}`
                    : 'M 86 300 L 156 342'
                }
                stroke="#18221e"
                strokeWidth="22"
                strokeLinecap="round"
                className={isSafe ? styles.typingArm : ''}
              />
              <circle
                cx={isFeint && feintReachFactor > 0 ? 156 + feintReachFactor * 114 : 156}
                cy={isFeint && feintReachFactor > 0 ? 342 + feintReachFactor * 14 : 342}
                r="10"
                fill="#27322d"
                className={isSafe ? styles.typingArm : ''}
              />

              {/* 頭部（横顔 → 予兆でじわっとこちらへ → DANGERで完全に対面） */}
              <g
                style={{
                  transform: `translate(${headShiftX}px, 0px) rotate(${headTiltDeg}deg)`,
                  transformOrigin: '62px 236px',
                  transition: isSafe ? 'transform 0.2s ease' : 'none',
                }}
              >
                <circle
                  cx="62"
                  cy="182"
                  r="52"
                  fill="#0c1310"
                  stroke={isDanger ? '#ff3855' : '#283630'}
                  strokeWidth="2.5"
                />
                {/* 髪シルエット */}
                <path
                  d="M12 182 C12 132, 108 124, 114 176 C96 154, 42 152, 12 182 Z"
                  fill="#19231f"
                />
                {/* 状態ごとの顔・視線（警告マークや色変更ではなく自然な向きと目元） */}
                {!isDanger && (
                  <>
                    {/* 横顔の鼻筋 */}
                    <path d="M112 178 L120 190 L110 195" fill="#0c1310" stroke="#283630" strokeWidth="1.5" />
                    {/* 横を向く目 */}
                    <circle
                      cx={94 - warningTurnFactor * 16}
                      cy={182}
                      r="3.2"
                      fill="#95b0a2"
                    />
                  </>
                )}
                {isDanger && (
                  <>
                    {/* こちらを真っ直ぐ見る目（ゲームオーバー直前〜発覚時） */}
                    <circle cx="46" cy="184" r="5" fill="#ff3855" />
                    <circle cx="78" cy="184" r="5" fill="#ff3855" />
                    <circle cx="46" cy="184" r="10" fill="none" stroke="#ff3855" strokeWidth="1.5" opacity="0.6" />
                    <circle cx="78" cy="184" r="10" fill="none" stroke="#ff3855" strokeWidth="1.5" opacity="0.6" />
                  </>
                )}
              </g>
            </g>
          </svg>

          {/* 3箇所のフォーカス対象オーバーレイ（右エリア上） */}
          {showActiveFocusUI &&
            focusTargets.map((target) => {
              const isActive = target.id === snapshot.activeFocusTargetId;
              if (!isActive) return null;
              return (
                <div
                  key={target.id}
                  className={`${styles.focusBox} ${
                    snapshot.isFocusingTarget ? styles.focusBoxLocked : ''
                  }`}
                  style={{
                    left: `${target.x * 100}%`,
                    top: `${target.y * 100}%`,
                    width: `${target.width * 100}%`,
                    height: `${target.height * 100}%`,
                  }}
                >
                  <span className={styles.focusTag}>
                    {snapshot.isFocusingTarget ? `DECRYPTING: ${target.label}` : target.label}
                  </span>
                </div>
              );
            })}
        </div>
      </div>

      {/* 覗き込み時の周辺減光（暗いビネット・警告のアンバー点滅は一切なし） */}
      <div className={styles.vignette} style={{ opacity: vignetteOpacity }} />

      {/* 視線フォーカス円（指の位置に半透明で表示） */}
      {snapshot.isTouching && snapshot.gaze && !snapshot.isCaughtFlashing && (
        <div
          className={`${styles.gazeCursor} ${
            snapshot.isFocusingTarget ? styles.gazeLocked : ''
          }`}
          style={{
            left: `${snapshot.gaze.x * 100}%`,
            top: `${snapshot.gaze.y * 100}%`,
          }}
        />
      )}

      {/* ボーナス演出（CLOSE CALL / FEINT READ） */}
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

      {/* 発覚時のみ表示 */}
      {snapshot.isCaughtFlashing && (
        <div className={styles.caughtBanner} aria-live="assertive">
          EYES MET!!
        </div>
      )}
    </main>
  );
}

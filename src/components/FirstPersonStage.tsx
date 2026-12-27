import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { preloadSceneImages, SCENE_IMAGE_LIST } from '../assets/sceneImages';
import type {
  CameraZoomConfig,
  FaceFrameSpec,
  FocusTargetSpec,
  GameSnapshot,
  NormalizedPoint,
} from '../core/types';
import type { BonusPopup, InputUpdatePayload } from '../hooks/useGameSession';
import styles from './FirstPersonStage.module.css';

interface FirstPersonStageProps {
  snapshot: GameSnapshot;
  camera: CameraZoomConfig;
  faceFrame: FaceFrameSpec;
  focusTargets: FocusTargetSpec[];
  bonusPopup: BonusPopup | null;
  onInputChange: (payload: InputUpdatePayload) => void;
}

interface CoverSize {
  width: number;
  height: number;
}

export function FirstPersonStage({
  snapshot,
  camera,
  faceFrame,
  focusTargets,
  bonusPopup,
  onInputChange,
}: FirstPersonStageProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const coverAnchorRef = useRef<HTMLDivElement | null>(null);

  const activePointerIdRef = useRef<number | null>(null);
  const dragOriginRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastClientRef = useRef<{ x: number; y: number } | null>(null);
  const currentTargetPanRef = useRef<number>(0);
  const hasLockedPeekRef = useRef<boolean>(false);

  const [coverSize, setCoverSize] = useState<CoverSize | null>(null);

  useEffect(() => {
    preloadSceneImages();
  }, []);

  // どの端末アスペクト比でも 9:16 object-fit: cover と完全に一致する基準コンテナ寸法を計算
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const updateCover = () => {
      const vw = el.clientWidth;
      const vh = el.clientHeight;
      if (vw <= 0 || vh <= 0) return;
      const width = Math.max(vw, (vh * 9) / 16);
      const height = (width * 16) / 9;
      setCoverSize({ width, height });
    };

    updateCover();
    const observer = new ResizeObserver(updateCover);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const mapClientToCoordinates = useCallback(
    (
      clientX: number,
      clientY: number,
      pan: number
    ): { screenCursor: NormalizedPoint; imageGaze: NormalizedPoint } | null => {
      const vp = viewportRef.current;
      const cover = coverAnchorRef.current;
      if (!vp || !cover) return null;

      const vpRect = vp.getBoundingClientRect();
      const coverRect = cover.getBoundingClientRect();
      if (vpRect.width <= 0 || vpRect.height <= 0 || coverRect.width <= 0 || coverRect.height <= 0) {
        return null;
      }

      const screenCursor: NormalizedPoint = {
        x: Math.min(1, Math.max(0, (clientX - vpRect.left) / vpRect.width)),
        y: Math.min(1, Math.max(0, (clientY - vpRect.top) / vpRect.height)),
      };

      const tx = camera.panX * pan;
      const ty = camera.panY * pan;
      const scale = 1 + (camera.maxScale - 1) * pan;
      const theta = (camera.tiltDeg * pan * Math.PI) / 180;

      const cx0 = coverRect.left + coverRect.width * 0.5;
      const cy0 = coverRect.top + coverRect.height * 0.5;

      const px2 = clientX - cx0 - tx * coverRect.width;
      const py2 = clientY - cy0 - ty * coverRect.height;

      const px1 = px2 / scale;
      const py1 = py2 / scale;

      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const px0 = px1 * cosT + py1 * sinT;
      const py0 = -px1 * sinT + py1 * cosT;

      const imageGaze: NormalizedPoint = {
        x: 0.5 + px0 / coverRect.width,
        y: 0.5 + py0 / coverRect.height,
      };

      return { screenCursor, imageGaze };
    },
    [camera.maxScale, camera.panX, camera.panY, camera.tiltDeg]
  );

  // ズーム補間中に指を静止していても当たり判定座標が最新ズーム値に追従するよう同期
  useEffect(() => {
    if (!snapshot.isTouching || !lastClientRef.current || snapshot.isCaughtFlashing) return;
    const mapped = mapClientToCoordinates(
      lastClientRef.current.x,
      lastClientRef.current.y,
      snapshot.cameraPan
    );
    if (!mapped) return;
    onInputChange({
      isTouching: true,
      targetPan: currentTargetPanRef.current,
      imageGaze: mapped.imageGaze,
      screenCursor: mapped.screenCursor,
    });
    // cameraPan が動いたフレームのみ再投影
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Math.round(snapshot.cameraPan * 25)]);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (snapshot.isCaughtFlashing) return;
    e.preventDefault();

    activePointerIdRef.current = e.pointerId;
    dragOriginRef.current = { x: e.clientX, y: e.clientY };
    lastClientRef.current = { x: e.clientX, y: e.clientY };
    hasLockedPeekRef.current = snapshot.cameraPan >= 0.85;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if unsupported
    }

    const initialPan = hasLockedPeekRef.current ? 1 : Math.max(snapshot.cameraPan, 0.45);
    currentTargetPanRef.current = initialPan;

    const mapped = mapClientToCoordinates(e.clientX, e.clientY, snapshot.cameraPan);
    onInputChange({
      isTouching: true,
      targetPan: initialPan,
      imageGaze: mapped?.imageGaze ?? null,
      screenCursor: mapped?.screenCursor ?? null,
    });
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId || snapshot.isCaughtFlashing) return;
    e.preventDefault();

    lastClientRef.current = { x: e.clientX, y: e.clientY };

    const dx = e.clientX - dragOriginRef.current.x;
    const dy = e.clientY - dragOriginRef.current.y;
    const dist = Math.hypot(dx, dy);

    let nextTargetPan = Math.min(1, 0.45 + (dist / 46) * 0.55);
    if (nextTargetPan >= 0.92) {
      hasLockedPeekRef.current = true;
    }
    if (hasLockedPeekRef.current) {
      nextTargetPan = 1;
    }
    currentTargetPanRef.current = nextTargetPan;

    const mapped = mapClientToCoordinates(e.clientX, e.clientY, snapshot.cameraPan);
    onInputChange({
      isTouching: true,
      targetPan: nextTargetPan,
      imageGaze: mapped?.imageGaze ?? null,
      screenCursor: mapped?.screenCursor ?? null,
    });
  };

  const handlePointerEnd = (e: PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== null && activePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();

    activePointerIdRef.current = null;
    lastClientRef.current = null;
    currentTargetPanRef.current = 0;
    hasLockedPeekRef.current = false;

    onInputChange({
      isTouching: false,
      targetPan: 0,
      imageGaze: null,
      screenCursor: null,
    });
  };

  const pan = snapshot.cameraPan;
  const txPercent = camera.panX * pan * 100;
  const tyPercent = camera.panY * pan * 100;
  const scale = 1 + (camera.maxScale - 1) * pan;
  const rotateDeg = camera.tiltDeg * pan;
  const vignetteOpacity = 0.14 + 0.62 * pan;
  const showActiveFocusUI = pan >= 0.55 && !snapshot.isCaughtFlashing;

  return (
    <main
      ref={viewportRef}
      className={`${styles.viewport} ${snapshot.isCaughtFlashing ? styles.caughtFlash : ''}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onContextMenu={(e) => e.preventDefault()}
      aria-label="カフェ1人称視点：ドラッグして隣席のPCを覗き見"
    >
      {/* 9:16 カバー基準ボックス（画像4枚とAR空間座標を完全一致させる） */}
      <div
        ref={coverAnchorRef}
        className={styles.coverAnchor}
        style={
          coverSize
            ? { width: `${coverSize.width}px`, height: `${coverSize.height}px` }
            : undefined
        }
      >
        <div
          className={styles.cameraRig}
          style={{
            transform: `translate3d(${txPercent}%, ${tyPercent}%, 0) scale(${scale}) rotate(${rotateDeg}deg)`,
          }}
        >
          {/* 4枚のシーン画像をすべて常駐マウントし opacity のみで切り替え（チラつき防止） */}
          {SCENE_IMAGE_LIST.map(({ state, src }) => (
            <img
              key={state}
              src={src}
              alt=""
              draggable={false}
              className={`${styles.sceneImage} ${
                snapshot.targetState === state ? styles.sceneImageActive : ''
              }`}
            />
          ))}

          {/* 人物顔付近の極薄シアン認識フレーム（常時固定・予兆で一切色変化・点滅しない） */}
          <div
            className={styles.faceRecognitionFrame}
            style={{
              left: `${faceFrame.x * 100}%`,
              top: `${faceFrame.y * 100}%`,
              width: `${faceFrame.width * 100}%`,
              height: `${faceFrame.height * 100}%`,
            }}
            aria-hidden="true"
          >
            <span className={`${styles.faceCorner} ${styles.cTL}`} />
            <span className={`${styles.faceCorner} ${styles.cTR}`} />
            <span className={`${styles.faceCorner} ${styles.cBL}`} />
            <span className={`${styles.faceCorner} ${styles.cBR}`} />
            <span className={styles.faceCode}>{faceFrame.code}</span>
          </div>

          {/* PC画面上のフォーカス対象（アクティブな1箇所をオレンジの細いAR枠でハイライト） */}
          {focusTargets.map((target) => {
            const isActive = target.id === snapshot.activeFocusTargetId;
            if (!isActive) return null;

            return (
              <div
                key={target.id}
                className={`${styles.focusTarget} ${
                  showActiveFocusUI ? styles.focusTargetVisible : styles.focusTargetStandby
                } ${snapshot.isFocusingTarget ? styles.focusTargetLocked : ''}`}
                style={{
                  left: `${target.x * 100}%`,
                  top: `${target.y * 100}%`,
                  width: `${target.width * 100}%`,
                  height: `${target.height * 100}%`,
                }}
                aria-hidden="true"
              >
                <span className={`${styles.targetCorner} ${styles.cTL}`} />
                <span className={`${styles.targetCorner} ${styles.cTR}`} />
                <span className={`${styles.targetCorner} ${styles.cBL}`} />
                <span className={`${styles.targetCorner} ${styles.cBR}`} />
                <span className={styles.targetTag}>
                  {snapshot.isFocusingTarget ? `LOCK // ${target.label}` : target.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* 覗き込み時の周辺ビネット暗転 */}
      <div className={styles.vignette} style={{ opacity: vignetteOpacity }} />

      {/* ドラッグ中の指位置に表示されるシアン半透明フォーカス円 */}
      {snapshot.isTouching && snapshot.screenCursor && !snapshot.isCaughtFlashing && (
        <div
          className={`${styles.gazeCursor} ${
            snapshot.isFocusingTarget ? styles.gazeCursorLocked : ''
          }`}
          style={{
            left: `${snapshot.screenCursor.x * 100}%`,
            top: `${snapshot.screenCursor.y * 100}%`,
          }}
          aria-hidden="true"
        >
          <span className={styles.gazeCenterDot} />
        </div>
      )}

      {/* 非タッチ時（SAFE）の下部ARガイド */}
      {pan < 0.14 && !snapshot.isTouching && !snapshot.isCaughtFlashing && (
        <div className={styles.bottomHint} aria-hidden="true">
          <span className={styles.hintCode}>OPTIC_READY</span>
          <span>ドラッグでPCへズームし、オレンジのAR枠に視線を合わせろ</span>
        </div>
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
          COMPROMISED // EYES MET
        </div>
      )}
    </main>
  );
}

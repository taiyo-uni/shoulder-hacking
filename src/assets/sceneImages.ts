import cafeDangerUrl from './cafe_danger.jpg';
import cafeFeintUrl from './cafe_feint.jpg';
import cafeSafeUrl from './cafe_safe.jpg';
import cafeWarningUrl from './cafe_warning.jpg';
import type { TargetState } from '../core/types';

export const SCENE_IMAGES: Record<TargetState, string> = {
  SAFE: cafeSafeUrl,
  WARNING: cafeWarningUrl,
  DANGER: cafeDangerUrl,
  FEINT: cafeFeintUrl,
};

export const SCENE_IMAGE_LIST: Array<{ state: TargetState; src: string }> = [
  { state: 'SAFE', src: cafeSafeUrl },
  { state: 'WARNING', src: cafeWarningUrl },
  { state: 'DANGER', src: cafeDangerUrl },
  { state: 'FEINT', src: cafeFeintUrl },
];

let preloaded = false;

export function preloadSceneImages(): void {
  if (preloaded || typeof window === 'undefined') return;
  preloaded = true;

  for (const { src } of SCENE_IMAGE_LIST) {
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    if (typeof img.decode === 'function') {
      void img.decode().catch(() => {
        // ignore decode race
      });
    }
  }
}

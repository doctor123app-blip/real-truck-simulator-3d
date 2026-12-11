import { Capacitor, PluginListenerHandle } from '@capacitor/core';
import { ScreenOrientation } from '@capacitor/screen-orientation';
import { EffectiveOrientation, ScreenOrientationMode } from './types';

export const ORIENTATION_STORAGE_KEY = 'rts3d_screen_orientation';

export interface OrientationStateSnapshot {
  /** User-selected mode: Portrait (9:16), Landscape (16:9), or Auto Rotate */
  mode: ScreenOrientationMode;
  /** Resulting active layout orientation used by 3D camera, mirrors, GPS, HUD & menus */
  effective: EffectiveOrientation;
  /** Actual physical viewport orientation reported by device / browser */
  physical: EffectiveOrientation;
  /** True when hardware lock succeeded via Capacitor or Web Screen Orientation API */
  hardwareLocked: boolean;
  /** True when user picked Landscape on a portrait-locked browser and CSS 90° full-screen fallback is active */
  cssRotatedLandscape: boolean;
  /** True when user picked Portrait on a wide landscape browser and 9:16 portrait stage fallback is active */
  cssPortraitFallback: boolean;
  /** Human-readable status for the rotation panel */
  statusNote: string;
}

export function loadSavedOrientationMode(): ScreenOrientationMode {
  try {
    const raw = window.localStorage.getItem(ORIENTATION_STORAGE_KEY);
    if (raw === 'portrait' || raw === 'landscape' || raw === 'auto') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'auto';
}

export function saveOrientationMode(mode: ScreenOrientationMode): void {
  try {
    window.localStorage.setItem(ORIENTATION_STORAGE_KEY, mode);
  } catch {
    // ignore storage errors
  }
}

export function detectPhysicalOrientation(): EffectiveOrientation {
  const vv = window.visualViewport;
  const w = vv?.width || window.innerWidth || document.documentElement.clientWidth || 1;
  const h = vv?.height || window.innerHeight || document.documentElement.clientHeight || 1;
  if (w !== h) {
    return h > w ? 'portrait' : 'landscape';
  }
  const type = window.screen?.orientation?.type ?? '';
  if (type.startsWith('portrait')) return 'portrait';
  if (type.startsWith('landscape')) return 'landscape';
  return 'portrait';
}

/**
 * Attempts to apply the requested orientation using:
 * 1. Capacitor @capacitor/screen-orientation plugin (Android / iOS native)
 * 2. Web Screen Orientation API (supported mobile browsers)
 * Returns whether hardware orientation locking succeeded.
 */
export async function applyHardwareOrientation(mode: ScreenOrientationMode): Promise<boolean> {
  const isNative = Capacitor.isNativePlatform();

  // 1. Native Capacitor Screen Orientation Plugin (Android phones & tablets)
  if (isNative) {
    try {
      if (mode === 'portrait') {
        await ScreenOrientation.lock({ orientation: 'portrait' });
        return true;
      }
      if (mode === 'landscape') {
        await ScreenOrientation.lock({ orientation: 'landscape' });
        return true;
      }
      await ScreenOrientation.unlock();
      return true;
    } catch {
      // Fall through to Web API / graceful viewport fallback
    }
  }

  // 2. Web Screen Orientation API (works on Android Chrome/Edge in fullscreen & PWAs)
  const webOri = window.screen?.orientation as
    | (ScreenOrientation & {
        lock?: (orientation: string) => Promise<void>;
        unlock?: () => void;
      })
    | undefined;

  if (webOri) {
    try {
      if (mode === 'auto') {
        if (typeof webOri.unlock === 'function') {
          webOri.unlock();
        }
        return true;
      }
      if (typeof webOri.lock === 'function') {
        await webOri.lock(mode);
        return true;
      }
    } catch {
      // Expected on desktop browsers, iOS Safari, or non-fullscreen mobile tabs -> activate clean fallback
    }
  }

  // Also try Capacitor web plugin implementation if available
  try {
    if (mode === 'auto') {
      await ScreenOrientation.unlock();
      return true;
    }
  } catch {
    // Ignore unsupported web unlock
  }

  return false;
}

/**
 * Computes the complete layout state for the requested mode + current physical screen.
 */
export function computeOrientationState(
  mode: ScreenOrientationMode,
  hardwareLocked: boolean
): OrientationStateSnapshot {
  const physical = detectPhysicalOrientation();

  if (mode === 'auto') {
    return {
      mode,
      effective: physical,
      physical,
      hardwareLocked: true,
      cssRotatedLandscape: false,
      cssPortraitFallback: false,
      statusNote:
        physical === 'portrait'
          ? 'Auto Rotate · Following device (Portrait)'
          : 'Auto Rotate · Following device (Landscape)',
    };
  }

  if (mode === 'portrait') {
    const needsPortraitFrame = physical === 'landscape' && !hardwareLocked;
    return {
      mode,
      effective: 'portrait',
      physical,
      hardwareLocked,
      cssRotatedLandscape: false,
      cssPortraitFallback: needsPortraitFrame,
      statusNote: hardwareLocked
        ? 'Portrait (9:16) · Device screen locked'
        : needsPortraitFrame
        ? 'Portrait (9:16) · Adaptive 9:16 mobile view'
        : 'Portrait (9:16) · Full screen active',
    };
  }

  // mode === 'landscape'
  const needsRotatedFallback = physical === 'portrait' && !hardwareLocked;
  return {
    mode,
    effective: 'landscape',
    physical,
    hardwareLocked,
    cssRotatedLandscape: needsRotatedFallback,
    cssPortraitFallback: false,
    statusNote: hardwareLocked
      ? 'Landscape (16:9) · Device screen locked'
      : needsRotatedFallback
      ? 'Landscape (16:9) · Full-screen rotated fallback'
      : 'Landscape (16:9) · Full horizontal screen active',
  };
}

/**
 * Subscribes to native Capacitor ScreenOrientation changes AND browser resize/orientation events.
 */
export function subscribeOrientationChanges(onChange: () => void): () => void {
  let capHandle: PluginListenerHandle | null = null;
  let disposed = false;

  const handler = () => {
    if (!disposed) onChange();
  };

  window.addEventListener('resize', handler);
  window.addEventListener('orientationchange', handler);
  window.visualViewport?.addEventListener('resize', handler);
  window.screen?.orientation?.addEventListener?.('change', handler);

  if (Capacitor.isNativePlatform()) {
    void ScreenOrientation.addListener('screenOrientationChange', handler)
      .then((h) => {
        if (disposed) {
          void h.remove();
        } else {
          capHandle = h;
        }
      })
      .catch(() => {
        // Ignore if native listener unavailable
      });
  }

  return () => {
    disposed = true;
    window.removeEventListener('resize', handler);
    window.removeEventListener('orientationchange', handler);
    window.visualViewport?.removeEventListener('resize', handler);
    window.screen?.orientation?.removeEventListener?.('change', handler);
    if (capHandle) {
      void capHandle.remove();
      capHandle = null;
    }
  };
}

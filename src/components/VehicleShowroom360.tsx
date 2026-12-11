import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Maximize2,
  Minimize2,
  RotateCcw,
  RotateCw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { TruckSimEngine } from '../game/TruckSimEngine';
import {
  SHOWROOM_VEHICLES,
  ShowroomCameraView,
  ShowroomStateSnapshot,
  ShowroomVehicleId,
} from '../game/vehicleShowroom';

interface VehicleShowroom360Props {
  engine: TruckSimEngine | null;
  state: ShowroomStateSnapshot;
  returnLabel: string;
  cssRotatedLandscape?: boolean;
  onClose: () => void;
}

const CAMERA_PRESETS: { id: ShowroomCameraView; label: string }[] = [
  { id: 'front', label: 'Front' },
  { id: 'rear', label: 'Rear' },
  { id: 'left', label: 'Left' },
  { id: 'right', label: 'Right' },
  { id: 'top', label: 'Top' },
  { id: 'interior', label: 'Interior' },
];

export const VehicleShowroom360: React.FC<VehicleShowroom360Props> = ({
  engine,
  state,
  returnLabel,
  cssRotatedLandscape = false,
  onClose,
}) => {
  const gestureStageRef = useRef<HTMLDivElement>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const prevPinchDistRef = useRef<number | null>(null);
  const lastTapMsRef = useRef<number>(0);

  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [fullScreenMode, setFullScreenMode] = useState(false);

  const activeMeta =
    SHOWROOM_VEHICLES.find((v) => v.id === state.vehicleId) ?? SHOWROOM_VEHICLES[0];

  // Sync browser Fullscreen API state if user presses Esc or system gesture
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setFullScreenMode(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, []);

  // Non-passive wheel listener on the 3D gesture layer for smooth desktop/trackpad zoom
  useEffect(() => {
    const el = gestureStageRef.current;
    if (!el || !engine) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (Math.abs(e.deltaY) < 1) return;
      engine.zoomShowroom(e.deltaY < 0 ? 'in' : 'out');
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [engine]);

  // Cleanly exit native fullscreen when leaving the showroom
  useEffect(() => {
    return () => {
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => {
          // ignore if fullscreen exit is restricted
        });
      }
    };
  }, []);

  const handleToggleFullScreen = () => {
    const next = !fullScreenMode;
    setFullScreenMode(next);
    if (next) {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        void document.documentElement.requestFullscreen().catch(() => {
          // Graceful fallback: edge-to-edge full-viewport showcase still activates cleanly
        });
      }
    } else if (document.fullscreenElement && document.exitFullscreen) {
      void document.exitFullscreen().catch(() => {
        // ignore
      });
    }
  };

  // Multi-touch Pointer Event Gesture Engine:
  // 1 pointer -> 360-degree smooth rotation (or 360 interior look-around)
  // 2 pointers -> smooth real-time pinch-to-zoom
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      prevPinchDistRef.current = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    } else if (activePointersRef.current.size === 1) {
      prevPinchDistRef.current = null;
      const now = performance.now();
      if (now - lastTapMsRef.current < 280) {
        engine?.resetShowroomView();
        lastTapMsRef.current = 0;
      } else {
        lastTapMsRef.current = now;
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const prev = activePointersRef.current.get(e.pointerId);
    if (!prev || !engine) return;

    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    prev.x = e.clientX;
    prev.y = e.clientY;

    if (activePointersRef.current.size === 1) {
      const rotDx = cssRotatedLandscape ? dy : dx;
      const rotDy = cssRotatedLandscape ? -dx : dy;
      engine.dragShowroom(rotDx, rotDy);
    } else if (activePointersRef.current.size >= 2) {
      const pts = Array.from(activePointersRef.current.values());
      const currDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (prevPinchDistRef.current && prevPinchDistRef.current > 10 && currDist > 10) {
        const ratio = currDist / prevPinchDistRef.current;
        engine.pinchShowroom(ratio);
      }
      prevPinchDistRef.current = currDist;
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      prevPinchDistRef.current = null;
    }
  };

  return (
    <div className="absolute inset-0 w-full h-full max-w-[100vw] max-h-[100dvh] overflow-hidden z-30 pointer-events-none select-none flex flex-col justify-between pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      {/* FULL-VIEWPORT MULTI-TOUCH 360° DRAG & PINCH-TO-ZOOM GESTURE LAYER */}
      <div
        ref={gestureStageRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onLostPointerCapture={handlePointerEnd}
        className="absolute inset-0 z-0 pointer-events-auto touch-none cursor-grab active:cursor-grabbing"
        aria-label="360-degree interactive 3D vehicle canvas"
      />

      {/* FULL-SCREEN MINIMAL EXIT FLOATING BUTTON (WHEN FULL SCREEN IS ACTIVE) */}
      {fullScreenMode && (
        <div className="relative z-10 flex items-center justify-between p-3 sm:p-4 pointer-events-none">
          <div className="bg-[#0b0f17]/86 border border-slate-700/80 rounded-xl px-3.5 py-2 text-xs text-slate-200 pointer-events-none">
            <span className="font-display font-semibold text-white">{activeMeta.fullName}</span>
            <span className="mx-2 text-slate-500">·</span>
            <span className="text-slate-300">
              {state.cameraView === 'interior'
                ? 'Drag to look 360° inside · Pinch to zoom'
                : 'Drag to rotate 360° · Pinch to zoom'}
            </span>
          </div>

          <button
            onClick={handleToggleFullScreen}
            className="pointer-events-auto touch-control min-h-[44px] px-4 py-2 rounded-xl bg-[#0b0f17]/92 hover:bg-slate-800 border border-slate-600 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 shadow-xl"
          >
            <Minimize2 className="w-4 h-4 text-amber-400" />
            <span>Exit Full Screen</span>
          </button>
        </div>
      )}

      {/* ======================================================= */}
      {/* TOP HEADER BAR (HIDDEN IN FULL-SCREEN MODE)             */}
      {/* ======================================================= */}
      {!fullScreenMode && (
        <div className="relative z-10 pointer-events-auto w-full max-w-full flex items-center justify-between gap-2 px-2.5 sm:px-4 py-1.5 sm:py-2 bg-[#0b0f17]/90 border-b border-slate-800/90 shrink-0">
          {/* Left: Back + Vehicle Title & Clean Unboxed Specs */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              onClick={onClose}
              className="touch-control min-h-[36px] sm:min-h-[42px] px-2.5 sm:px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4 text-amber-400" />
              <span>{returnLabel}</span>
            </button>

            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-lg font-bold text-white truncate">
                {activeMeta.fullName}
              </h2>
              <div className="flex items-center gap-1.5 text-[10px] sm:text-xs text-slate-400 truncate">
                <span>{activeMeta.category}</span>
                <span aria-hidden="true">·</span>
                <span className="hidden md:inline truncate">{activeMeta.specs}</span>
                <span className="hidden md:inline" aria-hidden="true">
                  ·
                </span>
                <span className="text-slate-300">
                  {state.modelSource === 'glb' ? 'External GLB Model' : 'Built-in 3D Model'}
                </span>
              </div>
            </div>
          </div>

          {/* Right: Working Auto-Rotate, Reset & Full-Screen Actions */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => engine?.setShowroomAutoRotate(!state.autoRotate)}
              title="Toggle 360° Auto-Rotate"
              className={`touch-control min-h-[36px] sm:min-h-[42px] px-2.5 sm:px-3.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                state.autoRotate
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-100'
              }`}
            >
              <RotateCw className="w-4 h-4" />
              <span className="hidden sm:inline">360° Spin</span>
            </button>

            <button
              onClick={() => engine?.resetShowroomView()}
              title="Reset Camera View"
              className="touch-control min-h-[36px] sm:min-h-[42px] px-2.5 sm:px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs sm:text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span className="hidden md:inline">Reset</span>
            </button>

            <button
              onClick={handleToggleFullScreen}
              title="Full-Screen View"
              className="touch-control min-h-[36px] sm:min-h-[42px] px-2.5 sm:px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs sm:text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Maximize2 className="w-4 h-4 text-amber-400" />
              <span className="hidden sm:inline">Full Screen</span>
            </button>
          </div>
        </div>
      )}

      {/* ======================================================= */}
      {/* UNIFIED COLLAPSIBLE BOTTOM CONTROL DOCK                 */}
      {/* (ZERO SIDE CARDS COVERING THE 3D VEHICLE)               */}
      {/* ======================================================= */}
      {!fullScreenMode && (
        <div className="relative z-10 pointer-events-none flex flex-col items-center px-2 sm:px-3 pb-2 sm:pb-3 shrink-0">
          {/* Collapse / Expand Handle */}
          <button
            onClick={() => setDockCollapsed((c) => !c)}
            className="pointer-events-auto touch-control min-h-[28px] sm:min-h-[32px] px-3.5 rounded-t-xl bg-[#0b0f17]/92 border border-b-0 border-slate-700/90 text-[11px] font-medium text-slate-300 hover:text-white flex items-center gap-1.5"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5 text-amber-400" />
                <span>Show 360° Controls</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                <span>Hide Controls</span>
              </>
            )}
          </button>

          {!dockCollapsed && (
            <div className="pointer-events-auto w-full max-w-2xl bg-[#0b0f17]/94 border border-slate-700/90 rounded-2xl p-2 sm:p-3 shadow-2xl space-y-2">
              {/* Row 1: Vehicle Switcher (Volvo FH16 500 + Trailer + Luxury Traffic Fleet) */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {SHOWROOM_VEHICLES.map((v) => {
                  const active = state.vehicleId === v.id;
                  return (
                    <button
                      key={v.id}
                      onClick={() => engine?.selectShowroomVehicle(v.id as ShowroomVehicleId)}
                      className={`touch-control flex-1 min-w-[96px] min-h-[36px] sm:min-h-[40px] px-2.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-colors ${
                        active
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-slate-800/90 text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      {v.shortName}
                    </button>
                  );
                })}
              </div>

              {/* Row 2: 6 Camera Angle Presets + Working Zoom Buttons */}
              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-800">
                {/* Camera Angle Buttons: Front, Rear, Left, Right, Top, Interior */}
                <div className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto no-scrollbar flex-1">
                  {CAMERA_PRESETS.map((preset) => {
                    const active = state.cameraView === preset.id;
                    return (
                      <button
                        key={preset.id}
                        onClick={() => engine?.setShowroomCameraView(preset.id)}
                        className={`touch-control min-h-[34px] sm:min-h-[40px] px-2.5 sm:px-3.5 rounded-xl text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-colors shrink-0 ${
                          active
                            ? 'bg-sky-500 text-slate-950'
                            : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                {/* Zoom Controls (Work alongside Pinch-to-Zoom & Mouse Wheel) */}
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => engine?.zoomShowroom('out')}
                    aria-label="Zoom Out"
                    className="touch-control w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-95 text-white flex items-center justify-center transition-transform"
                  >
                    <ZoomOut className="w-4 h-4 sm:w-5 sm:h-5" />
                  </button>

                  <span className="font-mono-num text-[11px] sm:text-xs font-semibold text-slate-200 w-10 sm:w-12 text-center">
                    {state.zoomPct}%
                  </span>

                  <button
                    onClick={() => engine?.zoomShowroom('in')}
                    aria-label="Zoom In"
                    className="touch-control w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-95 text-white flex items-center justify-center transition-transform"
                  >
                    <ZoomIn className="w-4 h-4 sm:w-5 sm:h-5" />
                  </button>
                </div>
              </div>

              {/* Subtle Gesture Hint */}
              <div className="hidden sm:flex text-[10px] sm:text-[11px] text-slate-400 items-center justify-between gap-2 px-0.5 truncate">
                <span className="truncate">
                  {state.cameraView === 'interior'
                    ? 'Drag anywhere to look 360° around the cabin · Pinch or tap +/- to zoom'
                    : 'Drag anywhere to rotate 360° · Pinch with two fingers or tap +/- to zoom · Double-tap to reset'}
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

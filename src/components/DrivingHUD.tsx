import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  ChevronLeft,
  ChevronRight,
  CloudFog,
  CloudLightning,
  CloudRain,
  Eye,
  Fuel,
  Gauge,
  Home,
  Lightbulb,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Minus,
  Pause,
  Play,
  Plus,
  Power,
  RefreshCw,
  Rotate3d,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  Truck,
  Video,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CARGO_LIST } from '../game/modes';
import { OrientationStateSnapshot } from '../game/screenOrientation';
import { TruckSimEngine } from '../game/TruckSimEngine';
import {
  CameraMode,
  GameMode,
  GameplayOrbitPreset,
  GraphicsQuality,
  ScreenOrientationMode,
  TruckTelemetry,
  WeatherType,
} from '../game/types';
import { ShowroomVehicleId } from '../game/vehicleShowroom';
import { MinimapHUD } from './MinimapHUD';
import { ScreenRotationModal } from './ScreenRotationModal';
import { TouchSteeringWheel } from './TouchSteeringWheel';

interface DrivingHUDProps {
  engine: TruckSimEngine | null;
  telemetry: TruckTelemetry;
  gameMode: GameMode;
  graphicsQuality: GraphicsQuality;
  onChangeGraphicsQuality: (q: GraphicsQuality) => void;
  orientationState: OrientationStateSnapshot;
  onSelectOrientation: (mode: ScreenOrientationMode) => void;
  showMirrors: boolean;
  onToggleMirrors: () => void;
  showRearCam: boolean;
  onToggleRearCam: () => void;
  onShiftUp: () => void;
  onShiftDown: () => void;
  onSetGear: (gear: number) => void;
  onToggleTransmission: () => void;
  onEmergencyRefuel: () => void;
  muted: boolean;
  onToggleMute: () => void;
  paused: boolean;
  onTogglePause: () => void;
  onReturnToMenu: () => void;
  onRestartMission: () => void;
  hasNextCareerMission?: boolean;
  onNextCareerMission?: () => void;
  onOpenShowroom: (vehicleId?: ShowroomVehicleId) => void;
}

function formatTime(hour: number): string {
  const h = Math.floor(hour) % 24;
  const m = Math.floor((hour - Math.floor(hour)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function formatCountdown(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

export const DrivingHUD: React.FC<DrivingHUDProps> = ({
  engine,
  telemetry,
  gameMode,
  graphicsQuality,
  onChangeGraphicsQuality,
  orientationState,
  onSelectOrientation,
  showMirrors,
  onToggleMirrors,
  showRearCam,
  onToggleRearCam,
  onShiftUp,
  onShiftDown,
  onSetGear,
  onToggleTransmission,
  onEmergencyRefuel,
  muted,
  onToggleMute,
  paused,
  onTogglePause,
  onReturnToMenu,
  onRestartMission,
  hasNextCareerMission,
  onNextCareerMission,
  onOpenShowroom,
}) => {
  const [showEnvPanel, setShowEnvPanel] = useState(false);
  const [showCamPanel, setShowCamPanel] = useState(false);
  const [showRotatePanel, setShowRotatePanel] = useState(false);
  const [hudCollapsed, setHudCollapsed] = useState(false);
  const [showMinimap, setShowMinimap] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const isLandscape = orientationState.effective === 'landscape';

  // Active pedal press states
  const [gasHeld, setGasHeld] = useState(false);
  const [brakeHeld, setBrakeHeld] = useState(false);
  const [clutchHeld, setClutchHeld] = useState(false);
  const [hornHeld, setHornHeld] = useState(false);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleToggleFullscreen = () => {
    try {
      if (!document.fullscreenElement) {
        void document.documentElement.requestFullscreen?.();
      } else {
        void document.exitFullscreen?.();
      }
    } catch {
      // Ignore if fullscreen API is blocked by iframe or WebView
    }
  };

  // Multi-touch 360° camera gesture layer (independent of steering wheel, gas, brake & reverse!)
  const camGestureRef = useRef<HTMLDivElement>(null);
  const camPointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const camPinchDistRef = useRef<number | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number }>({ time: 0, x: 0, y: 0 });
  const movedDuringTouchRef = useRef(false);

  // Non-passive mouse wheel zoom on the open 3D driving viewport
  useEffect(() => {
    const el = camGestureRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!engine || paused) return;
      e.preventDefault();
      engine.pinchGameplayZoom(e.deltaY < 0 ? 1.12 : 1 / 1.12);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [engine, paused]);

  const handleCamPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!engine || paused) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    camPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    movedDuringTouchRef.current = false;

    if (camPointersRef.current.size === 2) {
      const pts = Array.from(camPointersRef.current.values());
      camPinchDistRef.current = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    } else {
      camPinchDistRef.current = null;
    }
  };

  const handleCamPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!engine || paused) return;
    const prev = camPointersRef.current.get(e.pointerId);
    if (!prev) return;

    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    if (Math.hypot(dx, dy) > 2.5) {
      movedDuringTouchRef.current = true;
    }
    camPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (camPointersRef.current.size === 1) {
      const rotDx = orientationState.cssRotatedLandscape ? dy : dx;
      const rotDy = orientationState.cssRotatedLandscape ? -dx : dy;
      engine.dragOrbit(rotDx, rotDy);
    } else if (camPointersRef.current.size >= 2) {
      const pts = Array.from(camPointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (camPinchDistRef.current && camPinchDistRef.current > 10 && dist > 10) {
        engine.pinchGameplayZoom(dist / camPinchDistRef.current);
      }
      camPinchDistRef.current = dist;
    }
  };

  const handleCamPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (camPointersRef.current.has(e.pointerId)) {
      camPointersRef.current.delete(e.pointerId);
      if (!movedDuringTouchRef.current && camPointersRef.current.size === 0 && engine && !paused) {
        const now = performance.now();
        const dtTap = now - lastTapRef.current.time;
        const dTap = Math.hypot(e.clientX - lastTapRef.current.x, e.clientY - lastTapRef.current.y);
        if (dtTap > 40 && dtTap < 310 && dTap < 36) {
          engine.resetGameplayCameraLook();
          lastTapRef.current.time = 0;
        } else {
          lastTapRef.current = { time: now, x: e.clientX, y: e.clientY };
        }
      }
    }
    if (camPointersRef.current.size < 2) {
      camPinchDistRef.current = null;
    }
  };

  // Multi-touch pointer helper for pedals & horn
  const makeHoldHandlers = (
    onChange: (pressed: boolean) => void
  ): React.HTMLAttributes<HTMLButtonElement> => ({
    onPointerDown: (e) => {
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      onChange(true);
    },
    onPointerUp: (e) => {
      e.stopPropagation();
      onChange(false);
    },
    onPointerCancel: (e) => {
      e.stopPropagation();
      onChange(false);
    },
    onLostPointerCapture: () => {
      onChange(false);
    },
  });

  const isManual = telemetry.transmissionMode === 'manual';
  const isReverse = telemetry.gear < 0 || telemetry.driveMode === 'R';
  const isNeutral = telemetry.gear === 0;
  const mirrorsActive = engine ? engine.getShowHudMirrors() : showMirrors;
  const rearCamActive = (engine ? engine.getShowRearCamera() : showRearCam) || telemetry.gear < 0;
  const isHighRange = telemetry.gear >= 6;
  const rpmPct = Math.min(100, Math.max(0, (telemetry.rpm / 2450) * 100));
  const rpmHigh = telemetry.rpm > 1950;
  const leftIndOn =
    (telemetry.lights.leftIndicator || telemetry.lights.hazards) && telemetry.indicatorBlinkOn;
  const rightIndOn =
    (telemetry.lights.rightIndicator || telemetry.lights.hazards) && telemetry.indicatorBlinkOn;

  const camLabels: Record<CameraMode, string> = {
    cockpit: 'Cockpit',
    chase: 'Chase',
    side: 'Side',
    orbit: '360°',
    hood: 'Hood',
  };

  const cameraModeItems: { id: CameraMode; label: string }[] = [
    { id: 'cockpit', label: 'Cockpit' },
    { id: 'chase', label: 'Chase' },
    { id: 'side', label: 'Side Follow' },
    { id: 'orbit', label: '360° Free' },
    { id: 'hood', label: 'Hood' },
  ];

  const orbitPresetItems: { id: GameplayOrbitPreset; label: string }[] = [
    { id: 'front', label: 'Front' },
    { id: 'rear', label: 'Rear' },
    { id: 'left', label: 'Left' },
    { id: 'right', label: 'Right' },
    { id: 'top', label: 'Top' },
    { id: 'bottom', label: 'Bottom' },
    { id: 'fullOrbit', label: 'Full Orbit' },
  ];

  return (
    <div className="absolute inset-0 w-full h-full overflow-hidden z-10 pointer-events-none flex flex-col justify-between pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      {/* Dedicated Transparent Multi-Touch 360° Camera & Pinch-Zoom Surface (z-0, strictly beneath all driving controls!) */}
      <div
        ref={camGestureRef}
        aria-label="360-degree camera swipe and pinch zoom area"
        className="absolute inset-0 z-0 pointer-events-auto touch-none cursor-grab active:cursor-grabbing"
        onPointerDown={handleCamPointerDown}
        onPointerMove={handleCamPointerMove}
        onPointerUp={handleCamPointerEnd}
        onPointerCancel={handleCamPointerEnd}
      />

      {/* Collision Red Edge Flash */}
      {telemetry.collisionFlash > 0.05 && (
        <div
          className="absolute inset-0 z-20 pointer-events-none border-4 border-red-500/80"
          style={{ opacity: telemetry.collisionFlash * 0.75 }}
        />
      )}

      {/* ================================================= */}
      {/* ADAPTIVE TOP TOOLBAR (LANDSCAPE 1-ROW / PORTRAIT 2-ROW) */}
      {/* ================================================= */}
      {isLandscape ? (
        <div className="relative z-10 pointer-events-auto w-full flex items-center justify-between gap-1.5 px-2 py-1 bg-[#0b0f17]/92 border-b border-slate-800/90 shrink-0">
          {/* Left: Home + Zone/Mission/Timer */}
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <button
              onClick={onReturnToMenu}
              title="Main Menu"
              className="touch-control flex items-center justify-center w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 shrink-0"
            >
              <Home className="w-3.5 h-3.5" />
            </button>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[11px] font-display font-semibold text-white truncate leading-tight">
                <span className="truncate">{telemetry.zoneName}</span>
                <span className="text-slate-500">·</span>
                <span className="font-mono-num text-[10px] text-slate-300 shrink-0">
                  {formatTime(telemetry.timeOfDay)}
                </span>
              </div>
              {telemetry.mission.active ? (
                <div className="flex items-center gap-1.5 text-[10px] text-amber-300 truncate leading-tight">
                  <span className="truncate font-medium">{telemetry.mission.checkpointHint}</span>
                  {telemetry.mission.distanceRemainingM > 0 &&
                    (telemetry.mission.stage === 'delivering' ||
                      telemetry.mission.stage === 'ready_to_unload' ||
                      telemetry.mission.stage === 'returning' ||
                      gameMode === 'parking') && (
                      <span className="font-mono-num text-white shrink-0">
                        {telemetry.mission.distanceRemainingM >= 1000
                          ? `${(telemetry.mission.distanceRemainingM / 1000).toFixed(1)}km`
                          : `${Math.round(telemetry.mission.distanceRemainingM)}m`}
                      </span>
                    )}
                  {gameMode === 'parking' ? (
                    <span className="font-mono-num text-emerald-400 shrink-0">
                      {telemetry.mission.parkingAlignment}%
                    </span>
                  ) : (
                    <span className="font-mono-num text-slate-300 shrink-0">
                      {formatCountdown(telemetry.mission.timeRemainingSec)}
                    </span>
                  )}
                </div>
              ) : (
                <div className="text-[10px] text-slate-400 truncate leading-tight">
                  Volvo FH16 500 · {telemetry.odometerKm.toFixed(1)} km · Grade{' '}
                  {telemetry.slopePct >= 0 ? '+' : ''}
                  {telemetry.slopePct.toFixed(0)}%
                </div>
              )}
            </div>
          </div>

          {/* Right: Compact Full Action Bar including Screen Rotate Button */}
          <div className="flex items-center gap-1 shrink-0 overflow-x-auto no-scrollbar">
            <span className="px-1.5 h-7 rounded-md bg-slate-900 border border-slate-700/80 flex items-center text-[10px] font-mono-num font-bold text-amber-400 shrink-0">
              ₹{telemetry.playerCash.toLocaleString('en-IN')}
            </span>

            <button
              onClick={() => engine?.toggleEngine()}
              title="Start / Stop Engine (I)"
              className={`touch-control w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${
                telemetry.engineOn
                  ? 'bg-emerald-600 text-white'
                  : 'bg-red-700 text-white hover:bg-red-600'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={() => engine?.cycleCamera()}
              title={`Camera: ${camLabels[telemetry.cameraMode]} (V)`}
              className="touch-control w-7 h-7 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-100 flex items-center justify-center shrink-0"
            >
              <Camera className="w-3.5 h-3.5 text-amber-400" />
            </button>

            <button
              onClick={() => {
                setShowCamPanel((v) => {
                  const next = !v;
                  if (next) {
                    setShowEnvPanel(false);
                    setShowRotatePanel(false);
                  }
                  return next;
                });
              }}
              title="360° Camera Angles & Zoom"
              className={`touch-control w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${
                showCamPanel
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <Rotate3d className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={onToggleMirrors}
              title="Toggle Live Side Mirrors (M)"
              className={`touch-control w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${
                mirrorsActive
                  ? 'bg-sky-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={onToggleRearCam}
              title="Toggle Live Rear Backup Camera (B)"
              className={`touch-control w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${
                rearCamActive
                  ? isReverse
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-sky-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Video className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={() => setShowMinimap((m) => !m)}
              title="Toggle GPS Minimap"
              className={`touch-control w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${
                showMinimap
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={() => engine?.cycleHeadlights()}
              title="Headlights Off / Low / High (L)"
              className={`touch-control w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${
                telemetry.lights.headlights === 2
                  ? 'bg-blue-600 text-white'
                  : telemetry.lights.headlights === 1
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Lightbulb className="w-3.5 h-3.5" />
            </button>

            {/* Screen Rotation Button */}
            <button
              onClick={() => {
                setShowRotatePanel((v) => {
                  const next = !v;
                  if (next) {
                    setShowCamPanel(false);
                    setShowEnvPanel(false);
                  }
                  return next;
                });
              }}
              title="Screen Rotation (Portrait / Landscape / Auto)"
              className={`touch-control h-7 px-2 rounded-md flex items-center justify-center gap-1 text-[10px] font-display font-bold shrink-0 ${
                showRotatePanel
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/35'
              }`}
            >
              <RefreshCw className="w-3 h-3" />
              <span className="hidden sm:inline">Rotate</span>
            </button>

            <button
              onClick={() => {
                setShowEnvPanel((v) => {
                  const next = !v;
                  if (next) {
                    setShowCamPanel(false);
                    setShowRotatePanel(false);
                  }
                  return next;
                });
              }}
              title="Weather, Time, Wipers & Graphics"
              className={`touch-control w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${
                showEnvPanel
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={() => engine?.resetTruckOnRoad()}
              title="Reset Truck to Road"
              className="touch-control w-7 h-7 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={handleToggleFullscreen}
              title={isFullscreen ? 'Exit Full Screen' : 'Full Screen'}
              className="touch-control w-7 h-7 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center shrink-0"
            >
              {isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>

            <button
              onClick={onToggleMute}
              title="Toggle Audio"
              className="touch-control w-7 h-7 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center shrink-0"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5 text-red-400" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>

            <button
              onClick={onTogglePause}
              title="Pause"
              className="touch-control w-7 h-7 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center shrink-0"
            >
              {paused ? <Play className="w-3.5 h-3.5 text-emerald-400" /> : <Pause className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      ) : (
        <div className="relative z-10 pointer-events-auto w-full flex flex-col gap-1 px-2 pt-1.5 pb-1 bg-[#0b0f17]/92 border-b border-slate-800/90 shrink-0">
          {/* Portrait Top Row 1: Home + Route/Mission Info + Cash + Mute + Pause */}
          <div className="flex items-center justify-between gap-1.5 min-w-0">
            <button
              onClick={onReturnToMenu}
              title="Main Menu"
              className="touch-control flex items-center justify-center w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 shrink-0"
            >
              <Home className="w-3.5 h-3.5" />
            </button>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[11px] font-display font-semibold text-white truncate leading-tight">
                <span className="truncate">{telemetry.zoneName}</span>
                <span className="text-slate-500">·</span>
                <span className="font-mono-num text-[10px] text-slate-300 shrink-0">
                  {formatTime(telemetry.timeOfDay)}
                </span>
              </div>

              {telemetry.mission.active ? (
                <div className="flex items-center gap-1.5 text-[10px] text-amber-300 truncate leading-tight">
                  <span className="truncate font-medium">{telemetry.mission.checkpointHint}</span>
                  {telemetry.mission.distanceRemainingM > 0 &&
                    (telemetry.mission.stage === 'delivering' ||
                      telemetry.mission.stage === 'ready_to_unload' ||
                      telemetry.mission.stage === 'returning' ||
                      gameMode === 'parking') && (
                      <span className="font-mono-num text-white shrink-0">
                        {telemetry.mission.distanceRemainingM >= 1000
                          ? `${(telemetry.mission.distanceRemainingM / 1000).toFixed(1)}km`
                          : `${Math.round(telemetry.mission.distanceRemainingM)}m`}
                      </span>
                    )}
                  {gameMode === 'parking' ? (
                    <span className="font-mono-num text-emerald-400 shrink-0">
                      {telemetry.mission.parkingAlignment}%
                    </span>
                  ) : (
                    <span className="font-mono-num text-slate-300 shrink-0">
                      {formatCountdown(telemetry.mission.timeRemainingSec)}
                    </span>
                  )}
                </div>
              ) : (
                <div className="text-[10px] text-slate-400 truncate leading-tight">
                  Volvo FH16 500 · {telemetry.odometerKm.toFixed(1)} km · Grade{' '}
                  {telemetry.slopePct >= 0 ? '+' : ''}
                  {telemetry.slopePct.toFixed(0)}%
                </div>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <span className="px-1.5 h-7 rounded-md bg-slate-900 border border-slate-700/80 flex items-center text-[10px] font-mono-num font-bold text-amber-400">
                ₹{telemetry.playerCash.toLocaleString('en-IN')}
              </span>

              <button
                onClick={onToggleMute}
                title="Toggle Audio"
                className="touch-control flex items-center justify-center w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
              >
                {muted ? <VolumeX className="w-3.5 h-3.5 text-red-400" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>

              <button
                onClick={onTogglePause}
                title="Pause"
                className="touch-control flex items-center justify-center w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
              >
                {paused ? <Play className="w-3.5 h-3.5 text-emerald-400" /> : <Pause className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* Portrait Top Row 2: Full Vehicle Control Switch Strip + Screen Rotate Button */}
          <div className="grid grid-cols-10 gap-1 w-full">
            <button
              onClick={() => engine?.toggleEngine()}
              title="Start / Stop Engine (I)"
              className={`touch-control h-7 rounded-md flex items-center justify-center ${
                telemetry.engineOn
                  ? 'bg-emerald-600 text-white'
                  : 'bg-red-700 text-white hover:bg-red-600'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={() => engine?.cycleCamera()}
              title={`Camera: ${camLabels[telemetry.cameraMode]} (V)`}
              className="touch-control h-7 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-100 flex items-center justify-center"
            >
              <Camera className="w-3.5 h-3.5 text-amber-400" />
            </button>

            <button
              onClick={() => {
                setShowCamPanel((v) => {
                  const next = !v;
                  if (next) {
                    setShowEnvPanel(false);
                    setShowRotatePanel(false);
                  }
                  return next;
                });
              }}
              title="360° Camera Angles & Zoom"
              className={`touch-control h-7 rounded-md flex items-center justify-center ${
                showCamPanel
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <Rotate3d className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={onToggleMirrors}
              title="Toggle Live Side Mirrors (M)"
              className={`touch-control h-7 rounded-md flex items-center justify-center ${
                mirrorsActive
                  ? 'bg-sky-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={onToggleRearCam}
              title="Toggle Live Rear Backup Camera (B)"
              className={`touch-control h-7 rounded-md flex items-center justify-center ${
                rearCamActive
                  ? isReverse
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-sky-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Video className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={() => setShowMinimap((m) => !m)}
              title="Toggle GPS Minimap"
              className={`touch-control h-7 rounded-md flex items-center justify-center ${
                showMinimap
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={() => engine?.cycleHeadlights()}
              title="Headlights Off / Low / High (L)"
              className={`touch-control h-7 rounded-md flex items-center justify-center ${
                telemetry.lights.headlights === 2
                  ? 'bg-blue-600 text-white'
                  : telemetry.lights.headlights === 1
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Lightbulb className="w-3.5 h-3.5" />
            </button>

            {/* Screen Rotation Button */}
            <button
              onClick={() => {
                setShowRotatePanel((v) => {
                  const next = !v;
                  if (next) {
                    setShowCamPanel(false);
                    setShowEnvPanel(false);
                  }
                  return next;
                });
              }}
              title="Screen Rotation (Portrait / Landscape / Auto)"
              className={`touch-control h-7 rounded-md flex items-center justify-center ${
                showRotatePanel
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/35'
              }`}
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={() => {
                setShowEnvPanel((v) => {
                  const next = !v;
                  if (next) {
                    setShowCamPanel(false);
                    setShowRotatePanel(false);
                  }
                  return next;
                });
              }}
              title="Weather, Time, Wipers & Graphics"
              className={`touch-control h-7 rounded-md flex items-center justify-center ${
                showEnvPanel
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>

            <div className="grid grid-cols-2 gap-0.5">
              <button
                onClick={() => engine?.resetTruckOnRoad()}
                title="Reset Truck to Road"
                className="touch-control h-7 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
              <button
                onClick={handleToggleFullscreen}
                title={isFullscreen ? 'Exit Full Screen' : 'Full Screen'}
                className="touch-control h-7 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-3 h-3 text-amber-400" />
                ) : (
                  <Maximize2 className="w-3 h-3" />
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LIVE GPS MINIMAP (AUTO-REPOSITIONS FOR PORTRAIT vs LANDSCAPE) */}
      {showMinimap && (
        <MinimapHUD
          engine={engine}
          telemetry={telemetry}
          showMirrors={mirrorsActive}
          rearCamActive={rearCamActive}
          orientation={orientationState.effective}
        />
      )}

      {/* ================================================= */}
      {/* CENTER FLOATING ALERTS (MIRRORS / REFUEL / 360°)  */}
      {/* ================================================= */}
      <div className="relative z-10 flex-1 min-h-0 flex flex-col items-center justify-start pt-1 px-2 pointer-events-none overflow-hidden">
        {mirrorsActive && (
          <div className="w-full flex items-center justify-between px-0.5 text-[9px] font-mono-num text-slate-300/90 shrink-0">
            <span className="bg-[#0b0f17]/80 px-1.5 py-0.5 rounded">L MIRROR</span>
            <span className="bg-[#0b0f17]/80 px-1.5 py-0.5 rounded">R MIRROR</span>
          </div>
        )}

        {/* Clear spacer beneath top mirrors / GPS / Rear Cam (Portrait needs 104px; Landscape leaves center open!) */}
        <div className={isLandscape ? 'h-1 shrink-0' : 'h-[104px] shrink-0'} />

        {/* 360-Degree Gameplay Camera Modes, Views & Smooth Zoom Panel */}
        {showCamPanel && (
          <div className="pointer-events-auto mt-1 w-full max-w-lg max-h-full overflow-y-auto bg-[#0b0f17]/95 border border-slate-700 rounded-xl p-2.5 sm:p-3 shadow-2xl text-xs">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2 min-w-0">
                <Rotate3d className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="font-display font-semibold text-sm text-white truncate">
                  360° Gameplay Camera
                </span>
                <span className="text-[11px] text-slate-400 hidden sm:inline">
                  Swipe screen to rotate · Pinch to zoom
                </span>
              </div>
              <button
                onClick={() => setShowCamPanel(false)}
                className="touch-control text-slate-400 hover:text-white px-2 py-0.5 text-xs"
              >
                Close
              </button>
            </div>

            {/* Driving Camera Modes */}
            <div className="mb-2">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 mb-1 font-medium">
                Camera Mode
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {cameraModeItems.map((m) => {
                  const active = telemetry.cameraMode === m.id;
                  return (
                    <button
                      key={m.id}
                      onClick={() => engine?.setCameraMode(m.id)}
                      className={`touch-control min-h-[38px] px-1.5 py-1.5 rounded-lg font-medium text-[11px] whitespace-nowrap transition-colors ${
                        active
                          ? 'bg-amber-500 text-slate-950 font-semibold'
                          : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 360-Degree Angle Views */}
            <div className="mb-2.5">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 mb-1 font-medium">
                360° Angle Views
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                {orbitPresetItems.map((p) => {
                  const active =
                    telemetry.cameraMode === 'orbit' && telemetry.cameraOrbitPreset === p.id;
                  return (
                    <button
                      key={p.id}
                      onClick={() => engine?.setGameplayOrbitPreset(p.id)}
                      className={`touch-control min-h-[38px] px-1.5 py-1.5 rounded-lg font-medium text-[11px] whitespace-nowrap transition-colors ${
                        active
                          ? 'bg-sky-500 text-slate-950 font-semibold'
                          : 'bg-slate-800/95 text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Smooth Zoom Controls + Reset */}
            <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => engine?.zoomGameplayCamera('out')}
                  className="touch-control h-9 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 flex items-center gap-1.5 font-medium"
                >
                  <ZoomOut className="w-3.5 h-3.5 text-amber-400" />
                  <span>Zoom Out</span>
                </button>
                <span className="font-mono-num text-xs font-semibold text-slate-200 w-12 text-center">
                  {telemetry.cameraZoomPct}%
                </span>
                <button
                  onClick={() => engine?.zoomGameplayCamera('in')}
                  className="touch-control h-9 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 flex items-center gap-1.5 font-medium"
                >
                  <ZoomIn className="w-3.5 h-3.5 text-amber-400" />
                  <span>Zoom In</span>
                </button>
              </div>

              <button
                onClick={() => engine?.resetGameplayCameraLook()}
                className="touch-control h-9 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1.5 font-medium"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>
          </div>
        )}

        {/* Spacer handled by top mirror/GPS clearance */}

        {/* Dangerous Mountain Hairpin Turn Warning Sign */}
        {telemetry.sharpTurnWarning && (
          <div className="mt-1 px-3.5 py-1.5 rounded-lg border-2 bg-amber-400 border-slate-950 text-slate-950 flex items-center gap-2 shadow-xl text-xs font-display font-bold tracking-wide">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              {telemetry.sharpTurnWarning === 'left'
                ? '↶ SHARP LEFT HAIRPIN AHEAD'
                : '↷ SHARP RIGHT HAIRPIN AHEAD'}
            </span>
            <span className="hidden sm:inline text-[11px] font-semibold opacity-85">
              · SLOW DOWN &amp; DOWNSHIFT
            </span>
          </div>
        )}

        {/* INTERACTIVE TRUCK DRIVER CAREER MISSION STAGE CONTROLS */}
        {telemetry.mission.active &&
          !telemetry.mission.completed &&
          !telemetry.mission.failed &&
          gameMode !== 'parking' && (
            <>
              {/* STAGE 1: TRUCK PARKED OUTSIDE IN LOADING YARD */}
              {telemetry.mission.stage === 'parked_outside' && (
                <div className="pointer-events-auto mt-2 w-full max-w-md bg-[#0b0f17]/95 border border-amber-500/80 rounded-2xl p-3.5 shadow-2xl text-center">
                  <div className="text-[11px] font-mono-num uppercase tracking-wider text-amber-400 font-bold">
                    Stage 1 · Himalayan Loading Yard
                  </div>
                  <div className="font-display text-base sm:text-lg font-bold text-white mt-0.5">
                    Volvo FH16 500 Parked at Warehouse
                  </div>
                  <p className="text-xs text-slate-300 mt-1">
                    Job: {telemetry.mission.title} → {telemetry.mission.destinationName}
                  </p>
                  <button
                    onClick={() => engine?.enterCabin()}
                    className="touch-control mt-3 w-full min-h-[46px] py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm tracking-wide flex items-center justify-center gap-2 shadow-lg"
                  >
                    <Truck className="w-4 h-4" />
                    Enter Driver Cabin
                  </button>
                </div>
              )}

              {/* STAGE 2: INSIDE VOLVO CABIN — START ENGINE */}
              {telemetry.mission.stage === 'in_cabin_engine_off' && (
                <div className="pointer-events-auto mt-2 w-full max-w-md bg-[#0b0f17]/95 border border-emerald-500/80 rounded-2xl p-3.5 shadow-2xl text-center">
                  <div className="text-[11px] font-mono-num uppercase tracking-wider text-emerald-400 font-bold">
                    Stage 2 · Volvo FH16 500 Driver Cabin
                  </div>
                  <div className="font-display text-base sm:text-lg font-bold text-white mt-0.5">
                    Ignition Off — Start D16K 500 HP Diesel
                  </div>
                  <p className="text-xs text-slate-300 mt-1">
                    Build air brake pressure &amp; prepare for warehouse cargo loading.
                  </p>
                  <button
                    onClick={() => engine?.startTruckEngine()}
                    className="touch-control mt-3 w-full min-h-[46px] py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-sm tracking-wide flex items-center justify-center gap-2 shadow-lg"
                  >
                    <Power className="w-4 h-4" />
                    Start Engine (Ignition)
                  </button>
                </div>
              )}

              {/* STAGE 3: SELECT CARGO & BEGIN FORKLIFT LOADING */}
              {telemetry.mission.stage === 'select_cargo' && (
                <div className="pointer-events-auto mt-2 w-full max-w-lg bg-[#0b0f17]/95 border border-amber-500/80 rounded-2xl p-3.5 shadow-2xl">
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <div className="text-[11px] font-mono-num uppercase tracking-wider text-amber-400 font-bold">
                        Stage 3 · Warehouse Loading Bay
                      </div>
                      <div className="font-display text-sm sm:text-base font-bold text-white">
                        Select Cargo for Forklift Loading
                      </div>
                    </div>
                    <span className="font-mono-num text-xs font-bold text-emerald-400">
                      {telemetry.mission.cargoWeightTons} Tons
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 mb-2.5">
                    {CARGO_LIST.map((cg) => {
                      const active = telemetry.mission.cargoType === cg.id;
                      return (
                        <button
                          key={cg.id}
                          onClick={() => engine?.selectCargoType(cg.id)}
                          className={`touch-control min-h-[44px] py-1.5 px-2 rounded-lg border text-center transition-colors ${
                            active
                              ? 'bg-amber-500 border-amber-300 text-slate-950 font-bold'
                              : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                          }`}
                        >
                          <div className="text-xs leading-tight">{cg.shortName}</div>
                          <div className="text-[10px] font-mono-num opacity-85">
                            {cg.weightTons}T
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <button
                    onClick={() => engine?.beginCargoLoading()}
                    className="touch-control w-full min-h-[46px] py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm tracking-wide shadow-lg"
                  >
                    Start Forklift Loading ({telemetry.mission.cargoLabel})
                  </button>
                </div>
              )}

              {/* STAGE 4: ANIMATED FORKLIFT LOADING PROGRESS (0% -> 100%) */}
              {telemetry.mission.stage === 'loading' && (
                <div className="mt-2 w-full max-w-md bg-[#0b0f17]/95 border border-amber-500/80 rounded-2xl p-3.5 shadow-2xl">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-amber-400 font-display uppercase tracking-wide">
                      Forklift Loading {telemetry.mission.cargoLabel}
                    </span>
                    <span className="font-mono-num text-white text-sm">
                      {Math.round(telemetry.mission.loadProgress)}%
                    </span>
                  </div>
                  <div className="mt-2 h-3 bg-slate-800 rounded-md overflow-hidden">
                    <div
                      className="h-full bg-amber-500 transition-all duration-100"
                      style={{ width: `${Math.min(100, telemetry.mission.loadProgress)}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-300">
                    <span>Driving locked until loading hits 100%</span>
                    <span className="font-mono-num text-amber-300">
                      {((telemetry.mission.cargoWeightTons * telemetry.mission.loadProgress) / 100).toFixed(1)} /{' '}
                      {telemetry.mission.cargoWeightTons}T
                    </span>
                  </div>
                </div>
              )}

              {/* STAGE 6: PARKED IN DELIVERY ZONE — INTERACTIVE UNLOAD BUTTON */}
              {telemetry.mission.stage === 'ready_to_unload' && (
                <div className="pointer-events-auto mt-2 w-full max-w-md bg-[#0b0f17]/95 border-2 border-emerald-400 rounded-2xl p-3.5 shadow-2xl text-center">
                  <div className="text-[11px] font-mono-num uppercase tracking-wider text-emerald-400 font-bold">
                    Arrived · {telemetry.mission.destinationName}
                  </div>
                  <div className="font-display text-base font-bold text-white mt-0.5">
                    Truck Parked in Delivery Zone
                  </div>
                  <button
                    onClick={() => engine?.beginCargoUnloading()}
                    className="touch-control mt-2.5 w-full min-h-[48px] py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-base tracking-wide shadow-lg"
                  >
                    Unload {telemetry.mission.cargoLabel}
                  </button>
                </div>
              )}

              {/* STAGE 6B: ANIMATED UNLOADING PROGRESS (0% -> 100%) */}
              {telemetry.mission.stage === 'unloading' && (
                <div className="mt-2 w-full max-w-md bg-[#0b0f17]/95 border border-emerald-500/80 rounded-2xl p-3.5 shadow-2xl">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-emerald-400 font-display uppercase tracking-wide">
                      Unloading {telemetry.mission.cargoLabel}
                    </span>
                    <span className="font-mono-num text-white text-sm">
                      {Math.round(telemetry.mission.unloadProgress)}%
                    </span>
                  </div>
                  <div className="mt-2 h-3 bg-slate-800 rounded-md overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 transition-all duration-100"
                      style={{ width: `${Math.min(100, telemetry.mission.unloadProgress)}%` }}
                    />
                  </div>
                  <div className="mt-1.5 text-[11px] text-slate-300 text-center">
                    Depot forklift unloading trailer — Return GPS activates after 100%
                  </div>
                </div>
              )}

              {/* STAGE 7: RETURN TO BASE BANNER */}
              {telemetry.mission.stage === 'returning' && (
                <div className="mt-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-950/92 border border-emerald-500/75 text-xs text-emerald-200 flex items-center gap-2 shadow-lg">
                  <span className="font-display font-bold text-emerald-300 uppercase">
                    Return to Base Garage
                  </span>
                  <span className="text-slate-400">·</span>
                  <span className="font-mono-num text-amber-300 font-bold">
                    Delivery ₹{telemetry.mission.deliveryEarned.toLocaleString('en-IN')} Secured
                  </span>
                </div>
              )}
            </>
          )}

        {telemetry.fuelPct <= 0.5 ? (
          <div className="pointer-events-auto mt-1.5 px-3.5 py-2 rounded-xl bg-red-950/95 border border-red-500 text-xs font-medium text-red-100 flex items-center gap-2.5 shadow-2xl">
            <Fuel className="w-4 h-4 text-red-400 shrink-0" />
            <span>Diesel Tank Empty (0 L)</span>
            <button
              onClick={onEmergencyRefuel}
              className="touch-control px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs whitespace-nowrap"
            >
              Emergency Diesel (+25%)
            </button>
          </div>
        ) : telemetry.fuelPct < 20 ? (
          <div className="mt-1 px-3 py-1 rounded-md bg-amber-950/90 border border-amber-500/60 text-xs font-medium text-amber-200 flex items-center gap-1.5">
            <Fuel className="w-3.5 h-3.5 text-amber-400" />
            Low Diesel ({Math.round(telemetry.fuelLitersRemaining)}L ·{' '}
            {Math.round(telemetry.fuelPct)}%) — IndianOil Pump {Math.round(telemetry.distanceToPumpM)}m
          </div>
        ) : null}

        {telemetry.isRefueling ? (
          <div className="mt-2 w-72 sm:w-80 bg-[#0b0f17]/94 border border-orange-500/90 rounded-xl px-3.5 py-2.5 shadow-2xl">
            <div className="flex items-center justify-between text-xs font-semibold text-orange-300">
              <span className="flex items-center gap-1.5">
                <Fuel className="w-4 h-4 text-orange-400" />
                IndianOil DIESEL PUMP
              </span>
              <span className="font-mono-num text-white font-bold">
                {Math.round(telemetry.fuelPct)}%
              </span>
            </div>
            <div className="mt-1.5 h-2.5 bg-slate-800 rounded overflow-hidden">
              <div
                className="h-full bg-orange-500 transition-all duration-100"
                style={{ width: `${Math.min(100, telemetry.fuelPct)}%` }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono-num text-slate-300">
              <span>
                {telemetry.refuelLiters.toFixed(1)} L @ ₹{telemetry.fuelPricePerLiter}/L
              </span>
              <span className="text-amber-300 font-bold">
                -₹{telemetry.refuelCostRupees.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="mt-0.5 text-[10px] font-mono-num text-slate-400 text-right">
              Wallet Balance: ₹{telemetry.playerCash.toLocaleString('en-IN')}
            </div>
          </div>
        ) : telemetry.nearRefuel ? (
          <div className="mt-2 flex items-center gap-2 bg-[#0b0f17]/92 border border-orange-500/80 rounded-xl px-3.5 py-2 shadow-xl">
            <Fuel className="w-4 h-4 text-orange-400 shrink-0" />
            <span className="text-xs font-medium text-slate-100">
              {telemetry.playerCash < 10
                ? 'IndianOil Station — Insufficient balance for diesel'
                : telemetry.speedKmh > 6
                ? `IndianOil Diesel (₹${telemetry.fuelPricePerLiter}/L) — Stop under canopy to refuel`
                : `IndianOil Diesel Bay — Ready (₹${telemetry.fuelPricePerLiter}/L)`}
            </span>
            {telemetry.speedKmh <= 12 && telemetry.playerCash >= 10 && (
              <button
                onClick={() => engine?.refuelNow()}
                className="pointer-events-auto touch-control px-2.5 py-1 rounded-md bg-orange-500 hover:bg-orange-400 text-slate-950 text-[11px] font-bold shrink-0"
              >
                Stop &amp; Refuel
              </button>
            )}
          </div>
        ) : null}

        {gameMode === 'parking' && telemetry.mission.parkingHoldProgress > 0.02 && !telemetry.mission.completed && (
          <div className="mt-2 w-56 bg-[#0b0f17]/90 border border-emerald-500/60 rounded-lg p-2">
            <div className="text-[11px] font-medium text-emerald-300 text-center mb-1">
              Parking Bay Aligned...
            </div>
            <div className="h-2 bg-slate-800 rounded overflow-hidden">
              <div
                className="h-full bg-emerald-500"
                style={{ width: `${Math.round(telemetry.mission.parkingHoldProgress * 100)}%` }}
              />
            </div>
          </div>
        )}

        {/* Weather, Time & Graphics Quality Quick Popover */}
        {showEnvPanel && (
          <div className="pointer-events-auto mt-1 w-full max-w-md max-h-full overflow-y-auto bg-[#0b0f17]/95 border border-slate-700 rounded-xl p-3 shadow-2xl text-xs">
            <div className="flex items-center justify-between mb-2.5">
              <span className="font-display font-semibold text-sm text-white">
                Weather, Time & Graphics
              </span>
              <button
                onClick={() => setShowEnvPanel(false)}
                className="text-slate-400 hover:text-white px-2 py-0.5"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="text-slate-400 mb-1.5 font-medium">Weather</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'clear', label: 'Clear', icon: Sun },
                      { id: 'rain', label: 'Rain', icon: CloudRain },
                      { id: 'fog', label: 'Fog', icon: CloudFog },
                      { id: 'storm', label: 'Storm', icon: CloudLightning },
                    ] as { id: WeatherType; label: string; icon: React.ComponentType<{ className?: string }> }[]
                  ).map((w) => {
                    const Icon = w.icon;
                    return (
                      <button
                        key={w.id}
                        onClick={() => engine?.setWeather(w.id)}
                        className={`touch-control flex items-center gap-1.5 px-2.5 py-2 rounded-lg font-medium ${
                          telemetry.weather === w.id
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {w.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-slate-400 mb-1.5 font-medium">
                  Time ({formatTime(telemetry.timeOfDay)})
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { label: 'Dawn', h: 6.4 },
                    { label: 'Noon', h: 12.2 },
                    { label: 'Sunset', h: 17.8 },
                    { label: 'Night', h: 22.5 },
                  ].map((t) => (
                    <button
                      key={t.label}
                      onClick={() => engine?.setTimeOfDay(t.h, true)}
                      className="touch-control px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium"
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-3 pt-2.5 border-t border-slate-800">
              <div className="text-slate-400 mb-1.5 font-medium">Graphics Quality</div>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    { id: 'low', label: 'Low' },
                    { id: 'medium', label: 'Medium' },
                    { id: 'high', label: 'High' },
                    { id: 'ultra', label: 'Ultra' },
                  ] as { id: GraphicsQuality; label: string }[]
                ).map((q) => (
                  <button
                    key={q.id}
                    onClick={() => onChangeGraphicsQuality(q.id)}
                    className={`touch-control py-2 rounded-lg font-medium ${
                      graphicsQuality === q.id
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-2.5 pt-2 border-t border-slate-800 flex items-center justify-between gap-2">
              <button
                onClick={() => engine?.toggleWipers()}
                className={`touch-control px-3 py-1.5 rounded-md font-medium ${
                  telemetry.lights.wipers
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                }`}
              >
                {telemetry.lights.wipers ? 'Wipers: ON' : 'Wipers: OFF'}
              </button>

              {gameMode === 'free' && (
                <button
                  onClick={() => engine?.toggleTrailerAttached()}
                  className="touch-control px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium"
                >
                  {telemetry.trailerAttached ? 'Detach Trailer' : 'Attach Trailer'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ================================================= */}
      {/* ADAPTIVE BOTTOM CONTROL DECK                      */}
      {/* PORTRAIT: 2-ROW (DASH+GEARBOX / WHEEL+PEDALS)     */}
      {/* LANDSCAPE: 1-ROW (WHEEL | DASH+GEARBOX | PEDALS)  */}
      {/* ================================================= */}
      <div
        className={`relative z-10 pointer-events-none w-full max-w-full px-2 pb-1.5 pt-1 bg-gradient-to-t from-[#060a12]/90 via-[#060a12]/45 to-transparent shrink-0 ${
          isLandscape ? 'flex items-end justify-between gap-2' : 'flex flex-col gap-1.5'
        }`}
      >
        {/* DASHBOARD + 10-SPEED GEARBOX CLUSTER (Top Row in Portrait, Centered Between Wheel & Pedals in Landscape) */}
        <div
          className={`pointer-events-auto grid grid-cols-12 gap-1.5 items-stretch ${
            isLandscape
              ? 'order-2 flex-1 min-w-0 max-w-[430px] mx-auto'
              : 'w-full max-w-2xl mx-auto'
          }`}
        >
          {/* Volvo Digital Speedometer, RPM, Fuel, Temp & Air Cluster */}
          <div className="col-span-7 bg-[#0b0f17]/92 border border-slate-700/90 rounded-xl px-2 py-1.5 shadow-xl flex flex-col justify-between gap-1 overflow-hidden">
            <div className="flex items-center justify-between gap-1.5">
              {/* Speed */}
              <div className="flex items-baseline gap-1 shrink-0">
                <span className="font-mono-num text-xl font-bold leading-none text-white">
                  {Math.round(telemetry.speedKmh)}
                </span>
                <span className="text-[8px] text-slate-400 font-semibold">KM/H</span>
              </div>

              {/* RPM Bar */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between text-[8px] font-mono-num leading-none mb-0.5">
                  <span className="text-slate-400">RPM</span>
                  <span className={rpmHigh ? 'text-red-400 font-bold' : 'text-amber-400'}>
                    {Math.round(telemetry.rpm)}
                  </span>
                </div>
                <div className="h-1.5 bg-slate-800 rounded overflow-hidden">
                  <div
                    className={`h-full transition-all duration-75 ${
                      rpmHigh ? 'bg-red-500' : 'bg-amber-400'
                    }`}
                    style={{ width: `${rpmPct}%` }}
                  />
                </div>
              </div>

              {/* Hide/Show toggle button */}
              <button
                onClick={() => setHudCollapsed((c) => !c)}
                title={hudCollapsed ? 'Show Gauges' : 'Compact Gauges'}
                className="touch-control w-5 h-5 rounded bg-slate-800/90 text-slate-400 hover:text-white flex items-center justify-center shrink-0"
              >
                <Gauge className="w-3 h-3" />
              </button>
            </div>

            {!hudCollapsed && (
              <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-slate-800/90 text-[8px] font-mono-num">
                {/* Fuel */}
                <div>
                  <div className="flex justify-between leading-none">
                    <span className="text-slate-400">
                      {telemetry.isRefueling ? 'FILL' : 'FUEL'}
                    </span>
                    <span
                      className={
                        telemetry.isRefueling
                          ? 'text-emerald-300 font-bold'
                          : telemetry.fuelPct < 20
                          ? 'text-red-400 font-bold'
                          : 'text-emerald-400'
                      }
                    >
                      {Math.round(telemetry.fuelLitersRemaining)}L
                    </span>
                  </div>
                  <div className="h-1 bg-slate-800 rounded overflow-hidden mt-0.5">
                    <div
                      className={`h-full ${
                        telemetry.fuelPct < 20 ? 'bg-red-500' : 'bg-emerald-500'
                      }`}
                      style={{ width: `${telemetry.fuelPct}%` }}
                    />
                  </div>
                </div>

                {/* Engine Temp */}
                <div>
                  <div className="flex justify-between leading-none">
                    <span className="text-slate-400">TMP</span>
                    <span
                      className={
                        telemetry.engineTempC > 99 ? 'text-red-400 font-bold' : 'text-amber-300'
                      }
                    >
                      {Math.round(telemetry.engineTempC)}°
                    </span>
                  </div>
                  <div className="h-1 bg-slate-800 rounded overflow-hidden mt-0.5">
                    <div
                      className={`h-full ${
                        telemetry.engineTempC > 99 ? 'bg-red-500' : 'bg-amber-400'
                      }`}
                      style={{
                        width: `${Math.min(100, Math.max(8, ((telemetry.engineTempC - 55) / 60) * 100))}%`,
                      }}
                    />
                  </div>
                </div>

                {/* Air Pressure */}
                <div>
                  <div className="flex justify-between leading-none">
                    <span className="text-slate-400">AIR</span>
                    <span className={telemetry.airPressureBar < 6 ? 'text-red-400' : 'text-sky-400'}>
                      {telemetry.airPressureBar.toFixed(1)}B
                    </span>
                  </div>
                  <div className="h-1 bg-slate-800 rounded overflow-hidden mt-0.5">
                    <div
                      className={`h-full ${
                        telemetry.airPressureBar < 6 ? 'bg-red-500' : 'bg-sky-400'
                      }`}
                      style={{ width: `${Math.min(100, (telemetry.airPressureBar / 10) * 100)}%` }}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 10-Speed Manual / I-Shift Auto Gearbox Pod */}
          <div className="col-span-5 bg-[#0b0f17]/92 border border-slate-700/90 rounded-xl p-1 shadow-xl flex flex-col justify-between gap-1">
            {/* Mode / Neutral / Reverse */}
            <div className="grid grid-cols-3 gap-1">
              <button
                onClick={onToggleTransmission}
                title="Switch 10-Speed Manual / Auto (G)"
                className={`touch-control h-6 px-1 rounded-md text-[8px] font-display font-bold tracking-wide transition-colors ${
                  isManual ? 'bg-amber-500 text-slate-950' : 'bg-sky-600 text-white'
                }`}
              >
                {isManual ? '10-SPD' : 'AUTO'}
              </button>

              <button
                onClick={() => onSetGear(0)}
                title="Neutral (N)"
                className={`touch-control h-6 px-1 rounded-md text-[10px] font-mono-num font-bold transition-colors ${
                  isNeutral
                    ? 'bg-slate-200 text-slate-950'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                N
              </button>

              <button
                onClick={() => engine?.toggleReverse()}
                aria-label="Toggle Reverse"
                title="Reverse (R)"
                className={`touch-control h-6 px-1 rounded-md text-[10px] font-mono-num font-bold transition-colors ${
                  isReverse
                    ? 'bg-red-600 text-white'
                    : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
              >
                {isReverse ? 'REV' : 'R'}
              </button>
            </div>

            {/* Shifter Row: (-) | Gear & Range | (+) */}
            {isManual ? (
              <div className="flex items-center gap-1">
                <button
                  onClick={onShiftDown}
                  aria-label="Shift Gear Down"
                  title="Downshift (Q)"
                  className={`touch-control w-7 h-7 sm:w-8 sm:h-8 rounded-lg border flex items-center justify-center active:scale-95 transition-transform shrink-0 ${
                    telemetry.shiftHint === 'down'
                      ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                      : 'bg-slate-800 border-slate-600 text-white hover:bg-slate-700'
                  }`}
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>

                <div className="flex-1 min-w-0 h-7 sm:h-8 rounded-lg bg-slate-950/90 border border-slate-700 flex flex-col items-center justify-center px-0.5">
                  <div className="flex items-center gap-0.5 leading-none">
                    <span
                      className={`font-mono-num text-sm font-bold ${
                        isReverse
                          ? 'text-red-400'
                          : isNeutral
                          ? 'text-slate-300'
                          : 'text-amber-400'
                      }`}
                    >
                      {telemetry.gearLabel}
                    </span>
                    {telemetry.shiftHint === 'up' && (
                      <span className="text-[9px] font-bold text-emerald-400">▲</span>
                    )}
                    {telemetry.shiftHint === 'down' && (
                      <span className="text-[9px] font-bold text-amber-300">▼</span>
                    )}
                  </div>
                  <span className="text-[7px] font-mono-num text-slate-400 leading-none mt-0.5">
                    {telemetry.engineBrakeActive
                      ? 'VEB+'
                      : isReverse
                      ? 'REV'
                      : isNeutral
                      ? 'NEUT'
                      : isHighRange
                      ? 'HI'
                      : 'LO'}
                  </span>
                </div>

                <button
                  onClick={onShiftUp}
                  aria-label="Shift Gear Up"
                  title="Upshift (E)"
                  className={`touch-control w-7 h-7 sm:w-8 sm:h-8 rounded-lg border flex items-center justify-center active:scale-95 transition-transform shrink-0 ${
                    telemetry.shiftHint === 'up'
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-300'
                      : 'bg-slate-800 border-slate-600 text-white hover:bg-slate-700'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="h-7 sm:h-8 rounded-lg bg-slate-950/90 border border-slate-700 px-2 flex items-center justify-between">
                <span className="text-[9px] font-medium text-slate-400">
                  {telemetry.engineBrakeActive ? 'VEB+' : 'I-SHIFT'}
                </span>
                <span
                  className={`font-mono-num text-sm font-bold ${
                    isReverse ? 'text-red-400' : 'text-amber-400'
                  }`}
                >
                  {telemetry.gearLabel}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* STEERING WHEEL (LEFT) + CLUTCH/BRAKE/GAS PEDALS (RIGHT) */}
        <div
          className={
            isLandscape
              ? 'contents'
              : 'flex items-end justify-between gap-2 w-full'
          }
        >
          {/* LEFT SIDE: Indicators/Horn + Volvo FH16 Steering Wheel */}
          <div className="pointer-events-auto order-1 flex flex-col items-start gap-1 shrink-0">
            <div className="flex items-center gap-1">
              <button
                onClick={() => engine?.toggleLeftIndicator()}
                title="Left Indicator (Z)"
                className={`touch-control w-7 h-7 rounded-lg flex items-center justify-center border ${
                  leftIndOn
                    ? 'bg-emerald-500 border-emerald-300 text-slate-950'
                    : telemetry.lights.leftIndicator
                    ? 'bg-emerald-950/90 border-emerald-500 text-emerald-300'
                    : 'bg-[#0b0f17]/88 border-slate-700 text-slate-300'
                }`}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <button
                onClick={() => engine?.toggleHazards()}
                title="Hazard Lights"
                className={`touch-control w-6 h-7 rounded-lg flex items-center justify-center border text-[10px] font-bold ${
                  telemetry.lights.hazards
                    ? 'bg-amber-500 border-amber-300 text-slate-950'
                    : 'bg-[#0b0f17]/88 border-slate-700 text-amber-400'
                }`}
              >
                ▲
              </button>

              <button
                onClick={() => engine?.toggleRightIndicator()}
                title="Right Indicator (X)"
                className={`touch-control w-7 h-7 rounded-lg flex items-center justify-center border ${
                  rightIndOn
                    ? 'bg-emerald-500 border-emerald-300 text-slate-950'
                    : telemetry.lights.rightIndicator
                    ? 'bg-emerald-950/90 border-emerald-500 text-emerald-300'
                    : 'bg-[#0b0f17]/88 border-slate-700 text-slate-300'
                }`}
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              <button
                {...makeHoldHandlers((p) => {
                  setHornHeld(p);
                  engine?.setControlInput({ horn: p });
                })}
                title="Air Horn (H)"
                className={`touch-control h-7 px-2 rounded-lg border font-display text-[10px] font-bold tracking-wide ${
                  hornHeld
                    ? 'bg-amber-500 border-amber-300 text-slate-950 scale-95'
                    : 'bg-[#0b0f17]/88 border-slate-700 text-slate-100'
                }`}
              >
                HORN
              </button>
            </div>

            <TouchSteeringWheel
              steerAngleNorm={telemetry.steerAngleNorm}
              onSteerAxis={(axis) => engine?.setControlInput({ steerAxis: axis })}
              orientation={orientationState.effective}
              cssRotated={orientationState.cssRotatedLandscape}
            />
          </div>

          {/* RIGHT SIDE: CLUTCH, BRAKE & ACCELERATOR TOUCH PEDALS */}
          <div className="pointer-events-auto order-3 flex items-end gap-1 sm:gap-1.5 shrink-0">
            {/* Clutch Pedal */}
            <button
              {...makeHoldHandlers((p) => {
                setClutchHeld(p);
                engine?.setControlInput({ clutch: p ? 1 : 0 });
              })}
              aria-label="Clutch Pedal"
              title="Clutch Pedal (C)"
              className={`touch-control ${
                isLandscape
                  ? 'w-[clamp(42px,6.5vw,60px)] h-[clamp(66px,20dvh,96px)]'
                  : 'w-[clamp(42px,12.5vw,66px)] h-[clamp(74px,12dvh,104px)]'
              } rounded-xl border-2 flex flex-col items-center justify-between py-1.5 transition-transform shadow-xl ${
                clutchHeld || telemetry.clutch > 0.2
                  ? 'bg-sky-600 border-sky-300 text-white scale-95 translate-y-0.5'
                  : 'bg-[#0b0f17]/90 border-sky-900/80 text-sky-200'
              }`}
            >
              <span className="text-[8px] font-display font-bold tracking-wider">CLUTCH</span>
              <div className="w-6 space-y-1">
                <div className="h-1 bg-current opacity-45 rounded" />
                <div className="h-1 bg-current opacity-45 rounded" />
                <div className="h-1 bg-current opacity-45 rounded" />
              </div>
              <span className="text-[8px] font-mono-num opacity-75">C</span>
            </button>

            {/* Brake Pedal */}
            <button
              {...makeHoldHandlers((p) => {
                setBrakeHeld(p);
                engine?.setControlInput({ brake: p ? 1 : 0 });
              })}
              aria-label="Brake Pedal"
              className={`touch-control ${
                isLandscape
                  ? 'w-[clamp(48px,7.5vw,68px)] h-[clamp(74px,23dvh,110px)]'
                  : 'w-[clamp(48px,14.5vw,74px)] h-[clamp(84px,13.5dvh,116px)]'
              } rounded-xl border-2 flex flex-col items-center justify-between py-2 transition-transform shadow-xl ${
                brakeHeld
                  ? 'bg-red-600 border-red-300 text-white scale-95 translate-y-0.5'
                  : 'bg-[#0b0f17]/90 border-red-900/80 text-red-200'
              }`}
            >
              <span className="text-[9px] font-display font-bold tracking-wider">BRAKE</span>
              <div className="w-7 space-y-1">
                <div className="h-1.5 bg-current opacity-45 rounded" />
                <div className="h-1.5 bg-current opacity-45 rounded" />
                <div className="h-1.5 bg-current opacity-45 rounded" />
              </div>
              <span className="text-[8px] font-mono-num opacity-75">S / ↓</span>
            </button>

            {/* Accelerator Pedal */}
            <button
              {...makeHoldHandlers((p) => {
                setGasHeld(p);
                engine?.setControlInput({ throttle: p ? 1 : 0 });
              })}
              aria-label="Accelerator Pedal"
              className={`touch-control ${
                isLandscape
                  ? 'w-[clamp(52px,8.2vw,76px)] h-[clamp(84px,26dvh,124px)]'
                  : 'w-[clamp(52px,15.5vw,80px)] h-[clamp(94px,15.5dvh,130px)]'
              } rounded-xl border-2 flex flex-col items-center justify-between py-2 transition-transform shadow-xl ${
                gasHeld
                  ? 'bg-emerald-600 border-emerald-300 text-white scale-95 translate-y-0.5'
                  : 'bg-[#0b0f17]/90 border-emerald-900/80 text-emerald-200'
              }`}
            >
              <span className="text-[10px] font-display font-bold tracking-wider">GAS</span>
              <div className="w-8 space-y-1">
                <div className="h-1.5 bg-current opacity-45 rounded" />
                <div className="h-1.5 bg-current opacity-45 rounded" />
                <div className="h-1.5 bg-current opacity-45 rounded" />
                <div className="h-1.5 bg-current opacity-45 rounded" />
              </div>
              <span className="text-[8px] font-mono-num opacity-75">W / ↑</span>
            </button>
          </div>
        </div>
      </div>

      {/* ================================================= */}
      {/* SCREEN ROTATION SELECTION PANEL                   */}
      {/* ================================================= */}
      {showRotatePanel && (
        <ScreenRotationModal
          orientationState={orientationState}
          onSelectMode={onSelectOrientation}
          onClose={() => setShowRotatePanel(false)}
        />
      )}

      {/* ================================================= */}
      {/* PAUSE MODAL (CONTAINED IN 9:16 STAGE)             */}
      {/* ================================================= */}
      {paused && (
        <div className="pointer-events-auto absolute inset-0 z-30 bg-[#0b0f17]/88 flex items-center justify-center p-3">
          <div className="w-full max-h-[90%] overflow-y-auto bg-[#111827] border border-slate-700 rounded-2xl p-4 shadow-2xl">
            <h2 className="font-display text-xl font-bold text-white">Simulation Paused</h2>
            <p className="text-xs text-slate-400 mt-1">
              Volvo FH16 500 ({isManual ? '10-Speed Manual' : 'I-Shift Auto'}) · {telemetry.zoneName}
            </p>
            <p className="text-xs text-emerald-400 mt-1">Progress auto-saved to this device</p>

            <div className="mt-3 p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 text-[11px] text-slate-300 space-y-1">
              <div className="font-semibold text-white mb-1">Controls</div>
              <div>Left Steering Wheel — Drag left/right (A/D, ←/→)</div>
              <div>Right Pedals — Clutch (C), Brake (S), Gas (W)</div>
              <div>10-Speed Gearbox — + / − Shift (E / Q), N, R, Manual/Auto (G)</div>
              <div>Swipe center screen for 360° camera · Pinch to zoom</div>
            </div>

            <div className="mt-4 flex flex-col gap-2">
              <button
                onClick={onTogglePause}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm"
              >
                Resume Driving
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => onOpenShowroom('volvoFH16')}
                  className="py-2.5 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-medium text-xs"
                >
                  360° Showroom
                </button>
                <button
                  onClick={() => {
                    onRestartMission();
                    onTogglePause();
                  }}
                  className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-xs"
                >
                  Restart
                </button>
              </div>
              <button
                onClick={onReturnToMenu}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-sm"
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================= */}
      {/* MISSION COMPLETE / FAILED OVERLAY                 */}
      {/* ================================================= */}
      {(telemetry.mission.completed || telemetry.mission.failed) && (
        <div className="pointer-events-auto absolute inset-0 z-30 bg-[#0b0f17]/88 flex items-center justify-center p-3">
          <div className="w-full max-h-[90%] overflow-y-auto bg-[#111827] border border-slate-700 rounded-2xl p-4 shadow-2xl text-center">
            <h2
              className={`font-display text-xl font-bold ${
                telemetry.mission.completed ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {telemetry.mission.completed ? 'Job Completed' : 'Job Failed'}
            </h2>
            <p className="text-xs text-slate-300 mt-1">{telemetry.mission.title}</p>

            {telemetry.mission.completed ? (
              <div className="mt-3 space-y-1.5 text-left bg-slate-900 rounded-xl p-3 border border-slate-800 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Delivery Payout</span>
                  <span className="font-mono-num font-bold text-amber-400">
                    ₹
                    {(telemetry.mission.deliveryEarned || telemetry.mission.rewardEarned).toLocaleString(
                      'en-IN'
                    )}
                  </span>
                </div>
                {telemetry.mission.returnBonusEarned > 0 && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Return-to-Base Bonus</span>
                    <span className="font-mono-num font-bold text-emerald-400">
                      +₹{telemetry.mission.returnBonusEarned.toLocaleString('en-IN')}
                    </span>
                  </div>
                )}
                {telemetry.mission.fuelExpenseInSession > 0 && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">IndianOil Fuel Expenses</span>
                    <span className="font-mono-num font-bold text-orange-400">
                      -₹{Math.round(telemetry.mission.fuelExpenseInSession).toLocaleString('en-IN')}
                    </span>
                  </div>
                )}
                <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-sm">
                  <span className="text-white font-semibold">Net Earnings</span>
                  <span className="font-mono-num font-bold text-emerald-400">
                    ₹
                    {(
                      telemetry.mission.rewardEarned -
                      Math.round(telemetry.mission.fuelExpenseInSession)
                    ).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                  <span>Cargo Integrity: {Math.round(telemetry.mission.cargoIntegrity)}%</span>
                  <span className="font-mono-num text-sky-400">+{telemetry.mission.xpEarned} XP</span>
                </div>
              </div>
            ) : (
              <div className="mt-3 p-3 rounded-xl bg-red-950/60 border border-red-800 text-xs text-red-200">
                {telemetry.mission.failReason}
              </div>
            )}

            <div className="mt-4 flex flex-col gap-2">
              {telemetry.mission.completed && hasNextCareerMission && onNextCareerMission && (
                <button
                  onClick={onNextCareerMission}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-sm"
                >
                  Start Next Unlocked Mission
                </button>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={onRestartMission}
                  className="py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm"
                >
                  Drive Again
                </button>
                <button
                  onClick={onReturnToMenu}
                  className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-sm"
                >
                  Main Menu
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

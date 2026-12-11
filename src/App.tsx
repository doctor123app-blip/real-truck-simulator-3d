import { useCallback, useEffect, useRef, useState } from 'react';
import { DrivingHUD } from './components/DrivingHUD';
import { MainMenu } from './components/MainMenu';
import { VehicleShowroom360 } from './components/VehicleShowroom360';
import {
  CARGO_SPECS,
  computeDriverRank,
  DELIVERY_CONTRACTS,
  DIESEL_PRICE_INR,
  loadCareerProgress,
  loadSavedDriveSession,
  saveCareerProgress,
  saveDriveSession,
} from './game/modes';
import {
  applyHardwareOrientation,
  computeOrientationState,
  loadSavedOrientationMode,
  OrientationStateSnapshot,
  saveOrientationMode,
  subscribeOrientationChanges,
} from './game/screenOrientation';
import { TruckSimEngine } from './game/TruckSimEngine';
import {
  CareerProgress,
  CargoType,
  GameMode,
  GraphicsQuality,
  SavedDriveSession,
  ScreenOrientationMode,
  TransmissionMode,
  TruckColorId,
  TruckTelemetry,
  WeatherType,
} from './game/types';
import { ShowroomStateSnapshot, ShowroomVehicleId } from './game/vehicleShowroom';

const GRAPHICS_STORAGE_KEY = 'rts3d_graphics_quality';
const TRANSMISSION_STORAGE_KEY = 'rts3d_transmission_mode';

function loadGraphicsQuality(): GraphicsQuality {
  try {
    const raw = window.localStorage.getItem(GRAPHICS_STORAGE_KEY);
    if (raw === 'low' || raw === 'medium' || raw === 'high' || raw === 'ultra') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'high';
}

function loadTransmissionMode(): TransmissionMode {
  try {
    const raw = window.localStorage.getItem(TRANSMISSION_STORAGE_KEY);
    if (raw === 'manual' || raw === 'auto') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'manual';
}

const INITIAL_TELEMETRY: TruckTelemetry = {
  speedKmh: 0,
  rpm: 650,
  driveMode: 'D',
  transmissionMode: 'manual',
  gear: 1,
  gearLabel: '1',
  shiftHint: null,
  engineBrakeActive: false,
  clutch: 0,
  fuelPct: 76,
  fuelLitersRemaining: 456,
  fuelConsumptionLph: 4.5,
  fuelPricePerLiter: DIESEL_PRICE_INR,
  airPressureBar: 9.2,
  engineTempC: 85,
  truckDamagePct: 0,
  engineOn: true,
  steerAngleNorm: 0,
  trailerAngleDeg: 0,
  trailerAttached: true,
  odometerKm: 0,
  zoneName: 'Himalayan Freight Yard',
  slopePct: 0,
  lights: {
    headlights: 0,
    leftIndicator: false,
    rightIndicator: false,
    hazards: false,
    wipers: false,
  },
  brakeLightsOn: false,
  reverseLightsOn: false,
  indicatorBlinkOn: false,
  collisionFlash: 0,
  timeOfDay: 10.2,
  weather: 'clear',
  cameraMode: 'cockpit',
  cameraOrbitPreset: 'rear',
  cameraZoomPct: 100,
  graphicsQuality: 'high',
  mission: {
    active: false,
    completed: false,
    failed: false,
    title: '',
    subtitle: '',
    distanceRemainingM: 0,
    cargoIntegrity: 100,
    timeRemainingSec: 0,
    rewardEarned: 0,
    parkingAlignment: 0,
    parkingHoldProgress: 0,
    checkpointHint: '',
    stage: 'idle',
    contractId: null,
    cargoType: 'cement',
    cargoLabel: CARGO_SPECS.cement.name,
    cargoWeightTons: CARGO_SPECS.cement.weightTons,
    loadProgress: 0,
    unloadProgress: 0,
    canUnload: false,
    deliveryEarned: 0,
    returnBonusEarned: 0,
    fuelExpenseInSession: 0,
    xpEarned: 0,
    destinationName: 'Himalayan Freight Yard',
  },
  nearRefuel: false,
  isRefueling: false,
  refuelLiters: 0,
  refuelCostRupees: 0,
  playerCash: 35000,
  playerX: -3.2,
  playerZ: -6,
  playerHeading: 0,
  distanceToPumpM: 74,
  beaconX: null,
  beaconZ: null,
  sharpTurnWarning: null,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<TruckSimEngine | null>(null);

  const [inGame, setInGame] = useState(false);
  const [showroomOpen, setShowroomOpen] = useState(false);
  const [showroomState, setShowroomState] = useState<ShowroomStateSnapshot>({
    vehicleId: 'volvoFH16',
    cameraView: 'front',
    autoRotate: false,
    zoomPct: 100,
    modelSource: 'fallback',
  });
  const [gameMode, setGameMode] = useState<GameMode>('career');
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [showMirrors, setShowMirrors] = useState(true);
  const [showRearCam, setShowRearCam] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [telemetry, setTelemetry] = useState<TruckTelemetry>(INITIAL_TELEMETRY);
  const [career, setCareer] = useState<CareerProgress>(() => loadCareerProgress());
  const [savedSession, setSavedSession] = useState<SavedDriveSession | null>(() =>
    loadSavedDriveSession()
  );
  const [preferredTransmission, setPreferredTransmission] = useState<TransmissionMode>(() =>
    loadTransmissionMode()
  );
  const [graphicsQuality, setGraphicsQuality] = useState<GraphicsQuality>(() =>
    loadGraphicsQuality()
  );
  const [orientationMode, setOrientationMode] = useState<ScreenOrientationMode>(() =>
    loadSavedOrientationMode()
  );
  const [hardwareOrientationLocked, setHardwareOrientationLocked] = useState<boolean>(false);
  const [orientationState, setOrientationState] = useState<OrientationStateSnapshot>(() =>
    computeOrientationState(loadSavedOrientationMode(), false)
  );

  const inGameRef = useRef(false);
  const pausedRef = useRef(false);
  const orientationModeRef = useRef<ScreenOrientationMode>(orientationMode);
  const hardwareLockedRef = useRef<boolean>(hardwareOrientationLocked);
  useEffect(() => {
    inGameRef.current = inGame;
  }, [inGame]);
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);
  useEffect(() => {
    orientationModeRef.current = orientationMode;
  }, [orientationMode]);
  useEffect(() => {
    hardwareLockedRef.current = hardwareOrientationLocked;
  }, [hardwareOrientationLocked]);

  // Real Screen Rotation System: applies Capacitor ScreenOrientation / Web Orientation API + live device change listener
  useEffect(() => {
    let active = true;

    const syncOrientation = (mode: ScreenOrientationMode, locked: boolean) => {
      if (!active) return;
      setOrientationState(computeOrientationState(mode, locked));
      requestAnimationFrame(() => engineRef.current?.forceResize());
      window.setTimeout(() => engineRef.current?.forceResize(), 140);
    };

    void applyHardwareOrientation(orientationMode).then((locked) => {
      if (!active) return;
      hardwareLockedRef.current = locked;
      setHardwareOrientationLocked(locked);
      syncOrientation(orientationMode, locked);
    });

    const unsubscribe = subscribeOrientationChanges(() => {
      syncOrientation(orientationModeRef.current, hardwareLockedRef.current);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [orientationMode]);

  const handleSelectOrientation = useCallback((mode: ScreenOrientationMode) => {
    saveOrientationMode(mode);
    setOrientationMode(mode);
  }, []);

  // Keep engine wallet cash synced with React CareerProgress for real-money IndianOil refueling
  useEffect(() => {
    engineRef.current?.setPlayerCash(career.cash);
  }, [career.cash]);

  const lastSessionRef = useRef<{
    mode: GameMode;
    contractId?: string;
    parkingId?: string;
    cargoType?: CargoType;
    weather: WeatherType;
    timeOfDay: number;
  }>({
    mode: 'career',
    contractId: DELIVERY_CONTRACTS[0].id,
    cargoType: DELIVERY_CONTRACTS[0].defaultCargo,
    weather: 'clear',
    timeOfDay: 10.2,
  });

  // Automatically save both Career odometer progress and full Live Drive Snapshot
  const persistLiveProgress = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;

    const deltaKm = engine.getAndClearDeltaKm();
    if (deltaKm > 0.01) {
      setCareer((prev) => {
        const updated = { ...prev, totalKm: prev.totalKm + deltaKm };
        saveCareerProgress(updated);
        return updated;
      });
    }

    if (inGameRef.current) {
      const snap = engine.getSavedDriveSnapshot();
      saveDriveSession(snap);
      setSavedSession(snap);
    }
  }, []);


  // Mount Three.js WebGL engine once inside isolated container ref
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const initialCareer = loadCareerProgress();
    const engine = new TruckSimEngine(
      mount,
      {
        onTelemetry: (t) => {
          setTelemetry(t);
        },
        onFuelExpense: (amountRupees) => {
          if (amountRupees <= 0) return;
          setCareer((prev) => {
            const nextCash = Math.max(0, prev.cash - amountRupees);
            const updated: CareerProgress = {
              ...prev,
              cash: nextCash,
              totalFuelSpent: prev.totalFuelSpent + amountRupees,
            };
            saveCareerProgress(updated);
            return updated;
          });
        },
        onMissionComplete: (info) => {
          setCareer((prev) => {
            const deltaKm = engine.getAndClearDeltaKm();
            const nextXp = prev.xp + info.xp;
            const nextCompleted =
              info.contractId && !prev.completedMissionIds.includes(info.contractId)
                ? [...prev.completedMissionIds, info.contractId]
                : prev.completedMissionIds;

            const nextUnlocked = [...prev.unlockedMissionIds];
            if (info.contractId) {
              const nextJob = DELIVERY_CONTRACTS.find(
                (c) => c.requiredPreviousId === info.contractId
              );
              if (nextJob && !nextUnlocked.includes(nextJob.id)) {
                nextUnlocked.push(nextJob.id);
              }
            }

            const updated: CareerProgress = {
              ...prev,
              cash: prev.cash + info.reward,
              totalEarned: prev.totalEarned + info.reward,
              totalKm: prev.totalKm + deltaKm,
              deliveriesCompleted:
                prev.deliveriesCompleted +
                (info.mode === 'delivery' || info.mode === 'career' ? 1 : 0),
              parkingsCompleted: prev.parkingsCompleted + (info.mode === 'parking' ? 1 : 0),
              xp: nextXp,
              rank: computeDriverRank(nextXp),
              completedMissionIds: nextCompleted,
              unlockedMissionIds: nextUnlocked,
            };
            saveCareerProgress(updated);
            return updated;
          });
          if (inGameRef.current) {
            const snap = engine.getSavedDriveSnapshot();
            saveDriveSession(snap);
            setSavedSession(snap);
          }
        },
        onRefuelComplete: () => {
          if (inGameRef.current) {
            const snap = engine.getSavedDriveSnapshot();
            saveDriveSession(snap);
            setSavedSession(snap);
          }
        },
        onShowroomState: (snap) => setShowroomState(snap),
        onContextLost: (lost) => setContextLost(lost),
      },
      initialCareer.selectedPaint,
      loadGraphicsQuality()
    );
    engine.setPlayerCash(initialCareer.cash);
    engineRef.current = engine;

    // Auto-save live drive progress & career odometer every 4 seconds while driving
    const autoSaveInterval = window.setInterval(() => {
      if (!inGameRef.current || pausedRef.current) return;
      persistLiveProgress();
    }, 4000);

    // Auto-save immediately if player switches apps, locks phone, or closes tab
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        persistLiveProgress();
      }
    };
    const onPageHide = () => {
      persistLiveProgress();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);

    return () => {
      window.clearInterval(autoSaveInterval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
      persistLiveProgress();
      engine.dispose();
      engineRef.current = null;
    };
  }, [persistLiveProgress]);

  const handleChangeTransmission = useCallback((mode: TransmissionMode) => {
    setPreferredTransmission(mode);
    engineRef.current?.setTransmissionMode(mode);
    try {
      window.localStorage.setItem(TRANSMISSION_STORAGE_KEY, mode);
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleToggleTransmission = useCallback(() => {
    const next =
      engineRef.current?.toggleTransmissionMode() ??
      (preferredTransmission === 'manual' ? 'auto' : 'manual');
    setPreferredTransmission(next);
    try {
      window.localStorage.setItem(TRANSMISSION_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, [preferredTransmission]);

  const handleLaunch = useCallback(
    (params: {
      mode: GameMode;
      contractId?: string;
      parkingId?: string;
      cargoType?: CargoType;
      weather: WeatherType;
      timeOfDay: number;
    }) => {
      lastSessionRef.current = params;
      setGameMode(params.mode);
      setPaused(false);
      setInGame(true);
      inGameRef.current = true;
      setShowMirrors(true);
      setShowRearCam(false);
      engineRef.current?.setPlayerCash(career.cash);
      engineRef.current?.startSession(params.mode, {
        contractId: params.contractId,
        parkingId: params.parkingId,
        cargoType: params.cargoType,
        weather: params.weather,
        timeOfDay: params.timeOfDay,
        paint: career.selectedPaint,
        transmissionMode: preferredTransmission,
      });
      if (engineRef.current) {
        const snap = engineRef.current.getSavedDriveSnapshot();
        saveDriveSession(snap);
        setSavedSession(snap);
      }
    },
    [career.cash, career.selectedPaint, preferredTransmission]
  );

  const handleContinueSavedSession = useCallback(() => {
    if (!savedSession || !engineRef.current) return;
    lastSessionRef.current = {
      mode: savedSession.mode,
      contractId: savedSession.contractId ?? undefined,
      parkingId: savedSession.parkingId ?? undefined,
      cargoType: savedSession.cargoType,
      weather: savedSession.weather,
      timeOfDay: savedSession.timeOfDay,
    };
    setPreferredTransmission(savedSession.transmissionMode);
    setGameMode(savedSession.mode);
    setPaused(false);
    setInGame(true);
    inGameRef.current = true;
    setShowMirrors(true);
    setShowRearCam(false);
    engineRef.current.setPlayerCash(career.cash);
    engineRef.current.resumeSavedSession(savedSession, career.selectedPaint);
  }, [savedSession, career.cash, career.selectedPaint]);

  const handleRestartMission = useCallback(() => {
    const p = lastSessionRef.current;
    engineRef.current?.setPlayerCash(career.cash);
    engineRef.current?.startSession(p.mode, {
      contractId: p.contractId,
      parkingId: p.parkingId,
      cargoType: p.cargoType,
      weather: p.weather,
      timeOfDay: p.timeOfDay,
      paint: career.selectedPaint,
      transmissionMode: preferredTransmission,
    });
    if (engineRef.current) {
      const snap = engineRef.current.getSavedDriveSnapshot();
      saveDriveSession(snap);
      setSavedSession(snap);
    }
  }, [career.cash, career.selectedPaint, preferredTransmission]);

  const handleNextCareerMission = useCallback(() => {
    const currId = telemetry.mission.contractId ?? lastSessionRef.current.contractId;
    const nextJob = DELIVERY_CONTRACTS.find((c) => c.requiredPreviousId === currId);
    if (!nextJob) {
      handleRestartMission();
      return;
    }
    handleLaunch({
      mode: 'career',
      contractId: nextJob.id,
      cargoType: nextJob.defaultCargo,
      weather: lastSessionRef.current.weather,
      timeOfDay: lastSessionRef.current.timeOfDay,
    });
  }, [telemetry.mission.contractId, handleLaunch, handleRestartMission]);

  const handleReturnToMenu = useCallback(() => {
    persistLiveProgress();
    setShowroomOpen(false);
    engineRef.current?.closeShowroom();
    setPaused(false);
    setInGame(false);
    inGameRef.current = false;
    setShowRearCam(false);
    engineRef.current?.returnToMenu();
  }, [persistLiveProgress]);

  const handleOpenShowroom = useCallback((vehicleId: ShowroomVehicleId = 'volvoFH16') => {
    const snap = engineRef.current?.openShowroom(vehicleId);
    if (snap) setShowroomState(snap);
    setShowroomOpen(true);
  }, []);

  const handleCloseShowroom = useCallback(() => {
    engineRef.current?.closeShowroom();
    setShowroomOpen(false);
  }, []);

  const handleTogglePause = useCallback(() => {
    setPaused((prev) => {
      const next = !prev;
      if (next) persistLiveProgress();
      engineRef.current?.setPaused(next);
      return next;
    });
  }, [persistLiveProgress]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      engineRef.current?.setMuted(next);
      return next;
    });
  }, []);

  const handleToggleMirrors = useCallback(() => {
    const next = engineRef.current?.toggleHudMirrors() ?? !showMirrors;
    setShowMirrors(next);
  }, [showMirrors]);

  const handleToggleRearCam = useCallback(() => {
    const next = engineRef.current?.toggleRearCamera() ?? !showRearCam;
    setShowRearCam(next);
  }, [showRearCam]);

  const handleShiftUp = useCallback(() => {
    engineRef.current?.shiftUp();
  }, []);

  const handleShiftDown = useCallback(() => {
    engineRef.current?.shiftDown();
  }, []);

  const handleSetGear = useCallback((gear: number) => {
    engineRef.current?.setGear(gear);
  }, []);

  const handleEmergencyRefuel = useCallback(() => {
    engineRef.current?.emergencyRefuel();
    persistLiveProgress();
  }, [persistLiveProgress]);

  const handleSelectPaint = useCallback((paint: TruckColorId) => {
    engineRef.current?.setTruckPaint(paint);
    setCareer((prev) => {
      const updated = { ...prev, selectedPaint: paint };
      saveCareerProgress(updated);
      return updated;
    });
  }, []);

  const handleChangeGraphicsQuality = useCallback((q: GraphicsQuality) => {
    setGraphicsQuality(q);
    engineRef.current?.setGraphicsQuality(q);
    try {
      window.localStorage.setItem(GRAPHICS_STORAGE_KEY, q);
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleBuyPaint = useCallback((paint: TruckColorId, price: number) => {
    engineRef.current?.setTruckPaint(paint);
    setCareer((prev) => {
      if (prev.cash < price || prev.unlockedPaints.includes(paint)) return prev;
      const updated: CareerProgress = {
        ...prev,
        cash: prev.cash - price,
        unlockedPaints: [...prev.unlockedPaints, paint],
        selectedPaint: paint,
      };
      saveCareerProgress(updated);
      return updated;
    });
  }, []);

  const hasNextCareerMission = Boolean(
    telemetry.mission.contractId &&
      DELIVERY_CONTRACTS.some((c) => c.requiredPreviousId === telemetry.mission.contractId)
  );

  const stageClass = orientationState.cssRotatedLandscape
    ? 'stage-landscape-rotated'
    : orientationState.cssPortraitFallback
    ? 'stage-portrait-fallback ring-1 ring-slate-800/80'
    : 'stage-fullscreen';

  return (
    <div className="fixed inset-0 w-[100vw] h-[100dvh] max-w-[100vw] max-h-[100dvh] overflow-hidden bg-[#05080f] flex items-center justify-center">
      {/* Adaptive Orientation Stage: Native Full-Screen Portrait / Landscape / Auto Rotate + Seamless Fallbacks */}
      <div className={stageClass}>
        {/* Dedicated Isolated Full-Screen WebGL Canvas Container */}
        <div
          ref={canvasMountRef}
          className="absolute inset-0 w-full h-full max-w-full max-h-full overflow-hidden z-0"
        />

        {/* Graceful WebGL Context Loss Fallback */}
        {contextLost && (
          <div className="absolute inset-0 z-50 bg-[#0b0f17] flex items-center justify-center p-6 text-center">
            <div className="max-w-sm bg-slate-900 border border-slate-700 rounded-2xl p-6">
              <h2 className="font-display text-xl font-bold text-white">Graphics Context Paused</h2>
              <p className="text-sm text-slate-400 mt-2">
                The WebGL graphics context was interrupted. Tap reload to restore the 3D engine.
              </p>
              <button
                onClick={() => window.location.reload()}
                className="mt-4 px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm"
              >
                Restore Simulator
              </button>
            </div>
          </div>
        )}

      {/* Title / Mode Selection Overlay, 360° Vehicle Showroom, OR Active Driving HUD */}
      {showroomOpen ? (
        <VehicleShowroom360
          engine={engineRef.current}
          state={showroomState}
          returnLabel={inGame ? 'Back to Game' : 'Main Menu'}
          cssRotatedLandscape={orientationState.cssRotatedLandscape}
          onClose={handleCloseShowroom}
        />
      ) : !inGame ? (
        <MainMenu
          career={career}
          savedSession={savedSession}
          preferredTransmission={preferredTransmission}
          onChangeTransmission={handleChangeTransmission}
          graphicsQuality={graphicsQuality}
          onChangeGraphicsQuality={handleChangeGraphicsQuality}
          orientationState={orientationState}
          onSelectOrientation={handleSelectOrientation}
          onSelectPaint={handleSelectPaint}
          onBuyPaint={handleBuyPaint}
          onOpenShowroom={handleOpenShowroom}
          onContinueSaved={handleContinueSavedSession}
          onLaunch={handleLaunch}
        />
      ) : (
        <DrivingHUD
          engine={engineRef.current}
          telemetry={telemetry}
          gameMode={gameMode}
          graphicsQuality={graphicsQuality}
          onChangeGraphicsQuality={handleChangeGraphicsQuality}
          orientationState={orientationState}
          onSelectOrientation={handleSelectOrientation}
          showMirrors={showMirrors}
          onToggleMirrors={handleToggleMirrors}
          showRearCam={showRearCam}
          onToggleRearCam={handleToggleRearCam}
          onShiftUp={handleShiftUp}
          onShiftDown={handleShiftDown}
          onSetGear={handleSetGear}
          onToggleTransmission={handleToggleTransmission}
          onEmergencyRefuel={handleEmergencyRefuel}
          muted={muted}
          onToggleMute={handleToggleMute}
          paused={paused}
          onTogglePause={handleTogglePause}
          onReturnToMenu={handleReturnToMenu}
          onRestartMission={handleRestartMission}
          hasNextCareerMission={hasNextCareerMission}
          onNextCareerMission={handleNextCareerMission}
          onOpenShowroom={handleOpenShowroom}
        />
      )}
      </div>
    </div>
  );
}

import React, { useState } from 'react';
import {
  Award,
  Briefcase,
  CheckCircle2,
  CloudFog,
  CloudLightning,
  CloudRain,
  Compass,
  History,
  Lock,
  PackageCheck,
  ParkingSquare,
  Play,
  RefreshCw,
  Rotate3d,
  Sun,
} from 'lucide-react';
import { CARGO_LIST, CARGO_SPECS, DELIVERY_CONTRACTS, PARKING_CHALLENGES } from '../game/modes';
import { OrientationStateSnapshot } from '../game/screenOrientation';
import {
  CareerProgress,
  CargoType,
  GameMode,
  GraphicsQuality,
  SavedDriveSession,
  ScreenOrientationMode,
  TransmissionMode,
  TRUCK_PAINTS,
  TruckColorId,
  WeatherType,
} from '../game/types';
import { ShowroomVehicleId } from '../game/vehicleShowroom';
import { ScreenRotationModal } from './ScreenRotationModal';

interface MainMenuProps {
  career: CareerProgress;
  savedSession: SavedDriveSession | null;
  preferredTransmission: TransmissionMode;
  onChangeTransmission: (mode: TransmissionMode) => void;
  graphicsQuality: GraphicsQuality;
  onChangeGraphicsQuality: (q: GraphicsQuality) => void;
  orientationState: OrientationStateSnapshot;
  onSelectOrientation: (mode: ScreenOrientationMode) => void;
  onSelectPaint: (paint: TruckColorId) => void;
  onBuyPaint: (paint: TruckColorId, price: number) => void;
  onOpenShowroom: (vehicleId?: ShowroomVehicleId) => void;
  onContinueSaved: () => void;
  onLaunch: (params: {
    mode: GameMode;
    contractId?: string;
    parkingId?: string;
    cargoType?: CargoType;
    weather: WeatherType;
    timeOfDay: number;
  }) => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  career,
  savedSession,
  preferredTransmission,
  onChangeTransmission,
  graphicsQuality,
  onChangeGraphicsQuality,
  orientationState,
  onSelectOrientation,
  onSelectPaint,
  onBuyPaint,
  onOpenShowroom,
  onContinueSaved,
  onLaunch,
}) => {
  const [selectedTab, setSelectedTab] = useState<GameMode>('career');
  const [showRotatePanel, setShowRotatePanel] = useState(false);
  const isLandscape = orientationState.effective === 'landscape';
  const [selectedContractId, setSelectedContractId] = useState(() => {
    const firstOpen =
      DELIVERY_CONTRACTS.find(
        (c) =>
          career.unlockedMissionIds.includes(c.id) && !career.completedMissionIds.includes(c.id)
      ) ?? DELIVERY_CONTRACTS[0];
    return firstOpen.id;
  });
  const [selectedCargo, setSelectedCargo] = useState<CargoType>(
    () =>
      (DELIVERY_CONTRACTS.find((c) => c.id === selectedContractId) ?? DELIVERY_CONTRACTS[0])
        .defaultCargo
  );
  const [selectedParkingId, setSelectedParkingId] = useState(PARKING_CHALLENGES[0].id);
  const [weather, setWeather] = useState<WeatherType>('clear');
  const [timePreset, setTimePreset] = useState<'morning' | 'sunset' | 'night'>('morning');

  const timeHour = timePreset === 'morning' ? 10.2 : timePreset === 'sunset' ? 17.8 : 22.4;

  const activeContract =
    DELIVERY_CONTRACTS.find((c) => c.id === selectedContractId) ?? DELIVERY_CONTRACTS[0];
  const activeCargoSpec = CARGO_SPECS[selectedCargo];

  const handleSelectContract = (contractId: string, defaultCargo: CargoType) => {
    setSelectedContractId(contractId);
    setSelectedCargo(defaultCargo);
  };

  const handleStart = () => {
    onLaunch({
      mode: selectedTab,
      contractId: selectedContractId,
      parkingId: selectedParkingId,
      cargoType: selectedCargo,
      weather,
      timeOfDay: timeHour,
    });
  };

  return (
    <div
      className={`absolute inset-0 w-full h-full max-w-full max-h-full overflow-hidden z-20 flex flex-col justify-between gap-2 p-2.5 sm:p-4 pl-[max(0.625rem,env(safe-area-inset-left))] pr-[max(0.625rem,env(safe-area-inset-right))] pt-[max(0.625rem,env(safe-area-inset-top))] pb-[max(0.625rem,env(safe-area-inset-bottom))] ${
        isLandscape
          ? 'bg-gradient-to-r from-[#080c14]/92 via-[#080c14]/55 to-transparent'
          : 'bg-gradient-to-b from-[#080c14]/90 via-transparent via-40% to-[#080c14]/96'
      }`}
    >
      {/* Top Bar */}
      <div
        className={`flex items-center justify-between gap-2 shrink-0 min-w-0 w-full ${
          isLandscape ? '' : 'max-w-2xl mx-auto'
        }`}
      >
        <div className="min-w-0">
          <h1 className="font-display text-base sm:text-2xl font-bold tracking-tight text-white truncate">
            REAL TRUCK SIMULATOR 3D
          </h1>
          <div className="flex items-center gap-1.5 text-[10px] sm:text-xs text-slate-300 truncate">
            <span>Volvo FH16 500</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">NH-3 Himalayan Career</span>
          </div>
        </div>

        {/* Career Summary + Screen Rotation Button */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowRotatePanel(true)}
            title="Screen Rotation (Portrait / Landscape / Auto)"
            className="touch-control h-9 px-2.5 rounded-xl bg-[#0b0f17]/90 hover:bg-slate-800 border border-amber-500/45 text-amber-300 flex items-center gap-1.5 text-[11px] font-display font-bold shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Rotate</span>
          </button>

          <div className="flex items-center gap-2 sm:gap-3 text-[10px] sm:text-xs bg-[#0b0f17]/90 border border-slate-700/80 rounded-xl px-2.5 py-1.5 shrink-0">
            <div>
              <div className="text-[9px] text-slate-400">Rank</div>
              <div className="font-display font-semibold text-white">{career.rank}</div>
            </div>
            <div className="h-5 w-px bg-slate-700" />
            <div>
              <div className="text-[9px] text-slate-400">Balance</div>
              <div className="font-mono-num font-bold text-amber-400">
                ₹{career.cash.toLocaleString('en-IN')}
              </div>
            </div>
            <div className="h-5 w-px bg-slate-700 hidden sm:block" />
            <div className="hidden sm:block">
              <div className="text-[9px] text-slate-400">Distance</div>
              <div className="font-mono-num font-semibold text-slate-100">
                {career.totalKm.toFixed(1)} km
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Portrait Open Upper-Middle Showcase Window (Landscape leaves the right half open!) */}
      {!isLandscape && <div className="flex-1 min-h-[110px] pointer-events-none" />}

      {/* Career, Cargo & Setup Sheet (Bottom-Docked in Portrait, Left-Aligned in Landscape) */}
      <div
        className={
          isLandscape
            ? 'flex-1 min-h-0 w-full max-w-lg flex flex-col justify-center overflow-hidden'
            : 'w-full max-w-2xl mx-auto max-h-[62dvh] min-h-0 flex flex-col overflow-hidden shrink-0'
        }
      >
        {/* 4 Playable Mode Tabs */}
        <div className="grid grid-cols-4 gap-1 p-1 bg-[#0b0f17]/92 border border-slate-700/90 rounded-xl mb-1.5 shrink-0">
          {(
            [
              { id: 'career', label: 'Career', icon: Briefcase },
              { id: 'delivery', label: 'Cargo', icon: PackageCheck },
              { id: 'free', label: 'Free Drive', icon: Compass },
              { id: 'parking', label: 'Parking', icon: ParkingSquare },
            ] as { id: GameMode; label: string; icon: React.ComponentType<{ className?: string }> }[]
          ).map((m) => {
            const Icon = m.icon;
            const active = selectedTab === m.id;
            return (
              <button
                key={m.id}
                onClick={() => setSelectedTab(m.id)}
                className={`touch-control flex items-center justify-center gap-1 py-1.5 sm:py-2 px-1 rounded-lg text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{m.label}</span>
              </button>
            );
          })}
        </div>

        {/* Mode Detail Panel — Internal Scrollable Content + Pinned Launch Buttons */}
        <div className="min-h-0 flex-1 bg-[#0b0f17]/94 border border-slate-700/90 rounded-2xl p-2.5 sm:p-3.5 shadow-2xl flex flex-col gap-2 overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 space-y-2.5">
          {selectedTab === 'free' && (
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Indian Himalayan Free Drive
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 mt-1 leading-relaxed">
                Drive the Volvo FH16 500 freely across NH-3 IndianOil Diesel Station, NHAI Toll
                Plaza, Rohtang Hairpin Ghats, Sutlej Bridge, Atal Tunnel, and Devprayag village with
                10-speed gearbox, clutch, AI traffic, mountain buses, side mirrors, and 360° camera.
              </p>
            </div>
          )}

          {(selectedTab === 'delivery' || selectedTab === 'career') && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base sm:text-lg font-semibold text-white">
                  {selectedTab === 'career'
                    ? 'Truck Driver Career Missions'
                    : 'Select Cargo Delivery Job'}
                </h2>
                <span className="text-[11px] text-slate-400 font-mono-num">
                  {career.completedMissionIds.length}/{DELIVERY_CONTRACTS.length} Completed ·{' '}
                  {career.xp} XP
                </span>
              </div>

              {/* Mission List */}
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                {DELIVERY_CONTRACTS.map((c) => {
                  const unlocked =
                    selectedTab === 'delivery' || career.unlockedMissionIds.includes(c.id);
                  const completed = career.completedMissionIds.includes(c.id);
                  const active = selectedContractId === c.id;
                  const estimatedPayout = Math.round(
                    c.reward * (active ? activeCargoSpec.rateMultiplier : CARGO_SPECS[c.defaultCargo].rateMultiplier)
                  );
                  return (
                    <button
                      key={c.id}
                      disabled={!unlocked}
                      onClick={() => handleSelectContract(c.id, c.defaultCargo)}
                      className={`w-full text-left p-2.5 rounded-xl border transition-colors flex items-center justify-between gap-3 ${
                        !unlocked
                          ? 'bg-slate-950/75 border-slate-800/80 text-slate-500 opacity-65 cursor-not-allowed'
                          : active
                          ? 'bg-slate-800 border-amber-500 text-white'
                          : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-semibold text-xs sm:text-sm truncate">
                          <span className="font-mono-num text-[11px] text-amber-400">
                            #{c.order}
                          </span>
                          <span className="truncate">{c.title}</span>
                          {completed && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          )}
                          {!unlocked && <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {c.destinationName} · {c.distanceKm.toFixed(1)} km · Fuel {c.startingFuelPct}%
                          {!unlocked ? ` · Complete Mission #${c.order - 1}` : ''}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono-num text-xs sm:text-sm font-bold text-amber-400">
                          ₹{estimatedPayout.toLocaleString('en-IN')}
                        </div>
                        <div className="text-[10px] text-emerald-400 font-mono-num">
                          +₹{c.returnBonus.toLocaleString('en-IN')} Return
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Cargo Type Selector (Cement, Sand, Bricks, Steel) */}
              <div className="pt-2 border-t border-slate-800">
                <div className="flex items-center justify-between text-[11px] mb-1.5">
                  <span className="text-slate-300 font-semibold">Cargo Load Type</span>
                  <span className="font-mono-num text-amber-300">
                    {activeCargoSpec.name} · {activeCargoSpec.weightTons} Tons
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {CARGO_LIST.map((cg) => {
                    const isSel = selectedCargo === cg.id;
                    return (
                      <button
                        key={cg.id}
                        onClick={() => setSelectedCargo(cg.id)}
                        className={`touch-control py-1.5 px-2 rounded-lg border text-center transition-colors ${
                          isSel
                            ? 'bg-amber-500 border-amber-300 text-slate-950 font-bold'
                            : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        <div className="text-xs leading-tight">{cg.shortName}</div>
                        <div className="text-[10px] font-mono-num opacity-85">{cg.weightTons}T</div>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5">
                  Starts parked in Loading Yard → Enter Cabin → Start Engine → Forklift loads{' '}
                  {activeCargoSpec.shortName} (0–100%) → Deliver → Unload → Return to Base.
                </p>
              </div>
            </div>
          )}

          {selectedTab === 'parking' && (
            <div>
              <h2 className="font-display text-base sm:text-lg font-semibold text-white mb-2">
                Freight Yard Truck Parking
              </h2>
              <div className="space-y-1.5">
                {PARKING_CHALLENGES.map((p) => {
                  const active = selectedParkingId === p.id;
                  return (
                    <button
                      key={p.id}
                      onClick={() => setSelectedParkingId(p.id)}
                      className={`w-full text-left p-2.5 rounded-xl border transition-colors flex items-center justify-between gap-3 ${
                        active
                          ? 'bg-slate-800 border-amber-500 text-white'
                          : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-xs sm:text-sm truncate">{p.title}</div>
                        <div className="text-[11px] text-slate-400 truncate">{p.description}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono-num text-xs sm:text-sm font-bold text-amber-400">
                          ₹{p.reward.toLocaleString('en-IN')}
                        </div>
                        <div className="text-[10px] text-slate-400">{p.difficulty}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Career Paint Garage */}
          {selectedTab === 'career' && (
            <div className="pt-2 border-t border-slate-800">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5 text-amber-400" />
                  Volvo FH16 500 Cab Finish
                </span>
                <span className="text-[11px] text-slate-400">Tap swatch to equip or unlock</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {TRUCK_PAINTS.map((p) => {
                  const owned = career.unlockedPaints.includes(p.id);
                  const equipped = career.selectedPaint === p.id;
                  const canAfford = career.cash >= p.price;
                  return (
                    <button
                      key={p.id}
                      onClick={() => {
                        if (owned) onSelectPaint(p.id);
                        else if (canAfford) onBuyPaint(p.id, p.price);
                      }}
                      className={`touch-control flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs ${
                        equipped
                          ? 'border-amber-400 bg-slate-800 text-white'
                          : owned
                          ? 'border-slate-700 bg-slate-900 text-slate-300'
                          : canAfford
                          ? 'border-slate-700 bg-slate-900 text-amber-300'
                          : 'border-slate-800 bg-slate-950 text-slate-500 opacity-60'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-white/30 shrink-0"
                        style={{ backgroundColor: p.hex }}
                      />
                      <span>{p.name.split(' ')[0]}</span>
                      {!owned && (
                        <span className="font-mono-num text-[10px]">
                          ₹{(p.price / 1000).toFixed(0)}k
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Compact Pre-Drive Setup Row: Weather, Time, Gearbox & Quality */}
          <div className="pt-2.5 border-t border-slate-800 space-y-2 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Weather */}
              <div>
                <div className="text-[11px] text-slate-400 mb-1">Weather</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      { id: 'clear', icon: Sun },
                      { id: 'rain', icon: CloudRain },
                      { id: 'fog', icon: CloudFog },
                      { id: 'storm', icon: CloudLightning },
                    ] as { id: WeatherType; icon: React.ComponentType<{ className?: string }> }[]
                  ).map((w) => {
                    const Icon = w.icon;
                    return (
                      <button
                        key={w.id}
                        onClick={() => setWeather(w.id)}
                        title={w.id}
                        className={`h-8 rounded-md flex items-center justify-center ${
                          weather === w.id
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Time */}
              <div>
                <div className="text-[11px] text-slate-400 mb-1">Time of Day</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['morning', 'sunset', 'night'] as const).map((t) => (
                    <button
                      key={t}
                      onClick={() => setTimePreset(t)}
                      className={`h-8 rounded-md text-[11px] font-medium capitalize ${
                        timePreset === t
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {t === 'morning' ? 'Day' : t === 'sunset' ? 'Dusk' : 'Night'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Transmission Mode: 10-Speed Manual vs I-Shift Automatic */}
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] text-slate-400 shrink-0">Gearbox</span>
              <div className="grid grid-cols-2 gap-1.5 flex-1 max-w-xs">
                {(
                  [
                    { id: 'manual', label: '10-Speed Manual' },
                    { id: 'auto', label: 'I-Shift Auto' },
                  ] as { id: TransmissionMode; label: string }[]
                ).map((g) => (
                  <button
                    key={g.id}
                    onClick={() => onChangeTransmission(g.id)}
                    className={`h-7 rounded-md text-[11px] font-medium ${
                      preferredTransmission === g.id
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Graphics Quality */}
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] text-slate-400 shrink-0">Graphics Quality</span>
              <div className="grid grid-cols-4 gap-1.5 flex-1 max-w-xs">
                {(
                  [
                    { id: 'low', label: 'Low' },
                    { id: 'medium', label: 'Med' },
                    { id: 'high', label: 'High' },
                    { id: 'ultra', label: 'Ultra' },
                  ] as { id: GraphicsQuality; label: string }[]
                ).map((q) => (
                  <button
                    key={q.id}
                    onClick={() => onChangeGraphicsQuality(q.id)}
                    className={`h-7 rounded-md text-[11px] font-medium ${
                      graphicsQuality === q.id
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          </div>

          {/* Pinned Bottom Launch Actions (Always Visible Without Scrolling!) */}
          <div className="shrink-0 pt-2 border-t border-slate-800/90 space-y-1.5">
            {savedSession && (
              <button
                onClick={onContinueSaved}
                className="touch-control w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-950/85 hover:bg-emerald-900/90 border border-emerald-500/70 text-left flex items-center justify-between gap-2 transition-colors shadow-lg"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <History className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-display font-bold text-xs text-emerald-200 leading-tight">
                      Continue Saved Drive
                    </div>
                    <div className="text-[10px] text-slate-300 truncate">
                      {savedSession.zoneName} · Fuel {Math.round(savedSession.fuelPct)}% ·{' '}
                      {savedSession.odometerKm.toFixed(1)} km
                    </div>
                  </div>
                </div>
                <span className="font-mono-num text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500 text-slate-950 shrink-0">
                  RESUME
                </span>
              </button>
            )}

            {/* Primary Launch Action + 360° Vehicle Viewer Entry */}
            <div className="flex flex-row gap-2">
              <button
                onClick={handleStart}
                className="touch-control flex-1 min-h-[40px] sm:min-h-[44px] py-2 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.99] text-slate-950 font-display font-bold text-sm sm:text-base tracking-wide flex items-center justify-center gap-2 shadow-lg transition-transform whitespace-nowrap"
              >
                <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current" />
                {selectedTab === 'free'
                  ? 'Start Free Drive'
                  : selectedTab === 'parking'
                  ? 'Start Parking'
                  : `Start Mission #${activeContract.order}`}
              </button>

              <button
                onClick={() => onOpenShowroom('volvoFH16')}
                className="touch-control min-h-[40px] sm:min-h-[44px] py-2 px-3 sm:px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600/80 active:scale-[0.99] text-white font-display font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-transform whitespace-nowrap shrink-0"
              >
                <Rotate3d className="w-4 h-4 text-amber-400 shrink-0" />
                <span>360° Showroom</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {showRotatePanel && (
        <ScreenRotationModal
          orientationState={orientationState}
          onSelectMode={onSelectOrientation}
          onClose={() => setShowRotatePanel(false)}
        />
      )}
    </div>
  );
};

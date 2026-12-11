import React, { useState } from 'react';
import {
  Award,
  Briefcase,
  CloudFog,
  CloudLightning,
  CloudRain,
  Compass,
  History,
  PackageCheck,
  ParkingSquare,
  Play,
  Rotate3d,
  Sun,
} from 'lucide-react';
import { DELIVERY_CONTRACTS, PARKING_CHALLENGES } from '../game/modes';
import {
  CareerProgress,
  GameMode,
  GraphicsQuality,
  SavedDriveSession,
  TransmissionMode,
  TRUCK_PAINTS,
  TruckColorId,
  WeatherType,
} from '../game/types';
import { ShowroomVehicleId } from '../game/vehicleShowroom';

interface MainMenuProps {
  career: CareerProgress;
  savedSession: SavedDriveSession | null;
  preferredTransmission: TransmissionMode;
  onChangeTransmission: (mode: TransmissionMode) => void;
  graphicsQuality: GraphicsQuality;
  onChangeGraphicsQuality: (q: GraphicsQuality) => void;
  onSelectPaint: (paint: TruckColorId) => void;
  onBuyPaint: (paint: TruckColorId, price: number) => void;
  onOpenShowroom: (vehicleId?: ShowroomVehicleId) => void;
  onContinueSaved: () => void;
  onLaunch: (params: {
    mode: GameMode;
    contractId?: string;
    parkingId?: string;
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
  onSelectPaint,
  onBuyPaint,
  onOpenShowroom,
  onContinueSaved,
  onLaunch,
}) => {
  const [selectedTab, setSelectedTab] = useState<GameMode>('free');
  const [selectedContractId, setSelectedContractId] = useState(DELIVERY_CONTRACTS[0].id);
  const [selectedParkingId, setSelectedParkingId] = useState(PARKING_CHALLENGES[0].id);
  const [weather, setWeather] = useState<WeatherType>('clear');
  const [timePreset, setTimePreset] = useState<'morning' | 'sunset' | 'night'>('morning');

  const timeHour = timePreset === 'morning' ? 10.2 : timePreset === 'sunset' ? 17.8 : 22.4;

  const handleStart = () => {
    onLaunch({
      mode: selectedTab,
      contractId: selectedContractId,
      parkingId: selectedParkingId,
      weather,
      timeOfDay: timeHour,
    });
  };

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-6 bg-gradient-to-r from-[#080c14]/92 via-[#080c14]/65 to-transparent overflow-y-auto">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-white">
            REAL TRUCK SIMULATOR 3D
          </h1>
          <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-300 mt-0.5">
            <span>Volvo FH16 500</span>
            <span aria-hidden="true">·</span>
            <span>NH-3 Rohtang Hairpin Ghats</span>
            <span aria-hidden="true">·</span>
            <span>
              {preferredTransmission === 'manual' ? '10-Speed Manual' : 'I-Shift Automatic'}
            </span>
          </div>
        </div>

        {/* Career Summary Line (Zero-Pill Unboxed Metadata) */}
        <div className="flex items-center gap-4 text-xs sm:text-sm bg-[#0b0f17]/88 border border-slate-700/80 rounded-xl px-4 py-2">
          <div>
            <div className="text-[11px] text-slate-400">Driver Rank</div>
            <div className="font-display font-semibold text-white">{career.rank}</div>
          </div>
          <div className="h-6 w-px bg-slate-700" />
          <div>
            <div className="text-[11px] text-slate-400">Balance</div>
            <div className="font-mono-num font-bold text-amber-400">
              ₹{career.cash.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="h-6 w-px bg-slate-700 hidden sm:block" />
          <div className="hidden sm:block">
            <div className="text-[11px] text-slate-400">Distance</div>
            <div className="font-mono-num font-semibold text-slate-100">
              {career.totalKm.toFixed(1)} km
            </div>
          </div>
        </div>
      </div>

      {/* Main Left-Aligned Landscape Control Deck (Leaves Right 3D Volvo Showcase Clear!) */}
      <div className="my-auto py-3 w-full max-w-xl">
        {/* 4 Playable Mode Tabs */}
        <div className="grid grid-cols-4 gap-1.5 p-1 bg-[#0b0f17]/90 border border-slate-700/90 rounded-xl mb-3">
          {(
            [
              { id: 'free', label: 'Free Drive', icon: Compass },
              { id: 'delivery', label: 'Cargo', icon: PackageCheck },
              { id: 'parking', label: 'Parking', icon: ParkingSquare },
              { id: 'career', label: 'Career', icon: Briefcase },
            ] as { id: GameMode; label: string; icon: React.ComponentType<{ className?: string }> }[]
          ).map((m) => {
            const Icon = m.icon;
            const active = selectedTab === m.id;
            return (
              <button
                key={m.id}
                onClick={() => setSelectedTab(m.id)}
                className={`touch-control flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        {/* Mode Detail Panel */}
        <div className="bg-[#0b0f17]/92 border border-slate-700/90 rounded-2xl p-4 shadow-2xl space-y-3.5">
          {selectedTab === 'free' && (
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Indian Himalayan Free Drive
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 mt-1 leading-relaxed">
                Haul the Volvo FH16 500 with a 10-speed manual gearbox across NH-3 Bharat Petrol
                Pump, NHAI Toll Plaza, Rohtang Hairpin Ghats, Sutlej Bridge, Atal Tunnel, and
                Devprayag village with AI traffic, mountain buses, side mirrors, and rear backup cam.
              </p>
            </div>
          )}

          {(selectedTab === 'delivery' || selectedTab === 'career') && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <h2 className="font-display text-base sm:text-lg font-semibold text-white">
                  {selectedTab === 'career' ? 'Career Freight Contracts' : 'Select Cargo Delivery'}
                </h2>
                {selectedTab === 'career' && (
                  <span className="text-xs text-slate-400 font-mono-num">
                    {career.deliveriesCompleted} Deliveries · {career.parkingsCompleted} Parkings
                  </span>
                )}
              </div>

              <div className="space-y-1.5">
                {DELIVERY_CONTRACTS.map((c) => {
                  const active = selectedContractId === c.id;
                  return (
                    <button
                      key={c.id}
                      onClick={() => setSelectedContractId(c.id)}
                      className={`w-full text-left p-2.5 rounded-xl border transition-colors flex items-center justify-between gap-3 ${
                        active
                          ? 'bg-slate-800 border-amber-500 text-white'
                          : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-xs sm:text-sm truncate">{c.title}</div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {c.cargo} ({c.weightTons}T) · {c.originName} → {c.destinationName}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono-num text-xs sm:text-sm font-bold text-amber-400">
                          ₹{c.reward.toLocaleString('en-IN')}
                        </div>
                        <div className="text-[10px] text-slate-400">{c.difficulty}</div>
                      </div>
                    </button>
                  );
                })}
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

          {/* Compact Pre-Drive Setup Row: Weather, Time & Graphics Quality */}
          <div className="pt-2.5 border-t border-slate-800 space-y-2.5 text-xs">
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

            {/* Graphics Quality (Mobile & Desktop Optimization) */}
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

          {/* Auto-Saved Drive Resume Card */}
          {savedSession && (
            <button
              onClick={onContinueSaved}
              className="touch-control w-full min-h-[46px] px-3.5 py-2.5 rounded-xl bg-emerald-950/85 hover:bg-emerald-900/90 border border-emerald-500/70 text-left flex items-center justify-between gap-3 transition-colors shadow-lg"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <History className="w-4 h-4 text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <div className="font-display font-bold text-xs sm:text-sm text-emerald-200 leading-tight">
                    Continue Saved Drive
                  </div>
                  <div className="text-[11px] text-slate-300 truncate">
                    {savedSession.zoneName} · Fuel {Math.round(savedSession.fuelPct)}% ·{' '}
                    {savedSession.odometerKm.toFixed(1)} km
                  </div>
                </div>
              </div>
              <span className="font-mono-num text-[11px] font-bold px-2 py-1 rounded bg-emerald-500 text-slate-950 shrink-0">
                RESUME
              </span>
            </button>
          )}

          {/* Primary Launch Action + 360° Vehicle Viewer Entry */}
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              onClick={handleStart}
              className="touch-control flex-1 min-h-[48px] py-3 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.99] text-slate-950 font-display font-bold text-base tracking-wide flex items-center justify-center gap-2 shadow-lg transition-transform whitespace-nowrap"
            >
              <Play className="w-5 h-5 fill-current" />
              {selectedTab === 'free'
                ? 'Start Free Drive'
                : selectedTab === 'parking'
                ? 'Start Parking Challenge'
                : 'Launch Freight Hauler'}
            </button>

            <button
              onClick={() => onOpenShowroom('volvoFH16')}
              className="touch-control min-h-[48px] py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600/80 active:scale-[0.99] text-white font-display font-semibold text-sm flex items-center justify-center gap-2 transition-transform whitespace-nowrap"
            >
              <Rotate3d className="w-4 h-4 text-amber-400 shrink-0" />
              <span>360° Showroom</span>
            </button>
          </div>
        </div>
      </div>

      {/* Footer note */}
      <div className="text-[11px] text-slate-400 flex flex-wrap items-center justify-between gap-2">
        <span>
          10-Speed Manual & Auto · Touch Wheel, Shifter, Pedals & 360° Cam · Keys: WASD, E/Q Shift, B Rear Cam, R Reverse
        </span>
      </div>
    </div>
  );
};

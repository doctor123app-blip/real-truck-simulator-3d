import {
  CareerProgress,
  DeliveryContract,
  ParkingChallenge,
  SavedDriveSession,
  TruckColorId,
} from './types';

const STORAGE_KEY = 'real_truck_sim_3d_career_v1';
const SESSION_STORAGE_KEY = 'real_truck_sim_3d_session_v1';

export const DELIVERY_CONTRACTS: DeliveryContract[] = [
  {
    id: 'shimla-apples',
    title: 'Himachal Cold-Chain Express',
    cargo: 'Shimla Fresh Apples',
    weightTons: 18,
    originName: 'NH-3 Start Gate',
    destinationName: 'Sutlej Bridge Overlook',
    startS: 6,
    targetS: 1080,
    reward: 14000,
    timeLimitSec: 185,
    difficulty: 'Easy',
  },
  {
    id: 'tunnel-turbines',
    title: 'Atal Hydro Project Run',
    cargo: 'Hydro Turbine Blades',
    weightTons: 26,
    originName: 'Rohtang Hairpin Ghats',
    destinationName: 'Devprayag Ghat Village',
    startS: 520,
    targetS: 1940,
    reward: 25500,
    timeLimitSec: 215,
    difficulty: 'Mountain',
  },
  {
    id: 'full-ghat-circuit',
    title: 'All-India Mountain Express',
    cargo: 'Industrial Steel Coils',
    weightTons: 32,
    originName: 'Himalayan Freight Yard',
    destinationName: 'Freight Yard Return Gate',
    startS: 45,
    targetS: 2420,
    reward: 42000,
    timeLimitSec: 285,
    difficulty: 'Heavy Ghat',
  },
];

export const PARKING_CHALLENGES: ParkingChallenge[] = [
  {
    id: 'bay-forward',
    title: 'Bay A1 — Express Forward Dock',
    description: 'Pull the Volvo FH16 & 12m semi-trailer cleanly into Bay A1 and come to a full stop.',
    bayIndex: 0,
    startOffset: { x: -57, z: -78, heading: 0.22 },
    reward: 8500,
    difficulty: 'Standard',
  },
  {
    id: 'bay-reverse',
    title: 'Bay B2 — Reverse Trailer Dock',
    description: 'Use live left & right side mirrors to reverse the articulated trailer cleanly into Bay B2.',
    bayIndex: 1,
    startOffset: { x: -57, z: -88, heading: Math.PI - 0.24 },
    reward: 16000,
    difficulty: 'Reverse Dock',
  },
  {
    id: 'bay-precision',
    title: 'Bay C3 — Tight Warehouse Bay',
    description: 'Align your tractor and trailer squarely inside the warehouse loading bay C3.',
    bayIndex: 2,
    startOffset: { x: -46, z: -61.5, heading: Math.PI * 0.48 },
    reward: 21000,
    difficulty: 'Tight Bay',
  },
];

export function computeDriverRank(xp: number): string {
  if (xp >= 10000) return 'Himalayan Legend';
  if (xp >= 5500) return 'Ghat Master';
  if (xp >= 2500) return 'Highway Captain';
  if (xp >= 900) return 'Senior Hauler';
  return 'Rookie Driver';
}

export function loadCareerProgress(): CareerProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CareerProgress>;
      const xp = typeof parsed.xp === 'number' ? parsed.xp : 0;
      return {
        cash: typeof parsed.cash === 'number' ? parsed.cash : 10000,
        totalKm: typeof parsed.totalKm === 'number' ? parsed.totalKm : 0,
        deliveriesCompleted:
          typeof parsed.deliveriesCompleted === 'number' ? parsed.deliveriesCompleted : 0,
        parkingsCompleted:
          typeof parsed.parkingsCompleted === 'number' ? parsed.parkingsCompleted : 0,
        xp,
        rank: computeDriverRank(xp),
        unlockedPaints: Array.isArray(parsed.unlockedPaints)
          ? (parsed.unlockedPaints as TruckColorId[])
          : ['crimson', 'volvoBlue'],
        selectedPaint: (parsed.selectedPaint as TruckColorId) || 'crimson',
      };
    }
  } catch {
    // fallback default
  }
  return {
    cash: 10000,
    totalKm: 0,
    deliveriesCompleted: 0,
    parkingsCompleted: 0,
    xp: 0,
    rank: 'Rookie Driver',
    unlockedPaints: ['crimson', 'volvoBlue'],
    selectedPaint: 'crimson',
  };
}

export function saveCareerProgress(progress: CareerProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // ignore storage quota errors
  }
}

export function loadSavedDriveSession(): SavedDriveSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<SavedDriveSession>;
    if (
      p.version !== 1 ||
      typeof p.x !== 'number' ||
      typeof p.y !== 'number' ||
      typeof p.z !== 'number' ||
      typeof p.heading !== 'number' ||
      !Number.isFinite(p.x) ||
      !Number.isFinite(p.z)
    ) {
      return null;
    }
    return {
      version: 1,
      savedAt: typeof p.savedAt === 'number' ? p.savedAt : Date.now(),
      mode: p.mode || 'free',
      contractId: p.contractId ?? null,
      parkingId: p.parkingId ?? null,
      x: p.x,
      y: p.y,
      z: p.z,
      heading: p.heading,
      trailerX: typeof p.trailerX === 'number' ? p.trailerX : p.x,
      trailerY: typeof p.trailerY === 'number' ? p.trailerY : p.y,
      trailerZ: typeof p.trailerZ === 'number' ? p.trailerZ : p.z,
      trailerHeading: typeof p.trailerHeading === 'number' ? p.trailerHeading : p.heading,
      trailerAttached: p.trailerAttached !== false,
      fuelPct: typeof p.fuelPct === 'number' ? Math.max(0, Math.min(100, p.fuelPct)) : 76,
      odometerKm: typeof p.odometerKm === 'number' ? Math.max(0, p.odometerKm) : 0,
      transmissionMode: p.transmissionMode === 'auto' ? 'auto' : 'manual',
      gear: typeof p.gear === 'number' ? Math.max(-1, Math.min(10, Math.round(p.gear))) : 1,
      weather: p.weather || 'clear',
      timeOfDay: typeof p.timeOfDay === 'number' ? p.timeOfDay : 10.2,
      cameraMode: p.cameraMode || 'cockpit',
      zoneName: typeof p.zoneName === 'string' ? p.zoneName : 'NH-3 Mountain Highway',
      cargoIntegrity: typeof p.cargoIntegrity === 'number' ? p.cargoIntegrity : 100,
      timeRemainingSec: typeof p.timeRemainingSec === 'number' ? p.timeRemainingSec : 180,
    };
  } catch {
    return null;
  }
}

export function saveDriveSession(session: SavedDriveSession): void {
  try {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // ignore storage quota errors
  }
}

export function clearSavedDriveSession(): void {
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
}


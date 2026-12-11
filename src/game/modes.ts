import { CargoSpec, CargoType, CareerProgress, DeliveryContract, ParkingChallenge, SavedDriveSession } from './types';

export const DIESEL_PRICE_INR = 90; // ₹90 per liter at IndianOil NH-3 Highway Diesel Station

export const CARGO_SPECS: Record<CargoType, CargoSpec> = {
  cement: {
    id: 'cement',
    name: 'OPC 53 Cement Bags',
    shortName: 'Cement',
    weightTons: 22,
    rateMultiplier: 1.0,
    colorHex: '#94a3b8',
    description: 'Palletized 50 kg Himalayan PPC cement stacks for bridge & highway works.',
  },
  sand: {
    id: 'sand',
    name: 'Washed River Sand',
    shortName: 'Sand',
    weightTons: 26,
    rateMultiplier: 1.1,
    colorHex: '#d97706',
    description: 'High-density graded Sutlej river sand bulk load — extra brake distance.',
  },
  bricks: {
    id: 'bricks',
    name: 'Kiln Clay Bricks',
    shortName: 'Bricks',
    weightTons: 24,
    rateMultiplier: 1.06,
    colorHex: '#b45309',
    description: 'Strapped red clay brick cubes — handle smoothly over ghat hairpins.',
  },
  steel: {
    id: 'steel',
    name: 'TMT Steel Beams & Coils',
    shortName: 'Steel',
    weightTons: 32,
    rateMultiplier: 1.25,
    colorHex: '#475569',
    description: 'Heavy structural steel I-beams & coils — maximum torque & fuel draw.',
  },
};

export const CARGO_LIST: CargoSpec[] = [
  CARGO_SPECS.cement,
  CARGO_SPECS.sand,
  CARGO_SPECS.bricks,
  CARGO_SPECS.steel,
];

export const DELIVERY_CONTRACTS: DeliveryContract[] = [
  {
    id: 'shimla-valley-supply',
    order: 1,
    title: 'Shimla Pine Depot Supply',
    cargo: 'OPC 53 Cement Bags',
    defaultCargo: 'cement',
    weightTons: 22,
    originName: 'Himalayan Freight Yard',
    destinationName: 'Shimla Pine Construction Depot',
    distanceKm: 1.2,
    startS: 40,
    targetS: 430,
    reward: 24000,
    returnBonus: 6500,
    startingFuelPct: 58,
    timeLimitSec: 360,
    difficulty: 'Easy',
  },
  {
    id: 'rohtang-ghat-haul',
    order: 2,
    title: 'Rohtang Ghat Road Works',
    cargo: 'Washed River Sand',
    defaultCargo: 'sand',
    weightTons: 26,
    originName: 'Himalayan Freight Yard',
    destinationName: 'Rohtang Overlook Camp Site',
    distanceKm: 2.3,
    startS: 40,
    targetS: 890,
    reward: 36000,
    returnBonus: 9000,
    startingFuelPct: 46,
    timeLimitSec: 440,
    difficulty: 'Mountain',
    requiredPreviousId: 'shimla-valley-supply',
  },
  {
    id: 'sutlej-bridge-concrete',
    order: 3,
    title: 'Sutlej Truss Bridge Freight',
    cargo: 'Kiln Clay Bricks',
    defaultCargo: 'bricks',
    weightTons: 24,
    originName: 'Himalayan Freight Yard',
    destinationName: 'Sutlej Gorge North Depot',
    distanceKm: 3.1,
    startS: 40,
    targetS: 1295,
    reward: 48000,
    returnBonus: 12000,
    startingFuelPct: 40,
    timeLimitSec: 520,
    difficulty: 'Mountain',
    requiredPreviousId: 'rohtang-ghat-haul',
  },
  {
    id: 'atal-tunnel-hydro',
    order: 4,
    title: 'Atal Tunnel Hydro Project',
    cargo: 'TMT Steel Beams & Coils',
    defaultCargo: 'steel',
    weightTons: 32,
    originName: 'Himalayan Freight Yard',
    destinationName: 'Atal Hydro Plant Yard',
    distanceKm: 4.1,
    startS: 40,
    targetS: 1965,
    reward: 64000,
    returnBonus: 15500,
    startingFuelPct: 35,
    timeLimitSec: 600,
    difficulty: 'Heavy Ghat',
    requiredPreviousId: 'sutlej-bridge-concrete',
  },
  {
    id: 'devprayag-grand-loop',
    order: 5,
    title: 'Devprayag Full Circuit Haul',
    cargo: 'TMT Steel Beams & Coils',
    defaultCargo: 'steel',
    weightTons: 32,
    originName: 'Himalayan Freight Yard',
    destinationName: 'Devprayag Valley Logistics Hub',
    distanceKm: 5.0,
    startS: 40,
    targetS: 2325,
    reward: 82000,
    returnBonus: 20000,
    startingFuelPct: 30,
    timeLimitSec: 680,
    difficulty: 'Heavy Ghat',
    requiredPreviousId: 'atal-tunnel-hydro',
  },
];

export const PARKING_CHALLENGES: ParkingChallenge[] = [
  {
    id: 'bay-1-forward',
    title: 'Freight Bay A1 — Forward Dock',
    description: 'Pull the Volvo FH16 500 cleanly inside the yellow illuminated dock lines and stop.',
    bayIndex: 0,
    startOffset: { x: 0, z: 26, heading: 0 },
    reward: 15000,
    difficulty: 'Standard',
  },
  {
    id: 'bay-2-reverse',
    title: 'Warehouse Bay B2 — Reverse Dock',
    description: 'Reverse your 12-meter semi-trailer accurately into Warehouse Loading Bay B2.',
    bayIndex: 1,
    startOffset: { x: 8, z: -26, heading: Math.PI },
    reward: 24000,
    difficulty: 'Reverse Dock',
  },
  {
    id: 'bay-3-tight',
    title: 'Mountain Depot C3 — Tight Slot',
    description: 'Navigate between parked containers and align dead-center inside Bay C3.',
    bayIndex: 2,
    startOffset: { x: -12, z: 24, heading: 0.35 },
    reward: 32000,
    difficulty: 'Tight Bay',
  },
];

const STORAGE_KEY = 'rts3d_career_v1';
const SESSION_STORAGE_KEY = 'rts3d_session_v1';

export function computeRank(xp: number): string {
  if (xp >= 2500) return 'Himalayan Legend';
  if (xp >= 1500) return 'Master Highway Captain';
  if (xp >= 800) return 'Senior Ghat Hauler';
  if (xp >= 300) return 'Licensed Long-Haul Driver';
  return 'Rookie Freight Driver';
}

export const computeDriverRank = computeRank;

export function loadCareerProgress(): CareerProgress {
  const defaultUnlocked = [DELIVERY_CONTRACTS[0].id];
  const fallback: CareerProgress = {
    cash: 35000,
    totalKm: 0,
    deliveriesCompleted: 0,
    parkingsCompleted: 0,
    xp: 0,
    rank: 'Rookie Freight Driver',
    unlockedPaints: ['volvoBlue', 'crimson'],
    selectedPaint: 'volvoBlue',
    unlockedMissionIds: defaultUnlocked,
    completedMissionIds: [],
    totalFuelSpent: 0,
    totalEarned: 0,
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<CareerProgress>;
    const xp = Number(parsed.xp) || 0;
    const unlockedIds =
      Array.isArray(parsed.unlockedMissionIds) && parsed.unlockedMissionIds.length > 0
        ? Array.from(new Set([...defaultUnlocked, ...parsed.unlockedMissionIds]))
        : defaultUnlocked;
    const completedIds = Array.isArray(parsed.completedMissionIds) ? parsed.completedMissionIds : [];
    // Ensure any mission whose requiredPreviousId is completed is also unlocked
    for (const c of DELIVERY_CONTRACTS) {
      if (!c.requiredPreviousId || completedIds.includes(c.requiredPreviousId)) {
        if (!unlockedIds.includes(c.id)) unlockedIds.push(c.id);
      }
    }
    return {
      cash: typeof parsed.cash === 'number' ? parsed.cash : fallback.cash,
      totalKm: Number(parsed.totalKm) || 0,
      deliveriesCompleted: Number(parsed.deliveriesCompleted) || 0,
      parkingsCompleted: Number(parsed.parkingsCompleted) || 0,
      xp,
      rank: computeRank(xp),
      unlockedPaints:
        Array.isArray(parsed.unlockedPaints) && parsed.unlockedPaints.length > 0
          ? Array.from(new Set(['volvoBlue', 'crimson', ...parsed.unlockedPaints]))
          : fallback.unlockedPaints,
      selectedPaint: parsed.selectedPaint || 'volvoBlue',
      unlockedMissionIds: unlockedIds,
      completedMissionIds: completedIds,
      totalFuelSpent: Number(parsed.totalFuelSpent) || 0,
      totalEarned: Number(parsed.totalEarned) || 0,
    };
  } catch {
    return fallback;
  }
}

export function saveCareerProgress(progress: CareerProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota / privacy errors in sandboxed iframes
  }
}

export function loadSavedDriveSession(): SavedDriveSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedDriveSession;
    if (!parsed || typeof parsed.x !== 'number' || typeof parsed.z !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveDriveSession(session: SavedDriveSession): void {
  try {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearSavedDriveSession(): void {
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

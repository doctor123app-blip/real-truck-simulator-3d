export type GameMode = 'free' | 'delivery' | 'parking' | 'career';

export type WeatherType = 'clear' | 'rain' | 'fog' | 'storm';

export type CameraMode = 'cockpit' | 'chase' | 'side' | 'orbit' | 'hood';

export type GameplayOrbitPreset =
  | 'free'
  | 'front'
  | 'rear'
  | 'left'
  | 'right'
  | 'top'
  | 'bottom'
  | 'fullOrbit';

export type DriveMode = 'D' | 'R';

export type TransmissionMode = 'manual' | 'auto';

export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';

export type ScreenOrientationMode = 'portrait' | 'landscape' | 'auto';

export type EffectiveOrientation = 'portrait' | 'landscape';

export type TruckColorId = 'crimson' | 'volvoBlue' | 'glacierWhite' | 'slateGraphite' | 'saffronGold';

export interface TruckPaintSpec {
  id: TruckColorId;
  name: string;
  hex: string;
  price: number;
}

export const TRUCK_PAINTS: TruckPaintSpec[] = [
  { id: 'crimson', name: 'Volvo Crimson Red', hex: '#b91c1c', price: 0 },
  { id: 'volvoBlue', name: 'Nordic Ocean Blue', hex: '#1d4ed8', price: 0 },
  { id: 'glacierWhite', name: 'Glacier White', hex: '#e2e8f0', price: 15000 },
  { id: 'slateGraphite', name: 'Titanium Graphite', hex: '#334155', price: 25000 },
  { id: 'saffronGold', name: 'Himalayan Saffron', hex: '#d97706', price: 40000 },
];

export type CargoType = 'cement' | 'sand' | 'bricks' | 'steel';

export interface CargoSpec {
  id: CargoType;
  name: string;
  shortName: string;
  weightTons: number;
  rateMultiplier: number;
  colorHex: string;
  description: string;
}

export type MissionStage =
  | 'idle'
  | 'parked_outside'
  | 'in_cabin_engine_off'
  | 'select_cargo'
  | 'loading'
  | 'delivering'
  | 'ready_to_unload'
  | 'unloading'
  | 'returning'
  | 'completed';

export interface ControlInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  clutch: number; // 0..1
  steerLeft: boolean;
  steerRight: boolean;
  steerAxis: number | null; // -1..1 from realistic touch steering wheel
  horn: boolean;
}

export interface LightState {
  headlights: 0 | 1 | 2; // 0=off, 1=low beam, 2=high beam
  leftIndicator: boolean;
  rightIndicator: boolean;
  hazards: boolean;
  wipers: boolean;
}

export interface DeliveryContract {
  id: string;
  order: number;
  title: string;
  cargo: string;
  defaultCargo: CargoType;
  weightTons: number;
  originName: string;
  destinationName: string;
  distanceKm: number;
  startS: number; // spline distance in meters
  targetS: number; // target spline distance in meters
  reward: number;
  returnBonus: number;
  startingFuelPct: number;
  timeLimitSec: number;
  difficulty: 'Easy' | 'Mountain' | 'Heavy Ghat';
  requiredPreviousId?: string;
}

export interface ParkingChallenge {
  id: string;
  title: string;
  description: string;
  bayIndex: number;
  startOffset: { x: number; z: number; heading: number };
  reward: number;
  difficulty: 'Standard' | 'Reverse Dock' | 'Tight Bay';
}

export interface MissionStatus {
  active: boolean;
  completed: boolean;
  failed: boolean;
  failReason?: string;
  title: string;
  subtitle: string;
  distanceRemainingM: number;
  cargoIntegrity: number; // 0..100
  timeRemainingSec: number;
  rewardEarned: number;
  parkingAlignment: number; // 0..100
  parkingHoldProgress: number; // 0..1
  checkpointHint: string;
  stage: MissionStage;
  contractId: string | null;
  cargoType: CargoType;
  cargoLabel: string;
  cargoWeightTons: number;
  loadProgress: number; // 0..100
  unloadProgress: number; // 0..100
  canUnload: boolean;
  deliveryEarned: number;
  returnBonusEarned: number;
  fuelExpenseInSession: number;
  xpEarned: number;
  destinationName: string;
}

export interface TruckTelemetry {
  speedKmh: number;
  rpm: number; // 550..2400
  driveMode: DriveMode; // 'D' forward | 'R' reverse
  transmissionMode: TransmissionMode; // 'manual' (10-speed) | 'auto'
  gear: number; // -1=R, 0=N, 1..10
  gearLabel: string; // 'R', 'N', '1'..'10'
  shiftHint: 'up' | 'down' | null;
  engineBrakeActive: boolean;
  clutch: number; // 0..1
  fuelPct: number; // 0..100
  fuelLitersRemaining: number; // 0..600L twin Volvo diesel tanks
  fuelConsumptionLph: number; // instantaneous L/100km
  fuelPricePerLiter: number; // INR per liter at IndianOil station
  airPressureBar: number; // 4..10
  engineTempC: number;
  truckDamagePct: number; // 0..100
  engineOn: boolean;
  steerAngleNorm: number; // -1..1
  trailerAngleDeg: number;
  trailerAttached: boolean;
  odometerKm: number;
  zoneName: string;
  slopePct: number;
  sharpTurnWarning: 'left' | 'right' | null;
  lights: LightState;
  brakeLightsOn: boolean;
  reverseLightsOn: boolean;
  indicatorBlinkOn: boolean;
  collisionFlash: number; // 0..1
  timeOfDay: number; // 0..24
  weather: WeatherType;
  cameraMode: CameraMode;
  cameraOrbitPreset: GameplayOrbitPreset;
  cameraZoomPct: number;
  graphicsQuality: GraphicsQuality;
  mission: MissionStatus;
  nearRefuel: boolean;
  isRefueling: boolean;
  refuelLiters: number;
  refuelCostRupees: number;
  playerCash: number;
  playerX: number;
  playerZ: number;
  playerHeading: number;
  distanceToPumpM: number;
  beaconX: number | null;
  beaconZ: number | null;
}

export interface MinimapPoint {
  x: number;
  z: number;
}

export interface MinimapMapData {
  highwayLoop: MinimapPoint[];
  entranceRoad: MinimapPoint[];
  exitRoad: MinimapPoint[];
  parkingLoop: MinimapPoint[];
  petrolStation: { x: number; z: number; width: number; length: number };
  parkingBays: { x: number; z: number; heading: number }[];
  tollPlaza: MinimapPoint;
}

export interface CareerProgress {
  cash: number;
  totalKm: number;
  deliveriesCompleted: number;
  parkingsCompleted: number;
  xp: number;
  rank: string;
  unlockedPaints: TruckColorId[];
  selectedPaint: TruckColorId;
  unlockedMissionIds: string[];
  completedMissionIds: string[];
  totalFuelSpent: number;
  totalEarned: number;
}

export interface SavedDriveSession {
  version: number;
  savedAt: number;
  mode: GameMode;
  contractId?: string | null;
  parkingId?: string | null;
  cargoType?: CargoType;
  x: number;
  y: number;
  z: number;
  heading: number;
  trailerAttached: boolean;
  trailerX: number;
  trailerY: number;
  trailerZ: number;
  trailerHeading: number;
  fuelPct: number;
  odometerKm: number;
  transmissionMode: TransmissionMode;
  gear: number;
  weather: WeatherType;
  timeOfDay: number;
  cameraMode: CameraMode;
  zoneName: string;
  cargoIntegrity: number;
  timeRemainingSec: number;
}

export type RoadZone =
  | 'NH-3 Mountain Highway'
  | 'Shimla Pine Forest'
  | 'Shimla Crest Tunnel'
  | 'Rohtang Hairpin Ghats'
  | 'Rohtang Pass Tunnel'
  | 'Sutlej Truss Bridge'
  | 'Atal Rock Tunnel'
  | 'Devprayag Ghat Village'
  | 'Beas Gorge Viaduct'
  | 'Himalayan Freight Yard';

export interface RoadSample {
  s: number;
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  tz: number;
  rx: number;
  rz: number;
  slope: number;
  curvature: number; // signed turn rate (rad/m): negative = left hairpin, positive = right hairpin
  zone: RoadZone;
  width: number;
  isTunnel: boolean;
  isBridge: boolean;
}

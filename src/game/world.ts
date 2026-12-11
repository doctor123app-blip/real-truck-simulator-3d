import * as THREE from 'three';
import {
  createChevronBoardTexture,
  createConcreteForecourtTexture,
  createContactShadowTexture,
  createCurbTexture,
  createFuelDispenserFaceTexture,
  createFuelPriceTotemTexture,
  createFuelStationCanopyTexture,
  createRoadArrowTexture,
  createRoadPBRTextures,
  createRockTexture,
  createServiceRoadTexture,
  createSignTexture,
  createStationShopTexture,
  createTerrainTexture,
  createTollPlazaBannerTexture,
  createTunnelVaultTexture,
  createWaterfallTexture,
} from './textures';
import { CargoType, GraphicsQuality, MinimapMapData, RoadSample, RoadZone } from './types';
import { DELIVERY_CONTRACTS } from './modes';

export interface ParkingBayDef {
  id: number;
  name: string;
  x: number;
  y: number;
  z: number;
  heading: number; // direction truck should face
  width: number;
  length: number;
}

export interface TunnelSpanDef {
  id: string;
  name: string;
  subtitle: string;
  startS: number;
  endS: number;
  zone: RoadZone;
}

export interface BridgeSpanDef {
  id: string;
  name: string;
  startS: number;
  endS: number;
  canyonDrop: number;
  style: 'truss' | 'viaduct';
  zone: RoadZone;
}

export interface WorldData {
  worldGroup: THREE.Group;
  samples: RoadSample[];
  totalLength: number;
  roadMaterial: THREE.MeshPhysicalMaterial;
  nightLampMats: THREE.MeshStandardMaterial[];
  tunnelLightPoints: THREE.PointLight[];
  beaconGroup: THREE.Group;
  parkingBays: ParkingBayDef[];
  yardCenter: { x: number; y: number; z: number };
  loadingBayPos: { x: number; y: number; z: number; heading: number };
  deliveryDepots: { contractId: string; x: number; y: number; z: number; heading: number; name: string }[];
  refuelPosition: THREE.Vector3;
  minimapData: MinimapMapData;
  getSampleByS: (s: number) => RoadSample;
  findClosestRoadSample: (x: number, z: number, hintIdx?: number) => {
    sample: RoadSample;
    index: number;
    lateralOffset: number;
    distSq: number;
  };
  getGroundHeightAt: (x: number, z: number, hintIdx?: number) => {
    height: number;
    onYard: boolean;
    zoneLabel: string | null;
    roadSample: RoadSample;
    roadIndex: number;
    lateralOffset: number;
  };
  isNearOpenLayby: (x: number, z: number) => boolean;
  resolvePlazaCollision: (x: number, z: number, radius: number) => {
    x: number;
    z: number;
    hit: boolean;
  };
  setNightMode: (nightFactor: number) => void;
  setRoadWetness: (wetness: number) => void;
  applyQuality: (quality: GraphicsQuality) => void;
  updateBeacon: (targetPos: THREE.Vector3 | null, elapsed: number, isRefueling?: boolean) => void;
  updateEnvironment: (
    dt: number,
    elapsed: number,
    playerX: number,
    playerY: number,
    playerZ: number
  ) => void;
  updateYardAnimation: (
    dt: number,
    elapsed: number,
    isLoading: boolean,
    loadProgress: number,
    cargoType: CargoType,
    activeUnloadContractId: string | null,
    isUnloading: boolean,
    unloadProgress: number
  ) => void;
  dispose: () => void;
}

// Smooth, wide, non-self-intersecting Indian Himalayan Highway Circuit (~2530m)
// Preserves flat NH-3 Straight (pts 0-1) for IndianOil Petrol Pump & Freight Yard alignment,
// then sweeps cleanly through Shimla Pine Forest -> Shimla Crest Tunnel -> Rohtang High Pass
// -> Rohtang Pass Tunnel -> Sutlej Steel Truss Bridge -> Atal Rock Tunnel
// -> Devprayag Ghat Village & Highway Dhaba -> Beas Gorge Viaduct -> Foothill Valley Return.
function buildRoadSpline(): THREE.CatmullRomCurve3 {
  const pts: THREE.Vector3[] = [
    new THREE.Vector3(0, 4.0, 0),          // 0: NH-3 Start (beside Freight Yard & Petrol Pump Entry)
    new THREE.Vector3(0, 4.0, -74),        // 1: Dead-Straight IndianOil Petrol Pump Forecourt Frontage
    new THREE.Vector3(0, 4.0, -148),       // 2: Valley Express Straight (Petrol Pump Exit)
    new THREE.Vector3(4, 5.2, -255),       // 3: NHAI Toll Plaza & Foothill Approach
    new THREE.Vector3(80, 13.5, -374),     // 4: Shimla Pine Forest Sweeping Right Curve
    new THREE.Vector3(205, 22.0, -440),    // 5: Shimla Crest Tunnel West Portal Approach
    new THREE.Vector3(355, 29.0, -425),    // 6: Shimla Crest Tunnel East Exit & Ridge Overlook
    new THREE.Vector3(468, 37.0, -330),    // 7: Rohtang High Pass Sweeping Turn
    new THREE.Vector3(520, 41.0, -185),    // 8: Rohtang Pass Tunnel North Portal Approach
    new THREE.Vector3(505, 35.0, -32),     // 9: Rohtang Pass Tunnel South Exit
    new THREE.Vector3(468, 32.0, 82),      // 10: Sutlej Gorge North Approach
    new THREE.Vector3(455, 32.0, 238),     // 11: Sutlej Steel Truss Bridge Span
    new THREE.Vector3(375, 34.0, 345),     // 12: Canyon Exit & Atal Tunnel East Approach
    new THREE.Vector3(225, 32.0, 378),     // 13: Atal Rock Tunnel Bore
    new THREE.Vector3(80, 23.0, 345),      // 14: Atal Hydro Valley Descent
    new THREE.Vector3(-70, 16.0, 275),     // 15: Devprayag Ghat Village & Rest Area
    new THREE.Vector3(-162, 11.0, 175),    // 16: Beas Gorge Viaduct Span
    new THREE.Vector3(-92, 6.0, 88),       // 17: Foothill Valley Return Sweep
    new THREE.Vector3(-8, 4.0, 42),        // 18: Straight Alignment into NH-3 Start
  ];
  return new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.42);
}

const TUNNEL_SPANS: TunnelSpanDef[] = [
  {
    id: 'shimla-crest-tunnel',
    name: 'SHIMLA CREST TUNNEL',
    subtitle: 'NH-3 · LENGTH 130m · MAX HEIGHT 5.5m',
    startS: 545,
    endS: 675,
    zone: 'Shimla Crest Tunnel',
  },
  {
    id: 'rohtang-pass-tunnel',
    name: 'ROHTANG PASS TUNNEL',
    subtitle: 'NH-3 · LENGTH 140m · KEEP LIGHTS ON',
    startS: 1005,
    endS: 1145,
    zone: 'Rohtang Pass Tunnel',
  },
  {
    id: 'atal-rock-tunnel',
    name: 'ATAL ROCK TUNNEL',
    subtitle: 'NH-3 · LENGTH 165m · MAX 60 KM/H',
    startS: 1660,
    endS: 1825,
    zone: 'Atal Rock Tunnel',
  },
];

const BRIDGE_SPANS: BridgeSpanDef[] = [
  {
    id: 'sutlej-truss-bridge',
    name: 'Sutlej Truss Bridge',
    startS: 1365,
    endS: 1525,
    canyonDrop: 24,
    style: 'truss',
    zone: 'Sutlej Truss Bridge',
  },
  {
    id: 'beas-gorge-viaduct',
    name: 'Beas Gorge Viaduct',
    startS: 2170,
    endS: 2275,
    canyonDrop: 10.5,
    style: 'viaduct',
    zone: 'Beas Gorge Viaduct',
  },
];

function classifyZoneByS(s: number, totalLength: number): { zone: RoadZone; isBridge: boolean; isTunnel: boolean } {
  for (const t of TUNNEL_SPANS) {
    if (s >= t.startS && s <= t.endS) {
      return { zone: t.zone, isBridge: false, isTunnel: true };
    }
  }
  for (const b of BRIDGE_SPANS) {
    if (s >= b.startS && s <= b.endS) {
      return { zone: b.zone, isBridge: true, isTunnel: false };
    }
  }
  if (s < 275 || s > totalLength - 130) {
    return { zone: 'NH-3 Mountain Highway', isBridge: false, isTunnel: false };
  }
  if (s < 545) {
    return { zone: 'Shimla Pine Forest', isBridge: false, isTunnel: false };
  }
  if (s < 1365) {
    return { zone: 'Rohtang Hairpin Ghats', isBridge: false, isTunnel: false };
  }
  if (s < 1660) {
    return { zone: 'Rohtang Hairpin Ghats', isBridge: false, isTunnel: false };
  }
  if (s < 2170) {
    return { zone: 'Devprayag Ghat Village', isBridge: false, isTunnel: false };
  }
  return { zone: 'Himalayan Freight Yard', isBridge: false, isTunnel: false };
}

export function createIndianMountainWorld(
  maxAnisotropy: number,
  isSoftwareGl: boolean
): WorldData {
  const worldGroup = new THREE.Group();
  const spline = buildRoadSpline();
  const totalLength = spline.getLength();
  const numSamples = 1120;
  const roadWidth = 16.0;

  const samples: RoadSample[] = [];
  for (let i = 0; i < numSamples; i++) {
    const u = i / numSamples;
    const sDist = u * totalLength;
    const p = spline.getPointAt(u);
    const t = spline.getTangentAt(u).normalize();
    const rxLen = Math.hypot(t.z, -t.x) || 1;
    const rx = -t.z / rxLen;
    const rz = t.x / rxLen;
    const { zone, isBridge, isTunnel } = classifyZoneByS(sDist, totalLength);

    samples.push({
      s: sDist,
      x: p.x,
      y: p.y,
      z: p.z,
      tx: t.x,
      ty: t.y,
      tz: t.z,
      rx,
      rz,
      slope: t.y,
      curvature: 0,
      zone,
      width: roadWidth,
      isTunnel,
      isBridge,
    });
  }

  // Compute signed horizontal road curvature (rad/m): + = right turn, - = left turn
  const stepDist = totalLength / numSamples;
  const spanSamples = 4;
  for (let i = 0; i < numSamples; i++) {
    const prev = samples[(i - spanSamples + numSamples) % numSamples];
    const next = samples[(i + spanSamples) % numSamples];
    const pLen = Math.hypot(prev.tx, prev.tz) || 1;
    const nLen = Math.hypot(next.tx, next.tz) || 1;
    const ptx = prev.tx / pLen;
    const ptz = prev.tz / pLen;
    const ntx = next.tx / nLen;
    const ntz = next.tz / nLen;
    const crossY = ptx * ntz - ptz * ntx;
    const dot = THREE.MathUtils.clamp(ptx * ntx + ptz * ntz, -1, 1);
    const dAngle = Math.atan2(crossY, dot);
    samples[i].curvature = dAngle / (2 * spanSamples * stepDist);
  }

  // Uniform 2D Spatial Hash Grid over all road samples for exact O(1) global distance queries
  const GRID_CELL = 24;
  const roadGrid = new Map<string, number[]>();
  for (let i = 0; i < numSamples; i++) {
    const gx = Math.floor(samples[i].x / GRID_CELL);
    const gz = Math.floor(samples[i].z / GRID_CELL);
    const key = `${gx},${gz}`;
    let bucket = roadGrid.get(key);
    if (!bucket) {
      bucket = [];
      roadGrid.set(key, bucket);
    }
    bucket.push(i);
  }

  const findExactClosestRoadSample = (x: number, z: number) => {
    const gx = Math.floor(x / GRID_CELL);
    const gz = Math.floor(z / GRID_CELL);
    let bestIdx = 0;
    let bestDistSq = Infinity;

    // Check 5x5 neighborhood (±60m radius) first — instant O(1) for all road corridor vertices!
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        const bucket = roadGrid.get(`${gx + dx},${gz + dz}`);
        if (!bucket) continue;
        for (let b = 0; b < bucket.length; b++) {
          const idx = bucket[b];
          const smp = samples[idx];
          const dSq = (x - smp.x) * (x - smp.x) + (z - smp.z) * (z - smp.z);
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestIdx = idx;
          }
        }
      }
    }

    if (bestDistSq === Infinity) {
      for (let i = 0; i < numSamples; i += 4) {
        const smp = samples[i];
        const dSq = (x - smp.x) * (x - smp.x) + (z - smp.z) * (z - smp.z);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
      for (let d = -4; d <= 4; d++) {
        const idx = (bestIdx + d + numSamples) % numSamples;
        const smp = samples[idx];
        const dSq = (x - smp.x) * (x - smp.x) + (z - smp.z) * (z - smp.z);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = idx;
        }
      }
    }

    const smp = samples[bestIdx];
    const lateralOffset = (x - smp.x) * smp.rx + (z - smp.z) * smp.rz;
    return { sample: smp, index: bestIdx, lateralOffset, distSq: bestDistSq };
  };

  // Connected Highway Petrol Station & Truck Parking Plaza Geometry (y = 4.0, west of NH-3 straight)
  const yardCenter = { x: -45, y: 4.0, z: -76 };
  const refuelPosition = new THREE.Vector3(-28.0, 4.0, -76.0);

  // Smooth curved Asphalt Entrance & Exit Slip Roads physically linking NH-3 to the Petrol Station Forecourt
  const entranceCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-3.8, 4.0, -16),
    new THREE.Vector3(-6.4, 4.0, -28),
    new THREE.Vector3(-14.8, 4.0, -40),
    new THREE.Vector3(-25.4, 4.0, -49),
    new THREE.Vector3(-28.0, 4.0, -57.5),
  ]);
  const exitCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-28.0, 4.0, -94.5),
    new THREE.Vector3(-25.4, 4.0, -104),
    new THREE.Vector3(-15.0, 4.0, -114),
    new THREE.Vector3(-6.4, 4.0, -125),
    new THREE.Vector3(-3.8, 4.0, -138),
  ]);
  // Paved Connector Driveways linking Diesel Forecourt directly to Truck Parking Court
  const southConnCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-32.0, 4.0, -61.5),
    new THREE.Vector3(-42.5, 4.0, -61.5),
    new THREE.Vector3(-53.5, 4.0, -61.5),
  ]);
  const northConnCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-32.0, 4.0, -90.5),
    new THREE.Vector3(-42.5, 4.0, -90.5),
    new THREE.Vector3(-53.5, 4.0, -90.5),
  ]);

  const sampleCurve2D = (curve: THREE.CatmullRomCurve3, count: number) => {
    const pts: { x: number; z: number }[] = [];
    for (let i = 0; i <= count; i++) {
      const p = curve.getPointAt(i / count);
      pts.push({ x: p.x, z: p.z });
    }
    return pts;
  };
  const entrancePts = sampleCurve2D(entranceCurve, 26);
  const exitPts = sampleCurve2D(exitCurve, 26);
  const southConnPts = sampleCurve2D(southConnCurve, 10);
  const northConnPts = sampleCurve2D(northConnCurve, 10);

  const distToPolyline = (x: number, z: number, pts: { x: number; z: number }[]): number => {
    let minSq = Infinity;
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i].x;
      const az = pts[i].z;
      const bx = pts[i + 1].x;
      const bz = pts[i + 1].z;
      const abx = bx - ax;
      const abz = bz - az;
      const lenSq = abx * abx + abz * abz || 1;
      const t = THREE.MathUtils.clamp(((x - ax) * abx + (z - az) * abz) / lenSq, 0, 1);
      const px = ax + abx * t;
      const pz = az + abz * t;
      const dSq = (x - px) * (x - px) + (z - pz) * (z - pz);
      if (dSq < minSq) minSq = dSq;
    }
    return Math.sqrt(minSq);
  };

  // Bounding rects for Concrete Petrol Forecourt & Concrete Truck Parking Court
  const forecourtRect = { minX: -37.5, maxX: -18.5, minZ: -96.5, maxZ: -55.5 };
  const parkingCourtRect = { minX: -71.5, maxX: -48.5, minZ: -129.0, maxZ: -49.0 };
  const yardBounds = { minX: -75, maxX: -7, minZ: -140, maxZ: -14 }; // outer clearance for trees/rocks

  const distToRect = (
    x: number,
    z: number,
    r: { minX: number; maxX: number; minZ: number; maxZ: number }
  ) => {
    const dx = Math.max(r.minX - x, 0, x - r.maxX);
    const dz = Math.max(r.minZ - z, 0, z - r.maxZ);
    return Math.hypot(dx, dz);
  };

  const getPavedPlazaDistance = (x: number, z: number) => {
    const dEnt = Math.max(0, distToPolyline(x, z, entrancePts) - 5.4);
    const dExt = Math.max(0, distToPolyline(x, z, exitPts) - 5.4);
    const dSC = Math.max(0, distToPolyline(x, z, southConnPts) - 5.4);
    const dNC = Math.max(0, distToPolyline(x, z, northConnPts) - 5.4);
    const dFore = distToRect(x, z, forecourtRect);
    const dPark = distToRect(x, z, parkingCourtRect);
    return {
      minDist: Math.min(dEnt, dExt, dSC, dNC, dFore, dPark),
      onEntrance: dEnt <= 0.4,
      onExit: dExt <= 0.4,
      onForecourt: dFore <= 0.4,
      onParking: dPark <= 0.4 || dSC <= 0.4 || dNC <= 0.4,
    };
  };

  // Solid 3D Obstacle AABBs inside the Plaza (median island, dispenser islands, station shop, warehouse)
  const plazaObstacles: { minX: number; maxX: number; minZ: number; maxZ: number }[] = [
    // Raised landscaped separator island between NH-3 and Petrol Station
    { minX: -17.1, maxX: -9.3, minZ: -96.2, maxZ: -54.8 },
    // East & West raised diesel dispenser islands (leaving 10.6m clear central drive-through!)
    { minX: -22.75, maxX: -20.85, minZ: -84.4, maxZ: -67.6 },
    { minX: -35.15, maxX: -33.25, minZ: -84.4, maxZ: -67.6 },
    // Highway Mart & Station Office building between Forecourt and Truck Parking Court
    { minX: -46.8, maxX: -39.2, minZ: -83.8, maxZ: -68.2 },
  ];

  const resolvePlazaCollision = (x: number, z: number, radius: number) => {
    let rx = x;
    let rz = z;
    let hit = false;

    for (const box of plazaObstacles) {
      const minX = box.minX - radius;
      const maxX = box.maxX + radius;
      const minZ = box.minZ - radius;
      const maxZ = box.maxZ + radius;
      if (rx > minX && rx < maxX && rz > minZ && rz < maxZ) {
        const dLeft = rx - minX;
        const dRight = maxX - rx;
        const dTop = rz - minZ;
        const dBot = maxZ - rz;
        const m = Math.min(dLeft, dRight, dTop, dBot);
        if (m === dLeft) rx = minX;
        else if (m === dRight) rx = maxX;
        else if (m === dTop) rz = minZ;
        else rz = maxZ;
        hit = true;
      }
    }

    // Outer west warehouse wall & north/south plaza fencing when inside service plaza
    if (rx < -14) {
      if (rx < -69.5) {
        rx = -69.5;
        hit = true;
      }
      if (rz < -127.5 && rx < -24) {
        rz = -127.5;
        hit = true;
      }
      if (rz > -50.5 && rx < -38) {
        rz = -50.5;
        hit = true;
      }
    }

    // Keep truck cleanly within paved curb corridor on outer entrance/exit curves
    const pCheck = getPavedPlazaDistance(rx, rz);
    if (rx < -8.2 && pCheck.minDist > 1.6) {
      // Gently steer/clamp back toward nearest paved curve center
      const dEnt = distToPolyline(rx, rz, entrancePts);
      const dExt = distToPolyline(rx, rz, exitPts);
      const pts = dEnt <= dExt ? entrancePts : exitPts;
      let bestX = rx;
      let bestZ = rz;
      let bestSq = Infinity;
      for (let i = 0; i < pts.length; i++) {
        const dSq = (rx - pts[i].x) ** 2 + (rz - pts[i].z) ** 2;
        if (dSq < bestSq) {
          bestSq = dSq;
          bestX = pts[i].x;
          bestZ = pts[i].z;
        }
      }
      const dist = Math.sqrt(bestSq) || 1;
      if (dist > 6.2) {
        rx = bestX + ((rx - bestX) / dist) * 6.2;
        rz = bestZ + ((rz - bestZ) / dist) * 6.2;
        hit = true;
      }
    }

    return { x: rx, z: rz, hit };
  };

  const parkingBays: ParkingBayDef[] = [
    {
      id: 0,
      name: 'Bay A1 — Express Forward Dock',
      x: -63,
      y: 4.0,
      z: -112,
      heading: 0, // facing -Z
      width: 5.2,
      length: 19.5,
    },
    {
      id: 1,
      name: 'Bay B2 — Reverse Freight Dock',
      x: -55,
      y: 4.0,
      z: -114,
      heading: Math.PI, // facing +Z
      width: 5.0,
      length: 19.5,
    },
    {
      id: 2,
      name: 'Bay C3 — Precision Side Depot',
      x: -61,
      y: 4.0,
      z: -62,
      heading: Math.PI / 2, // facing -X toward warehouse bay
      width: 4.9,
      length: 19.5,
    },
  ];

  // Fast spatial lookup helpers
  const getSampleByS = (s: number): RoadSample => {
    const wrapped = ((s % totalLength) + totalLength) % totalLength;
    const idx = Math.floor((wrapped / totalLength) * numSamples) % numSamples;
    return samples[idx];
  };

  // Precompute all roadside right-side lay-bys (5 Career Delivery Depots + 1 Highway Rest Area)
  const restAreaS = 2075;
  const laybyZones: { id: string; s: number; x: number; y: number; z: number; rx: number; rz: number; tx: number; tz: number; halfLen: number }[] = [];
  for (const contract of DELIVERY_CONTRACTS) {
    const smp = getSampleByS(contract.targetS);
    laybyZones.push({
      id: contract.id,
      s: smp.s,
      x: smp.x + smp.rx * 8.2,
      y: smp.y,
      z: smp.z + smp.rz * 8.2,
      rx: smp.rx,
      rz: smp.rz,
      tx: smp.tx,
      tz: smp.tz,
      halfLen: 22,
    });
  }
  {
    const rs = getSampleByS(restAreaS);
    laybyZones.push({
      id: 'highway-rest-area',
      s: rs.s,
      x: rs.x + rs.rx * 9.5,
      y: rs.y,
      z: rs.z + rs.rz * 9.5,
      rx: rs.rx,
      rz: rs.rz,
      tx: rs.tx,
      tz: rs.tz,
      halfLen: 26,
    });
  }

  const isNearLaybyS = (s: number, pad = 6): boolean => {
    for (let i = 0; i < laybyZones.length; i++) {
      let ds = Math.abs(s - laybyZones[i].s);
      if (ds > totalLength * 0.5) ds = totalLength - ds;
      if (ds <= laybyZones[i].halfLen + pad) return true;
    }
    return false;
  };

  const isNearOpenLayby = (x: number, z: number): boolean => {
    for (let i = 0; i < laybyZones.length; i++) {
      const lb = laybyZones[i];
      const dx = x - lb.x;
      const dz = z - lb.z;
      if (dx * dx + dz * dz <= (lb.halfLen + 8) * (lb.halfLen + 8)) return true;
    }
    return false;
  };

  // Precompute bridge span center/length metadata for smooth canyon carving & river placement
  const bridgeMeta = BRIDGE_SPANS.map((b) => {
    const midSmp = getSampleByS((b.startS + b.endS) * 0.5);
    const halfSpan = (b.endS - b.startS) * 0.5;
    return { ...b, midSmp, halfSpan };
  });

  const findClosestRoadSample = (x: number, z: number, hintIdx?: number) => {
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintIdx !== undefined) {
      // Search local window ±36 samples first
      for (let d = -36; d <= 36; d++) {
        const idx = (hintIdx + d + numSamples) % numSamples;
        const smp = samples[idx];
        const dx = x - smp.x;
        const dz = z - smp.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = idx;
        }
      }
    }

    if (bestDistSq > 750) {
      const exact = findExactClosestRoadSample(x, z);
      return exact;
    }

    const smp = samples[bestIdx];
    const dx = x - smp.x;
    const dz = z - smp.z;
    const lateralOffset = dx * smp.rx + dz * smp.rz;
    return { sample: smp, index: bestIdx, lateralOffset, distSq: bestDistSq };
  };

  // Procedural Himalayan mountain valley elevation function (rolling green valleys + towering alpine flanks)
  const rawTerrainHeight = (x: number, z: number): number => {
    const ridge1 = Math.sin(x * 0.0058 + 0.6) * Math.cos(z * 0.0052 - 0.35) * 32;
    const ridge2 = Math.sin(x * 0.013 - z * 0.0105) * 15;
    const detail = Math.cos(x * 0.029 + z * 0.024) * 3.8;
    // Grand outer Himalayan mountain rim encircling the entire highway valley
    const cx = x - 180;
    const cz = z + 45;
    const distFromCenter = Math.hypot(cx, cz);
    const outerRim = Math.max(0, (distFromCenter - 495) * 0.36);
    // Majestic central Himalayan peak rising cleanly in the center of the loop (well clear of the road!)
    const innerPeak = Math.exp(-((x - 195) * (x - 195) + (z + 40) * (z + 40)) / 34000) * 86;
    // River gorge carving beneath Sutlej Truss Bridge & Beas Gorge Viaduct
    const b1 = bridgeMeta[0].midSmp;
    const sutlejDist = Math.abs((x - b1.x) * b1.tx + (z - b1.z) * b1.tz);
    const sutlejCarve = Math.exp(-(sutlejDist * sutlejDist) / 5200) * -28;
    const b2 = bridgeMeta[1].midSmp;
    const beasDist = Math.abs((x - b2.x) * b2.tx + (z - b2.z) * b2.tz);
    const beasCarve = Math.exp(-(beasDist * beasDist) / 2600) * -14;
    return 14 + ridge1 + ridge2 + detail + outerRim + innerPeak + sutlejCarve + beasCarve;
  };

  // Guaranteed road-safe layered terrain heightfield:
  // 1) Carves a continuous 44m-wide corridor (22m each side) strictly BELOW road deck (smp.y - 0.65m)
  //    along the ENTIRE 2,428m highway spline INCLUDING all 3 tunnels and bridge approaches.
  // 2) Flattens Petrol Plaza / Freight Yard / Slip Roads and all 6 roadside Lay-Bys strictly DOWNWARD
  //    against the road-carved height (NEVER blending back up to raw mountain height across the road!).
  // 3) Enforces a final hard ceiling (smp.y - 0.55m) everywhere within 22m of the highway centerline,
  //    making it mathematically impossible for any 9m terrain triangle to intersect or block the road.
  const sampleTerrainHeight = (x: number, z: number): number => {
    const closest = findExactClosestRoadSample(x, z);
    const dist = Math.sqrt(closest.distSq);
    const smp = closest.sample;
    const baseH = rawTerrainHeight(x, z);

    // Step 1: Primary Highway Road Corridor & Bridge Canyon Carve
    const flatClearHalf = smp.width * 0.5 + 14.0; // 8.0 + 14.0 = 22.0m each side (44m clear valley floor!)
    const roadBedY = smp.y - 0.65;
    let h = baseH;

    if (smp.isBridge) {
      let carvedBridge = false;
      for (let i = 0; i < bridgeMeta.length; i++) {
        const bm = bridgeMeta[i];
        if (smp.s >= bm.startS && smp.s <= bm.endS) {
          const edgeDist = Math.min(smp.s - bm.startS, bm.endS - smp.s);
          const ramp = THREE.MathUtils.smoothstep(edgeDist, 0, 26);
          const targetCanyonY = roadBedY - bm.canyonDrop * ramp;
          if (dist <= 24) {
            h = targetCanyonY;
          } else if (dist < 62) {
            const t = (dist - 24) / 38;
            const sm = t * t * (3 - 2 * t);
            h = THREE.MathUtils.lerp(targetCanyonY, baseH, sm);
          }
          carvedBridge = true;
          break;
        }
      }
      if (!carvedBridge && dist <= flatClearHalf) {
        h = roadBedY;
      }
    } else if (dist <= flatClearHalf) {
      h = roadBedY;
    } else if (dist < flatClearHalf + 50) {
      const t = (dist - flatClearHalf) / 50;
      const smooth = t * t * (3 - 2 * t);
      const flankBoost = smp.isTunnel
        ? Math.sin(t * Math.PI) * 16 + t * 14
        : Math.max(0, (smp.y - 12) * 0.25) * smooth;
      h = THREE.MathUtils.lerp(roadBedY, baseH + flankBoost, smooth);
    }

    // Step 2: Flatten the entire connected IndianOil Petrol Station, Slip Roads & Truck Loading Yard plateau (strictly downward vs h!)
    if (
      x >= yardBounds.minX - 34 &&
      x <= yardBounds.maxX + 20 &&
      z >= yardBounds.minZ - 34 &&
      z <= yardBounds.maxZ + 34
    ) {
      const plazaDist = distToRect(x, z, { minX: -78, maxX: -8, minZ: -136, maxZ: -16 });
      const yardFloorY = yardCenter.y - 0.22;
      if (plazaDist <= 3.0) {
        h = Math.min(h, yardFloorY);
      } else if (plazaDist < 28) {
        const blend = (plazaDist - 3.0) / 25.0;
        const s = blend * blend * (3 - 2 * blend);
        h = Math.min(h, THREE.MathUtils.lerp(yardFloorY, h, s));
      }
    }

    // Step 3: Flatten all 5 Career Delivery Depots & Highway Rest Area Lay-Bys (strictly downward vs h!)
    for (let i = 0; i < laybyZones.length; i++) {
      const lb = laybyZones[i];
      const dx = x - lb.x;
      const dz = z - lb.z;
      const along = Math.abs(dx * lb.tx + dz * lb.tz);
      const across = Math.abs(dx * lb.rx + dz * lb.rz);
      if (along < lb.halfLen + 18 && across < 26) {
        const padDist = Math.max(along - (lb.halfLen + 1), across - 11.0, 0);
        const padFloorY = lb.y - 0.24;
        if (padDist <= 0.5) {
          h = Math.min(h, padFloorY);
        } else if (padDist < 18) {
          const t = (padDist - 0.5) / 17.5;
          const sm = t * t * (3 - 2 * t);
          h = Math.min(h, THREE.MathUtils.lerp(padFloorY, h, sm));
        }
      }
    }

    // Step 4: Absolute hard ceiling invariant — NO terrain vertex within 22m of the highway can EVER touch the road!
    if (!smp.isBridge && dist <= flatClearHalf) {
      h = Math.min(h, smp.y - 0.55);
    }

    return h;
  };

  // Unified off-road clearance validator so ZERO trees, rocks, grass, or houses can EVER block the road!
  const isSafeOffRoad = (x: number, z: number, minRoadCenterDist: number): boolean => {
    // Keep Freight Yard, IndianOil Petrol Station & Slip Roads completely clear
    if (
      x >= yardBounds.minX - 10 &&
      x <= yardBounds.maxX + 10 &&
      z >= yardBounds.minZ - 10 &&
      z <= yardBounds.maxZ + 10
    ) {
      return false;
    }
    // Keep all 5 Delivery Depots & Highway Rest Area clear
    for (let i = 0; i < laybyZones.length; i++) {
      const lb = laybyZones[i];
      const dSq = (x - lb.x) * (x - lb.x) + (z - lb.z) * (z - lb.z);
      if (dSq < (lb.halfLen + 10) * (lb.halfLen + 10)) return false;
    }
    // Exact global distance check against ALL 1,120 highway samples
    const closest = findExactClosestRoadSample(x, z);
    if (closest.distSq < minRoadCenterDist * minRoadCenterDist) return false;
    // Extra portal clearance near tunnel entrances/exits
    if (closest.sample.isTunnel && closest.distSq < (minRoadCenterDist + 10) * (minRoadCenterDist + 10)) {
      return false;
    }
    return true;
  };

  // Smooth linearly-interpolated road height lookup (eliminates discrete sample step bumps!)
  const getGroundHeightAt = (x: number, z: number, hintIdx?: number) => {
    const closest = findClosestRoadSample(x, z, hintIdx);
    // Check if truck is on the connected Petrol Station Slip Roads, Forecourt, or Parking Court
    if (x < -8.0 && x > -76 && z < -13 && z > -141) {
      const pInfo = getPavedPlazaDistance(x, z);
      const zoneLabel = pInfo.onForecourt
        ? 'IndianOil NH-3 Diesel Pump'
        : pInfo.onEntrance
        ? 'Petrol Pump Entrance Road'
        : pInfo.onExit
        ? 'Petrol Pump Exit Road'
        : 'Himalayan Truck Loading Yard';
      return {
        height: yardCenter.y,
        onYard: true,
        zoneLabel,
        roadSample: closest.sample,
        roadIndex: closest.index,
        lateralOffset: closest.lateralOffset,
      };
    }

    const smp = closest.sample;
    const roadSnapHalf = smp.width * 0.5 + 4.8;
    if (
      Math.abs(closest.lateralOffset) <= roadSnapHalf &&
      closest.distSq <= (roadSnapHalf + 2.5) * (roadSnapHalf + 2.5)
    ) {
      // Project onto local spline tangent to smoothly interpolate height between adjacent samples
      const along = (x - smp.x) * smp.tx + (z - smp.z) * smp.tz;
      const frac = THREE.MathUtils.clamp(along / stepDist, -0.5, 0.5);
      const neighborIdx =
        frac >= 0
          ? (closest.index + 1) % numSamples
          : (closest.index - 1 + numSamples) % numSamples;
      const smoothY = THREE.MathUtils.lerp(smp.y, samples[neighborIdx].y, Math.abs(frac));
      return {
        height: smoothY,
        onYard: false,
        zoneLabel: null,
        roadSample: smp,
        roadIndex: closest.index,
        lateralOffset: closest.lateralOffset,
      };
    }
    return {
      height: sampleTerrainHeight(x, z),
      onYard: false,
      zoneLabel: null,
      roadSample: smp,
      roadIndex: closest.index,
      lateralOffset: closest.lateralOffset,
    };
  };

  // ---------------------------------------------------
  // 1. CONTINUOUS 16m WIDE PHOTOREALISTIC PBR ASPHALT HIGHWAY + ROADBED EMBANKMENT
  // ---------------------------------------------------
  const roadPBR = createRoadPBRTextures(maxAnisotropy);
  const roadMaterial = new THREE.MeshPhysicalMaterial({
    map: roadPBR.map,
    bumpMap: roadPBR.bumpMap,
    bumpScale: 0.032,
    roughnessMap: roadPBR.roughnessMap,
    roughness: 0.86,
    metalness: 0.06,
    clearcoat: 0.0,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const roadPos: number[] = [];
  const roadNorm: number[] = [];
  const roadUv: number[] = [];
  const roadIndices: number[] = [];

  for (let i = 0; i <= numSamples; i++) {
    const smp = samples[i % numSamples];
    const half = smp.width * 0.5;
    const vCoord = (i / numSamples) * (totalLength / 15);

    // Left edge (slightly elevated +0.04m cleanly above roadbed so terrain NEVER clips)
    roadPos.push(smp.x - smp.rx * half, smp.y + 0.04, smp.z - smp.rz * half);
    roadNorm.push(0, 1, 0);
    roadUv.push(0, vCoord);

    // Right edge
    roadPos.push(smp.x + smp.rx * half, smp.y + 0.04, smp.z + smp.rz * half);
    roadNorm.push(0, 1, 0);
    roadUv.push(1, vCoord);

    if (i < numSamples) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      roadIndices.push(a, b, c, b, d, c);
    }
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
  roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(roadNorm, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUv, 2));
  roadGeo.setIndex(roadIndices);
  roadGeo.computeVertexNormals();

  const roadMesh = new THREE.Mesh(roadGeo, roadMaterial);
  roadMesh.receiveShadow = true;
  worldGroup.add(roadMesh);

  // Continuous Paved Gravel Shoulders + Graded Stone Roadbed Embankment Skirt (prevents floating road edges!)
  const shoulderMat = new THREE.MeshStandardMaterial({
    color: 0x5c5448,
    roughness: 0.95,
    metalness: 0.02,
  });
  const embankmentMat = new THREE.MeshStandardMaterial({
    color: 0x4b4a44,
    roughness: 0.96,
    metalness: 0.02,
  });

  const buildHighwayShoulderAndSkirt = (side: -1 | 1) => {
    const sPos: number[] = [];
    const sIndices: number[] = [];
    const ePos: number[] = [];
    const eIndices: number[] = [];
    let sIdx = 0;
    let eIdx = 0;

    for (let i = 0; i < numSamples; i++) {
      const s0 = samples[i];
      const s1 = samples[(i + 1) % numSamples];
      if (s0.isBridge || s0.isTunnel || s1.isBridge || s1.isTunnel) continue;
      // Leave clean open junctions on West (-1) side for IndianOil Petrol Station Entrance & Exit Slip Roads
      if (
        side === -1 &&
        s0.x < 10 &&
        s0.x > -15 &&
        ((s0.z < -13 && s0.z > -50) || (s0.z < -104 && s0.z > -142))
      ) {
        continue;
      }
      // Leave open smooth transition on East (+1) side for Delivery Depots & Highway Rest Area
      if (side === 1 && isNearLaybyS(s0.s, 2)) continue;

      const inOff = s0.width * 0.5 - 0.12;
      const midOff = s0.width * 0.5 + 2.8;
      const skirtOff = s0.width * 0.5 + 7.2;

      sPos.push(
        s0.x + s0.rx * side * inOff, s0.y + 0.02, s0.z + s0.rz * side * inOff,
        s0.x + s0.rx * side * midOff, s0.y - 0.36, s0.z + s0.rz * side * midOff,
        s1.x + s1.rx * side * inOff, s1.y + 0.02, s1.z + s1.rz * side * inOff,
        s1.x + s1.rx * side * midOff, s1.y - 0.36, s1.z + s1.rz * side * midOff
      );
      if (side === 1) {
        sIndices.push(sIdx, sIdx + 1, sIdx + 2, sIdx + 1, sIdx + 3, sIdx + 2);
      } else {
        sIndices.push(sIdx, sIdx + 2, sIdx + 1, sIdx + 1, sIdx + 2, sIdx + 3);
      }
      sIdx += 4;

      ePos.push(
        s0.x + s0.rx * side * midOff, s0.y - 0.36, s0.z + s0.rz * side * midOff,
        s0.x + s0.rx * side * skirtOff, s0.y - 2.1, s0.z + s0.rz * side * skirtOff,
        s1.x + s1.rx * side * midOff, s1.y - 0.36, s1.z + s1.rz * side * midOff,
        s1.x + s1.rx * side * skirtOff, s1.y - 2.1, s1.z + s1.rz * side * skirtOff
      );
      if (side === 1) {
        eIndices.push(eIdx, eIdx + 1, eIdx + 2, eIdx + 1, eIdx + 3, eIdx + 2);
      } else {
        eIndices.push(eIdx, eIdx + 2, eIdx + 1, eIdx + 1, eIdx + 2, eIdx + 3);
      }
      eIdx += 4;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
    geo.setIndex(sIndices);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, shoulderMat);
    m.receiveShadow = true;
    worldGroup.add(m);

    const eGeo = new THREE.BufferGeometry();
    eGeo.setAttribute('position', new THREE.Float32BufferAttribute(ePos, 3));
    eGeo.setIndex(eIndices);
    eGeo.computeVertexNormals();
    const em = new THREE.Mesh(eGeo, embankmentMat);
    em.receiveShadow = true;
    worldGroup.add(em);
  };
  buildHighwayShoulderAndSkirt(-1);
  buildHighwayShoulderAndSkirt(1);

  // ---------------------------------------------------
  // 2. HIGH-RESOLUTION HIMALAYAN MOUNTAIN TERRAIN + 2 SHIMMERING RIVERS
  // ---------------------------------------------------
  const terrainTex = createTerrainTexture(maxAnisotropy);
  const terrainMat = new THREE.MeshStandardMaterial({
    map: terrainTex,
    roughness: 0.94,
    metalness: 0.02,
    vertexColors: true,
  });

  const terrainSize = 1800;
  const terrainSegs = 200; // 9.0m cells — strictly narrower than 39m flat road trough (zero terrain poke-through!)
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const colorValley = new THREE.Color('#34522c');
  const colorAlpine = new THREE.Color('#53693f');
  const colorGranite = new THREE.Color('#6b645c');
  const colorSnow = new THREE.Color('#e2e9f2');
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i) + 180;
    const vz = posAttr.getZ(i) - 45;
    posAttr.setX(i, vx);
    posAttr.setZ(i, vz);
    const vy = sampleTerrainHeight(vx, vz);
    posAttr.setY(i, vy);

    if (vy < 16) {
      tmpColor.copy(colorValley).lerp(colorAlpine, Math.max(0, (vy + 4) / 20));
    } else if (vy < 48) {
      tmpColor.copy(colorAlpine).lerp(colorGranite, (vy - 16) / 32);
    } else if (vy < 86) {
      tmpColor.copy(colorGranite).lerp(colorSnow, Math.min(1, (vy - 48) / 38));
    } else {
      tmpColor.copy(colorSnow);
    }
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  worldGroup.add(terrainMesh);

  // Shimmering Reflective Himalayan Rivers beneath BOTH Bridges (Sutlej River & Beas Glacial Stream)
  const riverMat = new THREE.MeshPhysicalMaterial({
    color: 0x155d78,
    roughness: 0.12,
    metalness: 0.34,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.5,
  });

  // River 1: Sutlej Gorge River under Sutlej Truss Bridge
  const sutlejMid = bridgeMeta[0].midSmp;
  const sutlejRiver = new THREE.Mesh(new THREE.PlaneGeometry(360, 125), riverMat);
  sutlejRiver.rotation.x = -Math.PI / 2;
  sutlejRiver.rotation.z = Math.atan2(sutlejMid.tz, sutlejMid.tx);
  sutlejRiver.position.set(sutlejMid.x, sutlejMid.y - 19.5, sutlejMid.z);
  worldGroup.add(sutlejRiver);

  // River 2: Beas Glacial Mountain Stream under Beas Gorge Viaduct
  const beasMid = bridgeMeta[1].midSmp;
  const beasRiver = new THREE.Mesh(new THREE.PlaneGeometry(240, 68), riverMat);
  beasRiver.rotation.x = -Math.PI / 2;
  beasRiver.rotation.z = Math.atan2(beasMid.tz, beasMid.tx);
  beasRiver.position.set(beasMid.x, beasMid.y - 7.8, beasMid.z);
  worldGroup.add(beasRiver);

  // ---------------------------------------------------
  // 3. TWO ICONIC BRIDGES (SUTLEJ STEEL TRUSS BRIDGE + BEAS GORGE VIADUCT)
  // ---------------------------------------------------
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x3b4d63,
    roughness: 0.44,
    metalness: 0.74,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.85,
    metalness: 0.05,
  });

  const deckSlabGeo = new THREE.BoxGeometry(roadWidth + 1.8, 1.15, 16.5);
  const trussColGeo = new THREE.BoxGeometry(0.46, 7.6, 0.46);
  const trussRailGeo = new THREE.BoxGeometry(0.32, 1.15, 29.0);
  const trussChordGeo = new THREE.BoxGeometry(0.44, 0.44, 29.0);
  const trussDiagGeo = new THREE.BoxGeometry(0.28, 9.2, 0.28);
  const trussBeamGeo = new THREE.BoxGeometry(roadWidth + 1.8, 0.46, 0.46);
  const pierGeo = new THREE.CylinderGeometry(1.15, 1.5, 28, 10);
  const viaductParapetGeo = new THREE.BoxGeometry(0.42, 1.15, 16.5);
  const viaductPierGeo = new THREE.BoxGeometry(1.5, 14, 1.5);

  for (const bm of bridgeMeta) {
    const bSamples = samples.filter((s) => s.s >= bm.startS && s.s <= bm.endS);
    for (let i = 0; i < bSamples.length; i += 6) {
      const s = bSamples[i];
      const yaw = Math.atan2(-s.tx, -s.tz);

      const deck = new THREE.Mesh(deckSlabGeo, concreteMat);
      deck.position.set(s.x, s.y - 0.56, s.z);
      deck.rotation.y = yaw;
      worldGroup.add(deck);

      if (bm.style === 'truss' && i % 12 === 0) {
        const bayGroup = new THREE.Group();
        bayGroup.position.set(s.x, s.y, s.z);
        bayGroup.rotation.y = yaw;

        for (const side of [-1, 1]) {
          const col = new THREE.Mesh(trussColGeo, steelMat);
          col.position.set(side * (roadWidth * 0.5 + 0.55), 3.8, 0);
          bayGroup.add(col);

          const rail = new THREE.Mesh(trussRailGeo, steelMat);
          rail.position.set(side * (roadWidth * 0.5 + 0.5), 0.85, 0);
          bayGroup.add(rail);

          const topChord = new THREE.Mesh(trussChordGeo, steelMat);
          topChord.position.set(side * (roadWidth * 0.5 + 0.55), 7.6, 0);
          bayGroup.add(topChord);

          const diag = new THREE.Mesh(trussDiagGeo, steelMat);
          diag.position.set(side * (roadWidth * 0.5 + 0.55), 3.8, 6.8);
          diag.rotation.x = 0.62;
          bayGroup.add(diag);
        }

        const beam = new THREE.Mesh(trussBeamGeo, steelMat);
        beam.position.set(0, 7.6, 0);
        bayGroup.add(beam);

        for (const side of [-4.8, 4.8]) {
          const pier = new THREE.Mesh(pierGeo, concreteMat);
          pier.position.set(side, -14.5, 0);
          bayGroup.add(pier);
        }

        worldGroup.add(bayGroup);
      } else if (bm.style === 'viaduct') {
        const vGroup = new THREE.Group();
        vGroup.position.set(s.x, s.y, s.z);
        vGroup.rotation.y = yaw;

        for (const side of [-1, 1]) {
          const parapet = new THREE.Mesh(viaductParapetGeo, concreteMat);
          parapet.position.set(side * (roadWidth * 0.5 + 0.55), 0.58, 0);
          vGroup.add(parapet);
        }
        if (i % 12 === 0) {
          for (const side of [-5.2, 5.2]) {
            const pier = new THREE.Mesh(viaductPierGeo, concreteMat);
            pier.position.set(side, -7.5, 0);
            vGroup.add(pier);
          }
        }
        worldGroup.add(vGroup);
      }
    }
  }

  // ---------------------------------------------------
  // 4. THREE REALISTIC ILLUMINATED MOUNTAIN TUNNELS (CONTINUOUS ARCHES + OPEN PORTALS)
  // ---------------------------------------------------
  const rockTex = createRockTexture(maxAnisotropy);
  const tunnelVaultTex = createTunnelVaultTexture(maxAnisotropy);
  const tunnelVaultMat = new THREE.MeshStandardMaterial({
    map: tunnelVaultTex,
    roughness: 0.82,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const tunnelOverburdenMat = new THREE.MeshStandardMaterial({
    map: rockTex,
    color: 0x5d5a52,
    roughness: 0.94,
    metalness: 0.02,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  const tunnelPortalMat = new THREE.MeshStandardMaterial({
    color: 0x8f99a6,
    roughness: 0.78,
    metalness: 0.08,
  });
  const tunnelLampMat = new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    emissive: 0xffc259,
    emissiveIntensity: 3.1,
    roughness: 0.15,
  });
  const tunnelWallReflectorMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const tunnelRoadStripMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfde68a,
    emissiveIntensity: 1.25,
    roughness: 0.3,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const tunnelArrowGreenMat = new THREE.MeshStandardMaterial({
    color: 0x4ade80,
    emissive: 0x22c55e,
    emissiveIntensity: 2.6,
    roughness: 0.2,
  });

  // Dynamic camera/player-tracked tunnel PointLight pool (max 2 active lights for high Android FPS!)
  const tunnelLightPoints: THREE.PointLight[] = [];
  const tunnelLampPositions: THREE.Vector3[] = [];
  if (!isSoftwareGl) {
    for (let k = 0; k < 2; k++) {
      const pt = new THREE.PointLight(0xffcf87, 0, 62, 1.3);
      pt.position.set(0, -100, 0);
      worldGroup.add(pt);
      tunnelLightPoints.push(pt);
    }
  }

  const tunnelLampTransforms: { x: number; y: number; z: number; yaw: number }[] = [];
  const tunnelReflectorTransforms: { x: number; y: number; z: number; yaw: number }[] = [];
  const tunnelLaneStripTransforms: { x: number; y: number; z: number; yaw: number }[] = [];

  for (const tSpan of TUNNEL_SPANS) {
    // Collect ordered consecutive road samples belonging to this tunnel
    const tIndices: number[] = [];
    for (let i = 0; i < numSamples; i++) {
      if (samples[i].s >= tSpan.startS && samples[i].s <= tSpan.endS) {
        tIndices.push(i);
      }
    }
    if (tIndices.length < 4) continue;

    // 4A. Continuous Extruded Arched Concrete/Rock Inner Vault (radius 9.5m, crown height 10.0m)
    const archSegs = 16;
    const archRadius = 9.5;
    const archSpringY = 0.55;
    const vPos: number[] = [];
    const vUv: number[] = [];
    const vIdx: number[] = [];

    for (let r = 0; r < tIndices.length; r++) {
      const smp = samples[tIndices[r]];
      const vCoord = (r * stepDist) / 14;
      for (let a = 0; a <= archSegs; a++) {
        const uFrac = a / archSegs; // 0 = left wall, 0.5 = crown, 1 = right wall
        const theta = Math.PI - uFrac * Math.PI; // PI -> 0
        const lat = Math.cos(theta) * archRadius;
        const elev = archSpringY + Math.sin(theta) * archRadius;
        vPos.push(smp.x + smp.rx * lat, smp.y + elev, smp.z + smp.rz * lat);
        vUv.push(uFrac, vCoord);
      }
      if (r < tIndices.length - 1) {
        const rowA = r * (archSegs + 1);
        const rowB = (r + 1) * (archSegs + 1);
        for (let a = 0; a < archSegs; a++) {
          vIdx.push(rowA + a, rowB + a, rowA + a + 1);
          vIdx.push(rowA + a + 1, rowB + a, rowB + a + 1);
        }
      }
    }

    const vaultGeo = new THREE.BufferGeometry();
    vaultGeo.setAttribute('position', new THREE.Float32BufferAttribute(vPos, 3));
    vaultGeo.setAttribute('uv', new THREE.Float32BufferAttribute(vUv, 2));
    vaultGeo.setIndex(vIdx);
    vaultGeo.computeVertexNormals();
    worldGroup.add(new THREE.Mesh(vaultGeo, tunnelVaultMat));

    // 4B. Continuous Raised Concrete Side Curbs inside the tunnel (±8.55m, leaving full 16m road clear!)
    for (const side of [-1, 1] as const) {
      const cPos: number[] = [];
      const cIdx: number[] = [];
      let ci = 0;
      const inLat = side * 8.18;
      const outLat = side * 9.35;
      for (let r = 0; r < tIndices.length - 1; r++) {
        const s0 = samples[tIndices[r]];
        const s1 = samples[tIndices[r + 1]];
        // Inner vertical curb face + top walkway face
        cPos.push(
          s0.x + s0.rx * inLat, s0.y, s0.z + s0.rz * inLat,
          s0.x + s0.rx * inLat, s0.y + 0.95, s0.z + s0.rz * inLat,
          s1.x + s1.rx * inLat, s1.y, s1.z + s1.rz * inLat,
          s1.x + s1.rx * inLat, s1.y + 0.95, s1.z + s1.rz * inLat
        );
        cIdx.push(ci, ci + 1, ci + 2, ci + 1, ci + 3, ci + 2);
        ci += 4;
        cPos.push(
          s0.x + s0.rx * inLat, s0.y + 0.95, s0.z + s0.rz * inLat,
          s0.x + s0.rx * outLat, s0.y + 0.95, s0.z + s0.rz * outLat,
          s1.x + s1.rx * inLat, s1.y + 0.95, s1.z + s1.rz * inLat,
          s1.x + s1.rx * outLat, s1.y + 0.95, s1.z + s1.rz * outLat
        );
        cIdx.push(ci, ci + 1, ci + 2, ci + 1, ci + 3, ci + 2);
        ci += 4;
      }
      const cGeo = new THREE.BufferGeometry();
      cGeo.setAttribute('position', new THREE.Float32BufferAttribute(cPos, 3));
      cGeo.setIndex(cIdx);
      cGeo.computeVertexNormals();
      worldGroup.add(new THREE.Mesh(cGeo, concreteMat));
    }

    // 4C. Sculpted Rocky Mountain Ridge Overburden Shell (strictly ABOVE arch y >= smp.y + 10.6m,
    // starting 1 sample inside entrance & ending 1 sample before exit so BOTH portals stay 100% OPEN!)
    const overProfile: [number, number][] = [
      [-44, -9.0],
      [-26, 4.5],
      [-14, 13.5],
      [-7.5, 22.0],
      [0, 31.0],
      [7.5, 22.5],
      [14, 13.5],
      [26, 4.5],
      [44, -9.0],
    ];
    const pCols = overProfile.length;
    const oPos: number[] = [];
    const oCol: number[] = [];
    const oUv: number[] = [];
    const oIdx: number[] = [];
    const startR = 1;
    const endR = tIndices.length - 2;
    const rowCount = endR - startR + 1;

    if (rowCount >= 2) {
      for (let rr = 0; rr < rowCount; rr++) {
        const r = startR + rr;
        const smp = samples[tIndices[r]];
        const alongFrac = rr / Math.max(1, rowCount - 1);
        // Arch smoothly rises from portal roof (y+11m) up to majestic 32m mountain crest over tunnel middle
        const ridgeEnvelope = 0.35 + Math.sin(alongFrac * Math.PI) * 0.85;

        for (let c = 0; c < pCols; c++) {
          const [lat, baseH] = overProfile[c];
          const rockNoise = Math.sin(r * 0.72 + c * 1.9) * 2.2 + Math.cos(r * 0.35 - c * 1.1) * 1.6;
          let yOff: number;
          if (Math.abs(lat) < 10) {
            yOff = Math.max(10.8, baseH * ridgeEnvelope + rockNoise);
          } else if (baseH > 0) {
            yOff = baseH * (0.55 + ridgeEnvelope * 0.55) + rockNoise * 0.8;
          } else {
            yOff = baseH;
          }
          const worldY = smp.y + yOff;
          oPos.push(smp.x + smp.rx * lat, worldY, smp.z + smp.rz * lat);
          oUv.push(c / (pCols - 1), rr * 0.35);

          // Blend alpine foliage -> grey Himalayan granite -> snow dusting at ridge top
          if (yOff < 8) tmpColor.copy(colorAlpine);
          else if (yOff < 24) tmpColor.copy(colorGranite);
          else tmpColor.copy(colorGranite).lerp(colorSnow, Math.min(0.65, (yOff - 24) / 14));
          oCol.push(tmpColor.r, tmpColor.g, tmpColor.b);
        }

        if (rr < rowCount - 1) {
          const rA = rr * pCols;
          const rB = (rr + 1) * pCols;
          for (let c = 0; c < pCols - 1; c++) {
            oIdx.push(rA + c, rB + c, rA + c + 1);
            oIdx.push(rA + c + 1, rB + c, rB + c + 1);
          }
        }
      }

      const oGeo = new THREE.BufferGeometry();
      oGeo.setAttribute('position', new THREE.Float32BufferAttribute(oPos, 3));
      oGeo.setAttribute('color', new THREE.Float32BufferAttribute(oCol, 3));
      oGeo.setAttribute('uv', new THREE.Float32BufferAttribute(oUv, 2));
      oGeo.setIndex(oIdx);
      oGeo.computeVertexNormals();
      worldGroup.add(new THREE.Mesh(oGeo, tunnelOverburdenMat));
    }

    // 4D. Collect Ceiling Light Fixtures, Side Wall Reflectors & Bright Reflective Road Markings
    for (let r = 2; r < tIndices.length - 1; r++) {
      const smp = samples[tIndices[r]];
      const yaw = Math.atan2(-smp.tx, -smp.tz);

      if (r % 5 === 0) {
        const lx = smp.x;
        const ly = smp.y + 9.45;
        const lz = smp.z;
        tunnelLampTransforms.push({ x: lx, y: ly, z: lz, yaw });
        tunnelLampPositions.push(new THREE.Vector3(lx, ly - 1.1, lz));
      }
      if (r % 4 === 0) {
        for (const side of [-1, 1]) {
          tunnelReflectorTransforms.push({
            x: smp.x + smp.rx * side * 8.22,
            y: smp.y + 1.35,
            z: smp.z + smp.rz * side * 8.22,
            yaw,
          });
        }
      }
      if (r % 3 === 0) {
        tunnelLaneStripTransforms.push({
          x: smp.x,
          y: smp.y + 0.068,
          z: smp.z,
          yaw,
        });
      }
    }

    // 4E. Reinforced Concrete Entrance & Exit Tunnel Portals with Illuminated Nameplates
    const portalSignTex = createSignTexture(tSpan.name, tSpan.subtitle, '#0f3d2e', maxAnisotropy);
    const portalSignMat = new THREE.MeshStandardMaterial({
      map: portalSignTex,
      emissive: 0xffffff,
      emissiveMap: portalSignTex,
      emissiveIntensity: 0.35,
      roughness: 0.32,
    });

    const buildPortalFace = (smp: RoadSample, flipDir: boolean) => {
      const pGrp = new THREE.Group();
      pGrp.position.set(smp.x, smp.y, smp.z);
      pGrp.rotation.y = Math.atan2(-smp.tx, -smp.tz) + (flipDir ? Math.PI : 0);

      // Left & right thick concrete portal buttresses outside the road width (±10.4m)
      for (const side of [-1, 1]) {
        const buttress = new THREE.Mesh(new THREE.BoxGeometry(2.8, 12.6, 3.0), tunnelPortalMat);
        buttress.position.set(side * 10.6, 6.2, 0);
        pGrp.add(buttress);

        // Flared stone retaining wing walls sealing cleanly into mountain slopes
        const wing = new THREE.Mesh(new THREE.BoxGeometry(6.8, 7.2, 1.4), tunnelPortalMat);
        wing.position.set(side * 14.4, 3.4, 1.5);
        wing.rotation.y = side * -0.42;
        pGrp.add(wing);
      }

      // Upper concrete lintel spandrel header strictly ABOVE the 9.6m arch opening
      const header = new THREE.Mesh(new THREE.BoxGeometry(24.0, 3.8, 3.2), tunnelPortalMat);
      header.position.set(0, 11.4, 0);
      pGrp.add(header);

      // Illuminated Tunnel Nameplate facing oncoming traffic
      const nameBoard = new THREE.Mesh(new THREE.BoxGeometry(11.4, 2.1, 0.22), [
        tunnelPortalMat,
        tunnelPortalMat,
        tunnelPortalMat,
        tunnelPortalMat,
        portalSignMat,
        portalSignMat,
      ]);
      nameBoard.position.set(0, 11.4, 1.7);
      pGrp.add(nameBoard);

      // Glowing Green Open-Lane Overhead Signals for Left & Right Lanes
      for (const lx of [-4.0, 4.0]) {
        const signal = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 0.2), tunnelArrowGreenMat);
        signal.position.set(lx, 9.75, 1.65);
        pGrp.add(signal);
      }

      worldGroup.add(pGrp);
    };

    buildPortalFace(samples[tIndices[0]], false);
    buildPortalFace(samples[tIndices[tIndices.length - 1]], true);
  }

  // Batched InstancedMesh for ALL Tunnel Ceiling Lights, Side Wall Reflectors & Center Lane Markers
  const tDummy = new THREE.Object3D();
  if (tunnelLampTransforms.length > 0) {
    const tLampGeo = new THREE.BoxGeometry(1.75, 0.2, 0.62);
    const tLampInst = new THREE.InstancedMesh(tLampGeo, tunnelLampMat, tunnelLampTransforms.length);
    tunnelLampTransforms.forEach((tr, idx) => {
      tDummy.position.set(tr.x, tr.y, tr.z);
      tDummy.rotation.set(0, tr.yaw, 0);
      tDummy.scale.set(1, 1, 1);
      tDummy.updateMatrix();
      tLampInst.setMatrixAt(idx, tDummy.matrix);
    });
    tLampInst.instanceMatrix.needsUpdate = true;
    tLampInst.computeBoundingSphere();
    worldGroup.add(tLampInst);
  }

  if (tunnelReflectorTransforms.length > 0) {
    const tRefGeo = new THREE.BoxGeometry(0.14, 0.28, 0.72);
    const tRefInst = new THREE.InstancedMesh(tRefGeo, tunnelWallReflectorMat, tunnelReflectorTransforms.length);
    tunnelReflectorTransforms.forEach((tr, idx) => {
      tDummy.position.set(tr.x, tr.y, tr.z);
      tDummy.rotation.set(0, tr.yaw, 0);
      tDummy.scale.set(1, 1, 1);
      tDummy.updateMatrix();
      tRefInst.setMatrixAt(idx, tDummy.matrix);
    });
    tRefInst.instanceMatrix.needsUpdate = true;
    tRefInst.computeBoundingSphere();
    worldGroup.add(tRefInst);
  }

  if (tunnelLaneStripTransforms.length > 0) {
    const tStripGeo = new THREE.PlaneGeometry(0.28, 3.2);
    tStripGeo.rotateX(-Math.PI / 2);
    const tStripInst = new THREE.InstancedMesh(tStripGeo, tunnelRoadStripMat, tunnelLaneStripTransforms.length);
    tunnelLaneStripTransforms.forEach((tr, idx) => {
      tDummy.position.set(tr.x, tr.y, tr.z);
      tDummy.rotation.set(0, tr.yaw, 0);
      tDummy.scale.set(1, 1, 1);
      tDummy.updateMatrix();
      tStripInst.setMatrixAt(idx, tDummy.matrix);
    });
    tStripInst.instanceMatrix.needsUpdate = true;
    tStripInst.computeBoundingSphere();
    worldGroup.add(tStripInst);
  }

  // ---------------------------------------------------
  // 5. CONNECTED HIGHWAY SERVICE ROADS, PETROL STATION & TRUCK PARKING PLAZA
  // ---------------------------------------------------
  const serviceRoadTex = createServiceRoadTexture(maxAnisotropy);
  const concreteForecourtTex = createConcreteForecourtTexture(maxAnisotropy);
  const curbTex = createCurbTexture(maxAnisotropy, false);
  const arrowStraightTex = createRoadArrowTexture('straight', maxAnisotropy);
  const arrowLeftFuelTex = createRoadArrowTexture('leftFuel', maxAnisotropy);
  const arrowRightExitTex = createRoadArrowTexture('rightExit', maxAnisotropy);
  const dieselBayTex = createRoadArrowTexture('dieselBay', maxAnisotropy);

  const serviceRoadMat = new THREE.MeshPhysicalMaterial({
    map: serviceRoadTex,
    bumpMap: roadPBR.bumpMap,
    bumpScale: 0.03,
    roughnessMap: roadPBR.roughnessMap,
    roughness: 0.86,
    metalness: 0.06,
    clearcoat: 0.0,
    clearcoatRoughness: 0.16,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const buildFlatRoadRibbon = (
    curve: THREE.CatmullRomCurve3,
    width: number,
    segs: number,
    yLevel: number
  ) => {
    const pos: number[] = [];
    const norm: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const len = curve.getLength();
    const half = width * 0.5;

    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const p = curve.getPointAt(u);
      const t = curve.getTangentAt(u).normalize();
      const rxLen = Math.hypot(t.z, -t.x) || 1;
      const rx = -t.z / rxLen;
      const rz = t.x / rxLen;
      const vCoord = u * (len / 9.5);

      pos.push(p.x - rx * half, yLevel, p.z - rz * half);
      norm.push(0, 1, 0);
      uv.push(0, vCoord);

      pos.push(p.x + rx * half, yLevel, p.z + rz * half);
      norm.push(0, 1, 0);
      uv.push(1, vCoord);

      if (i < segs) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const mesh = new THREE.Mesh(g, serviceRoadMat);
    mesh.receiveShadow = true;
    worldGroup.add(mesh);
  };

  // Build physically connected Paved Asphalt Entrance, Exit, and Connector Roads!
  buildFlatRoadRibbon(entranceCurve, 10.6, 36, 4.028);
  buildFlatRoadRibbon(exitCurve, 10.6, 36, 4.028);
  buildFlatRoadRibbon(southConnCurve, 10.2, 12, 4.022);
  buildFlatRoadRibbon(northConnCurve, 10.2, 12, 4.022);

  // Textured Brushed Concrete Forecourt Slab (Petrol Station) + Textured Concrete Truck Parking Court
  const concreteSlabMat = new THREE.MeshStandardMaterial({
    map: concreteForecourtTex,
    roughness: 0.84,
    metalness: 0.05,
  });

  const parkingSlabMat = new THREE.MeshStandardMaterial({
    map: concreteForecourtTex,
    color: 0xbec6d0,
    roughness: 0.88,
    metalness: 0.04,
  });

  // Petrol Station Concrete Forecourt (directly joined to Entrance & Exit Asphalt Slip Roads!)
  const stationConcretePad = new THREE.Mesh(new THREE.BoxGeometry(19.0, 0.14, 41.0), concreteSlabMat);
  stationConcretePad.position.set(-28.0, 3.97, -76.0);
  stationConcretePad.receiveShadow = true;
  worldGroup.add(stationConcretePad);

  // Connected Truck Parking & Logistics Concrete Court (west of shop, linked via South & North driveways!)
  const parkingCourtPad = new THREE.Mesh(new THREE.BoxGeometry(23.5, 0.14, 80.5), parkingSlabMat);
  parkingCourtPad.position.set(-60.0, 3.96, -89.0);
  parkingCourtPad.receiveShadow = true;
  worldGroup.add(parkingCourtPad);

  // Painted Asphalt Navigation Arrows along NH-3, Entrance Slip Road, and Exit Slip Road!
  const makeRoadDecalMat = (tex: THREE.CanvasTexture) =>
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
  const straightDecalMat = makeRoadDecalMat(arrowStraightTex);
  const leftFuelDecalMat = makeRoadDecalMat(arrowLeftFuelTex);
  const rightExitDecalMat = makeRoadDecalMat(arrowRightExitTex);
  const dieselBayDecalMat = makeRoadDecalMat(dieselBayTex);

  const placeFlatDecal = (
    x: number,
    z: number,
    yaw: number,
    w: number,
    l: number,
    mat: THREE.Material
  ) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), mat);
    m.rotation.order = 'YXZ';
    m.rotation.x = -Math.PI / 2;
    m.rotation.y = yaw;
    m.position.set(x, 4.058, z);
    worldGroup.add(m);
  };

  // NH-3 Advance Left-Turn FUEL Arrows (right ahead of player spawn!)
  placeFlatDecal(-3.4, -13.5, 0, 3.6, 5.4, leftFuelDecalMat);
  placeFlatDecal(-3.6, -23.5, 0, 3.6, 5.4, leftFuelDecalMat);

  // Entrance Slip Road Guiding Arrows (following curve tangents straight to canopy!)
  for (const u of [0.3, 0.56, 0.82]) {
    const p = entranceCurve.getPointAt(u);
    const t = entranceCurve.getTangentAt(u);
    placeFlatDecal(p.x, p.z, Math.atan2(-t.x, -t.z), 3.1, 4.8, straightDecalMat);
  }

  // Exit Slip Road Guiding Arrows (merging smoothly back onto NH-3!)
  for (const u of [0.22, 0.52]) {
    const p = exitCurve.getPointAt(u);
    const t = exitCurve.getTangentAt(u);
    placeFlatDecal(p.x, p.z, Math.atan2(-t.x, -t.z), 3.1, 4.8, straightDecalMat);
  }
  {
    const p = exitCurve.getPointAt(0.78);
    const t = exitCurve.getTangentAt(0.78);
    placeFlatDecal(p.x, p.z, Math.atan2(-t.x, -t.z), 3.5, 5.2, rightExitDecalMat);
  }

  // Painted Highway Gore Dashed Taper Lines at Entrance & Exit merge zones
  const taperLineMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  for (let z = -19; z >= -46; z -= 4.2) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 2.2), taperLineMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(-6.9, 4.05, z);
    worldGroup.add(dash);
  }
  for (let z = -108; z >= -135; z -= 4.2) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 2.2), taperLineMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(-6.9, 4.05, z);
    worldGroup.add(dash);
  }

  // RAISED LANDSCAPED HIGHWAY SEPARATOR ISLAND (Between NH-3 and Petrol Station — eliminates empty flat ground!)
  const curbMat = new THREE.MeshStandardMaterial({ map: curbTex, roughness: 0.72, metalness: 0.06 });
  const turfMat = new THREE.MeshStandardMaterial({ color: 0x3f6231, roughness: 0.94, metalness: 0.02 });
  const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x264b24, roughness: 0.9 });

  const medianGroup = new THREE.Group();
  medianGroup.position.set(-13.2, 4.0, -75.5);

  // Curbed concrete perimeter base + lush turf top
  const medianCurb = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.34, 41.2), curbMat);
  medianCurb.position.y = 0.17;
  medianCurb.receiveShadow = true;
  medianGroup.add(medianCurb);

  const medianTurf = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.14, 40.4), turfMat);
  medianTurf.position.y = 0.35;
  medianTurf.receiveShadow = true;
  medianGroup.add(medianTurf);

  // Ornamental shrubs & low Himalayan pines along the separator island
  for (const hz of [-15, -7.5, 0, 7.5, 15]) {
    const shrub = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 1), hedgeMat);
    shrub.scale.set(1.2, 0.72, 1.4);
    shrub.position.set(0, 0.85, hz);
    medianGroup.add(shrub);
  }
  for (const pz of [-11.5, 3.5, 11.5]) {
    const pTrunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.22, 2.4, 7),
      new THREE.MeshStandardMaterial({ color: 0x453224, roughness: 0.95 })
    );
    pTrunk.position.set(0, 1.5, pz);
    medianGroup.add(pTrunk);
    const pCone = new THREE.Mesh(new THREE.ConeGeometry(1.55, 4.2, 7), hedgeMat);
    pCone.position.set(0, 3.9, pz);
    pCone.castShadow = !isSoftwareGl;
    medianGroup.add(pCone);
  }
  worldGroup.add(medianGroup);

  // Curbed Perimeter Guardrails framing the Truck Parking Court
  const plazaCurbNorth = new THREE.Mesh(new THREE.BoxGeometry(24.0, 0.32, 0.5), curbMat);
  plazaCurbNorth.position.set(-60.0, 4.16, -129.2);
  worldGroup.add(plazaCurbNorth);

  const plazaCurbSouth = new THREE.Mesh(new THREE.BoxGeometry(24.0, 0.32, 0.5), curbMat);
  plazaCurbSouth.position.set(-60.0, 4.16, -48.8);
  worldGroup.add(plazaCurbSouth);

  // Logistics Warehouse building along west edge of Truck Parking Court
  const warehouseMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.72 });
  const roofBlueMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.55, metalness: 0.3 });
  const warehouse = new THREE.Group();
  warehouse.position.set(-76.5, yardCenter.y, -89);
  const wBody = new THREE.Mesh(new THREE.BoxGeometry(10, 7.2, 54), warehouseMat);
  wBody.position.y = 3.6;
  wBody.castShadow = !isSoftwareGl;
  warehouse.add(wBody);
  const wRoof = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.7, 55.5), roofBlueMat);
  wRoof.position.y = 7.4;
  warehouse.add(wRoof);

  // Loading dock awning canopy & illuminated logistics signage facing the loading yard
  const wAwning = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.25, 48), roofBlueMat);
  wAwning.position.set(6.4, 5.1, 0);
  wAwning.rotation.z = -0.14;
  warehouse.add(wAwning);

  const warehouseSignTex = createSignTexture(
    'HIMALAYA FREIGHT WAREHOUSE',
    'LOADING YARD · CEMENT · SAND · BRICKS · STEEL',
    '#1e3a8a',
    maxAnisotropy
  );
  const warehouseSignMat = new THREE.MeshStandardMaterial({
    map: warehouseSignTex,
    roughness: 0.35,
  });
  const wSignBoard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.2, 16.5), [
    warehouseSignMat,
    roofBlueMat,
    roofBlueMat,
    roofBlueMat,
    roofBlueMat,
    roofBlueMat,
  ]);
  wSignBoard.position.set(5.15, 6.2, 2);
  warehouse.add(wSignBoard);

  const doorMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65, metalness: 0.4 });
  const dockBumperMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 });
  for (const dz of [-18, -4, 10, 22]) {
    const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.4, 5.2), doorMat);
    shutter.position.set(5.05, 2.2, dz);
    warehouse.add(shutter);

    // Dock bumper guards flanking each loading shutter
    for (const bz of [-2.85, 2.85]) {
      const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.3, 0.28), dockBumperMat);
      bumper.position.set(5.18, 0.7, dz + bz);
      warehouse.add(bumper);
    }
  }
  worldGroup.add(warehouse);

  // ---------------------------------------------------
  // 5A-2. INTERACTIVE LOADING BAY, STOCK PILES, 3D WORKERS & ANIMATED FORKLIFT
  // ---------------------------------------------------
  const loadingBayPos = { x: -62.5, y: yardCenter.y, z: -90.0, heading: 0 };

  // Painted Starting Garage & Loading Bay 01 frame right beside the Warehouse
  const loadBayLineMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
  const loadBayGrp = new THREE.Group();
  loadBayGrp.position.set(loadingBayPos.x, loadingBayPos.y + 0.055, loadingBayPos.z + 3.2);
  const lbW = 4.4;
  const lbL = 17.6;
  for (const sx of [-lbW * 0.5, lbW * 0.5]) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.24, lbL), loadBayLineMat);
    line.rotation.x = -Math.PI / 2;
    line.position.x = sx;
    loadBayGrp.add(line);
  }
  for (const sz of [-lbL * 0.5, lbL * 0.5]) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(lbW, 0.24), loadBayLineMat);
    line.rotation.x = -Math.PI / 2;
    line.position.z = sz;
    loadBayGrp.add(line);
  }
  worldGroup.add(loadBayGrp);

  // Yard stock piles parked neatly along warehouse west apron (x = -70.6, clear of driving lanes!)
  const palletMat = new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.9 });
  const yardCementMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.88 });
  const yardBrickMat = new THREE.MeshStandardMaterial({ color: 0xa3331c, roughness: 0.88 });
  const yardSandMat = new THREE.MeshStandardMaterial({ color: 0xd4a359, roughness: 0.95 });
  const yardSteelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.35, metalness: 0.82 });

  const stockPileSpecs: { z: number; mat: THREE.Material; tall: number }[] = [
    { z: -99.5, mat: yardCementMat, tall: 1.35 },
    { z: -96.5, mat: yardCementMat, tall: 1.1 },
    { z: -74.0, mat: yardBrickMat, tall: 1.25 },
    { z: -71.0, mat: yardSteelMat, tall: 0.95 },
    { z: -67.5, mat: yardSandMat, tall: 1.3 },
  ];
  for (const sp of stockPileSpecs) {
    const pBase = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.16, 2.0), palletMat);
    pBase.position.set(-70.5, yardCenter.y + 0.08, sp.z);
    worldGroup.add(pBase);
    const pLoad = new THREE.Mesh(new THREE.BoxGeometry(1.56, sp.tall, 1.84), sp.mat);
    pLoad.position.set(-70.5, yardCenter.y + 0.16 + sp.tall * 0.5, sp.z);
    pLoad.castShadow = !isSoftwareGl;
    worldGroup.add(pLoad);
  }

  // Reusable Composite 3D Worker Builder (boots, trousers, high-vis vest, arms, head, hard hat)
  interface WorkerRig {
    root: THREE.Group;
    leftArm: THREE.Group;
    rightArm: THREE.Group;
    baseYaw: number;
  }
  const workerBootMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 });
  const workerPantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.82 });
  const workerVestOrangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55 });
  const workerVestLimeMat = new THREE.MeshStandardMaterial({ color: 0x84cc16, roughness: 0.55 });
  const workerStripeMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfef08a, emissiveIntensity: 0.25, roughness: 0.35 });
  const workerSkinMat = new THREE.MeshStandardMaterial({ color: 0xc68652, roughness: 0.7 });
  const workerHatYellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.32, metalness: 0.1 });
  const workerHatWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.32, metalness: 0.1 });

  const buildWorker = (x: number, y: number, z: number, yaw: number, supervisor = false): WorkerRig => {
    const root = new THREE.Group();
    root.position.set(x, y, z);
    root.rotation.y = yaw;

    // Legs & safety boots
    for (const lx of [-0.12, 0.12]) {
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.24), workerBootMat);
      boot.position.set(lx, 0.07, 0.03);
      root.add(boot);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.72, 8), workerPantsMat);
      leg.position.set(lx, 0.48, 0);
      root.add(leg);
    }

    // High-vis torso vest + reflective stripes
    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.58, 0.26),
      supervisor ? workerVestLimeMat : workerVestOrangeMat
    );
    torso.position.y = 1.13;
    torso.castShadow = !isSoftwareGl;
    root.add(torso);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.08, 0.28), workerStripeMat);
    stripe.position.y = 1.06;
    root.add(stripe);

    // Articulated left & right arms
    const makeArm = (side: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.29, 1.36, 0);
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.52, 8), workerPantsMat);
      sleeve.position.y = -0.24;
      pivot.add(sleeve);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), workerSkinMat);
      hand.position.y = -0.52;
      pivot.add(hand);
      root.add(pivot);
      return pivot;
    };
    const leftArm = makeArm(-1);
    const rightArm = makeArm(1);

    // Head + safety hard hat with brim
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 10), workerSkinMat);
    head.position.y = 1.56;
    root.add(head);

    const hatMat = supervisor ? workerHatWhiteMat : workerHatYellowMat;
    const hatDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.165, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
      hatMat
    );
    hatDome.position.y = 1.6;
    root.add(hatDome);
    const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.025, 12), hatMat);
    hatBrim.position.set(0, 1.61, 0.03);
    root.add(hatBrim);

    worldGroup.add(root);
    return { root, leftArm, rightArm, baseYaw: yaw };
  };

  // 3 Loading Yard Workers positioned safely around dock & bay
  const yardWorkers: WorkerRig[] = [
    buildWorker(-67.2, yardCenter.y, -93.8, 0.72, true),   // Loading Supervisor near front dock
    buildWorker(-69.8, yardCenter.y, -85.2, 1.57, false),  // Warehouse Checker by shutter
    buildWorker(-56.5, yardCenter.y, -89.0, -1.35, false), // Garage Marshal guiding truck out
  ];

  // Reusable Composite 3D Forklift Builder (chassis, counterweight, ROPS cage, 4 wheels, animated mast carriage, carried cargo)
  interface ForkliftRig {
    root: THREE.Group;
    carriage: THREE.Group;
    wheels: THREE.Mesh[];
    beaconMat: THREE.MeshStandardMaterial;
    cargoBox: THREE.Group;
    cargoVariants: Record<CargoType, THREE.Mesh>;
  }
  const fkYellowMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.36, metalness: 0.25 });
  const fkDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.55 });
  const fkTireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });
  const fkSteelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.85 });

  const buildForklift = (x: number, y: number, z: number, yaw: number): ForkliftRig => {
    const root = new THREE.Group();
    root.position.set(x, y, z);
    root.rotation.y = yaw;

    // Counterweight chassis body
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.74, 2.05), fkYellowMat);
    body.position.set(0, 0.62, -0.25);
    body.castShadow = !isSoftwareGl;
    root.add(body);

    const counterweight = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.62, 0.56), fkDarkMat);
    counterweight.position.set(0, 0.58, -1.24);
    root.add(counterweight);

    // Operator seat + steering column + protective ROPS roll cage
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.46, 0.52), fkDarkMat);
    seat.position.set(0, 1.18, -0.35);
    root.add(seat);

    for (const px of [-0.54, 0.54]) {
      for (const pz of [-0.96, 0.32]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.32, 0.07), fkDarkMat);
        post.position.set(px, 1.56, pz);
        root.add(post);
      }
    }
    const cageRoof = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.08, 1.38), fkDarkMat);
    cageRoof.position.set(0, 2.22, -0.32);
    root.add(cageRoof);

    // Flashing amber safety beacon on roof
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.8,
      roughness: 0.2,
    });
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.16, 10), beaconMat);
    beacon.position.set(0, 2.34, -0.68);
    root.add(beacon);

    // 4 heavy forklift wheels
    const wheels: THREE.Mesh[] = [];
    const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [
      [-0.64, 0.48],
      [0.64, 0.48],
      [-0.58, -0.92],
      [0.58, -0.92],
    ]) {
      const w = new THREE.Mesh(wheelGeo, fkTireMat);
      w.position.set(wx, 0.32, wz);
      root.add(w);
      wheels.push(w);
    }

    // Dual vertical hydraulic mast rails at front (+Z)
    for (const mx of [-0.42, 0.42]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.85, 0.14), fkDarkMat);
      rail.position.set(mx, 1.52, 0.84);
      root.add(rail);
    }
    const mastTop = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.12, 0.14), fkDarkMat);
    mastTop.position.set(0, 2.9, 0.84);
    root.add(mastTop);

    // Animated hydraulic lifting carriage + twin forged steel forks + carried cargo pallet
    const carriage = new THREE.Group();
    carriage.position.set(0, 0.28, 0.94);

    const backrest = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.72, 0.08), fkDarkMat);
    backrest.position.y = 0.34;
    carriage.add(backrest);

    for (const fx of [-0.34, 0.34]) {
      const fork = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 1.28), fkSteelMat);
      fork.position.set(fx, 0.03, 0.64);
      carriage.add(fork);
    }

    const cargoBox = new THREE.Group();
    cargoBox.position.set(0, 0.08, 0.68);
    cargoBox.visible = false;

    const fPallet = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.12, 1.12), palletMat);
    fPallet.position.y = 0.06;
    cargoBox.add(fPallet);

    const fkCement = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.72, 1.02), yardCementMat);
    fkCement.position.y = 0.48;
    cargoBox.add(fkCement);

    const fkSand = new THREE.Mesh(new THREE.ConeGeometry(0.68, 0.76, 7), yardSandMat);
    fkSand.position.y = 0.48;
    cargoBox.add(fkSand);

    const fkBricks = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.74, 1.0), yardBrickMat);
    fkBricks.position.y = 0.49;
    cargoBox.add(fkBricks);

    const fkSteel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.04, 12), yardSteelMat);
    fkSteel.rotation.z = Math.PI / 2;
    fkSteel.position.y = 0.46;
    cargoBox.add(fkSteel);

    carriage.add(cargoBox);
    root.add(carriage);
    worldGroup.add(root);

    return {
      root,
      carriage,
      wheels,
      beaconMat,
      cargoBox,
      cargoVariants: {
        cement: fkCement,
        sand: fkSand,
        bricks: fkBricks,
        steel: fkSteel,
      },
    };
  };

  // Yard Forklift parked cleanly near the warehouse shutter, facing +X toward the loading bay
  const yardForklift = buildForklift(-69.2, yardCenter.y, -83.5, Math.PI / 2);

  // ---------------------------------------------------
  // 5A-3. ROADSIDE DESTINATION DELIVERY UNLOADING DEPOTS (5 CAREER DESTINATIONS)
  // ---------------------------------------------------
  interface DeliveryDepotScene {
    contractId: string;
    x: number;
    y: number;
    z: number;
    heading: number;
    name: string;
    forklift: ForkliftRig;
    worker: WorkerRig;
    baseForkliftPos: THREE.Vector3;
    roadRightX: number;
    roadRightZ: number;
  }
  const deliveryDepotsList: DeliveryDepotScene[] = [];
  const depotPadMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 });
  const depotZoneLineMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });

  for (const contract of DELIVERY_CONTRACTS) {
    const smp = getSampleByS(contract.targetS);
    const yaw = Math.atan2(-smp.tx, -smp.tz);
    // Unloading stop bay centered cleanly on the wide right shoulder/lay-by (+4.5m lateral) for 16m highway!
    const bayX = smp.x + smp.rx * 4.5;
    const bayZ = smp.z + smp.rz * 4.5;
    const bayY = smp.y;

    // Paved concrete roadside depot apron extending cleanly into the flattened right lay-by
    const depotGrp = new THREE.Group();
    depotGrp.position.set(bayX, bayY, bayZ);
    depotGrp.rotation.y = yaw;

    const apron = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.22, 24.0), depotPadMat);
    apron.position.set(5.4, -0.06, 0);
    apron.receiveShadow = true;
    depotGrp.add(apron);

    // Bright green/yellow Delivery Unload Zone outline right on the shoulder bay
    for (const lx of [-2.1, 2.1]) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 15.6), depotZoneLineMat);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(lx, 0.08, 0);
      depotGrp.add(strip);
    }
    for (const lz of [-7.8, 7.8]) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 0.24), depotZoneLineMat);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(0, 0.08, lz);
      depotGrp.add(strip);
    }

    // Small roadside depot shed & illuminated sign board
    const shed = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.2, 6.2), warehouseMat);
    shed.position.set(8.6, 1.6, -2.5);
    shed.castShadow = !isSoftwareGl;
    depotGrp.add(shed);
    const shedRoof = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.32, 6.8), roofBlueMat);
    shedRoof.position.set(8.6, 3.35, -2.5);
    depotGrp.add(shedRoof);

    const dSignTex = createSignTexture(
      contract.destinationName.toUpperCase().slice(0, 22),
      'UNLOAD BAY · STOP TRUCK HERE',
      '#15803d',
      maxAnisotropy
    );
    const dSign = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.55, 5.2), [
      roofBlueMat,
      new THREE.MeshStandardMaterial({ map: dSignTex, roughness: 0.35 }),
      roofBlueMat,
      roofBlueMat,
      roofBlueMat,
      roofBlueMat,
    ]);
    dSign.position.set(6.8, 2.45, -2.5);
    depotGrp.add(dSign);

    worldGroup.add(depotGrp);

    // Waiting depot worker & unloading forklift parked safely on the depot apron (+7.4m from bay center)
    const fkWorldX = bayX + smp.rx * 7.4 + smp.tx * 3.5;
    const fkWorldZ = bayZ + smp.rz * 7.4 + smp.tz * 3.5;
    const fkYaw = Math.atan2(-smp.rx, -smp.rz);
    const depotForklift = buildForklift(fkWorldX, bayY + 0.04, fkWorldZ, fkYaw);

    const wkWorldX = bayX + smp.rx * 5.8 - smp.tx * 5.2;
    const wkWorldZ = bayZ + smp.rz * 5.8 - smp.tz * 5.2;
    const depotWorker = buildWorker(wkWorldX, bayY + 0.04, wkWorldZ, fkYaw, true);

    deliveryDepotsList.push({
      contractId: contract.id,
      x: bayX,
      y: bayY,
      z: bayZ,
      heading: yaw,
      name: contract.destinationName,
      forklift: depotForklift,
      worker: depotWorker,
      baseForkliftPos: new THREE.Vector3(fkWorldX, bayY + 0.04, fkWorldZ),
      roadRightX: smp.rx,
      roadRightZ: smp.rz,
    });
  }

  // ---------------------------------------------------
  // 5B. REALISTIC NORTH-SOUTH DRIVE-THROUGH INDIAN PETROL PUMP STATION
  // ---------------------------------------------------
  const canopyTex = createFuelStationCanopyTexture(maxAnisotropy);
  const totemTex = createFuelPriceTotemTexture(maxAnisotropy);
  const dispenserTex = createFuelDispenserFaceTexture(maxAnisotropy);
  const shopTex = createStationShopTexture(maxAnisotropy);
  const aoTex = createContactShadowTexture();

  const pumpStationGroup = new THREE.Group();
  pumpStationGroup.position.copy(refuelPosition);

  const hazardYellowMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.45,
    metalness: 0.15,
  });
  const stationNavyMat = new THREE.MeshStandardMaterial({
    color: 0x0c2d57,
    roughness: 0.38,
    metalness: 0.32,
  });
  const stationOrangeMat = new THREE.MeshStandardMaterial({
    color: 0xea580c,
    roughness: 0.36,
    metalness: 0.22,
  });
  const pumpSteelMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    roughness: 0.24,
    metalness: 0.85,
  });
  const hoseRubberMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.85,
    metalness: 0.05,
  });
  const canopyLedMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfffbeb,
    emissiveIntensity: 1.6,
    roughness: 0.15,
  });
  const shopGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e3a5f,
    emissive: 0xfde68a,
    emissiveIntensity: 0.35,
    roughness: 0.1,
    metalness: 0.2,
    clearcoat: 1.0,
  });

  // Grounded AO shadow beneath the large canopy
  const canopyAO = new THREE.Mesh(
    new THREE.PlaneGeometry(17.5, 23.0),
    new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, depthWrite: false, opacity: 0.4 })
  );
  canopyAO.rotation.x = -Math.PI / 2;
  canopyAO.position.set(0, 0.055, 0);
  pumpStationGroup.add(canopyAO);

  // Large Drive-Through Highway Fuel Station Canopy (oriented North-South along Z, 6.2m clearance!)
  const canopyW = 16.4;
  const canopyD = 22.0;
  const canopyY = 6.25;
  const canopyMain = new THREE.Mesh(
    new THREE.BoxGeometry(canopyW, 1.15, canopyD),
    [
      new THREE.MeshStandardMaterial({ map: canopyTex, roughness: 0.35, metalness: 0.25 }),
      new THREE.MeshStandardMaterial({ map: canopyTex, roughness: 0.35, metalness: 0.25 }),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.72, metalness: 0.3 }),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55, metalness: 0.1 }),
      new THREE.MeshStandardMaterial({ map: canopyTex, roughness: 0.35, metalness: 0.25 }),
      new THREE.MeshStandardMaterial({ map: canopyTex, roughness: 0.35, metalness: 0.25 }),
    ]
  );
  canopyMain.position.set(0, canopyY, 0);
  canopyMain.castShadow = !isSoftwareGl;
  pumpStationGroup.add(canopyMain);

  // 12 Recessed Bright LED Canopy Downlights
  for (const lx of [-4.2, 0, 4.2]) {
    for (const lz of [-7.5, -2.5, 2.5, 7.5]) {
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.08, 1.05), canopyLedMat);
      led.position.set(lx, canopyY - 0.59, lz);
      pumpStationGroup.add(led);
    }
  }

  // Real overhead canopy warm illumination PointLight
  const canopyPointLight = new THREE.PointLight(0xfff4d6, 18, 42, 1.35);
  canopyPointLight.position.set(0, 5.4, 0);
  if (!isSoftwareGl) {
    pumpStationGroup.add(canopyPointLight);
  }

  // Detailed Dual-Hose Diesel/Petrol Dispenser Unit Builder
  const dispenserFaceMat = new THREE.MeshStandardMaterial({
    map: dispenserTex,
    emissive: 0x1e293b,
    emissiveIntensity: 0.38,
    roughness: 0.35,
    metalness: 0.15,
  });

  const buildDispenserUnit = (localX: number, localZ: number) => {
    const unit = new THREE.Group();
    unit.position.set(localX, 0.24, localZ);
    // Rotate 90 degrees so the LCD display faces East/West toward the North-South truck drive-through bays!
    unit.rotation.y = Math.PI / 2;

    const cabinet = new THREE.Mesh(
      new THREE.BoxGeometry(1.12, 2.1, 0.64),
      [
        stationOrangeMat,
        stationOrangeMat,
        stationNavyMat,
        stationNavyMat,
        dispenserFaceMat,
        dispenserFaceMat,
      ]
    );
    cabinet.position.y = 1.05;
    cabinet.castShadow = !isSoftwareGl;
    unit.add(cabinet);

    const arch = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.16, 0.7), pumpSteelMat);
    arch.position.y = 2.16;
    unit.add(arch);

    // Curved 3D Rubber Fuel Hoses + Metallic Fuel Nozzles
    for (const side of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.56, 1.9, 0.12),
        new THREE.Vector3(side * 0.8, 1.4, 0.24),
        new THREE.Vector3(side * 0.74, 0.88, 0.18),
        new THREE.Vector3(side * 0.58, 1.24, 0.08),
      ]);
      const hose = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.025, 6, false), hoseRubberMat);
      unit.add(hose);

      const nozzleBody = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.14), pumpSteelMat);
      nozzleBody.position.set(side * 0.58, 1.32, 0.08);
      unit.add(nozzleBody);

      const nozzleSpout = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.018, 0.2, 6),
        pumpSteelMat
      );
      nozzleSpout.position.set(side * 0.58, 1.48, 0.11);
      nozzleSpout.rotation.x = 0.35;
      unit.add(nozzleSpout);
    }
    return unit;
  };

  // Two Longitudinal (North-South) Raised Dispenser Islands at local X = ±6.2 (leaving 10.6m wide clear truck drive-through!)
  for (const islandX of [-6.2, 6.2]) {
    const island = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.24, 16.4), concreteMat);
    island.position.set(islandX, 0.14, 0);
    island.receiveShadow = true;
    pumpStationGroup.add(island);

    const curbStripe = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.1, 16.5), hazardYellowMat);
    curbStripe.position.set(islandX, 0.09, 0);
    pumpStationGroup.add(curbStripe);

    // 3 Structural Steel Canopy Columns along each longitudinal island
    for (const pz of [-7.2, 0, 7.2]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.54, 5.5, 0.54), stationNavyMat);
      col.position.set(islandX, 2.98, pz);
      col.castShadow = !isSoftwareGl;
      pumpStationGroup.add(col);

      const colGuard = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.95, 0.66), hazardYellowMat);
      colGuard.position.set(islandX, 0.7, pz);
      pumpStationGroup.add(colGuard);
    }

    // 2 Detailed Dual-Hose Diesel/Petrol Dispensers per island (4 total!)
    pumpStationGroup.add(buildDispenserUnit(islandX, -3.6));
    pumpStationGroup.add(buildDispenserUnit(islandX, 3.6));

    // Crash protection steel bollards at both island ends
    for (const bz of [-7.85, 7.85]) {
      for (const bx of [-0.46, 0.46]) {
        const bollard = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.08, 1.05, 8),
          hazardYellowMat
        );
        bollard.position.set(islandX + bx, 0.72, bz);
        pumpStationGroup.add(bollard);
      }
    }
  }

  // Painted Diesel Truck Refill Bay Stencils in BOTH side-by-side lanes + Center Live Refuel Ring!
  for (const laneX of [-2.7, 2.7]) {
    const stencil = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 8.6), dieselBayDecalMat);
    stencil.rotation.x = -Math.PI / 2;
    stencil.position.set(laneX, 0.072, 0);
    pumpStationGroup.add(stencil);
  }

  const refuelPadMat = new THREE.MeshBasicMaterial({
    color: 0x22c55e,
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
  });
  const refuelZoneFrame = new THREE.Mesh(new THREE.RingGeometry(3.2, 3.85, 36), refuelPadMat);
  refuelZoneFrame.rotation.x = -Math.PI / 2;
  refuelZoneFrame.position.set(0, 0.082, 0);
  pumpStationGroup.add(refuelZoneFrame);

  // Highway Mart & Station Office Building (west side of Forecourt, facing East +X toward dispensers!)
  const shopGroup = new THREE.Group();
  shopGroup.position.set(-15.0, 0.04, 0);
  shopGroup.rotation.y = Math.PI / 2; // +Z local now faces +X world (East toward fuel pumps!)

  const shopPlinth = new THREE.Mesh(new THREE.BoxGeometry(15.6, 0.26, 7.6), concreteMat);
  shopPlinth.position.y = 0.13;
  shopGroup.add(shopPlinth);

  const shopWalls = new THREE.Mesh(
    new THREE.BoxGeometry(14.4, 4.3, 6.4),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.78 })
  );
  shopWalls.position.y = 2.42;
  shopWalls.castShadow = !isSoftwareGl;
  shopGroup.add(shopWalls);

  // Storefront glass bays facing East (+Z local -> +X world)
  for (const wx of [-4.4, -1.4, 1.6, 4.6]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(2.35, 2.55, 0.14), shopGlassMat);
    win.position.set(wx, 1.85, 3.22);
    shopGroup.add(win);
  }

  // Branded Highway Mart & Station Office Fascia facing fuel pumps
  const shopFascia = new THREE.Mesh(
    new THREE.BoxGeometry(14.8, 1.18, 6.7),
    [
      stationNavyMat,
      stationNavyMat,
      concreteMat,
      stationNavyMat,
      new THREE.MeshStandardMaterial({ map: shopTex, roughness: 0.35 }),
      stationNavyMat,
    ]
  );
  shopFascia.position.y = 5.05;
  shopGroup.add(shopFascia);

  // Rooftop AC condenser units
  for (const ax of [-3.5, 2.8]) {
    const ac = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.75, 0.9), pumpSteelMat);
    ac.position.set(ax, 5.95, -0.4);
    shopGroup.add(ac);
  }

  // Free Air & Nitrogen Tire Inflation Tower right next to station office sidewalk
  const airTower = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.75, 0.45), stationNavyMat);
  airTower.position.set(7.8, 0.92, 2.6);
  shopGroup.add(airTower);
  const airGauge = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.32, 0.08), canopyLedMat);
  airGauge.position.set(7.8, 1.38, 2.85);
  shopGroup.add(airGauge);

  pumpStationGroup.add(shopGroup);

  // Tall Glowing Highway Digital Fuel Price Totem Pylon at the south nose of the highway separator island!
  const totemGroup = new THREE.Group();
  totemGroup.position.set(14.8, 0, 23.0); // world: (-13.2, 4.0, -53.0) right beside entrance gore!
  const totemBase = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.55, 1.25), concreteMat);
  totemBase.position.y = 0.27;
  totemGroup.add(totemBase);

  const totemBoardMat = new THREE.MeshStandardMaterial({
    map: totemTex,
    emissive: 0xffffff,
    emissiveMap: totemTex,
    emissiveIntensity: 0.48,
    roughness: 0.25,
  });
  const totemSign = new THREE.Mesh(
    new THREE.BoxGeometry(2.35, 8.2, 0.58),
    [
      stationNavyMat,
      stationNavyMat,
      stationOrangeMat,
      stationNavyMat,
      totemBoardMat,
      totemBoardMat,
    ]
  );
  totemSign.position.y = 4.6;
  totemSign.castShadow = !isSoftwareGl;
  totemGroup.add(totemSign);
  pumpStationGroup.add(totemGroup);

  worldGroup.add(pumpStationGroup);

  // ---------------------------------------------------
  // 5C. INDIAN NHAI HIGHWAY TOLL PLAZA (ON NH-3 STRAIGHT AFTER PETROL EXIT)
  // ---------------------------------------------------
  const tollTex = createTollPlazaBannerTexture(maxAnisotropy);
  const tollSample =
    samples.find((s) => s.z < -176 && s.z > -205 && Math.abs(s.x) < 16) ?? samples[82];
  const tollGroup = new THREE.Group();
  tollGroup.position.set(tollSample.x, tollSample.y, tollSample.z);
  tollGroup.rotation.y = Math.atan2(-tollSample.tx, -tollSample.tz);

  const tollCanopy = new THREE.Mesh(
    new THREE.BoxGeometry(21.6, 1.45, 7.6),
    [
      concreteMat,
      concreteMat,
      concreteMat,
      concreteMat,
      new THREE.MeshStandardMaterial({ map: tollTex, roughness: 0.35 }),
      new THREE.MeshStandardMaterial({ map: tollTex, roughness: 0.35 }),
    ]
  );
  tollCanopy.position.set(0, 6.9, 0);
  tollCanopy.castShadow = !isSoftwareGl;
  tollGroup.add(tollCanopy);

  // Outer piers & center divider toll booth (leaving 8.1m clear wide lanes on both sides for 16m highway!)
  for (const tx of [-9.6, 0, 9.6]) {
    const island = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.4, 9.4), concreteMat);
    island.position.set(tx, 0.2, 0);
    tollGroup.add(island);

    const booth = new THREE.Mesh(new THREE.BoxGeometry(1.3, 3.1, 4.2), warehouseMat);
    booth.position.set(tx, 1.95, 0);
    tollGroup.add(booth);

    const boothWin = new THREE.Mesh(new THREE.BoxGeometry(1.36, 1.25, 2.8), shopGlassMat);
    boothWin.position.set(tx, 2.4, 0);
    tollGroup.add(boothWin);

    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.65, 6.4, 0.65), steelMat);
    pier.position.set(tx, 3.3, -2.5);
    tollGroup.add(pier);

    const crashNose = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 1.1, 10), hazardYellowMat);
    crashNose.position.set(tx, 0.65, 4.6);
    tollGroup.add(crashNose);
  }

  // Green FASTag open-lane overhead signals & raised boom arms (open clearance!)
  const greenSignalMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x22c55e,
    emissiveIntensity: 2.2,
  });
  for (const lx of [-4.2, 4.2]) {
    const sig = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.2), greenSignalMat);
    sig.position.set(lx, 5.95, 3.85);
    tollGroup.add(sig);

    // Raised FASTag boom gate arm tilted vertically open on side
    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.2, 0.12), hazardYellowMat);
    boom.position.set(lx < 0 ? -0.9 : 0.9, 2.6, -1.8);
    boom.rotation.z = lx < 0 ? 0.24 : -0.24;
    tollGroup.add(boom);
  }
  worldGroup.add(tollGroup);

  // Marked Parking Bays (yellow crisp lines on the yard asphalt)
  const bayLineMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  for (const bay of parkingBays) {
    const bg = new THREE.Group();
    bg.position.set(bay.x, bay.y + 0.04, bay.z);
    bg.rotation.y = bay.heading;

    const lineW = 0.24;
    const leftLine = new THREE.Mesh(new THREE.PlaneGeometry(lineW, bay.length), bayLineMat);
    leftLine.rotation.x = -Math.PI / 2;
    leftLine.position.x = -bay.width * 0.5;
    bg.add(leftLine);

    const rightLine = new THREE.Mesh(new THREE.PlaneGeometry(lineW, bay.length), bayLineMat);
    rightLine.rotation.x = -Math.PI / 2;
    rightLine.position.x = bay.width * 0.5;
    bg.add(rightLine);

    const frontLine = new THREE.Mesh(new THREE.PlaneGeometry(bay.width, lineW), bayLineMat);
    frontLine.rotation.x = -Math.PI / 2;
    frontLine.position.z = -bay.length * 0.5;
    bg.add(frontLine);

    const backLine = new THREE.Mesh(new THREE.PlaneGeometry(bay.width, lineW), bayLineMat);
    backLine.rotation.x = -Math.PI / 2;
    backLine.position.z = bay.length * 0.5;
    bg.add(backLine);

    // Direction arrow inside bay
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.6, 3), bayLineMat);
    arrow.rotation.x = -Math.PI / 2;
    arrow.position.set(0, 0.02, -bay.length * 0.25);
    bg.add(arrow);

    worldGroup.add(bg);
  }

  // ---------------------------------------------------
  // 6. INDIAN MOUNTAIN VILLAGE, DHABAS & HIGHWAY SIGNS
  // ---------------------------------------------------
  const nightLampMats: THREE.MeshStandardMaterial[] = [];
  const windowGlowMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    emissive: 0xfde047,
    emissiveIntensity: 0.15,
    roughness: 0.3,
  });
  nightLampMats.push(windowGlowMat);

  const streetLampBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfde047,
    emissiveIntensity: 0.2,
    roughness: 0.2,
  });
  nightLampMats.push(streetLampBulbMat);

  const stuccoColors = [0xfef3c7, 0xfed7aa, 0xe0f2fe, 0xfecaca, 0xe2e8f0];
  const roofColors = [0x9a3412, 0x1e40af, 0x166534, 0x7f1d1d];

  const villageCandidates = samples
    .map((s, idx) => ({ s, idx }))
    .filter(({ s }) => s.zone === 'Devprayag Ghat Village' && !s.isTunnel && !s.isBridge && !isNearLaybyS(s.s));
  const villageIndices: number[] = [];
  if (villageCandidates.length >= 9) {
    const stride = Math.floor(villageCandidates.length / 9);
    for (let k = 0; k < 9; k++) {
      villageIndices.push(villageCandidates[Math.min(villageCandidates.length - 1, k * stride + 4)].idx);
    }
  }
  villageIndices.forEach((sIdx, i) => {
    const smp = samples[sIdx % numSamples];
    const side = i % 2 === 0 ? -1 : 1;
    const dist = 22.5 + (i % 3) * 4.5;
    const hx = smp.x + smp.rx * side * dist;
    const hz = smp.z + smp.rz * side * dist;
    if (!isSafeOffRoad(hx, hz, 21.5)) return;
    const hy = sampleTerrainHeight(hx, hz);

    const house = new THREE.Group();
    house.position.set(hx, hy - 0.4, hz);
    house.rotation.y = Math.atan2(-smp.tx, -smp.tz) + (side > 0 ? -Math.PI / 2 : Math.PI / 2);

    const w = 6.5 + (i % 3) * 2.2;
    const h = 4.6 + (i % 2) * 2.4;
    const d = 5.6 + (i % 2) * 1.6;

    const wallMat = new THREE.MeshStandardMaterial({
      color: stuccoColors[i % stuccoColors.length],
      roughness: 0.85,
    });
    const rMat = new THREE.MeshStandardMaterial({
      color: roofColors[i % roofColors.length],
      roughness: 0.65,
      metalness: 0.2,
    });

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    body.position.y = h * 0.5;
    body.castShadow = !isSoftwareGl;
    house.add(body);

    // Pitched Himalayan tin/terracotta roof
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.76, 2.2, 4), rMat);
    roof.position.y = h + 1.05;
    roof.rotation.y = Math.PI / 4;
    house.add(roof);

    // Shop/Dhaba awning on road-facing facade
    const awning = new THREE.Mesh(new THREE.BoxGeometry(w * 0.82, 0.24, 1.6), rMat);
    awning.position.set(0, 2.6, d * 0.5 + 0.65);
    awning.rotation.x = 0.22;
    house.add(awning);

    // Glowing village windows
    for (const wx of [-w * 0.25, w * 0.25]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.2), windowGlowMat);
      win.position.set(wx, 2.2, d * 0.5 + 0.03);
      house.add(win);
    }

    worldGroup.add(house);
  });

  // ---------------------------------------------------
  // 6A. ROADSIDE INDIAN HIGHWAY REST AREA & DHABA (AT s = 2075m)
  // ---------------------------------------------------
  const restSmp = getSampleByS(restAreaS);
  const restYaw = Math.atan2(-restSmp.tx, -restSmp.tz);
  const restGrp = new THREE.Group();
  restGrp.position.set(restSmp.x, restSmp.y, restSmp.z);
  restGrp.rotation.y = restYaw;

  // Paved right-side pull-out rest pad (+8m..+22m right of road centerline)
  const restPad = new THREE.Mesh(new THREE.BoxGeometry(14.5, 0.24, 34.0), depotPadMat);
  restPad.position.set(14.8, -0.05, 0);
  restPad.receiveShadow = true;
  restGrp.add(restPad);

  // Yellow parking bay lines inside rest area
  for (const rz of [-9.5, 0, 9.5]) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 0.22), bayLineMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(11.4, 0.085, rz);
    restGrp.add(line);
  }

  // Himalayan Dhaba Building & Shaded Verandah
  const dhabaWallMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.82 });
  const dhabaRoofMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.58, metalness: 0.25 });
  const dhabaWoodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });

  const dhabaBody = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.6, 13.5), dhabaWallMat);
  dhabaBody.position.set(18.6, 1.85, 0);
  dhabaBody.castShadow = !isSoftwareGl;
  restGrp.add(dhabaBody);

  const dhabaRoof = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.35, 14.8), dhabaRoofMat);
  dhabaRoof.position.set(17.2, 3.8, 0);
  dhabaRoof.rotation.z = 0.08;
  restGrp.add(dhabaRoof);

  // Verandah pillars + roadside wooden benches (charpai / dhaba tables)
  for (const vz of [-6.0, -2.0, 2.0, 6.0]) {
    const vPost = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.5, 0.24), dhabaWoodMat);
    vPost.position.set(13.8, 1.75, vz);
    restGrp.add(vPost);
  }
  for (const tz of [-3.6, 3.6]) {
    const table = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.72, 2.2), dhabaWoodMat);
    table.position.set(14.8, 0.42, tz);
    restGrp.add(table);
  }

  const dhabaSignTex = createSignTexture(
    'HIMALAYA HIGHWAY DHABA',
    'TEA · MEALS · TRUCK REST AREA',
    '#9a3412',
    maxAnisotropy
  );
  const dhabaSign = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.6, 8.2), [
    dhabaRoofMat,
    new THREE.MeshStandardMaterial({ map: dhabaSignTex, roughness: 0.35 }),
    dhabaRoofMat,
    dhabaRoofMat,
    dhabaRoofMat,
    dhabaRoofMat,
  ]);
  dhabaSign.position.set(13.65, 4.45, 0);
  restGrp.add(dhabaSign);

  // Glowing dhaba windows facing the parking apron
  for (const wz of [-4.2, 0, 4.2]) {
    const dWin = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.35), windowGlowMat);
    dWin.rotation.y = -Math.PI / 2;
    dWin.position.set(15.96, 2.1, wz);
    restGrp.add(dWin);
  }
  worldGroup.add(restGrp);

  // ---------------------------------------------------
  // 6B. THREE ANIMATED CASCADING HIMALAYAN WATERFALLS (SAFE CLIFFSIDE VISTAS)
  // ---------------------------------------------------
  const waterfallTex = createWaterfallTexture(maxAnisotropy);
  const waterfallMat = new THREE.MeshStandardMaterial({
    map: waterfallTex,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.22,
    transparent: true,
    opacity: 0.88,
    roughness: 0.16,
    metalness: 0.12,
    side: THREE.DoubleSide,
  });
  const waterfallFoamMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
  });
  const cliffRockMat = new THREE.MeshStandardMaterial({
    map: rockTex,
    color: 0x52525b,
    roughness: 0.94,
    flatShading: true,
  });

  const waterfallSpecs = [
    { s: 825, side: 1, dist: 42, width: 11, height: 52 },   // Rohtang Cliff Cascade
    { s: 1455, side: -1, dist: 46, width: 14, height: 58 }, // Sutlej Gorge Waterfall
    { s: 2225, side: -1, dist: 40, width: 10, height: 46 }, // Beas Valley Fall
  ];
  for (const wf of waterfallSpecs) {
    const smp = getSampleByS(wf.s);
    const wx = smp.x + smp.rx * wf.side * wf.dist;
    const wz = smp.z + smp.rz * wf.side * wf.dist;
    if (!isSafeOffRoad(wx, wz, 30.0)) continue;
    const baseY = Math.min(smp.y - 12, sampleTerrainHeight(wx, wz) - 2);
    const faceYaw = Math.atan2(smp.x - wx, smp.z - wz);

    const wfGrp = new THREE.Group();
    wfGrp.position.set(wx, baseY, wz);
    wfGrp.rotation.y = faceYaw;

    // Dark rocky cliff face framing the waterfall behind the water sheet
    const cliff = new THREE.Mesh(
      new THREE.DodecahedronGeometry(wf.width * 1.45, 1),
      cliffRockMat
    );
    cliff.scale.set(1.25, wf.height / (wf.width * 1.5), 0.72);
    cliff.position.set(0, wf.height * 0.45, -wf.width * 0.75);
    wfGrp.add(cliff);

    // Cascading water sheet gently angled forward down the cliff
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(wf.width, wf.height, 4, 8), waterfallMat);
    sheet.position.set(0, wf.height * 0.5, 0.8);
    sheet.rotation.x = -0.14;
    wfGrp.add(sheet);

    // Frothy splash pool & mist ring at waterfall base
    const splashPool = new THREE.Mesh(new THREE.CircleGeometry(wf.width * 0.95, 20), waterfallFoamMat);
    splashPool.rotation.x = -Math.PI / 2;
    splashPool.position.set(0, 0.6, wf.width * 0.45);
    wfGrp.add(splashPool);

    worldGroup.add(wfGrp);
  }

  // ---------------------------------------------------
  // 6C. MAJESTIC FLANKING SNOW-CAPPED HIMALAYAN PEAKS (STRICTLY >= 74m OFF-ROAD!)
  // ---------------------------------------------------
  const peakMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.02,
    vertexColors: true,
    flatShading: true,
  });

  const buildSnowPeak = (px: number, pz: number, radius: number, height: number, seedVal: number) => {
    const geo = new THREE.ConeGeometry(radius, height, 7, 4);
    const posAttr = geo.attributes.position;
    const cols = new Float32Array(posAttr.count * 3);
    const cTmp = new THREE.Color();

    for (let v = 0; v < posAttr.count; v++) {
      let vx = posAttr.getX(v);
      const vy = posAttr.getY(v); // -height/2 .. +height/2
      let vz = posAttr.getZ(v);
      const hFrac = (vy + height * 0.5) / height; // 0 = base, 1 = summit
      const ang = Math.atan2(vz, vx);
      const ridgeJitter =
        1 +
        (Math.sin(ang * 3 + seedVal) * 0.18 + Math.cos(ang * 5 - seedVal * 1.4) * 0.1) *
          (1 - hFrac * 0.75);
      vx *= ridgeJitter;
      vz *= ridgeJitter;
      posAttr.setXYZ(v, vx, vy, vz);

      if (hFrac < 0.34) {
        cTmp.copy(colorAlpine).lerp(colorGranite, hFrac / 0.34);
      } else if (hFrac < 0.64) {
        cTmp.copy(colorGranite);
      } else {
        cTmp.copy(colorGranite).lerp(colorSnow, Math.min(1, (hFrac - 0.64) / 0.24));
      }
      cols[v * 3] = cTmp.r;
      cols[v * 3 + 1] = cTmp.g;
      cols[v * 3 + 2] = cTmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, peakMat);
    const groundY = sampleTerrainHeight(px, pz);
    mesh.position.set(px, groundY + height * 0.42 - 8, pz);
    worldGroup.add(mesh);
  };

  // Outer Himalayan mountain ring + interior central alpine ridge (all >= 114m clear of every road lane!)
  const peakSpecs: { x: number; z: number; r: number; h: number }[] = [
    // Inner Himalayan Valley Massif (center of the highway loop: x=170..315, z=-195..+90)
    { x: 245, z: -75, r: 78, h: 145 },
    { x: 185, z: 65, r: 72, h: 132 },
    { x: 305, z: 75, r: 66, h: 124 },
    { x: 255, z: -195, r: 62, h: 118 },
    // Outer ring of towering snow-capped Himalayan summits on every horizon flank
    { x: -245, z: -265, r: 95, h: 170 },
    { x: -165, z: -460, r: 105, h: 192 },
    { x: 65, z: -615, r: 112, h: 205 },
    { x: 320, z: -635, r: 115, h: 210 },
    { x: 560, z: -535, r: 108, h: 195 },
    { x: 705, z: -340, r: 112, h: 200 },
    { x: 725, z: -85, r: 106, h: 188 },
    { x: 685, z: 185, r: 108, h: 192 },
    { x: 575, z: 425, r: 105, h: 186 },
    { x: 365, z: 565, r: 112, h: 202 },
    { x: 110, z: 575, r: 108, h: 190 },
    { x: -145, z: 485, r: 102, h: 178 },
    { x: -335, z: 315, r: 98, h: 172 },
    { x: -345, z: 75, r: 96, h: 165 },
    { x: -285, z: -95, r: 88, h: 152 },
  ];
  peakSpecs.forEach((pk, idx) => {
    if (isSafeOffRoad(pk.x, pk.z, Math.max(76, pk.r * 0.72))) {
      buildSnowPeak(pk.x, pk.z, pk.r, pk.h, idx * 1.37 + 0.5);
    }
  });

  // Authentic Indian Highway Direction Signs for all 3 Tunnels, 2 Bridges, Rest Area & Petrol Pump
  const signSpecs = [
    { s: 22, side: -1, l1: 'PETROL PUMP 30m ↙', l2: 'DIESEL · MART · KEEP LEFT', bg: '#1e3a8a' },
    { s: 32, side: 1, l1: 'NH-3 MANALI', l2: 'PETROL PUMP LEFT · TOLL AHEAD', bg: '#14532d' },
    { s: 495, side: 1, l1: 'SHIMLA CREST TUNNEL', l2: 'HEADLIGHTS ON · 130m', bg: '#14532d' },
    { s: 735, side: 1, l1: 'ROHTANG GHAT ⚠', l2: 'MOUNTAIN CURVES · LOW GEAR', bg: '#b45309' },
    { s: 955, side: 1, l1: 'ROHTANG PASS TUNNEL', l2: 'HEADLIGHTS ON · 140m', bg: '#14532d' },
    { s: 1320, side: 1, l1: 'SUTLEJ STEEL BRIDGE', l2: 'RIVER GORGE · MAX 40 TON', bg: '#1e3a8a' },
    { s: 1612, side: 1, l1: 'ATAL ROCK TUNNEL', l2: 'SWITCH ON HEADLIGHTS · 165m', bg: '#14532d' },
    { s: 1875, side: 1, l1: 'DEVPRAYAG VILLAGE', l2: 'VALLEY TOWN · SLOW 40 KM/H', bg: '#14532d' },
    { s: 2018, side: 1, l1: 'HIGHWAY REST AREA', l2: 'DHABA · TEA · PARKING 60m ↗', bg: '#9a3412' },
    { s: 2135, side: 1, l1: 'BEAS GORGE VIADUCT', l2: 'GLACIAL STREAM · KEEP LANE', bg: '#1e3a8a' },
    { s: 2350, side: -1, l1: 'FUEL STATION AHEAD', l2: '24x7 INDIANOIL DIESEL · 100m', bg: '#1e3a8a' },
  ];

  const signPoleMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.35 });
  const buildRoadSign = (
    sx: number,
    sy: number,
    sz: number,
    yaw: number,
    l1: string,
    l2: string,
    bg: string
  ) => {
    const signGrp = new THREE.Group();
    signGrp.position.set(sx, sy, sz);
    signGrp.rotation.y = yaw;

    for (const px of [-1.4, 1.4]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 4.6, 8), signPoleMat);
      pole.position.set(px, 2.3, 0);
      signGrp.add(pole);
    }

    const sTex = createSignTexture(l1, l2, bg, maxAnisotropy);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 2.05, 0.14),
      [
        signPoleMat,
        signPoleMat,
        signPoleMat,
        signPoleMat,
        new THREE.MeshStandardMaterial({ map: sTex, roughness: 0.4 }),
        signPoleMat,
      ]
    );
    board.position.set(0, 3.85, 0);
    signGrp.add(board);
    worldGroup.add(signGrp);
  };

  for (const sp of signSpecs) {
    const smp = getSampleByS(sp.s);
    if (smp.isTunnel || smp.isBridge) continue;
    const sx = smp.x + smp.rx * sp.side * (roadWidth * 0.5 + 2.8);
    const sz = smp.z + smp.rz * sp.side * (roadWidth * 0.5 + 2.8);
    buildRoadSign(sx, smp.y, sz, Math.atan2(-smp.tx, -smp.tz), sp.l1, sp.l2, sp.bg);
  }

  // Dedicated Entrance Gore Signboard & Exit Merge Signboard at the Petrol Station Slip Roads
  buildRoadSign(-14.2, 4.0, -49.5, 0.32, 'FUEL ENTRY ↙', 'TRUCKS & TRAILERS', '#1e3a8a');
  buildRoadSign(-15.5, 4.0, -119.5, -0.55, 'EXIT → NH-3', 'MANALI · TOLL PLAZA', '#14532d');

  // ---------------------------------------------------
  // 6D. CONTINUOUS MERGED W-BEAM HIGHWAY GUARDRAILS, CHEVRONS & CONVEX MIRRORS
  // ---------------------------------------------------
  const chevronTex = createChevronBoardTexture(maxAnisotropy);
  const chevronBoardMat = new THREE.MeshStandardMaterial({
    map: chevronTex,
    emissive: 0xfacc15,
    emissiveMap: chevronTex,
    emissiveIntensity: 0.28,
    roughness: 0.32,
  });
  const guardrailSteelMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.74,
    roughness: 0.34,
    side: THREE.DoubleSide,
  });
  const convexMirrorRimMat = new THREE.MeshStandardMaterial({
    color: 0xea580c,
    roughness: 0.42,
    metalness: 0.12,
  });
  const convexMirrorLensMat = new THREE.MeshPhysicalMaterial({
    color: 0xe2e8f0,
    metalness: 0.96,
    roughness: 0.04,
    clearcoat: 1.0,
    envMapIntensity: 1.8,
  });

  // Helper: should a highway edge at sample index i and side (-1 left / +1 right) have a guardrail?
  const hasGuardrailAt = (idx: number, side: -1 | 1): boolean => {
    const smp = samples[idx];
    if (smp.isBridge || smp.isTunnel) return false;
    // Keep Toll Plaza clear
    if (Math.hypot(smp.x - tollSample.x, smp.z - tollSample.z) < 12) return false;
    // Keep Petrol Station entrance & exit slip roads completely open on left (-1) side
    const nearPetrolSlip =
      smp.x < 12 &&
      smp.x > -20 &&
      ((smp.z < -12 && smp.z > -54) || (smp.z < -100 && smp.z > -146));
    if (side === -1 && nearPetrolSlip) return false;
    // Keep Delivery Depots & Rest Area lay-bys completely open on right (+1) side
    if (side === 1 && isNearLaybyS(smp.s)) return false;
    return true;
  };

  // Single merged geometry for ALL highway W-beam steel guardrails (both sides) — ultra-fast GPU draw!
  const railEdgeOffset = roadWidth * 0.5 + 0.55; // ±8.55m outside 16m asphalt
  const railPos: number[] = [];
  const railIdx: number[] = [];
  let rVert = 0;
  const railPostTransforms: { x: number; y: number; z: number; yaw: number; side: number }[] = [];

  for (const side of [-1, 1] as const) {
    const lat = side * railEdgeOffset;
    const topLat = side * (railEdgeOffset + 0.16);
    for (let i = 0; i < numSamples; i++) {
      const next = (i + 1) % numSamples;
      if (!hasGuardrailAt(i, side) || !hasGuardrailAt(next, side)) continue;

      const s0 = samples[i];
      const s1 = samples[next];

      // Vertical galvanized W-beam face facing road (y + 0.50m to y + 0.92m)
      railPos.push(
        s0.x + s0.rx * lat, s0.y + 0.50, s0.z + s0.rz * lat,
        s0.x + s0.rx * lat, s0.y + 0.92, s0.z + s0.rz * lat,
        s1.x + s1.rx * lat, s1.y + 0.50, s1.z + s1.rz * lat,
        s1.x + s1.rx * lat, s1.y + 0.92, s1.z + s1.rz * lat
      );
      railIdx.push(rVert, rVert + 1, rVert + 2, rVert + 1, rVert + 3, rVert + 2);
      rVert += 4;

      // Top rail cap flange for solid 3D profile
      railPos.push(
        s0.x + s0.rx * lat, s0.y + 0.92, s0.z + s0.rz * lat,
        s0.x + s0.rx * topLat, s0.y + 0.92, s0.z + s0.rz * topLat,
        s1.x + s1.rx * lat, s1.y + 0.92, s1.z + s1.rz * lat,
        s1.x + s1.rx * topLat, s1.y + 0.92, s1.z + s1.rz * topLat
      );
      railIdx.push(rVert, rVert + 1, rVert + 2, rVert + 1, rVert + 3, rVert + 2);
      rVert += 4;

      if (i % 3 === 0) {
        railPostTransforms.push({
          x: s0.x + s0.rx * (lat + side * 0.12),
          y: s0.y,
          z: s0.z + s0.rz * (lat + side * 0.12),
          yaw: Math.atan2(-s0.tx, -s0.tz),
          side,
        });
      }
    }
  }

  const mergedRailGeo = new THREE.BufferGeometry();
  mergedRailGeo.setAttribute('position', new THREE.Float32BufferAttribute(railPos, 3));
  mergedRailGeo.setIndex(railIdx);
  mergedRailGeo.computeVertexNormals();
  worldGroup.add(new THREE.Mesh(mergedRailGeo, guardrailSteelMat));

  // Instanced Guardrail Steel Support Posts + Glowing Retro-Reflective Highway Delineator Caps
  const dummy = new THREE.Object3D();
  const railPostGeo = new THREE.BoxGeometry(0.14, 1.04, 0.14);
  railPostGeo.translate(0, 0.52, 0);
  const railPostInst = new THREE.InstancedMesh(railPostGeo, guardrailSteelMat, railPostTransforms.length);

  const reflectorCapGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
  reflectorCapGeo.translate(0, 1.06, 0);
  const reflectorCapMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.15,
    roughness: 0.25,
  });
  const reflectorCapInst = new THREE.InstancedMesh(
    reflectorCapGeo,
    reflectorCapMat,
    railPostTransforms.length
  );
  const leftReflCol = new THREE.Color('#ef4444');
  const rightReflCol = new THREE.Color('#facc15');

  railPostTransforms.forEach((p, idx) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    railPostInst.setMatrixAt(idx, dummy.matrix);
    reflectorCapInst.setMatrixAt(idx, dummy.matrix);
    reflectorCapInst.setColorAt(idx, p.side < 0 ? leftReflCol : rightReflCol);
  });
  railPostInst.instanceMatrix.needsUpdate = true;
  reflectorCapInst.instanceMatrix.needsUpdate = true;
  if (reflectorCapInst.instanceColor) reflectorCapInst.instanceColor.needsUpdate = true;
  railPostInst.computeBoundingSphere();
  reflectorCapInst.computeBoundingSphere();
  worldGroup.add(railPostInst, reflectorCapInst);

  // Retro-reflective Mountain Curve Chevrons & Convex Hairpin Mirrors outside the guardrail
  const chevronGeo = new THREE.BoxGeometry(1.15, 1.15, 0.08);
  const chevronPostGeo = new THREE.CylinderGeometry(0.055, 0.065, 2.35, 6);
  let lastConvexIdx = -40;
  for (let i = 0; i < numSamples; i += 6) {
    const smp = samples[i];
    if (smp.isBridge || smp.isTunnel) continue;
    const absCurv = Math.abs(smp.curvature);
    if (absCurv < 0.012) continue;

    const outerSide: -1 | 1 = smp.curvature > 0 ? -1 : 1;
    if (!hasGuardrailAt(i, outerSide)) continue;
    const edgeDist = railEdgeOffset + 0.85;
    const yaw = Math.atan2(-smp.tx, -smp.tz);

    const chevGrp = new THREE.Group();
    chevGrp.position.set(
      smp.x + smp.rx * outerSide * edgeDist,
      smp.y,
      smp.z + smp.rz * outerSide * edgeDist
    );
    chevGrp.rotation.y = yaw + (outerSide < 0 ? 0.34 : -0.34);

    const cPost = new THREE.Mesh(chevronPostGeo, signPoleMat);
    cPost.position.y = 1.15;
    chevGrp.add(cPost);

    const cBoard = new THREE.Mesh(chevronGeo, chevronBoardMat);
    cBoard.position.y = 1.85;
    if (smp.curvature < 0) cBoard.scale.x = -1;
    chevGrp.add(cBoard);
    worldGroup.add(chevGrp);

    if (absCurv > 0.0175 && i - lastConvexIdx > 36) {
      lastConvexIdx = i;
      const mirGrp = new THREE.Group();
      mirGrp.position.set(
        smp.x + smp.rx * outerSide * (edgeDist + 0.55),
        smp.y,
        smp.z + smp.rz * outerSide * (edgeDist + 0.55)
      );
      mirGrp.rotation.y = yaw + (outerSide < 0 ? 0.55 : -0.55);

      const mPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 3.6, 8), signPoleMat);
      mPole.position.y = 1.8;
      mirGrp.add(mPole);

      const mRim = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.14, 18), convexMirrorRimMat);
      mRim.rotation.x = Math.PI / 2;
      mRim.position.set(0, 3.35, 0);
      mirGrp.add(mRim);

      const mLens = new THREE.Mesh(
        new THREE.SphereGeometry(0.58, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.45),
        convexMirrorLensMat
      );
      mLens.rotation.x = Math.PI / 2;
      mLens.scale.set(1, 0.35, 1);
      mLens.position.set(0, 3.35, 0.04);
      mirGrp.add(mLens);

      worldGroup.add(mirGrp);
    }
  }

  // Street Lamps along Highway Start, Devprayag Village & Rest Area (safely outside guardrail at +9.9m)
  const lampPoleGeo = new THREE.CylinderGeometry(0.08, 0.12, 7.4, 6);
  const lampHeadGeo = new THREE.BoxGeometry(0.9, 0.18, 0.35);
  for (let i = 0; i < numSamples; i += 22) {
    const smp = samples[i];
    if (smp.isTunnel || smp.isBridge || isNearLaybyS(smp.s)) continue;
    const isLitZone =
      smp.zone === 'NH-3 Mountain Highway' ||
      smp.zone === 'Devprayag Ghat Village' ||
      smp.zone === 'Himalayan Freight Yard';
    if (!isLitZone) continue;

    const lx = smp.x + smp.rx * (roadWidth * 0.5 + 1.9);
    const lz = smp.z + smp.rz * (roadWidth * 0.5 + 1.9);
    const lg = new THREE.Group();
    lg.position.set(lx, smp.y, lz);
    lg.rotation.y = Math.atan2(-smp.tx, -smp.tz);

    const pole = new THREE.Mesh(lampPoleGeo, signPoleMat);
    pole.position.y = 3.7;
    lg.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.1, 0.1), signPoleMat);
    arm.position.set(-1.0, 7.3, 0);
    lg.add(arm);

    const bulb = new THREE.Mesh(lampHeadGeo, streetLampBulbMat);
    bulb.position.set(-1.85, 7.2, 0);
    lg.add(bulb);
    worldGroup.add(lg);
  }

  // ---------------------------------------------------
  // 7. INSTANCED HIMALAYAN PINE FOREST, GRASS & CLIFF ROCKS (STRICTLY OFF-ROAD!)
  // ---------------------------------------------------
  const treeTransforms: { x: number; y: number; z: number; scale: number; tint: number }[] = [];
  let seed = 4219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < 820; i++) {
    const sIdx = Math.floor(rand() * numSamples);
    const smp = samples[sIdx];
    if (smp.isBridge) continue;
    const side = rand() > 0.5 ? 1 : -1;
    const offset = 21.5 + rand() * 98;
    const tx = smp.x + smp.rx * side * offset + (rand() - 0.5) * 16;
    const tz = smp.z + smp.rz * side * offset + (rand() - 0.5) * 16;

    // Strict global clearance check against EVERY road sample, tunnel, lay-by, and yard!
    if (!isSafeOffRoad(tx, tz, 20.0)) continue;

    const ty = sampleTerrainHeight(tx, tz);
    if (ty < 3.0) continue; // keep out of deep river gorges

    treeTransforms.push({
      x: tx,
      y: ty - 0.35,
      z: tz,
      scale: 0.8 + rand() * 0.72,
      tint: rand(),
    });
  }

  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.44, 4.4, 8);
  trunkGeo.translate(0, 2.2, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x453224, roughness: 0.94 });
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeTransforms.length);

  // Realistic 3-Tier Himalayan Deodar/Pine Conifer Silhouette
  const foliageLowGeo = new THREE.ConeGeometry(3.1, 6.4, 8);
  foliageLowGeo.translate(0, 5.4, 0);
  const foliageMidGeo = new THREE.ConeGeometry(2.45, 5.6, 8);
  foliageMidGeo.translate(0, 8.4, 0);
  const foliageTopGeo = new THREE.ConeGeometry(1.65, 4.8, 8);
  foliageTopGeo.translate(0, 11.2, 0);
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 });
  const foliageLowInst = new THREE.InstancedMesh(foliageLowGeo, foliageMat, treeTransforms.length);
  const foliageMidInst = new THREE.InstancedMesh(foliageMidGeo, foliageMat, treeTransforms.length);
  const foliageTopInst = new THREE.InstancedMesh(foliageTopGeo, foliageMat, treeTransforms.length);

  const c1 = new THREE.Color('#1b3b22');
  const c2 = new THREE.Color('#28522f');
  const c3 = new THREE.Color('#386135');
  const treeCol = new THREE.Color();

  treeTransforms.forEach((tr, i) => {
    dummy.position.set(tr.x, tr.y, tr.z);
    dummy.rotation.set(0, tr.tint * Math.PI * 2, 0);
    dummy.scale.setScalar(tr.scale);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);
    foliageLowInst.setMatrixAt(i, dummy.matrix);
    foliageMidInst.setMatrixAt(i, dummy.matrix);
    foliageTopInst.setMatrixAt(i, dummy.matrix);

    if (tr.tint < 0.5) treeCol.copy(c1).lerp(c2, tr.tint * 2);
    else treeCol.copy(c2).lerp(c3, (tr.tint - 0.5) * 2);
    foliageLowInst.setColorAt(i, treeCol);
    foliageMidInst.setColorAt(i, treeCol.clone().multiplyScalar(1.06));
    foliageTopInst.setColorAt(i, treeCol.clone().multiplyScalar(1.14));
  });

  trunkInst.instanceMatrix.needsUpdate = true;
  foliageLowInst.instanceMatrix.needsUpdate = true;
  foliageMidInst.instanceMatrix.needsUpdate = true;
  foliageTopInst.instanceMatrix.needsUpdate = true;
  if (foliageLowInst.instanceColor) foliageLowInst.instanceColor.needsUpdate = true;
  if (foliageMidInst.instanceColor) foliageMidInst.instanceColor.needsUpdate = true;
  if (foliageTopInst.instanceColor) foliageTopInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  foliageLowInst.computeBoundingSphere();
  foliageMidInst.computeBoundingSphere();
  foliageTopInst.computeBoundingSphere();

  worldGroup.add(trunkInst, foliageLowInst, foliageMidInst, foliageTopInst);

  // Roadside Natural Himalayan Grass & Alpine Scrub Tufts (strictly outside 12.8m from road center!)
  const grassGeo = new THREE.ConeGeometry(0.65, 0.95, 5);
  grassGeo.translate(0, 0.45, 0);
  const grassMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 });
  const maxGrassCount = 520;
  const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, maxGrassCount);
  let gPlaced = 0;
  const gc1 = new THREE.Color('#3f5a30');
  const gc2 = new THREE.Color('#5c6f38');
  for (let i = 0; i < 950 && gPlaced < maxGrassCount; i++) {
    const sIdx = Math.floor(rand() * numSamples);
    const smp = samples[sIdx];
    if (smp.isBridge || smp.isTunnel) continue;
    const side = rand() > 0.5 ? 1 : -1;
    const gx = smp.x + smp.rx * side * (13.2 + rand() * 16.0);
    const gz = smp.z + smp.rz * side * (13.2 + rand() * 16.0);
    if (!isSafeOffRoad(gx, gz, 12.8)) continue;
    const gy = sampleTerrainHeight(gx, gz);
    if (gy < 3.5) continue;
    dummy.position.set(gx, gy - 0.1, gz);
    dummy.rotation.set((rand() - 0.5) * 0.25, rand() * Math.PI * 2, (rand() - 0.5) * 0.25);
    dummy.scale.set(0.7 + rand() * 1.1, 0.55 + rand() * 0.9, 0.7 + rand() * 1.1);
    dummy.updateMatrix();
    grassInst.setMatrixAt(gPlaced, dummy.matrix);
    grassInst.setColorAt(gPlaced, treeCol.copy(gc1).lerp(gc2, rand()));
    gPlaced++;
  }
  grassInst.count = gPlaced;
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  grassInst.computeBoundingSphere();
  worldGroup.add(grassInst);

  // Instanced Himalayan mountain cliff rocks (strictly >= 18.5m outside road & lay-bys — ZERO rocks on road!)
  const rockGeo = new THREE.DodecahedronGeometry(1.4, 1);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6b6760, roughness: 0.92, flatShading: true });
  const rockCount = 150;
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  let rPlaced = 0;
  for (let i = 0; i < 360 && rPlaced < rockCount; i++) {
    const sIdx = Math.floor(rand() * numSamples);
    const smp = samples[sIdx];
    if (smp.isBridge || smp.isTunnel) continue;
    const side = rand() > 0.5 ? 1 : -1;
    const rx = smp.x + smp.rx * side * (19.5 + rand() * 34);
    const rz = smp.z + smp.rz * side * (19.5 + rand() * 34);
    if (!isSafeOffRoad(rx, rz, 18.5)) continue;
    const ry = sampleTerrainHeight(rx, rz);
    dummy.position.set(rx, ry + 0.15, rz);
    dummy.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    dummy.scale.set(0.8 + rand() * 1.8, 0.6 + rand() * 1.2, 0.8 + rand() * 1.8);
    dummy.updateMatrix();
    rockInst.setMatrixAt(rPlaced, dummy.matrix);
    rPlaced++;
  }
  rockInst.count = rPlaced;
  rockInst.instanceMatrix.needsUpdate = true;
  rockInst.computeBoundingSphere();
  worldGroup.add(rockInst);

  // ---------------------------------------------------
  // 8. MISSION / DELIVERY TARGET BEACON (3D ANIMATED RING)
  // ---------------------------------------------------
  const beaconGroup = new THREE.Group();
  beaconGroup.visible = false;
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x22c55e,
    transparent: true,
    opacity: 0.75,
    side: THREE.DoubleSide,
  });
  const beaconRing = new THREE.Mesh(new THREE.RingGeometry(4.2, 5.1, 32), ringMat);
  beaconRing.rotation.x = -Math.PI / 2;
  beaconRing.position.y = 0.14;
  beaconGroup.add(beaconRing);

  const beaconPillar = new THREE.Mesh(
    new THREE.CylinderGeometry(2.2, 3.8, 22, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  beaconPillar.position.y = 11;
  beaconGroup.add(beaconPillar);
  worldGroup.add(beaconGroup);

  const setNightMode = (nightFactor: number) => {
    const glow = 0.15 + nightFactor * 2.8;
    windowGlowMat.emissiveIntensity = glow;
    streetLampBulbMat.emissiveIntensity = 0.15 + nightFactor * 3.4;
    canopyLedMat.emissiveIntensity = 1.2 + nightFactor * 2.6;
    canopyPointLight.intensity = 8 + nightFactor * 28;
    totemBoardMat.emissiveIntensity = 0.35 + nightFactor * 1.15;
    shopGlassMat.emissiveIntensity = 0.2 + nightFactor * 1.4;
    chevronBoardMat.emissiveIntensity = 0.22 + nightFactor * 1.35;
  };

  const setRoadWetness = (wetness: number) => {
    roadMaterial.roughness = THREE.MathUtils.lerp(0.88, 0.18, wetness);
    roadMaterial.metalness = THREE.MathUtils.lerp(0.06, 0.24, wetness);
    roadMaterial.clearcoat = wetness * 0.92;
    roadMaterial.clearcoatRoughness = THREE.MathUtils.lerp(0.32, 0.08, wetness);
    roadMaterial.envMapIntensity = THREE.MathUtils.lerp(0.95, 1.85, wetness);

    serviceRoadMat.roughness = THREE.MathUtils.lerp(0.86, 0.18, wetness);
    serviceRoadMat.clearcoat = wetness * 0.88;
    serviceRoadMat.clearcoatRoughness = THREE.MathUtils.lerp(0.32, 0.1, wetness);
  };

  const applyQuality = (quality: GraphicsQuality) => {
    grassInst.visible = quality !== 'low';
    if (quality === 'medium') grassInst.count = Math.floor(gPlaced * 0.55);
    else if (quality === 'high') grassInst.count = Math.floor(gPlaced * 0.8);
    else grassInst.count = gPlaced;
    const bScale = quality === 'low' ? 0 : quality === 'medium' ? 0.024 : 0.04;
    roadMaterial.bumpScale = bScale;
    serviceRoadMat.bumpScale = bScale * 0.85;
  };

  const updateBeacon = (targetPos: THREE.Vector3 | null, elapsed: number, isRefueling = false) => {
    // Animate petrol pump refueling ring highlight
    refuelPadMat.opacity = isRefueling
      ? 0.72 + Math.sin(elapsed * 6) * 0.18
      : 0.35 + Math.sin(elapsed * 2.5) * 0.12;
    refuelPadMat.color.setHex(isRefueling ? 0x38bdf8 : 0x22c55e);

    if (!targetPos) {
      beaconGroup.visible = false;
      return;
    }
    beaconGroup.visible = true;
    beaconGroup.position.copy(targetPos);
    const pulse = 1 + Math.sin(elapsed * 4) * 0.08;
    beaconRing.scale.set(pulse, pulse, 1);
    beaconPillar.rotation.y = elapsed * 0.8;
  };

  // Precomputed Minimap Geometry (Highway Loop + Entrance/Exit Slip Roads + Petrol Station + Parking Court)
  const highwayLoop: { x: number; z: number }[] = [];
  for (let i = 0; i < numSamples; i += 6) {
    highwayLoop.push({ x: samples[i].x, z: samples[i].z });
  }
  const minimapData: MinimapMapData = {
    highwayLoop,
    entranceRoad: sampleCurve2D(entranceCurve, 14),
    exitRoad: sampleCurve2D(exitCurve, 14),
    parkingLoop: [
      { x: -32, z: -61.5 },
      { x: -58, z: -61.5 },
      { x: -58, z: -116 },
      { x: -58, z: -90.5 },
      { x: -32, z: -90.5 },
    ],
    petrolStation: { x: refuelPosition.x, z: refuelPosition.z, width: 19, length: 41 },
    parkingBays: parkingBays.map((b) => ({ x: b.x, z: b.z, heading: b.heading })),
    tollPlaza: { x: tollSample.x, z: tollSample.z },
  };

  const updateYardAnimation = (
    dt: number,
    elapsed: number,
    isLoading: boolean,
    loadProgress: number,
    cargoType: CargoType,
    activeUnloadContractId: string | null,
    isUnloading: boolean,
    unloadProgress: number
  ) => {
    // Animate Yard Workers (subtle idle breathing + energetic arm guiding during active loading)
    for (let i = 0; i < yardWorkers.length; i++) {
      const w = yardWorkers[i];
      if (isLoading && i === 0) {
        w.rightArm.rotation.x = -2.2 + Math.sin(elapsed * 7.5) * 0.45;
        w.leftArm.rotation.x = -0.5 + Math.cos(elapsed * 4.0) * 0.15;
      } else {
        w.rightArm.rotation.x = -0.15 + Math.sin(elapsed * 2.1 + i * 1.4) * 0.12;
        w.leftArm.rotation.x = -0.1 + Math.cos(elapsed * 1.8 + i) * 0.1;
      }
    }

    // Animate Loading Yard Forklift (5 shuttle trips from warehouse dock x=-69.5 to trailer flank x=-64.8)
    const setForkliftCargo = (fk: ForkliftRig, visible: boolean) => {
      fk.cargoBox.visible = visible;
      if (visible) {
        fk.cargoVariants.cement.visible = cargoType === 'cement';
        fk.cargoVariants.sand.visible = cargoType === 'sand';
        fk.cargoVariants.bricks.visible = cargoType === 'bricks';
        fk.cargoVariants.steel.visible = cargoType === 'steel';
      }
    };

    if (isLoading) {
      const pct = Math.max(0, Math.min(99.9, loadProgress));
      const tripIdx = Math.min(4, Math.floor(pct / 20)); // 5 pallets for 5 trailer slots
      const phase = (pct % 20) / 20; // 0..1 within current trip
      const targetZ = loadingBayPos.z + 2.5 + tripIdx * 2.0; // aligns along trailer deck slots!

      let fx = -69.5;
      let liftY = 0.28;
      let carrying = false;
      let wheelDir = 0;

      if (phase < 0.42) {
        // Drive loaded pallet from warehouse dock toward trailer
        const t = phase / 0.42;
        fx = THREE.MathUtils.lerp(-69.5, -65.1, t);
        liftY = THREE.MathUtils.lerp(0.38, 1.32, t);
        carrying = true;
        wheelDir = 1;
      } else if (phase < 0.62) {
        // Place pallet gently onto trailer flatbed
        const t = (phase - 0.42) / 0.2;
        fx = -65.1;
        liftY = THREE.MathUtils.lerp(1.32, 1.18, t);
        carrying = t < 0.55;
        wheelDir = 0;
      } else {
        // Reverse back to warehouse shutter for next pallet
        const t = (phase - 0.62) / 0.38;
        fx = THREE.MathUtils.lerp(-65.1, -69.5, t);
        liftY = THREE.MathUtils.lerp(1.18, 0.3, t);
        carrying = false;
        wheelDir = -1;
      }

      yardForklift.root.position.x = THREE.MathUtils.damp(yardForklift.root.position.x, fx, 9, dt);
      yardForklift.root.position.z = THREE.MathUtils.damp(yardForklift.root.position.z, targetZ, 7, dt);
      yardForklift.carriage.position.y = THREE.MathUtils.damp(yardForklift.carriage.position.y, liftY, 10, dt);
      setForkliftCargo(yardForklift, carrying);
      yardForklift.beaconMat.emissiveIntensity = Math.sin(elapsed * 14) > 0 ? 3.2 : 0.3;
      if (wheelDir !== 0) {
        for (const wh of yardForklift.wheels) wh.rotation.x += wheelDir * dt * 6.5;
      }
    } else {
      // Idle parked neatly beside warehouse dock
      yardForklift.root.position.x = THREE.MathUtils.damp(yardForklift.root.position.x, -69.2, 4, dt);
      yardForklift.root.position.z = THREE.MathUtils.damp(yardForklift.root.position.z, -83.5, 4, dt);
      yardForklift.carriage.position.y = THREE.MathUtils.damp(yardForklift.carriage.position.y, 0.26, 6, dt);
      setForkliftCargo(yardForklift, false);
      yardForklift.beaconMat.emissiveIntensity = 0.4;
    }

    // Animate Active Destination Delivery Depot Forklift & Worker during Unloading
    for (const d of deliveryDepotsList) {
      const isThisDepot = d.contractId === activeUnloadContractId;
      d.worker.rightArm.rotation.x =
        isThisDepot && isUnloading
          ? -2.1 + Math.sin(elapsed * 7.5) * 0.42
          : -0.2 + Math.sin(elapsed * 2.2) * 0.14;

      if (isThisDepot && isUnloading) {
        const phase = ((unloadProgress % 25) / 25); // 4 smooth unloading cycles
        const reach = phase < 0.45 ? phase / 0.45 : phase < 0.6 ? 1 : 1 - (phase - 0.6) / 0.4;
        const offsetDist = reach * 2.8;
        d.forklift.root.position.x = d.baseForkliftPos.x - d.roadRightX * offsetDist;
        d.forklift.root.position.z = d.baseForkliftPos.z - d.roadRightZ * offsetDist;
        d.forklift.carriage.position.y = 0.32 + reach * 1.02;
        setForkliftCargo(d.forklift, phase >= 0.48);
        d.forklift.beaconMat.emissiveIntensity = Math.sin(elapsed * 14) > 0 ? 3.2 : 0.3;
        for (const wh of d.forklift.wheels) wh.rotation.x += (phase < 0.45 ? 1 : -1) * dt * 5.2;
      } else {
        d.forklift.root.position.copy(d.baseForkliftPos);
        d.forklift.carriage.position.y = 0.28;
        setForkliftCargo(d.forklift, false);
        d.forklift.beaconMat.emissiveIntensity = 0.35;
      }
    }
  };

  const updateEnvironment = (
    dt: number,
    _elapsed: number,
    playerX: number,
    playerY: number,
    playerZ: number
  ) => {
    // Animate cascading Himalayan waterfalls
    waterfallTex.offset.y = (waterfallTex.offset.y + dt * 0.85) % 1;

    // Position the 2 pooled dynamic PointLights at the 2 closest tunnel ceiling lamps within 95m
    if (tunnelLightPoints.length > 0 && tunnelLampPositions.length > 0) {
      let bestIdx1 = -1;
      let bestD1 = 95 * 95;
      let bestIdx2 = -1;
      let bestD2 = 95 * 95;

      for (let i = 0; i < tunnelLampPositions.length; i++) {
        const lp = tunnelLampPositions[i];
        const dx = lp.x - playerX;
        const dy = lp.y - playerY;
        const dz = lp.z - playerZ;
        const dSq = dx * dx + dy * dy + dz * dz;
        if (dSq < bestD1) {
          bestD2 = bestD1;
          bestIdx2 = bestIdx1;
          bestD1 = dSq;
          bestIdx1 = i;
        } else if (dSq < bestD2) {
          bestD2 = dSq;
          bestIdx2 = i;
        }
      }

      const chosen = [
        { idx: bestIdx1, dSq: bestD1 },
        { idx: bestIdx2, dSq: bestD2 },
      ];
      for (let k = 0; k < tunnelLightPoints.length; k++) {
        const pt = tunnelLightPoints[k];
        const c = chosen[k];
        if (c && c.idx >= 0) {
          const lp = tunnelLampPositions[c.idx];
          pt.position.set(lp.x, lp.y - 1.2, lp.z);
          const dist = Math.sqrt(c.dSq);
          const fade = THREE.MathUtils.clamp(1 - (dist - 35) / 60, 0, 1);
          pt.intensity = 34 * fade;
        } else {
          pt.intensity = 0;
        }
      }
    }
  };

  const dispose = () => {
    roadPBR.dispose();
    serviceRoadTex.dispose();
    concreteForecourtTex.dispose();
    curbTex.dispose();
    arrowStraightTex.dispose();
    arrowLeftFuelTex.dispose();
    arrowRightExitTex.dispose();
    dieselBayTex.dispose();
    terrainTex.dispose();
    rockTex.dispose();
    tunnelVaultTex.dispose();
    waterfallTex.dispose();
    canopyTex.dispose();
    totemTex.dispose();
    dispenserTex.dispose();
    shopTex.dispose();
    tollTex.dispose();
    chevronTex.dispose();
    warehouseSignTex.dispose();
    aoTex.dispose();
    worldGroup.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
        else m.material.dispose();
      }
    });
  };

  return {
    worldGroup,
    samples,
    totalLength,
    roadMaterial,
    nightLampMats,
    tunnelLightPoints,
    beaconGroup,
    parkingBays,
    yardCenter,
    loadingBayPos,
    deliveryDepots: deliveryDepotsList.map((d) => ({
      contractId: d.contractId,
      x: d.x,
      y: d.y,
      z: d.z,
      heading: d.heading,
      name: d.name,
    })),
    refuelPosition,
    minimapData,
    getSampleByS,
    findClosestRoadSample,
    getGroundHeightAt,
    isNearOpenLayby,
    resolvePlazaCollision,
    setNightMode,
    setRoadWetness,
    applyQuality,
    updateBeacon,
    updateYardAnimation,
    updateEnvironment,
    dispose,
  };
}

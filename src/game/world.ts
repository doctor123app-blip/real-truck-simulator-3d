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
} from './textures';
import { GraphicsQuality, MinimapMapData, RoadSample, RoadZone } from './types';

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
  resolvePlazaCollision: (x: number, z: number, radius: number) => {
    x: number;
    z: number;
    hit: boolean;
  };
  setNightMode: (nightFactor: number) => void;
  setRoadWetness: (wetness: number) => void;
  applyQuality: (quality: GraphicsQuality) => void;
  updateBeacon: (targetPos: THREE.Vector3 | null, elapsed: number, isRefueling?: boolean) => void;
  dispose: () => void;
}

// Dramatic closed-loop Indian Himalayan mountain circuit (~2650m)
// Preserves NH-3 Straight (pts 0-1) for Petrol Station & Freight Yard alignment,
// then climbs into Rohtang Hairpin Ghats switchbacks -> Sutlej Truss Bridge
// -> Atal Rock Tunnel -> Devprayag Ghat Village -> Foothill Hairpin Descent
function buildRoadSpline(): THREE.CatmullRomCurve3 {
  const pts: THREE.Vector3[] = [
    new THREE.Vector3(0, 4, 0),          // 0: Highway Start (next to Freight Yard & Petrol Pump Entry)
    new THREE.Vector3(0, 4, -140),       // 1: Valley Express Straight (Petrol Pump Exit)
    new THREE.Vector3(16, 6, -248),      // 2: Toll Plaza Straight & Ghat Approach
    new THREE.Vector3(118, 16, -342),    // 3: Shimla Pine Forest Sweep
    new THREE.Vector3(214, 27, -326),    // 4: Rohtang Hairpin #1 (Tight Right Switchback)
    new THREE.Vector3(172, 35, -432),    // 5: Rohtang Cliffside S-Bend (Sharp Left Hairpin)
    new THREE.Vector3(308, 44, -454),    // 6: High-Altitude Mountain Pass Ridge
    new THREE.Vector3(418, 39, -356),    // 7: Hairpin #2 Steep Cliff Descent
    new THREE.Vector3(445, 32, -210),    // 8: Sutlej River Bridge Entry
    new THREE.Vector3(445, 32, -45),     // 9: Sutlej Steel Truss Bridge Exit
    new THREE.Vector3(416, 35, 108),     // 10: Cliffside Blind Turn Approach
    new THREE.Vector3(310, 36, 210),     // 11: Atal Rock Tunnel Entry
    new THREE.Vector3(175, 34, 265),     // 12: Atal Rock Tunnel Exit
    new THREE.Vector3(58, 24, 294),      // 13: Devprayag Village Curve
    new THREE.Vector3(-82, 16, 262),     // 14: Village Main Bazaar
    new THREE.Vector3(-164, 11, 168),    // 15: Foothill Hairpin Bend
    new THREE.Vector3(-96, 5, 62),       // 16: Valley Return Merge
  ];
  return new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.45);
}

function classifyZone(u: number, p: THREE.Vector3): { zone: RoadZone; isBridge: boolean; isTunnel: boolean } {
  if (p.x > 426 && p.z > -206 && p.z < -48) {
    return { zone: 'Sutlej Truss Bridge', isBridge: true, isTunnel: false };
  }
  if (p.x > 178 && p.x < 308 && p.z > 206 && p.z < 276) {
    return { zone: 'Atal Rock Tunnel', isBridge: false, isTunnel: true };
  }
  if (u < 0.1 || u > 0.93) {
    return { zone: 'NH-3 Mountain Highway', isBridge: false, isTunnel: false };
  }
  if (u < 0.18) {
    return { zone: 'Shimla Pine Forest', isBridge: false, isTunnel: false };
  }
  if (u < 0.39) {
    return { zone: 'Rohtang Hairpin Ghats', isBridge: false, isTunnel: false };
  }
  if (u < 0.57) {
    return { zone: 'Rohtang Hairpin Ghats', isBridge: false, isTunnel: false };
  }
  if (u < 0.85) {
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
  const numSamples = 1080;
  const roadWidth = 14.0;

  const samples: RoadSample[] = [];
  for (let i = 0; i < numSamples; i++) {
    const u = i / numSamples;
    const p = spline.getPointAt(u);
    const t = spline.getTangentAt(u).normalize();
    const rxLen = Math.hypot(t.z, -t.x) || 1;
    const rx = -t.z / rxLen;
    const rz = t.x / rxLen;
    const { zone, isBridge, isTunnel } = classifyZone(u, p);

    samples.push({
      s: u * totalLength,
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
  const spanSamples = 3;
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

  const findClosestRoadSample = (x: number, z: number, hintIdx?: number) => {
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintIdx !== undefined) {
      // Search local window ±35 samples first
      for (let d = -35; d <= 35; d++) {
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

    if (bestDistSq > 900) {
      // Fallback full coarse+fine scan
      for (let i = 0; i < numSamples; i += 4) {
        const smp = samples[i];
        const dx = x - smp.x;
        const dz = z - smp.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
      for (let d = -4; d <= 4; d++) {
        const idx = (bestIdx + d + numSamples) % numSamples;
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

    const smp = samples[bestIdx];
    const dx = x - smp.x;
    const dz = z - smp.z;
    const lateralOffset = dx * smp.rx + dz * smp.rz;
    return { sample: smp, index: bestIdx, lateralOffset, distSq: bestDistSq };
  };

  // Procedural Himalayan terrain elevation function
  const rawTerrainHeight = (x: number, z: number): number => {
    const ridge1 = Math.sin(x * 0.0065 + 0.5) * Math.cos(z * 0.006 - 0.3) * 34;
    const ridge2 = Math.sin(x * 0.014 - z * 0.011) * 14;
    const detail = Math.cos(x * 0.032 + z * 0.028) * 3.5;
    // Outer majestic mountain rim around the entire valley so there's never an empty horizon edge
    const cx = x - 150;
    const cz = z + 60;
    const distFromCenter = Math.hypot(cx, cz);
    const rim = Math.max(0, (distFromCenter - 440) * 0.34);
    // River gorge beneath Sutlej bridge around x = 445, z = -125
    const riverDist = Math.abs((x - 445) * 0.3 + (z + 125) * 0.95);
    const riverCarve = Math.exp(-(riverDist * riverDist) / 4200) * -28;
    return 10 + ridge1 + ridge2 + detail + rim + riverCarve;
  };

  // Exact terrain elevation blended seamlessly with road, slip roads, forecourt & parking court
  const sampleTerrainHeight = (x: number, z: number): number => {
    // Smoothly grade terrain under the Petrol Station, Slip Roads, and Truck Parking Court
    if (
      x >= yardBounds.minX - 18 &&
      x <= yardBounds.maxX + 10 &&
      z >= yardBounds.minZ - 18 &&
      z <= yardBounds.maxZ + 18
    ) {
      const pInfo = getPavedPlazaDistance(x, z);
      if (pInfo.minDist <= 1.2) return yardCenter.y - 0.08;
      if (pInfo.minDist < 19) {
        const blend = (pInfo.minDist - 1.2) / 17.8;
        const s = blend * blend * (3 - 2 * blend);
        return THREE.MathUtils.lerp(yardCenter.y - 0.08, rawTerrainHeight(x, z), s);
      }
    }

    const closest = findClosestRoadSample(x, z);
    const dist = Math.sqrt(closest.distSq);
    const smp = closest.sample;

    if (smp.isBridge) {
      const h = rawTerrainHeight(x, z);
      return Math.min(h, smp.y - 16);
    }

    if (smp.isTunnel) {
      const h = rawTerrainHeight(x, z);
      return Math.max(h + 26, smp.y + 18);
    }

    const halfW = smp.width * 0.5 + 2.6;
    if (dist <= halfW) {
      return smp.y - 0.14;
    }
    if (dist < halfW + 26) {
      const t = (dist - halfW) / 26;
      const smooth = t * t * (3 - 2 * t);
      return THREE.MathUtils.lerp(smp.y - 0.14, rawTerrainHeight(x, z), smooth);
    }
    return rawTerrainHeight(x, z);
  };

  const getGroundHeightAt = (x: number, z: number, hintIdx?: number) => {
    const closest = findClosestRoadSample(x, z, hintIdx);
    // Check if truck is on the connected Petrol Station Slip Roads, Forecourt, or Parking Court
    if (x < -7.2 && x > -76 && z < -13 && z > -141) {
      const pInfo = getPavedPlazaDistance(x, z);
      const zoneLabel = pInfo.onForecourt
        ? 'Bharat Highway Petrol Pump'
        : pInfo.onEntrance
        ? 'Petrol Pump Entrance Road'
        : pInfo.onExit
        ? 'Petrol Pump Exit Road'
        : 'Himalayan Truck Parking Plaza';
      return {
        height: yardCenter.y,
        onYard: true,
        zoneLabel,
        roadSample: closest.sample,
        roadIndex: closest.index,
        lateralOffset: closest.lateralOffset,
      };
    }
    const roadSnapHalf = closest.sample.width * 0.5 + 3.0;
    if (
      Math.abs(closest.lateralOffset) <= roadSnapHalf &&
      closest.distSq <= (roadSnapHalf + 1.2) * (roadSnapHalf + 1.2)
    ) {
      return {
        height: closest.sample.y,
        onYard: false,
        zoneLabel: null,
        roadSample: closest.sample,
        roadIndex: closest.index,
        lateralOffset: closest.lateralOffset,
      };
    }
    return {
      height: sampleTerrainHeight(x, z),
      onYard: false,
      zoneLabel: null,
      roadSample: closest.sample,
      roadIndex: closest.index,
      lateralOffset: closest.lateralOffset,
    };
  };

  // ---------------------------------------------------
  // 1. CONTINUOUS 3D PHOTOREALISTIC PBR ASPHALT ROAD RIBBON
  // ---------------------------------------------------
  const roadPBR = createRoadPBRTextures(maxAnisotropy);
  const roadMaterial = new THREE.MeshPhysicalMaterial({
    map: roadPBR.map,
    bumpMap: roadPBR.bumpMap,
    bumpScale: 0.035,
    roughnessMap: roadPBR.roughnessMap,
    roughness: 0.88,
    metalness: 0.06,
    clearcoat: 0.0,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.0,
  });

  const roadPos: number[] = [];
  const roadNorm: number[] = [];
  const roadUv: number[] = [];
  const roadIndices: number[] = [];

  for (let i = 0; i <= numSamples; i++) {
    const smp = samples[i % numSamples];
    const half = smp.width * 0.5;
    const vCoord = (i / numSamples) * (totalLength / 14);

    // Left edge
    roadPos.push(smp.x - smp.rx * half, smp.y + 0.02, smp.z - smp.rz * half);
    roadNorm.push(0, 1, 0);
    roadUv.push(0, vCoord);

    // Right edge
    roadPos.push(smp.x + smp.rx * half, smp.y + 0.02, smp.z + smp.rz * half);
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

  // Continuous Paved Gravel Highway Shoulders on both sides of NH-3 (seamlessly grounding road into hills)
  const shoulderMat = new THREE.MeshStandardMaterial({
    color: 0x5c5346,
    roughness: 0.96,
    metalness: 0.02,
  });
  const buildHighwayShoulder = (side: -1 | 1) => {
    const sPos: number[] = [];
    const sIndices: number[] = [];
    let vIdx = 0;
    for (let i = 0; i < numSamples; i++) {
      const s0 = samples[i];
      const s1 = samples[(i + 1) % numSamples];
      if (s0.isBridge || s0.isTunnel || s1.isBridge || s1.isTunnel) continue;
      // Leave clean open junctions on the West (-1) side for Petrol Station Entrance & Exit Slip Roads!
      if (
        side === -1 &&
        s0.x < 10 &&
        s0.x > -15 &&
        ((s0.z < -13 && s0.z > -50) || (s0.z < -104 && s0.z > -142))
      ) {
        continue;
      }
      const inOff = s0.width * 0.5 - 0.15;
      const outOff = s0.width * 0.5 + 2.35;
      sPos.push(
        s0.x + s0.rx * side * inOff, s0.y + 0.0, s0.z + s0.rz * side * inOff,
        s0.x + s0.rx * side * outOff, s0.y - 0.32, s0.z + s0.rz * side * outOff,
        s1.x + s1.rx * side * inOff, s1.y + 0.0, s1.z + s1.rz * side * inOff,
        s1.x + s1.rx * side * outOff, s1.y - 0.32, s1.z + s1.rz * side * outOff
      );
      if (side === 1) {
        sIndices.push(vIdx, vIdx + 1, vIdx + 2, vIdx + 1, vIdx + 3, vIdx + 2);
      } else {
        sIndices.push(vIdx, vIdx + 2, vIdx + 1, vIdx + 1, vIdx + 2, vIdx + 3);
      }
      vIdx += 4;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
    geo.setIndex(sIndices);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, shoulderMat);
    m.receiveShadow = true;
    worldGroup.add(m);
  };
  buildHighwayShoulder(-1);
  buildHighwayShoulder(1);

  // ---------------------------------------------------
  // 2. HIMALAYAN MOUNTAIN TERRAIN + RIVER WATER
  // ---------------------------------------------------
  const terrainTex = createTerrainTexture(maxAnisotropy);
  const terrainMat = new THREE.MeshStandardMaterial({
    map: terrainTex,
    roughness: 0.94,
    metalness: 0.02,
    vertexColors: true,
  });

  const terrainSize = 1650;
  const terrainSegs = 132;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const colorLow = new THREE.Color('#3b5231');
  const colorMid = new THREE.Color('#5a6745');
  const colorRock = new THREE.Color('#6b645c');
  const colorSnow = new THREE.Color('#dde5ee');
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i) + 150;
    const vz = posAttr.getZ(i) - 60;
    posAttr.setX(i, vx);
    posAttr.setZ(i, vz);
    const vy = sampleTerrainHeight(vx, vz);
    posAttr.setY(i, vy);

    if (vy < 14) {
      tmpColor.copy(colorLow).lerp(colorMid, Math.max(0, (vy + 5) / 19));
    } else if (vy < 44) {
      tmpColor.copy(colorMid).lerp(colorRock, (vy - 14) / 30);
    } else if (vy < 85) {
      tmpColor.copy(colorRock).lerp(colorSnow, Math.min(1, (vy - 44) / 41));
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

  // Shimmering Reflective Himalayan River in the gorge under the bridge
  const riverGeo = new THREE.PlaneGeometry(340, 140);
  riverGeo.rotateX(-Math.PI / 2);
  const riverMat = new THREE.MeshPhysicalMaterial({
    color: 0x16536e,
    roughness: 0.12,
    metalness: 0.35,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.5,
  });
  const riverMesh = new THREE.Mesh(riverGeo, riverMat);
  riverMesh.position.set(445, 7.5, -125);
  riverMesh.rotation.y = 0.28;
  worldGroup.add(riverMesh);

  // ---------------------------------------------------
  // 3. SUTLEJ STEEL TRUSS BRIDGE
  // ---------------------------------------------------
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.48,
    metalness: 0.72,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.86,
    metalness: 0.05,
  });

  const bridgeSamples = samples.filter((s) => s.isBridge);
  for (let i = 0; i < bridgeSamples.length; i += 6) {
    const s = bridgeSamples[i];
    const yaw = Math.atan2(-s.tx, -s.tz);

    // Bridge concrete deck slab under road
    const deck = new THREE.Mesh(new THREE.BoxGeometry(roadWidth + 1.4, 1.1, 14.5), concreteMat);
    deck.position.set(s.x, s.y - 0.55, s.z);
    deck.rotation.y = yaw;
    worldGroup.add(deck);

    // Steel truss portals on every second bay
    if (i % 12 === 0) {
      const bayGroup = new THREE.Group();
      bayGroup.position.set(s.x, s.y, s.z);
      bayGroup.rotation.y = yaw;

      // Left & right vertical steel truss columns
      for (const side of [-1, 1]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.2, 0.45), steelMat);
        col.position.set(side * (roadWidth * 0.5 + 0.5), 3.6, 0);
        bayGroup.add(col);

        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.1, 28), steelMat);
        rail.position.set(side * (roadWidth * 0.5 + 0.45), 0.85, 0);
        bayGroup.add(rail);

        const topChord = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 28), steelMat);
        topChord.position.set(side * (roadWidth * 0.5 + 0.5), 7.2, 0);
        bayGroup.add(topChord);

        // Diagonal truss struts
        const diag = new THREE.Mesh(new THREE.BoxGeometry(0.28, 8.8, 0.28), steelMat);
        diag.position.set(side * (roadWidth * 0.5 + 0.5), 3.6, 6.5);
        diag.rotation.x = 0.62;
        bayGroup.add(diag);
      }

      // Overhead cross-brace
      const beam = new THREE.Mesh(new THREE.BoxGeometry(roadWidth + 1.4, 0.45, 0.45), steelMat);
      beam.position.set(0, 7.2, 0);
      bayGroup.add(beam);

      // Tall concrete bridge piers extending into the river valley
      for (const side of [-4.2, 4.2]) {
        const pier = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.45, 28, 10), concreteMat);
        pier.position.set(side, -14.5, 0);
        bayGroup.add(pier);
      }

      worldGroup.add(bayGroup);
    }
  }

  // ---------------------------------------------------
  // 4. ATAL ROCK-CUT MOUNTAIN TUNNEL (LIT INSIDE)
  // ---------------------------------------------------
  const rockTex = createRockTexture(maxAnisotropy);
  const tunnelWallMat = new THREE.MeshStandardMaterial({
    map: rockTex,
    color: 0x52525b,
    roughness: 0.9,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const tunnelLampMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 2.4,
    roughness: 0.2,
  });
  const tunnelLightPoints: THREE.PointLight[] = [];

  const tunnelSamples = samples.filter((s) => s.isTunnel);
  for (let i = 0; i < tunnelSamples.length; i += 4) {
    const s = tunnelSamples[i];
    const yaw = Math.atan2(-s.tx, -s.tz);

    const archGroup = new THREE.Group();
    archGroup.position.set(s.x, s.y, s.z);
    archGroup.rotation.y = yaw;

    // Arched concrete & rock tunnel shell
    const archGeo = new THREE.CylinderGeometry(8.2, 8.2, 10.6, 14, 1, true, 0, Math.PI);
    archGeo.rotateZ(Math.PI / 2);
    archGeo.rotateY(Math.PI / 2);
    const arch = new THREE.Mesh(archGeo, tunnelWallMat);
    arch.position.y = 0.8;
    archGroup.add(arch);

    // Side concrete curbs inside tunnel
    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.0, 10.6), concreteMat);
      curb.position.set(side * 7.6, 0.5, 0);
      archGroup.add(curb);
    }

    // Overhead warm sodium tunnel lights
    if (i % 12 === 0) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.16, 0.45), tunnelLampMat);
      lamp.position.set(0, 8.5, 0);
      archGroup.add(lamp);

      if (!isSoftwareGl && tunnelLightPoints.length < 4 && i % 24 === 0) {
        const pt = new THREE.PointLight(0xffb454, 24, 48, 1.4);
        pt.position.set(s.x, s.y + 7.2, s.z);
        worldGroup.add(pt);
        tunnelLightPoints.push(pt);
      }
    }

    // Concrete portal frame at tunnel entrance & exit
    if (i === 0 || i >= tunnelSamples.length - 4) {
      const portal = new THREE.Mesh(new THREE.BoxGeometry(19.5, 3.2, 2.2), concreteMat);
      portal.position.set(0, 8.8, 0);
      archGroup.add(portal);
    }

    worldGroup.add(archGroup);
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
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65, metalness: 0.4 });
  for (const dz of [-18, -4, 10, 22]) {
    const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.4, 5.2), doorMat);
    shutter.position.set(5.05, 2.2, dz);
    warehouse.add(shutter);
  }
  worldGroup.add(warehouse);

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
    new THREE.BoxGeometry(19.6, 1.45, 7.6),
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

  // Outer piers & center divider toll booth (leaving 6.8m clear wide lanes on both sides for truck + traffic!)
  for (const tx of [-8.8, 0, 8.8]) {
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
  for (const lx of [-3.6, 3.6]) {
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
    .filter(({ s }) => s.zone === 'Devprayag Ghat Village' && !s.isTunnel && !s.isBridge);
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
    const dist = 16.5 + (i % 3) * 4.2;
    const hx = smp.x + smp.rx * side * dist;
    const hz = smp.z + smp.rz * side * dist;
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

  // Authentic Indian Highway Direction Signs + Dangerous Ghat Hairpin Warning Signs
  const signSpecs = [
    { idx: 7, side: -1, l1: 'PETROL PUMP 30m ↙', l2: 'DIESEL · MART · KEEP LEFT', bg: '#1e3a8a' },
    { idx: 8, side: 1, l1: 'NH-3 MANALI', l2: 'PETROL PUMP LEFT · TOLL AHEAD', bg: '#14532d' },
    { idx: 155, side: 1, l1: 'HAIRPIN BEND ⚠', l2: 'ROHTANG GHAT · USE LOW GEAR', bg: '#b45309' },
    { idx: 225, side: -1, l1: 'SHARP S-CURVE ⚠', l2: 'STEEP CLIFF · MAX 25 KM/H', bg: '#991b1b' },
    { idx: 330, side: 1, l1: 'STEEP DESCENT ⚠', l2: 'USE ENGINE BRAKE · LOW GEAR', bg: '#b45309' },
    { idx: 420, side: 1, l1: 'SUTLEJ BRIDGE', l2: 'MAX LOAD 40 TON', bg: '#1e3a8a' },
    { idx: 560, side: 1, l1: 'BLIND TURN ⚠', l2: 'SOUND HORN · KEEP LEFT', bg: '#991b1b' },
    { idx: 610, side: 1, l1: 'ATAL TUNNEL', l2: 'SWITCH ON HEADLIGHTS', bg: '#14532d' },
    { idx: 760, side: 1, l1: 'DEVPRAYAG', l2: 'VILLAGE · SLOW 40', bg: '#14532d' },
    { idx: 895, side: 1, l1: 'HAIRPIN BEND ⚠', l2: 'FOOTHILL DESCENT · 30 KM/H', bg: '#b45309' },
    { idx: 1030, side: -1, l1: 'FUEL STATION AHEAD', l2: '24x7 DIESEL PUMP · 150m', bg: '#1e3a8a' },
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
      new THREE.BoxGeometry(4.1, 2.0, 0.14),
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
    const smp = samples[sp.idx % numSamples];
    const sx = smp.x + smp.rx * sp.side * 9.5;
    const sz = smp.z + smp.rz * sp.side * 9.5;
    buildRoadSign(sx, smp.y, sz, Math.atan2(-smp.tx, -smp.tz), sp.l1, sp.l2, sp.bg);
  }

  // Dedicated Entrance Gore Signboard & Exit Merge Signboard at the Petrol Station Slip Roads
  buildRoadSign(-14.2, 4.0, -49.5, 0.32, 'FUEL ENTRY ↙', 'TRUCKS & TRAILERS', '#1e3a8a');
  buildRoadSign(-15.5, 4.0, -119.5, -0.55, 'EXIT → NH-3', 'MANALI · TOLL PLAZA', '#14532d');

  // ---------------------------------------------------
  // 6B. DANGEROUS MOUNTAIN TURN CHEVRONS, CLIFF GUARDRAILS & CONVEX MIRRORS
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
    color: 0xb8c2cc,
    metalness: 0.72,
    roughness: 0.38,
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

  const chevronGeo = new THREE.BoxGeometry(1.15, 1.15, 0.08);
  const chevronPostGeo = new THREE.CylinderGeometry(0.055, 0.065, 2.35, 6);
  const guardrailBeamGeo = new THREE.BoxGeometry(0.14, 0.42, 6.4);
  const guardrailPostGeo = new THREE.BoxGeometry(0.14, 1.15, 0.14);

  let lastConvexIdx = -40;
  for (let i = 0; i < numSamples; i += 3) {
    const smp = samples[i];
    if (smp.isBridge || smp.isTunnel) continue;
    const absCurv = Math.abs(smp.curvature);
    if (absCurv < 0.011) continue;

    // Outer edge of the curve: right turn (+curv) -> left side (-1); left turn (-curv) -> right side (+1)
    const outerSide = smp.curvature > 0 ? -1 : 1;
    const edgeDist = roadWidth * 0.5 + 1.05;
    const cx = smp.x + smp.rx * outerSide * edgeDist;
    const cz = smp.z + smp.rz * outerSide * edgeDist;
    const yaw = Math.atan2(-smp.tx, -smp.tz);

    // Continuous galvanized W-beam cliff guardrail along every sharp curve
    const railGrp = new THREE.Group();
    railGrp.position.set(cx, smp.y, cz);
    railGrp.rotation.y = yaw;
    const beam = new THREE.Mesh(guardrailBeamGeo, guardrailSteelMat);
    beam.position.y = 0.78;
    railGrp.add(beam);
    const post = new THREE.Mesh(guardrailPostGeo, guardrailSteelMat);
    post.position.y = 0.52;
    railGrp.add(post);
    worldGroup.add(railGrp);

    // Retro-reflective yellow/black hairpin chevron arrow boards every 6 samples on dangerous curves
    if (i % 6 === 0 && absCurv > 0.0135) {
      const chevGrp = new THREE.Group();
      chevGrp.position.set(
        smp.x + smp.rx * outerSide * (edgeDist + 0.55),
        smp.y,
        smp.z + smp.rz * outerSide * (edgeDist + 0.55)
      );
      // Angle board slightly inward toward oncoming drivers
      chevGrp.rotation.y = yaw + (outerSide < 0 ? 0.34 : -0.34);

      const cPost = new THREE.Mesh(chevronPostGeo, signPoleMat);
      cPost.position.y = 1.15;
      chevGrp.add(cPost);

      const cBoard = new THREE.Mesh(chevronGeo, chevronBoardMat);
      cBoard.position.y = 1.85;
      // Flip X scale when curve turns left so the chevron arrow points into the turn
      if (smp.curvature < 0) cBoard.scale.x = -1;
      chevGrp.add(cBoard);
      worldGroup.add(chevGrp);
    }

    // Orange-rimmed convex hairpin blind-spot mirror at apex of tightest mountain turns
    if (absCurv > 0.0195 && i - lastConvexIdx > 32) {
      lastConvexIdx = i;
      const mirGrp = new THREE.Group();
      mirGrp.position.set(
        smp.x + smp.rx * outerSide * (edgeDist + 0.9),
        smp.y,
        smp.z + smp.rz * outerSide * (edgeDist + 0.9)
      );
      mirGrp.rotation.y = yaw + (outerSide < 0 ? 0.55 : -0.55);

      const mPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 3.6, 8), signPoleMat);
      mPole.position.y = 1.8;
      mirGrp.add(mPole);

      const mRim = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.14, 18), convexMirrorRimMat);
      mRim.rotation.x = Math.PI / 2;
      mRim.position.set(0, 3.35, 0);
      mirGrp.add(mRim);

      const mLens = new THREE.Mesh(new THREE.SphereGeometry(0.58, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.45), convexMirrorLensMat);
      mLens.rotation.x = Math.PI / 2;
      mLens.scale.set(1, 0.35, 1);
      mLens.position.set(0, 3.35, 0.04);
      mirGrp.add(mLens);

      worldGroup.add(mirGrp);
    }
  }

  // Street Lamps along Highway Start, Freight Yard & Devprayag Village
  const lampPoleGeo = new THREE.CylinderGeometry(0.08, 0.12, 7.2, 6);
  const lampHeadGeo = new THREE.BoxGeometry(0.9, 0.18, 0.35);
  for (let i = 0; i < numSamples; i += 24) {
    const smp = samples[i];
    if (smp.isTunnel || smp.isBridge) continue;
    const isLitZone =
      smp.zone === 'NH-3 Mountain Highway' ||
      smp.zone === 'Devprayag Ghat Village' ||
      smp.zone === 'Himalayan Freight Yard';
    if (!isLitZone) continue;

    const lx = smp.x + smp.rx * 8.6;
    const lz = smp.z + smp.rz * 8.6;
    const lg = new THREE.Group();
    lg.position.set(lx, smp.y, lz);
    lg.rotation.y = Math.atan2(-smp.tx, -smp.tz);

    const pole = new THREE.Mesh(lampPoleGeo, signPoleMat);
    pole.position.y = 3.6;
    lg.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.1, 0.1), signPoleMat);
    arm.position.set(-0.9, 7.1, 0);
    lg.add(arm);

    const bulb = new THREE.Mesh(lampHeadGeo, streetLampBulbMat);
    bulb.position.set(-1.6, 7.0, 0);
    lg.add(bulb);
    worldGroup.add(lg);
  }

  // ---------------------------------------------------
  // 7. INSTANCED HIMALAYAN PINE FOREST, ROCKS & GUARDRAILS
  // ---------------------------------------------------
  // Multi-part instanced pine trees (trunks + lower cone + upper cone)
  const treeTransforms: { x: number; y: number; z: number; scale: number; tint: number }[] = [];
  let seed = 4219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < 650; i++) {
    const sIdx = Math.floor(rand() * numSamples);
    const smp = samples[sIdx];
    if (smp.isBridge) continue;
    const side = rand() > 0.5 ? 1 : -1;
    const offset = 13.5 + rand() * 88;
    const tx = smp.x + smp.rx * side * offset + (rand() - 0.5) * 14;
    const tz = smp.z + smp.rz * side * offset + (rand() - 0.5) * 14;

    // Keep freight yard & main road clear
    if (
      tx >= yardBounds.minX - 6 &&
      tx <= yardBounds.maxX + 6 &&
      tz >= yardBounds.minZ - 6 &&
      tz <= yardBounds.maxZ + 6
    ) {
      continue;
    }
    const c = findClosestRoadSample(tx, tz, sIdx);
    if (Math.sqrt(c.distSq) < 11.5) continue;

    const ty = sampleTerrainHeight(tx, tz);
    if (ty < 9.5) continue; // keep out of river bed

    treeTransforms.push({
      x: tx,
      y: ty - 0.25,
      z: tz,
      scale: 0.78 + rand() * 0.65,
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

  const dummy = new THREE.Object3D();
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

  // Roadside Natural Himalayan Grass & Alpine Scrub Tufts (InstancedMesh)
  const grassGeo = new THREE.ConeGeometry(0.65, 0.95, 5);
  grassGeo.translate(0, 0.45, 0);
  const grassMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 });
  const maxGrassCount = 520;
  const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, maxGrassCount);
  let gPlaced = 0;
  const gc1 = new THREE.Color('#3f5a30');
  const gc2 = new THREE.Color('#5c6f38');
  for (let i = 0; i < 720 && gPlaced < maxGrassCount; i++) {
    const sIdx = Math.floor(rand() * numSamples);
    const smp = samples[sIdx];
    if (smp.isBridge || smp.isTunnel) continue;
    const side = rand() > 0.5 ? 1 : -1;
    const gx = smp.x + smp.rx * side * (8.4 + rand() * 12.5);
    const gz = smp.z + smp.rz * side * (8.4 + rand() * 12.5);
    if (
      gx >= yardBounds.minX - 4 &&
      gx <= yardBounds.maxX + 4 &&
      gz >= yardBounds.minZ - 4 &&
      gz <= yardBounds.maxZ + 4
    ) {
      continue;
    }
    const gy = sampleTerrainHeight(gx, gz);
    if (gy < 9.0) continue;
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

  // Instanced Himalayan roadside boulders + mountain cliff rocks
  const rockGeo = new THREE.DodecahedronGeometry(1.4, 1);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6b6760, roughness: 0.92, flatShading: true });
  const rockCount = 160;
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  let rPlaced = 0;
  for (let i = 0; i < 240 && rPlaced < rockCount; i++) {
    const sIdx = Math.floor(rand() * numSamples);
    const smp = samples[sIdx];
    if (smp.isBridge || smp.isTunnel) continue;
    const side = rand() > 0.5 ? 1 : -1;
    const rx = smp.x + smp.rx * side * (11.5 + rand() * 24);
    const rz = smp.z + smp.rz * side * (11.5 + rand() * 24);
    if (rx >= yardBounds.minX - 5 && rx <= yardBounds.maxX + 5 && rz >= yardBounds.minZ - 5 && rz <= yardBounds.maxZ + 5) continue;
    const ry = sampleTerrainHeight(rx, rz);
    dummy.position.set(rx, ry + 0.3, rz);
    dummy.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    dummy.scale.set(0.8 + rand() * 1.9, 0.6 + rand() * 1.2, 0.8 + rand() * 1.8);
    dummy.updateMatrix();
    rockInst.setMatrixAt(rPlaced, dummy.matrix);
    rPlaced++;
  }
  rockInst.count = rPlaced;
  rockInst.instanceMatrix.needsUpdate = true;
  rockInst.computeBoundingSphere();
  worldGroup.add(rockInst);

  // Roadside Concrete Delineator Crash Blocks (Indian Ghat Style painted white/red-amber)
  const postGeo = new THREE.BoxGeometry(0.45, 0.95, 0.45);
  postGeo.translate(0, 0.47, 0);
  const postMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7 });
  const postPositions: { x: number; y: number; z: number; yaw: number }[] = [];
  for (let i = 0; i < numSamples; i += 6) {
    const smp = samples[i];
    if (smp.isTunnel || smp.isBridge) continue;
    const yaw = Math.atan2(-smp.tx, -smp.tz);
    // Keep Petrol Station Entrance & Exit Slip Road junctions open on west side!
    const nearJunctionOpen =
      smp.x < 12 &&
      smp.x > -20 &&
      ((smp.z < -14 && smp.z > -50) || (smp.z < -102 && smp.z > -142));
    for (const side of [-1, 1]) {
      if (nearJunctionOpen && side === -1) continue;
      postPositions.push({
        x: smp.x + smp.rx * side * (roadWidth * 0.5 + 0.65),
        y: smp.y,
        z: smp.z + smp.rz * side * (roadWidth * 0.5 + 0.65),
        yaw,
      });
    }
  }
  const postInst = new THREE.InstancedMesh(postGeo, postMat, postPositions.length);
  const redCapMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xef4444,
    emissiveIntensity: 0.55,
    roughness: 0.4,
  });
  const capGeo = new THREE.BoxGeometry(0.47, 0.22, 0.47);
  capGeo.translate(0, 0.86, 0);
  const capInst = new THREE.InstancedMesh(capGeo, redCapMat, postPositions.length);
  postPositions.forEach((p, i) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    postInst.setMatrixAt(i, dummy.matrix);
    capInst.setMatrixAt(i, dummy.matrix);
  });
  postInst.instanceMatrix.needsUpdate = true;
  capInst.instanceMatrix.needsUpdate = true;
  postInst.computeBoundingSphere();
  capInst.computeBoundingSphere();
  worldGroup.add(postInst, capInst);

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
    canopyTex.dispose();
    totemTex.dispose();
    dispenserTex.dispose();
    shopTex.dispose();
    tollTex.dispose();
    chevronTex.dispose();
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
    refuelPosition,
    minimapData,
    getSampleByS,
    findClosestRoadSample,
    getGroundHeightAt,
    resolvePlazaCollision,
    setNightMode,
    setRoadWetness,
    applyQuality,
    updateBeacon,
    dispose,
  };
}

import * as THREE from 'three';
import {
  createCoachLiveryTexture,
  createContactShadowTexture,
  createLuxuryPlateTexture,
  createMountainBusLiveryTexture,
  createTrafficCargoTexture,
} from './textures';
import {
  BodyLoftStation,
  createLatheTireAndRimGeos,
  createLoftedAutomotiveBody,
  createLoftedGreenhouse,
  createStrutBetween,
  createWheelWellTubGeo,
  GreenhouseStation,
  WheelArchSpec,
} from './vehicleGeometry';
import { LoadedVehicleInstance, VehicleAssetLoader } from './vehicleAssetLoader';
import { WorldData } from './world';

export type LuxuryVehicleKind =
  | 'sClass'
  | 'bmw7'
  | 'audiA8'
  | 'rangeRover'
  | 'cayenne'
  | 'landCruiser'
  | 'luxuryCoach'
  | 'mountainBus'
  | 'deliveryVan'
  | 'heavyTruck';

export interface TrafficAgent {
  id: number;
  kind: LuxuryVehicleKind;
  mesh: THREE.Group;
  fallbackGroup: THREE.Group;
  externalInstance: LoadedVehicleInstance | null;
  isUsingExternalModel: boolean;
  s: number;
  laneDir: 1 | -1; // 1 = forward along spline (Indian left lane: -3.3), -1 = oncoming (+3.3)
  homeLaneOffset: number;
  laneOffset: number;
  targetLaneOffset: number;
  laneVelocity: number;
  baseSpeed: number; // m/s
  currentSpeed: number;
  accelRate: number;
  decelRate: number;
  halfLength: number;
  halfWidth: number;
  wheelRadius: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  wheels: THREE.Object3D[];
  brakeMat: THREE.MeshStandardMaterial;
  leftIndMat: THREE.MeshStandardMaterial;
  rightIndMat: THREE.MeshStandardMaterial;
  indicatorState: 'none' | 'left' | 'right';
  overtakeTimer: number;
  overtakeCooldown: number;
  canOvertake: boolean;
}

export interface TrafficSystem {
  group: THREE.Group;
  agents: TrafficAgent[];
  update: (dt: number, playerX: number, playerZ: number, nightFactor: number) => void;
  dispose: () => void;
}

interface SharedTrafficAssets {
  disposables: { dispose: () => void }[];
  tireMat: THREE.MeshStandardMaterial;
  alloyMat: THREE.MeshStandardMaterial;
  darkAlloyMat: THREE.MeshStandardMaterial;
  chromeMat: THREE.MeshStandardMaterial;
  satinSilverMat: THREE.MeshStandardMaterial;
  rotorSteelMat: THREE.MeshStandardMaterial;
  darkTrimMat: THREE.MeshStandardMaterial;
  glossBlackMat: THREE.MeshPhysicalMaterial;
  wheelWellMat: THREE.MeshStandardMaterial;
  glassMat: THREE.MeshPhysicalMaterial;
  lensGlassMat: THREE.MeshPhysicalMaterial;
  interiorMat: THREE.MeshStandardMaterial;
  interiorLeatherMat: THREE.MeshStandardMaterial;
  headlightMat: THREE.MeshStandardMaterial;
  drlMat: THREE.MeshStandardMaterial;
  tailRunMat: THREE.MeshStandardMaterial;
  caliperRedMat: THREE.MeshStandardMaterial;
  caliperBlueMat: THREE.MeshStandardMaterial;
  coachSideMat: THREE.MeshPhysicalMaterial;
  mountainBusSideMat: THREE.MeshPhysicalMaterial;
  cargoBoxMat: THREE.MeshStandardMaterial;
  shadowMat: THREE.MeshBasicMaterial;
  whitePlateMats: THREE.MeshStandardMaterial[];
  yellowPlateMats: THREE.MeshStandardMaterial[];
  paintPool: Map<number, THREE.MeshPhysicalMaterial>;
  wheelGeoCache: Map<string, ReturnType<typeof createLatheTireAndRimGeos>>;
  wellGeoCache: Map<string, THREE.BufferGeometry>;
}

function getOrCreateWheelPack(
  assets: SharedTrafficAssets,
  radius: number,
  width: number,
  rimRatio = 0.68
) {
  const key = `${radius.toFixed(2)}_${width.toFixed(2)}_${rimRatio.toFixed(2)}`;
  const hit = assets.wheelGeoCache.get(key);
  if (hit) return hit;
  const pack = createLatheTireAndRimGeos(radius, width, rimRatio, 18);
  assets.wheelGeoCache.set(key, pack);
  assets.disposables.push(
    pack.tireGeo,
    pack.rimGeo,
    pack.rotorGeo,
    pack.hubGeo,
    pack.spokeGeo,
    pack.caliperGeo
  );
  return pack;
}

function getOrCreateWellGeo(assets: SharedTrafficAssets, archRadius: number, depth: number) {
  const key = `${archRadius.toFixed(2)}_${depth.toFixed(2)}`;
  const hit = assets.wellGeoCache.get(key);
  if (hit) return hit;
  const g = createWheelWellTubGeo(archRadius, depth);
  assets.wellGeoCache.set(key, g);
  assets.disposables.push(g);
  return g;
}

function buildSculptedAlloyWheel(
  assets: SharedTrafficAssets,
  radius: number,
  width: number,
  style: 'luxury10' | 'sportY' | 'turbine' | 'rugged' | 'heavy',
  caliperColor: 'red' | 'blue' | 'none' = 'none',
  dual = false
): THREE.Group {
  const wheelGrp = new THREE.Group();
  const rimRatio = style === 'heavy' ? 0.57 : style === 'rugged' ? 0.62 : 0.71;
  const pack = getOrCreateWheelPack(assets, radius, width, rimRatio);
  const rimMat = style === 'sportY' ? assets.darkAlloyMat : assets.alloyMat;
  const spokeMat = style === 'sportY' ? assets.satinSilverMat : assets.alloyMat;

  const addSingle = (ox: number) => {
    const tire = new THREE.Mesh(pack.tireGeo, assets.tireMat);
    tire.position.x = ox;
    wheelGrp.add(tire);

    const rim = new THREE.Mesh(pack.rimGeo, rimMat);
    rim.position.x = ox;
    wheelGrp.add(rim);

    const rotor = new THREE.Mesh(pack.rotorGeo, assets.rotorSteelMat);
    rotor.position.x = ox;
    wheelGrp.add(rotor);

    const spokeBars = style === 'luxury10' || style === 'turbine' ? 5 : style === 'heavy' ? 4 : 5;
    for (let i = 0; i < spokeBars; i++) {
      const sp = new THREE.Mesh(pack.spokeGeo, spokeMat);
      sp.position.x = ox;
      sp.rotation.x = (i * Math.PI) / spokeBars;
      wheelGrp.add(sp);
    }

    const hub = new THREE.Mesh(pack.hubGeo, assets.chromeMat);
    hub.position.x = ox;
    wheelGrp.add(hub);

    if (caliperColor !== 'none') {
      const cal = new THREE.Mesh(
        pack.caliperGeo,
        caliperColor === 'red' ? assets.caliperRedMat : assets.caliperBlueMat
      );
      cal.position.set(ox, radius * 0.24, -radius * 0.22);
      wheelGrp.add(cal);
    }
  };

  if (dual) {
    addSingle(-width * 0.56);
    addSingle(width * 0.56);
  } else {
    addSingle(0);
  }

  return wheelGrp;
}

function getPaintMat(assets: SharedTrafficAssets, hex: number): THREE.MeshPhysicalMaterial {
  const existing = assets.paintPool.get(hex);
  if (existing) return existing;
  const mat = new THREE.MeshPhysicalMaterial({
    color: hex,
    metalness: 0.7,
    roughness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.65,
  });
  assets.paintPool.set(hex, mat);
  assets.disposables.push(mat);
  return mat;
}

function addDetailedLuxuryInterior(
  grp: THREE.Group,
  assets: SharedTrafficAssets,
  yFloor: number,
  zFrontSeat: number,
  zRearSeat: number,
  cabinW: number
): void {
  // Sculpted wrap-around dashboard + central infotainment screen + RHD steering wheel
  const dash = new THREE.Mesh(new THREE.BoxGeometry(cabinW * 0.9, 0.24, 0.44), assets.interiorMat);
  dash.position.set(0, yFloor + 0.36, zFrontSeat - 0.62);
  grp.add(dash);

  const consoleMid = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 1.35), assets.interiorMat);
  consoleMid.position.set(0, yFloor + 0.16, zFrontSeat + 0.12);
  grp.add(consoleMid);

  const steeringWheel = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.02, 6, 14), assets.interiorMat);
  steeringWheel.position.set(cabinW * 0.24, yFloor + 0.44, zFrontSeat - 0.38);
  steeringWheel.rotation.x = -0.35;
  grp.add(steeringWheel);

  // Sculpted luxury front & rear leather bucket seats with contoured headrests
  for (const sz of [zFrontSeat, zRearSeat]) {
    for (const sx of [-cabinW * 0.24, cabinW * 0.24]) {
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.12, 0.42), assets.interiorLeatherMat);
      cushion.position.set(sx, yFloor + 0.1, sz - 0.1);
      grp.add(cushion);

      const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.46, 0.14), assets.interiorLeatherMat);
      backrest.position.set(sx, yFloor + 0.35, sz + 0.06);
      backrest.rotation.x = -0.18;
      grp.add(backrest);

      const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.11), assets.interiorLeatherMat);
      headrest.position.set(sx, yFloor + 0.66, sz + 0.13);
      grp.add(headrest);
    }
  }
}

function addSculptedMirrors(
  grp: THREE.Group,
  paintMat: THREE.MeshPhysicalMaterial,
  darkMat: THREE.MeshStandardMaterial,
  leftIndMat: THREE.MeshStandardMaterial,
  rightIndMat: THREE.MeshStandardMaterial,
  halfW: number,
  y: number,
  z: number
): void {
  for (const side of [-1, 1] as const) {
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.045, 0.09), darkMat);
    stalk.position.set(side * (halfW + 0.04), y - 0.03, z);
    stalk.rotation.z = side * 0.2;
    grp.add(stalk);

    // Aerodynamic rounded mirror cap (scaled sphere instead of sharp box)
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), paintMat);
    cap.scale.set(1.15, 0.62, 0.85);
    cap.position.set(side * (halfW + 0.12), y, z + 0.02);
    grp.add(cap);

    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.13, 0.018, 0.025),
      side < 0 ? leftIndMat : rightIndMat
    );
    led.position.set(side * (halfW + 0.125), y, z - 0.055);
    grp.add(led);
  }
}

function addWheelWells(
  grp: THREE.Group,
  assets: SharedTrafficAssets,
  arches: WheelArchSpec[],
  halfW: number
): void {
  for (const arch of arches) {
    const wellGeo = getOrCreateWellGeo(assets, arch.radius, 0.44);
    for (const side of [-1, 1] as const) {
      const well = new THREE.Mesh(wellGeo, assets.wheelWellMat);
      well.position.set(side * (halfW - 0.24), arch.y, arch.z);
      grp.add(well);
    }
  }
}

function buildLoftedExecutiveSedan(
  kind: 'sClass' | 'bmw7' | 'audiA8',
  paintMat: THREE.MeshPhysicalMaterial,
  assets: SharedTrafficAssets,
  brakeMat: THREE.MeshStandardMaterial,
  leftIndMat: THREE.MeshStandardMaterial,
  rightIndMat: THREE.MeshStandardMaterial
): {
  grp: THREE.Group;
  length: number;
  width: number;
  wheelRadius: number;
  wheelWidth: number;
  wheelBaseZ: number[];
} {
  const grp = new THREE.Group();
  const length = kind === 'bmw7' ? 5.34 : kind === 'sClass' ? 5.24 : 5.2;
  const width = kind === 'bmw7' ? 1.98 : 1.95;
  const hl = length * 0.5;
  const hw = width * 0.5;
  const wheelRadius = 0.37;
  const wheelWidth = 0.26;
  const fAxle = -1.56;
  const rAxle = 1.56;
  const archR = 0.43;

  const arches: WheelArchSpec[] = [
    { z: fAxle, y: wheelRadius, radius: archR, flare: 0.038 },
    { z: rAxle, y: wheelRadius, radius: archR, flare: 0.044 },
  ];

  const noseLift = kind === 'bmw7' ? 0.06 : 0.0;
  // 20-station curved multi-section executive sedan body loft (smooth wrap-around nose/tail + carved arches)
  const stations: BodyLoftStation[] = [
    // Curved nose closure
    { z: -hl, yBot: 0.48, yMid: 0.56, yBelt: 0.62, yCenter: 0.64, wBot: 0.01, wMid: 0.01, wBelt: 0.01, wCrown: 0.005 },
    { z: -hl + 0.06, yBot: 0.3, yMid: 0.58, yBelt: 0.76 + noseLift, yCenter: 0.8 + noseLift, wBot: hw * 0.58, wMid: hw * 0.68, wBelt: hw * 0.64 },
    { z: -hl + 0.2, yBot: 0.24, yMid: 0.58, yBelt: 0.83 + noseLift * 0.8, yCenter: 0.88 + noseLift * 0.7, wBot: hw * 0.84, wMid: hw * 0.92, wBelt: hw * 0.87 },
    { z: -hl + 0.44, yBot: 0.23, yMid: 0.6, yBelt: 0.87 + noseLift * 0.5, yCenter: 0.93 + noseLift * 0.4, wBot: hw * 0.93, wMid: hw * 0.99, wBelt: hw * 0.94 },
    // Front wheel arch stations (clean circular arch cutout)
    { z: fAxle - archR, yBot: 0.23, yMid: 0.62, yBelt: 0.9, yCenter: 0.96, wBot: hw * 0.94, wMid: hw, wBelt: hw * 0.95 },
    { z: fAxle - archR * 0.66, yBot: 0.23, yMid: 0.64, yBelt: 0.91, yCenter: 0.97, wBot: hw * 0.94, wMid: hw, wBelt: hw * 0.95 },
    { z: fAxle, yBot: 0.23, yMid: 0.65, yBelt: 0.93, yCenter: 0.99, wBot: hw * 0.94, wMid: hw, wBelt: hw * 0.96 },
    { z: fAxle + archR * 0.66, yBot: 0.23, yMid: 0.65, yBelt: 0.94, yCenter: 1.0, wBot: hw * 0.94, wMid: hw, wBelt: hw * 0.96 },
    { z: fAxle + archR, yBot: 0.22, yMid: 0.64, yBelt: 0.95, yCenter: 1.0, wBot: hw * 0.94, wMid: hw * 0.99, wBelt: hw * 0.96 },
    // Sculpted long-wheelbase luxury cabin flank
    { z: -0.5, yBot: 0.22, yMid: 0.63, yBelt: 0.96, yCenter: 0.99, wBot: hw * 0.93, wMid: hw * 0.99, wBelt: hw * 0.95 },
    { z: 0.25, yBot: 0.22, yMid: 0.64, yBelt: 0.98, yCenter: 1.01, wBot: hw * 0.93, wMid: hw * 0.99, wBelt: hw * 0.95 },
    { z: 0.92, yBot: 0.23, yMid: 0.66, yBelt: 1.01, yCenter: 1.04, wBot: hw * 0.94, wMid: hw, wBelt: hw * 0.96 },
    // Rear wheel arch stations (muscular rear quarter haunch)
    { z: rAxle - archR, yBot: 0.23, yMid: 0.67, yBelt: 1.02, yCenter: 1.06, wBot: hw * 0.94, wMid: hw * 1.01, wBelt: hw * 0.97 },
    { z: rAxle - archR * 0.66, yBot: 0.24, yMid: 0.68, yBelt: 1.02, yCenter: 1.06, wBot: hw * 0.94, wMid: hw * 1.01, wBelt: hw * 0.97 },
    { z: rAxle, yBot: 0.24, yMid: 0.68, yBelt: 1.01, yCenter: 1.05, wBot: hw * 0.94, wMid: hw * 1.01, wBelt: hw * 0.96 },
    { z: rAxle + archR * 0.66, yBot: 0.25, yMid: 0.68, yBelt: 1.0, yCenter: 1.04, wBot: hw * 0.93, wMid: hw, wBelt: hw * 0.95 },
    { z: rAxle + archR, yBot: 0.27, yMid: 0.67, yBelt: 0.98, yCenter: 1.02, wBot: hw * 0.91, wMid: hw * 0.97, wBelt: hw * 0.93 },
    // Curved executive trunk tail & wrap-around rear bumper
    { z: hl - 0.34, yBot: 0.3, yMid: 0.65, yBelt: 0.95, yCenter: 0.99, wBot: hw * 0.86, wMid: hw * 0.93, wBelt: hw * 0.88 },
    { z: hl - 0.1, yBot: 0.35, yMid: 0.62, yBelt: 0.9, yCenter: 0.94, wBot: hw * 0.66, wMid: hw * 0.74, wBelt: hw * 0.7 },
    { z: hl, yBot: 0.54, yMid: 0.64, yBelt: 0.74, yCenter: 0.78, wBot: 0.01, wMid: 0.01, wBelt: 0.01, wCrown: 0.005 },
  ];

  const bodyGeo = createLoftedAutomotiveBody(stations, arches);
  const body = new THREE.Mesh(bodyGeo, paintMat);
  body.castShadow = true;
  body.receiveShadow = true;
  grp.add(body);

  addWheelWells(grp, assets, arches, hw);

  // Curved Tumblehome Greenhouse (inward-leaning glass + crowned painted roof + panoramic sunroof)
  const gStations: GreenhouseStation[] = [
    { z: -0.96, yBase: 0.93, yTop: 0.97, yCrown: 1.0, wBase: hw * 0.89, wTop: hw * 0.82 },
    { z: -0.34, yBase: 0.95, yTop: 1.43, yCrown: 1.485, wBase: hw * 0.91, wTop: hw * 0.72 },
    { z: 0.22, yBase: 0.96, yTop: 1.45, yCrown: 1.505, wBase: hw * 0.91, wTop: hw * 0.72 },
    { z: 0.86, yBase: 0.99, yTop: 1.42, yCrown: 1.47, wBase: hw * 0.9, wTop: hw * 0.7 },
    { z: 1.62, yBase: 1.0, yTop: 1.04, yCrown: 1.06, wBase: hw * 0.86, wTop: hw * 0.76 },
  ];
  const { glassGeo, roofGeo } = createLoftedGreenhouse(gStations);

  // Add interior FIRST so transparent glass cleanly overlays seats & dash
  addDetailedLuxuryInterior(grp, assets, 0.54, 0.08, 0.94, width * 0.74);

  const glassMesh = new THREE.Mesh(glassGeo, assets.glassMat);
  glassMesh.renderOrder = 2;
  grp.add(glassMesh);

  const roofMesh = new THREE.Mesh(roofGeo, paintMat);
  roofMesh.castShadow = true;
  grp.add(roofMesh);

  // Gloss-black panoramic sunroof glass panel flush on crowned roof
  const panoRoof = new THREE.Mesh(new THREE.BoxGeometry(width * 0.58, 0.025, 0.98), assets.glossBlackMat);
  panoRoof.position.set(0, 1.502, 0.24);
  grp.add(panoRoof);

  // Sculpted 3D A-Pillars, Gloss-Black B-Pillars, C-Pillars & Chrome Window Frame Surrounds
  for (const side of [-1, 1] as const) {
    // Painted A-Pillar
    grp.add(
      createStrutBetween(
        new THREE.Vector3(side * hw * 0.87, 0.94, -0.92),
        new THREE.Vector3(side * hw * 0.72, 1.43, -0.34),
        0.065,
        0.075,
        paintMat
      )
    );
    // Gloss-black flush B-Pillar
    grp.add(
      createStrutBetween(
        new THREE.Vector3(side * hw * 0.89, 0.96, 0.26),
        new THREE.Vector3(side * hw * 0.72, 1.44, 0.26),
        0.045,
        0.095,
        assets.glossBlackMat
      )
    );
    // Painted executive C-Pillar
    grp.add(
      createStrutBetween(
        new THREE.Vector3(side * hw * 0.86, 1.0, 1.52),
        new THREE.Vector3(side * hw * 0.7, 1.42, 0.86),
        0.075,
        0.16,
        paintMat
      )
    );
    // Chrome upper window arch trim
    grp.add(
      createStrutBetween(
        new THREE.Vector3(side * hw * 0.73, 1.43, -0.34),
        new THREE.Vector3(side * hw * 0.71, 1.42, 0.86),
        0.022,
        0.026,
        assets.chromeMat
      )
    );
    // Chrome lower window beltline & lower sill spear + flush chrome door handles
    const beltChrome = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.026, 2.28), assets.chromeMat);
    beltChrome.position.set(side * (hw * 0.92), 0.97, 0.28);
    grp.add(beltChrome);

    const sillChrome = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.038, 2.15), assets.chromeMat);
    sillChrome.position.set(side * (hw * 0.955), 0.27, 0.0);
    grp.add(sillChrome);

    for (const hz of [-0.08, 0.72]) {
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.028, 0.16), assets.chromeMat);
      handle.position.set(side * (hw * 0.99), 0.86, hz);
      grp.add(handle);
    }
  }

  addSculptedMirrors(grp, paintMat, assets.glossBlackMat, leftIndMat, rightIndMat, hw * 0.9, 1.03, -0.74);

  // Brand-Authentic Sculpted Front Grilles, Badges & Multi-Element Curved LED Headlamps
  if (kind === 'sClass') {
    // Mercedes-Benz S-Class: sculpted chrome shield grille with horizontal slats + vertical center rib + standing star
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.36, 0.09), assets.chromeMat);
    frame.position.set(0, 0.62, -hl + 0.05);
    grp.add(frame);
    const cavity = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.29, 0.1), assets.glossBlackMat);
    cavity.position.set(0, 0.62, -hl + 0.045);
    grp.add(cavity);
    for (const gy of [0.53, 0.62, 0.71]) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.02, 0.115), assets.chromeMat);
      slat.position.set(0, gy, -hl + 0.04);
      grp.add(slat);
    }
    const vRib = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.29, 0.118), assets.chromeMat);
    vRib.position.set(0, 0.62, -hl + 0.04);
    grp.add(vRib);
    // Iconic Mercedes standing hood star ring
    const starBase = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.035, 8), assets.chromeMat);
    starBase.position.set(0, 0.85, -hl + 0.16);
    grp.add(starBase);
    const starRing = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.007, 6, 14), assets.chromeMat);
    starRing.position.set(0, 0.895, -hl + 0.16);
    grp.add(starRing);
  } else if (kind === 'bmw7') {
    // BMW 7 Series: commanding illuminated twin-kidney chrome grilles with vertical chrome bars
    for (const kx of [-0.26, 0.26]) {
      const kFrame = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.44, 0.1), assets.chromeMat);
      kFrame.position.set(kx, 0.62, -hl + 0.05);
      grp.add(kFrame);
      const kDark = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.37, 0.11), assets.glossBlackMat);
      kDark.position.set(kx, 0.62, -hl + 0.044);
      grp.add(kDark);
      for (const bx of [-0.11, -0.04, 0.04, 0.11]) {
        const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.35, 0.12), assets.chromeMat);
        vBar.position.set(kx + bx, 0.62, -hl + 0.04);
        grp.add(vBar);
      }
    }
    // Iconic BMW Iconic Glow LED upper contour
    const kGlow = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.018, 0.115), assets.drlMat);
    kGlow.position.set(0, 0.845, -hl + 0.042);
    grp.add(kGlow);
  } else {
    // Audi A8: wide hexagonal Singleframe chrome grille with horizontal chrome slats + 4 chrome rings
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.36, 0.09), assets.chromeMat);
    frame.position.set(0, 0.59, -hl + 0.05);
    grp.add(frame);
    const cavity = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.29, 0.1), assets.glossBlackMat);
    cavity.position.set(0, 0.59, -hl + 0.044);
    grp.add(cavity);
    for (const gy of [0.5, 0.56, 0.62, 0.68]) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.018, 0.115), assets.chromeMat);
      slat.position.set(0, gy, -hl + 0.04);
      grp.add(slat);
    }
    for (const rx of [-0.105, -0.035, 0.035, 0.105]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.037, 0.007, 6, 12), assets.chromeMat);
      ring.position.set(rx, 0.72, -hl + 0.03);
      grp.add(ring);
    }
  }

  // Swept Curved Multi-Element LED Headlights angled cleanly with bumper curvature + clear lenses
  for (const side of [-1, 1] as const) {
    const lampGrp = new THREE.Group();
    lampGrp.position.set(side * 0.68, kind === 'bmw7' ? 0.76 : 0.71, -hl + 0.14);
    lampGrp.rotation.y = side * -0.26;

    const bowl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.1), assets.glossBlackMat);
    lampGrp.add(bowl);

    // Dual projector optics inside housing
    for (const px of [-0.08, 0.08]) {
      const proj = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.06, 10), assets.headlightMat);
      proj.rotation.x = Math.PI / 2;
      proj.position.set(px, -0.005, -0.035);
      lampGrp.add(proj);
    }

    // Crisp signature LED DRL blade
    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.022, 0.05), assets.drlMat);
    drl.position.set(0, 0.048, -0.042);
    lampGrp.add(drl);

    // Clear curved optical glass lens cover
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.125, 0.025), assets.lensGlassMat);
    lens.position.set(0, 0, -0.055);
    lampGrp.add(lens);

    // Corner amber indicator strip
    const fInd = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.032, 0.06),
      side < 0 ? leftIndMat : rightIndMat
    );
    fInd.position.set(side * 0.15, -0.035, -0.04);
    lampGrp.add(fInd);

    grp.add(lampGrp);
  }

  // Sculpted Front Lower Air Dam & Rear Diffuser with Dual Chrome Exhausts
  const lowerIntake = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.13, 0.1), assets.glossBlackMat);
  lowerIntake.position.set(0, 0.34, -hl + 0.08);
  grp.add(lowerIntake);

  const frontLipChrome = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.024, 0.11), assets.chromeMat);
  frontLipChrome.position.set(0, 0.28, -hl + 0.07);
  grp.add(frontLipChrome);

  const rearDiffuser = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.14, 0.12), assets.glossBlackMat);
  rearDiffuser.position.set(0, 0.36, hl - 0.1);
  grp.add(rearDiffuser);

  // Rear Brand-Signature Sculpted LED Tail Lights & Brake Light Clusters
  if (kind === 'audiA8') {
    const fullOled = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.048, 0.07), assets.tailRunMat);
    fullOled.position.set(0, 0.82, hl - 0.08);
    grp.add(fullOled);
  } else {
    const trunkBar = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.028, 0.06), assets.chromeMat);
    trunkBar.position.set(0, 0.85, hl - 0.075);
    grp.add(trunkBar);
  }

  for (const side of [-1, 1] as const) {
    const tailGrp = new THREE.Group();
    tailGrp.position.set(side * 0.62, 0.82, hl - 0.12);
    tailGrp.rotation.y = side * 0.24;

    const tailHousing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.07), assets.glossBlackMat);
    tailGrp.add(tailHousing);

    const brkBar = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.068, 0.075), brakeMat);
    brkBar.position.set(0, 0.015, 0.01);
    tailGrp.add(brkBar);

    const rInd = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.026, 0.078),
      side < 0 ? leftIndMat : rightIndMat
    );
    rInd.position.set(side * 0.05, -0.036, 0.012);
    tailGrp.add(rInd);

    grp.add(tailGrp);

    // Chrome trapezoidal exhaust tip integrated into rear diffuser
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.1), assets.chromeMat);
    tip.position.set(side * 0.56, 0.36, hl - 0.08);
    grp.add(tip);
    const tipHole = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.042, 0.11), assets.darkTrimMat);
    tipHole.position.set(side * 0.56, 0.36, hl - 0.075);
    grp.add(tipHole);
  }

  // High-mount 3rd LED brake light tucked inside top of rear glass
  const chmsl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.025, 0.035), brakeMat);
  chmsl.position.set(0, 1.38, 0.96);
  grp.add(chmsl);

  return { grp, length, width, wheelRadius, wheelWidth, wheelBaseZ: [fAxle, rAxle] };
}

function buildLoftedLuxurySUV(
  kind: 'rangeRover' | 'cayenne' | 'landCruiser',
  paintMat: THREE.MeshPhysicalMaterial,
  assets: SharedTrafficAssets,
  brakeMat: THREE.MeshStandardMaterial,
  leftIndMat: THREE.MeshStandardMaterial,
  rightIndMat: THREE.MeshStandardMaterial
): {
  grp: THREE.Group;
  length: number;
  width: number;
  wheelRadius: number;
  wheelWidth: number;
  wheelBaseZ: number[];
} {
  const grp = new THREE.Group();
  const length = kind === 'rangeRover' ? 5.1 : kind === 'landCruiser' ? 5.02 : 4.94;
  const width = kind === 'cayenne' ? 2.04 : 2.02;
  const hl = length * 0.5;
  const hw = width * 0.5;
  const wheelRadius = kind === 'cayenne' ? 0.41 : 0.43;
  const wheelWidth = 0.29;
  const fAxle = -1.48;
  const rAxle = 1.48;
  const archR = wheelRadius + 0.07;

  const arches: WheelArchSpec[] = [
    { z: fAxle, y: wheelRadius, radius: archR, flare: kind === 'landCruiser' ? 0.062 : 0.045 },
    { z: rAxle, y: wheelRadius, radius: archR, flare: kind === 'landCruiser' ? 0.065 : 0.05 },
  ];

  const isCayenne = kind === 'cayenne';
  const isRangeRover = kind === 'rangeRover';

  // 20-station curved luxury SUV body loft
  const stations: BodyLoftStation[] = [
    { z: -hl, yBot: 0.56, yMid: 0.7, yBelt: 0.82, yCenter: 0.85, wBot: 0.01, wMid: 0.01, wBelt: 0.01, wCrown: 0.005 },
    {
      z: -hl + 0.06,
      yBot: 0.36,
      yMid: isCayenne ? 0.68 : 0.78,
      yBelt: isCayenne ? 0.86 : 1.02,
      yCenter: isCayenne ? 0.91 : 1.07,
      wBot: hw * 0.62,
      wMid: hw * 0.72,
      wBelt: hw * 0.68,
    },
    {
      z: -hl + 0.2,
      yBot: 0.32,
      yMid: isCayenne ? 0.72 : 0.82,
      yBelt: isCayenne ? 0.96 : 1.1,
      yCenter: isCayenne ? 1.02 : 1.16,
      wBot: hw * 0.86,
      wMid: hw * 0.94,
      wBelt: hw * 0.9,
    },
    {
      z: -hl + 0.44,
      yBot: 0.31,
      yMid: 0.74,
      yBelt: isCayenne ? 1.02 : 1.14,
      yCenter: isCayenne ? 1.08 : 1.2,
      wBot: hw * 0.94,
      wMid: hw,
      wBelt: hw * 0.95,
    },
    // Front wheel arch
    { z: fAxle - archR, yBot: 0.31, yMid: 0.75, yBelt: isCayenne ? 1.05 : 1.15, yCenter: isCayenne ? 1.1 : 1.21, wBot: hw * 0.94, wMid: hw, wBelt: hw * 0.96 },
    { z: fAxle - archR * 0.66, yBot: 0.31, yMid: 0.76, yBelt: isCayenne ? 1.06 : 1.16, yCenter: isCayenne ? 1.11 : 1.22, wBot: hw * 0.94, wMid: hw, wBelt: hw * 0.96 },
    { z: fAxle, yBot: 0.31, yMid: 0.77, yBelt: isCayenne ? 1.07 : 1.16, yCenter: isCayenne ? 1.11 : 1.22, wBot: hw * 0.94, wMid: hw, wBelt: hw * 0.96 },
    { z: fAxle + archR * 0.66, yBot: 0.31, yMid: 0.77, yBelt: isCayenne ? 1.08 : 1.17, yCenter: isCayenne ? 1.12 : 1.21, wBot: hw * 0.94, wMid: hw, wBelt: hw * 0.96 },
    { z: fAxle + archR, yBot: 0.3, yMid: 0.76, yBelt: isCayenne ? 1.09 : 1.17, yCenter: isCayenne ? 1.12 : 1.2, wBot: hw * 0.94, wMid: hw * 0.99, wBelt: hw * 0.96 },
    // Mid doors
    { z: -0.42, yBot: 0.3, yMid: 0.75, yBelt: isCayenne ? 1.1 : 1.18, yCenter: isCayenne ? 1.13 : 1.2, wBot: hw * 0.94, wMid: hw * 0.99, wBelt: hw * 0.96 },
    { z: 0.32, yBot: 0.3, yMid: 0.76, yBelt: isCayenne ? 1.12 : 1.19, yCenter: isCayenne ? 1.15 : 1.21, wBot: hw * 0.94, wMid: hw * 0.99, wBelt: hw * 0.96 },
    { z: 0.88, yBot: 0.31, yMid: 0.78, yBelt: isCayenne ? 1.14 : 1.2, yCenter: isCayenne ? 1.17 : 1.22, wBot: hw * 0.94, wMid: hw * 1.01, wBelt: hw * 0.97 },
    // Rear wheel arch
    { z: rAxle - archR, yBot: 0.31, yMid: 0.79, yBelt: isCayenne ? 1.14 : 1.2, yCenter: isCayenne ? 1.17 : 1.22, wBot: hw * 0.94, wMid: hw * 1.01, wBelt: hw * 0.97 },
    { z: rAxle - archR * 0.66, yBot: 0.32, yMid: 0.8, yBelt: isCayenne ? 1.14 : 1.2, yCenter: isCayenne ? 1.17 : 1.22, wBot: hw * 0.94, wMid: hw * 1.01, wBelt: hw * 0.97 },
    { z: rAxle, yBot: 0.33, yMid: 0.8, yBelt: isCayenne ? 1.13 : 1.2, yCenter: isCayenne ? 1.16 : 1.22, wBot: hw * 0.94, wMid: hw * 1.01, wBelt: hw * 0.96 },
    { z: rAxle + archR * 0.66, yBot: 0.35, yMid: 0.8, yBelt: isCayenne ? 1.12 : 1.19, yCenter: isCayenne ? 1.15 : 1.21, wBot: hw * 0.93, wMid: hw, wBelt: hw * 0.95 },
    { z: rAxle + archR, yBot: 0.38, yMid: 0.79, yBelt: isCayenne ? 1.1 : 1.18, yCenter: isCayenne ? 1.13 : 1.2, wBot: hw * 0.9, wMid: hw * 0.97, wBelt: hw * 0.93 },
    // Boat-tail / sporty SUV rear wrap
    { z: hl - 0.3, yBot: 0.42, yMid: 0.78, yBelt: isCayenne ? 1.06 : 1.16, yCenter: isCayenne ? 1.09 : 1.18, wBot: hw * 0.84, wMid: hw * 0.92, wBelt: hw * 0.88 },
    { z: hl - 0.08, yBot: 0.46, yMid: 0.76, yBelt: isCayenne ? 1.0 : 1.12, yCenter: isCayenne ? 1.03 : 1.14, wBot: hw * 0.66, wMid: hw * 0.74, wBelt: hw * 0.7 },
    { z: hl, yBot: 0.62, yMid: 0.78, yBelt: 0.92, yCenter: 0.95, wBot: 0.01, wMid: 0.01, wBelt: 0.01, wCrown: 0.005 },
  ];

  const bodyGeo = createLoftedAutomotiveBody(stations, arches);
  const body = new THREE.Mesh(bodyGeo, paintMat);
  body.castShadow = true;
  body.receiveShadow = true;
  grp.add(body);

  addWheelWells(grp, assets, arches, hw);

  // Sculpted Curved SUV Greenhouse
  const gStations: GreenhouseStation[] = isCayenne
    ? [
        { z: -0.92, yBase: 1.06, yTop: 1.1, yCrown: 1.13, wBase: hw * 0.91, wTop: hw * 0.84 },
        { z: -0.26, yBase: 1.08, yTop: 1.62, yCrown: 1.675, wBase: hw * 0.92, wTop: hw * 0.73 },
        { z: 0.46, yBase: 1.1, yTop: 1.63, yCrown: 1.685, wBase: hw * 0.92, wTop: hw * 0.73 },
        { z: 1.24, yBase: 1.12, yTop: 1.56, yCrown: 1.61, wBase: hw * 0.91, wTop: hw * 0.71 },
        { z: 2.08, yBase: 1.08, yTop: 1.13, yCrown: 1.15, wBase: hw * 0.86, wTop: hw * 0.75 },
      ]
    : isRangeRover
    ? [
        { z: -0.88, yBase: 1.15, yTop: 1.19, yCrown: 1.22, wBase: hw * 0.92, wTop: hw * 0.86 },
        { z: -0.28, yBase: 1.16, yTop: 1.79, yCrown: 1.845, wBase: hw * 0.93, wTop: hw * 0.78 },
        { z: 0.65, yBase: 1.18, yTop: 1.79, yCrown: 1.845, wBase: hw * 0.93, wTop: hw * 0.78 },
        { z: 1.76, yBase: 1.19, yTop: 1.74, yCrown: 1.79, wBase: hw * 0.92, wTop: hw * 0.76 },
        { z: 2.28, yBase: 1.17, yTop: 1.22, yCrown: 1.24, wBase: hw * 0.88, wTop: hw * 0.78 },
      ]
    : [
        // Land Cruiser commanding upright luxury SUV cabin
        { z: -0.84, yBase: 1.16, yTop: 1.2, yCrown: 1.23, wBase: hw * 0.92, wTop: hw * 0.87 },
        { z: -0.32, yBase: 1.17, yTop: 1.84, yCrown: 1.895, wBase: hw * 0.93, wTop: hw * 0.8 },
        { z: 0.72, yBase: 1.19, yTop: 1.85, yCrown: 1.905, wBase: hw * 0.93, wTop: hw * 0.8 },
        { z: 1.82, yBase: 1.19, yTop: 1.81, yCrown: 1.86, wBase: hw * 0.92, wTop: hw * 0.79 },
        { z: 2.22, yBase: 1.17, yTop: 1.23, yCrown: 1.25, wBase: hw * 0.88, wTop: hw * 0.79 },
      ];

  const { glassGeo, roofGeo } = createLoftedGreenhouse(gStations);

  addDetailedLuxuryInterior(grp, assets, 0.76, 0.04, 1.02, width * 0.78);

  const glassMesh = new THREE.Mesh(glassGeo, assets.glassMat);
  glassMesh.renderOrder = 2;
  grp.add(glassMesh);

  // Range Rover Autobiography iconic gloss-black floating roof vs body-colored roof on Cayenne & Land Cruiser
  const roofMesh = new THREE.Mesh(roofGeo, isRangeRover ? assets.glossBlackMat : paintMat);
  roofMesh.castShadow = true;
  grp.add(roofMesh);

  // Sculpted 3D A/B/C/D Pillars
  const pillarMat = isRangeRover ? assets.glossBlackMat : paintMat;
  const frontTop = gStations[1];
  const rearTop = gStations[3];
  for (const side of [-1, 1] as const) {
    // A-Pillar
    grp.add(
      createStrutBetween(
        new THREE.Vector3(side * gStations[0].wBase * 0.98, gStations[0].yBase, gStations[0].z + 0.03),
        new THREE.Vector3(side * frontTop.wTop, frontTop.yTop, frontTop.z),
        0.06,
        0.075,
        pillarMat
      )
    );
    // B-Pillar (gloss black)
    grp.add(
      createStrutBetween(
        new THREE.Vector3(side * hw * 0.91, frontTop.yBase, 0.24),
        new THREE.Vector3(side * frontTop.wTop, frontTop.yTop, 0.24),
        0.048,
        0.095,
        assets.glossBlackMat
      )
    );
    // C-Pillar
    grp.add(
      createStrutBetween(
        new THREE.Vector3(side * hw * 0.9, rearTop.yBase, isCayenne ? 1.18 : 1.12),
        new THREE.Vector3(side * rearTop.wTop, rearTop.yTop, isCayenne ? 1.18 : 1.06),
        0.055,
        0.1,
        isCayenne ? assets.glossBlackMat : pillarMat
      )
    );
    // D-Pillar
    grp.add(
      createStrutBetween(
        new THREE.Vector3(side * gStations[4].wBase * 0.97, gStations[4].yBase, gStations[4].z - 0.06),
        new THREE.Vector3(side * rearTop.wTop, rearTop.yTop, rearTop.z),
        0.075,
        0.15,
        pillarMat
      )
    );

    // Side running boards (Range Rover & Land Cruiser)
    if (!isCayenne) {
      const stepBoard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 1.98), assets.satinSilverMat);
      stepBoard.position.set(side * (hw * 0.98), 0.34, 0.0);
      grp.add(stepBoard);
    }

    // Autobiography vertical satin-chrome door gill accent on Range Rover
    if (isRangeRover) {
      const gill = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.48, 0.14), assets.satinSilverMat);
      gill.position.set(side * (hw * 0.995), 0.88, -0.72);
      grp.add(gill);

      const lowerBlade = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.042, 2.02), assets.satinSilverMat);
      lowerBlade.position.set(side * (hw * 0.985), 0.44, 0.08);
      grp.add(lowerBlade);
    }

    // Roof rails (Land Cruiser & Cayenne)
    if (!isRangeRover) {
      const railLen = rearTop.z - frontTop.z;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.055, railLen), assets.satinSilverMat);
      rail.position.set(side * (frontTop.wTop * 0.9), frontTop.yTop + 0.05, (frontTop.z + rearTop.z) * 0.5);
      grp.add(rail);
    }

    // Flush door handles
    for (const hz of [-0.04, 0.78]) {
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.03, 0.17), assets.chromeMat);
      handle.position.set(side * (hw * 0.995), isCayenne ? 0.96 : 1.04, hz);
      grp.add(handle);
    }
  }

  addSculptedMirrors(
    grp,
    isRangeRover ? assets.glossBlackMat : paintMat,
    assets.glossBlackMat,
    leftIndMat,
    rightIndMat,
    hw * 0.92,
    isCayenne ? 1.18 : 1.27,
    -0.72
  );

  // Brand-Authentic SUV Front Grilles & Headlamps
  if (isRangeRover) {
    // Flush Atlas Silver horizontal mesh grille + satin silver lower bumper blade
    const rrFrame = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.28, 0.09), assets.satinSilverMat);
    rrFrame.position.set(0, 0.92, -hl + 0.05);
    grp.add(rrFrame);
    const rrCore = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.22, 0.1), assets.darkAlloyMat);
    rrCore.position.set(0, 0.92, -hl + 0.044);
    grp.add(rrCore);
    for (const gy of [0.87, 0.92, 0.97]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.018, 0.112), assets.satinSilverMat);
      bar.position.set(0, gy, -hl + 0.04);
      grp.add(bar);
    }
    const lowerBar = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.14, 0.1), assets.glossBlackMat);
    lowerBar.position.set(0, 0.52, -hl + 0.07);
    grp.add(lowerBar);
    const lowerBlade = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.03, 0.115), assets.satinSilverMat);
    lowerBlade.position.set(0, 0.52, -hl + 0.062);
    grp.add(lowerBlade);
  } else if (isCayenne) {
    // Wide aggressive Porsche triple lower front air intakes + glossy horizontal blades
    const intake = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.3, 0.1), assets.glossBlackMat);
    intake.position.set(0, 0.56, -hl + 0.07);
    grp.add(intake);
    for (const gy of [0.48, 0.56, 0.64]) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.02, 0.115), assets.darkAlloyMat);
      blade.position.set(0, gy, -hl + 0.062);
      grp.add(blade);
    }
    // Raised Porsche front fender haunch accents flanking the low nose
    for (const side of [-1, 1] as const) {
      const haunch = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), paintMat);
      haunch.scale.set(0.8, 0.5, 2.2);
      haunch.position.set(side * 0.68, 0.96, -hl + 0.42);
      grp.add(haunch);
    }
  } else {
    // Toyota Land Cruiser LC300: commanding bold 4-bar horizontal chrome grille + power-dome hood
    const lcBox = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.44, 0.1), assets.glossBlackMat);
    lcBox.position.set(0, 0.88, -hl + 0.05);
    grp.add(lcBox);
    for (const gy of [0.73, 0.83, 0.93, 1.03]) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.042, 0.118), assets.chromeMat);
      slat.position.set(0, gy, -hl + 0.04);
      grp.add(slat);
    }
    const lowerSkid = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.14, 0.1), assets.satinSilverMat);
    lowerSkid.position.set(0, 0.44, -hl + 0.09);
    grp.add(lowerSkid);
  }

  // Swept Curved SUV LED Headlights with Optical Clear Lenses
  const hlY = isCayenne ? 0.88 : 0.94;
  for (const side of [-1, 1] as const) {
    const lampGrp = new THREE.Group();
    lampGrp.position.set(side * 0.72, hlY, -hl + 0.15);
    lampGrp.rotation.y = side * -0.25;

    const bowl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.1), assets.glossBlackMat);
    lampGrp.add(bowl);

    if (isCayenne) {
      // Iconic Porsche 4-point LED DRL pods
      for (const px of [-0.1, 0.1]) {
        for (const py of [-0.032, 0.032]) {
          const dot = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.025, 0.055), assets.drlMat);
          dot.position.set(px, py, -0.04);
          lampGrp.add(dot);
        }
      }
      const centerProj = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.05, 10), assets.headlightMat);
      centerProj.rotation.x = Math.PI / 2;
      centerProj.position.set(0, 0, -0.035);
      lampGrp.add(centerProj);
    } else {
      for (const px of [-0.09, 0.09]) {
        const proj = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.055, 10), assets.headlightMat);
        proj.rotation.x = Math.PI / 2;
        proj.position.set(px, -0.005, -0.035);
        lampGrp.add(proj);
      }
      const drl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.026, 0.05), assets.drlMat);
      drl.position.set(0, 0.052, -0.042);
      lampGrp.add(drl);
    }

    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.145, 0.025), assets.lensGlassMat);
    lens.position.set(0, 0, -0.056);
    lampGrp.add(lens);

    const fInd = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.035, 0.06),
      side < 0 ? leftIndMat : rightIndMat
    );
    fInd.position.set(side * 0.16, -0.045, -0.04);
    lampGrp.add(fInd);

    grp.add(lampGrp);
  }

  // SUV Rear Signature LED Tail Lights, Brake Bars & Exhausts
  if (isCayenne) {
    // Full-width glowing 3D Porsche rear light blade + quad round chrome sport exhausts
    const pBar = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.065, 0.08), assets.tailRunMat);
    pBar.position.set(0, 0.98, hl - 0.1);
    grp.add(pBar);

    for (const side of [-1, 1] as const) {
      const brk = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.085), brakeMat);
      brk.position.set(side * 0.64, 0.98, hl - 0.1);
      brk.rotation.y = side * 0.22;
      grp.add(brk);

      const rInd = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.035, 0.09),
        side < 0 ? leftIndMat : rightIndMat
      );
      rInd.position.set(side * 0.72, 0.91, hl - 0.1);
      rInd.rotation.y = side * 0.22;
      grp.add(rInd);

      for (const ox of [-0.08, 0.08]) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.14, 10), assets.chromeMat);
        pipe.rotation.x = Math.PI / 2;
        pipe.position.set(side * 0.6 + ox, 0.44, hl - 0.08);
        grp.add(pipe);
      }
    }
  } else if (isRangeRover) {
    // Iconic L460 Range Rover Autobiography horizontal gloss-black top bar + sleek vertical hidden LED tail pillars
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.085, 0.07), assets.glossBlackMat);
    topBar.position.set(0, 1.11, hl - 0.09);
    grp.add(topBar);

    for (const side of [-1, 1] as const) {
      const pillarBg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.48, 0.08), assets.glossBlackMat);
      pillarBg.position.set(side * 0.78, 0.92, hl - 0.1);
      pillarBg.rotation.y = side * 0.22;
      grp.add(pillarBg);

      const vertBrake = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.38, 0.085), brakeMat);
      vertBrake.position.set(side * 0.78, 0.95, hl - 0.096);
      vertBrake.rotation.y = side * 0.22;
      grp.add(vertBrake);

      const rInd = new THREE.Mesh(
        new THREE.BoxGeometry(0.075, 0.09, 0.09),
        side < 0 ? leftIndMat : rightIndMat
      );
      rInd.position.set(side * 0.78, 0.72, hl - 0.096);
      rInd.rotation.y = side * 0.22;
      grp.add(rInd);
    }
  } else {
    // Land Cruiser bold horizontal wrap-around 3D tail clusters + chrome tailgate trim bar
    const lcRearBar = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.055, 0.07), assets.chromeMat);
    lcRearBar.position.set(0, 1.02, hl - 0.085);
    grp.add(lcRearBar);

    for (const side of [-1, 1] as const) {
      const brk = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.085), brakeMat);
      brk.position.set(side * 0.68, 1.04, hl - 0.11);
      brk.rotation.y = side * 0.22;
      grp.add(brk);

      const rInd = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.055, 0.09),
        side < 0 ? leftIndMat : rightIndMat
      );
      rInd.position.set(side * 0.74, 0.93, hl - 0.11);
      rInd.rotation.y = side * 0.22;
      grp.add(rInd);
    }
  }

  // Rear roof spoiler lip + high-mount 3rd brake light
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(width * 0.76, 0.07, 0.24), isRangeRover ? assets.glossBlackMat : paintMat);
  spoiler.position.set(0, gStations[3].yCrown - 0.02, gStations[3].z + 0.12);
  grp.add(spoiler);

  const chmsl = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.026, 0.04), brakeMat);
  chmsl.position.set(0, gStations[3].yCrown - 0.04, gStations[3].z + 0.24);
  grp.add(chmsl);

  const rDiff = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.16, 0.11), assets.glossBlackMat);
  rDiff.position.set(0, 0.45, hl - 0.1);
  grp.add(rDiff);

  return { grp, length, width, wheelRadius, wheelWidth, wheelBaseZ: [fAxle, rAxle] };
}

function buildLuxuryTrafficVehicle(
  kind: LuxuryVehicleKind,
  bodyColor: number,
  plateIndex: number,
  assets: SharedTrafficAssets
): {
  group: THREE.Group;
  fallbackGroup: THREE.Group;
  halfLength: number;
  halfWidth: number;
  wheelRadius: number;
  wheels: THREE.Object3D[];
  brakeMat: THREE.MeshStandardMaterial;
  leftIndMat: THREE.MeshStandardMaterial;
  rightIndMat: THREE.MeshStandardMaterial;
} {
  const paintMat = getPaintMat(assets, bodyColor);

  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0x881313,
    emissive: 0xef4444,
    emissiveIntensity: 0.45,
    roughness: 0.16,
  });
  const leftIndMat = new THREE.MeshStandardMaterial({
    color: 0x92400e,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.0,
    roughness: 0.2,
  });
  const rightIndMat = new THREE.MeshStandardMaterial({
    color: 0x92400e,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.0,
    roughness: 0.2,
  });

  let grp: THREE.Group;
  let length = 5.2;
  let width = 1.96;
  let wheelRadius = 0.37;
  let wheelWidth = 0.26;
  let wheelBaseZ: number[] = [-1.54, 1.54];
  let isCommercial = false;
  let wheelStyle: 'luxury10' | 'sportY' | 'turbine' | 'rugged' | 'heavy' = 'luxury10';
  let caliperColor: 'red' | 'blue' | 'none' = 'none';

  if (kind === 'sClass' || kind === 'bmw7' || kind === 'audiA8') {
    const built = buildLoftedExecutiveSedan(kind, paintMat, assets, brakeMat, leftIndMat, rightIndMat);
    grp = built.grp;
    length = built.length;
    width = built.width;
    wheelRadius = built.wheelRadius;
    wheelWidth = built.wheelWidth;
    wheelBaseZ = built.wheelBaseZ;
    wheelStyle = kind === 'bmw7' ? 'sportY' : kind === 'audiA8' ? 'turbine' : 'luxury10';
    caliperColor = kind === 'bmw7' ? 'blue' : 'none';
  } else if (kind === 'rangeRover' || kind === 'cayenne' || kind === 'landCruiser') {
    const built = buildLoftedLuxurySUV(kind, paintMat, assets, brakeMat, leftIndMat, rightIndMat);
    grp = built.grp;
    length = built.length;
    width = built.width;
    wheelRadius = built.wheelRadius;
    wheelWidth = built.wheelWidth;
    wheelBaseZ = built.wheelBaseZ;
    wheelStyle = kind === 'cayenne' ? 'sportY' : kind === 'landCruiser' ? 'rugged' : 'luxury10';
    caliperColor = kind === 'cayenne' ? 'red' : 'none';
  } else if (kind === 'luxuryCoach' || kind === 'mountainBus') {
    const isMountainBus = kind === 'mountainBus';
    // Modern Curved-Nose Multi-Axle Luxury Coach OR Authentic Indian HRTC Mountain Express Bus
    grp = new THREE.Group();
    length = isMountainBus ? 10.2 : 10.8;
    width = 2.52;
    wheelRadius = 0.48;
    wheelWidth = 0.32;
    wheelBaseZ = isMountainBus ? [-3.0, 2.75] : [-3.2, 2.3, 3.6];
    isCommercial = true;
    wheelStyle = 'heavy';
    const hl = length * 0.5;

    const sideBusMat = isMountainBus ? assets.mountainBusSideMat : assets.coachSideMat;
    const coachMats = [
      sideBusMat,
      sideBusMat,
      paintMat,
      assets.darkTrimMat,
      paintMat,
      paintMat,
    ];
    const mainBody = new THREE.Mesh(new THREE.BoxGeometry(width, 2.74, length - 0.65), coachMats);
    mainBody.position.set(0, 1.86, 0.22);
    mainBody.castShadow = true;
    mainBody.receiveShadow = true;
    grp.add(mainBody);

    // Sculpted aerodynamic curved front nose fairing for the bus
    const noseStations: BodyLoftStation[] = [
      { z: -hl, yBot: 0.72, yMid: 1.5, yBelt: 2.55, yCenter: 2.85, wBot: 0.02, wMid: 0.02, wBelt: 0.02 },
      { z: -hl + 0.14, yBot: 0.46, yMid: 1.55, yBelt: 2.95, yCenter: 3.16, wBot: width * 0.42, wMid: width * 0.46, wBelt: width * 0.44 },
      { z: -hl + 0.52, yBot: 0.46, yMid: 1.6, yBelt: 3.16, yCenter: 3.24, wBot: width * 0.495, wMid: width * 0.5, wBelt: width * 0.495 },
    ];
    const noseMesh = new THREE.Mesh(createLoftedAutomotiveBody(noseStations), paintMat);
    noseMesh.castShadow = true;
    grp.add(noseMesh);

    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(width * 0.88, 1.35, 0.12), assets.glassMat);
    frontGlass.position.set(0, 2.26, -hl + 0.16);
    frontGlass.rotation.x = -0.14;
    grp.add(frontGlass);

    if (isMountainBus) {
      // Illuminated saffron LED destination board above windshield + Himalayan roof luggage rack & rear ladder
      const destLed = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.22, 0.08), assets.drlMat);
      destLed.position.set(0, 3.02, -hl + 0.22);
      grp.add(destLed);

      const rackBase = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.08, 6.2), assets.darkTrimMat);
      rackBase.position.set(0, 3.28, 0.65);
      grp.add(rackBase);

      for (const side of [-1.04, 1.04]) {
        const rackRail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 6.2), assets.satinSilverMat);
        rackRail.position.set(side, 3.44, 0.65);
        grp.add(rackRail);
      }

      // Tarped mountain passenger luggage bundles strapped on roof carrier
      const luggageTarp = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.42, 3.4), assets.caliperBlueMat);
      luggageTarp.position.set(0, 3.5, 1.1);
      grp.add(luggageTarp);

      // Rear steel climbing ladder
      for (const lx of [0.58, 0.92]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 2.35, 0.04), assets.satinSilverMat);
        rail.position.set(lx, 2.15, hl - 0.02);
        grp.add(rail);
      }
      for (let ry = 1.25; ry <= 3.15; ry += 0.38) {
        const rung = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.035, 0.035), assets.satinSilverMat);
        rung.position.set(0.75, ry, hl - 0.02);
        grp.add(rung);
      }
    } else {
      const acPod = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.3, 3.5), assets.satinSilverMat);
      acPod.position.set(0, 3.36, 0.25);
      grp.add(acPod);
    }

    const frontChrome = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.075, 0.07), assets.chromeMat);
    frontChrome.position.set(0, 1.24, -hl + 0.08);
    grp.add(frontChrome);

    for (const side of [-1, 1] as const) {
      const hlBox = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.15, 0.08), assets.headlightMat);
      hlBox.position.set(side * 0.84, 0.92, -hl + 0.14);
      hlBox.rotation.y = side * -0.22;
      grp.add(hlBox);

      const drl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.032, 0.085), assets.drlMat);
      drl.position.set(side * 0.84, 1.03, -hl + 0.14);
      drl.rotation.y = side * -0.22;
      grp.add(drl);

      const fInd = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.11, 0.09),
        side < 0 ? leftIndMat : rightIndMat
      );
      fInd.position.set(side * 1.12, 0.92, -hl + 0.24);
      grp.add(fInd);

      const rBrake = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.56, 0.08), brakeMat);
      rBrake.position.set(side * 1.04, 1.08, hl - 0.08);
      grp.add(rBrake);

      const rTop = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.08), brakeMat);
      rTop.position.set(side * 1.02, 2.98, hl - 0.08);
      grp.add(rTop);

      const rInd = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.14, 0.085),
        side < 0 ? leftIndMat : rightIndMat
      );
      rInd.position.set(side * 1.04, 0.7, hl - 0.08);
      grp.add(rInd);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.055, 0.44), assets.glossBlackMat);
      arm.position.set(side * (width * 0.52), 2.48, -hl - 0.06);
      grp.add(arm);
      const mir = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.1), assets.glossBlackMat);
      mir.position.set(side * (width * 0.56), 2.34, -hl - 0.24);
      grp.add(mir);
    }
  } else if (kind === 'deliveryVan') {
    // Curved Lofted High-Roof Modern Delivery Van (Mercedes Sprinter style)
    grp = new THREE.Group();
    length = 6.0;
    width = 2.06;
    wheelRadius = 0.39;
    wheelWidth = 0.26;
    wheelBaseZ = [-1.74, 1.72];
    isCommercial = true;
    wheelStyle = 'rugged';
    const hl = length * 0.5;
    const hw = width * 0.5;
    const archR = 0.45;
    const arches: WheelArchSpec[] = [
      { z: wheelBaseZ[0], y: wheelRadius, radius: archR, flare: 0.032 },
      { z: wheelBaseZ[1], y: wheelRadius, radius: archR, flare: 0.032 },
    ];

    const vanStations: BodyLoftStation[] = [
      { z: -hl, yBot: 0.5, yMid: 0.66, yBelt: 0.8, yCenter: 0.84, wBot: 0.02, wMid: 0.02, wBelt: 0.02 },
      { z: -hl + 0.1, yBot: 0.36, yMid: 0.74, yBelt: 1.05, yCenter: 1.12, wBot: hw * 0.72, wMid: hw * 0.82, wBelt: hw * 0.78 },
      { z: -hl + 0.58, yBot: 0.34, yMid: 0.82, yBelt: 1.26, yCenter: 1.34, wBot: hw * 0.94, wMid: hw, wBelt: hw * 0.94 },
      { z: wheelBaseZ[0] - archR, yBot: 0.34, yMid: 0.9, yBelt: 1.48, yCenter: 1.56, wBot: hw * 0.96, wMid: hw, wBelt: hw * 0.94 },
      { z: wheelBaseZ[0], yBot: 0.34, yMid: 1.15, yBelt: 1.98, yCenter: 2.08, wBot: hw * 0.96, wMid: hw, wBelt: hw * 0.91 },
      { z: wheelBaseZ[0] + archR, yBot: 0.34, yMid: 1.3, yBelt: 2.34, yCenter: 2.44, wBot: hw * 0.96, wMid: hw, wBelt: hw * 0.88 },
      { z: 0.0, yBot: 0.34, yMid: 1.32, yBelt: 2.38, yCenter: 2.48, wBot: hw * 0.96, wMid: hw, wBelt: hw * 0.88 },
      { z: wheelBaseZ[1] - archR, yBot: 0.34, yMid: 1.32, yBelt: 2.38, yCenter: 2.48, wBot: hw * 0.96, wMid: hw, wBelt: hw * 0.88 },
      { z: wheelBaseZ[1], yBot: 0.34, yMid: 1.32, yBelt: 2.38, yCenter: 2.48, wBot: hw * 0.96, wMid: hw, wBelt: hw * 0.88 },
      { z: wheelBaseZ[1] + archR, yBot: 0.35, yMid: 1.32, yBelt: 2.38, yCenter: 2.48, wBot: hw * 0.96, wMid: hw, wBelt: hw * 0.88 },
      { z: hl - 0.14, yBot: 0.38, yMid: 1.3, yBelt: 2.32, yCenter: 2.42, wBot: hw * 0.92, wMid: hw * 0.96, wBelt: hw * 0.86 },
      { z: hl, yBot: 0.56, yMid: 1.3, yBelt: 2.05, yCenter: 2.15, wBot: 0.02, wMid: 0.02, wBelt: 0.02 },
    ];
    const vanBody = new THREE.Mesh(createLoftedAutomotiveBody(vanStations, arches), paintMat);
    vanBody.castShadow = true;
    vanBody.receiveShadow = true;
    grp.add(vanBody);

    addWheelWells(grp, assets, arches, hw);

    const wind = new THREE.Mesh(new THREE.BoxGeometry(width * 0.84, 0.95, 0.1), assets.glassMat);
    wind.position.set(0, 1.82, -1.84);
    wind.rotation.x = -0.58;
    grp.add(wind);

    for (const side of [-1, 1] as const) {
      const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.68, 0.95), assets.glassMat);
      sideWin.position.set(side * (hw * 0.96), 1.78, -1.36);
      grp.add(sideWin);

      const clad = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 2.35), assets.darkTrimMat);
      clad.position.set(side * (hw * 1.005), 0.56, 0.0);
      grp.add(clad);
    }

    const vGrille = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.3, 0.09), assets.glossBlackMat);
    vGrille.position.set(0, 0.84, -hl + 0.08);
    grp.add(vGrille);
    for (const gy of [0.78, 0.88]) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.025, 0.1), assets.chromeMat);
      slat.position.set(0, gy, -hl + 0.072);
      grp.add(slat);
    }

    addSculptedMirrors(grp, assets.glossBlackMat, assets.darkTrimMat, leftIndMat, rightIndMat, hw * 0.94, 1.54, -1.78);

    for (const side of [-1, 1] as const) {
      const hlBox = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.15, 0.09), assets.headlightMat);
      hlBox.position.set(side * 0.72, 0.88, -hl + 0.14);
      hlBox.rotation.y = side * -0.22;
      grp.add(hlBox);

      const fInd = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.07, 0.095),
        side < 0 ? leftIndMat : rightIndMat
      );
      fInd.position.set(side * 0.9, 0.88, -hl + 0.2);
      grp.add(fInd);

      const rBrake = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.52, 0.08), brakeMat);
      rBrake.position.set(side * 0.86, 1.12, hl - 0.08);
      grp.add(rBrake);

      const rInd = new THREE.Mesh(
        new THREE.BoxGeometry(0.15, 0.13, 0.085),
        side < 0 ? leftIndMat : rightIndMat
      );
      rInd.position.set(side * 0.86, 0.78, hl - 0.08);
      grp.add(rInd);
    }
  } else {
    // Modern Sculpted Heavy Highway Freight Truck (Curved European/Indian Cab + Container)
    grp = new THREE.Group();
    length = 8.4;
    width = 2.42;
    wheelRadius = 0.48;
    wheelWidth = 0.32;
    wheelBaseZ = [-2.6, 1.6, 2.82];
    isCommercial = true;
    wheelStyle = 'heavy';
    const hl = length * 0.5;

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.24, length * 0.92), assets.darkTrimMat);
    chassis.position.set(0, 0.72, 0.1);
    grp.add(chassis);

    // Sculpted aerodynamic rounded-corner heavy truck cab
    const cabStations: BodyLoftStation[] = [
      { z: -hl, yBot: 0.75, yMid: 1.45, yBelt: 2.3, yCenter: 2.55, wBot: 0.02, wMid: 0.02, wBelt: 0.02 },
      { z: -hl + 0.16, yBot: 0.56, yMid: 1.5, yBelt: 2.65, yCenter: 2.82, wBot: 1.06, wMid: 1.12, wBelt: 1.06 },
      { z: -hl + 0.52, yBot: 0.56, yMid: 1.55, yBelt: 2.84, yCenter: 2.98, wBot: 1.14, wMid: 1.18, wBelt: 1.12 },
      { z: -hl + 2.15, yBot: 0.62, yMid: 1.6, yBelt: 3.18, yCenter: 3.3, wBot: 1.14, wMid: 1.18, wBelt: 1.14 },
      { z: -hl + 2.25, yBot: 0.7, yMid: 1.6, yBelt: 2.8, yCenter: 2.9, wBot: 0.02, wMid: 0.02, wBelt: 0.02 },
    ];
    const cabMesh = new THREE.Mesh(createLoftedAutomotiveBody(cabStations), paintMat);
    cabMesh.castShadow = true;
    grp.add(cabMesh);

    const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.88, 0.1), assets.glassMat);
    cabGlass.position.set(0, 2.22, -hl + 0.19);
    cabGlass.rotation.x = -0.14;
    grp.add(cabGlass);

    const tGrille = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.66, 0.09), assets.glossBlackMat);
    tGrille.position.set(0, 1.32, -hl + 0.1);
    grp.add(tGrille);
    for (const gy of [1.1, 1.24, 1.38, 1.52]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.036, 0.1), assets.chromeMat);
      bar.position.set(0, gy, -hl + 0.09);
      grp.add(bar);
    }

    const container = new THREE.Mesh(new THREE.BoxGeometry(2.44, 2.52, 5.82), assets.cargoBoxMat);
    container.position.set(0, 2.2, 1.22);
    container.castShadow = true;
    container.receiveShadow = true;
    grp.add(container);

    const fuelTank = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 1.35), assets.satinSilverMat);
    fuelTank.position.set(0.96, 0.7, -0.82);
    grp.add(fuelTank);

    for (const side of [-1, 1] as const) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 2.8), assets.satinSilverMat);
      rail.position.set(side * 1.16, 0.64, -0.35);
      grp.add(rail);

      const hlBox = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.17, 0.09), assets.headlightMat);
      hlBox.position.set(side * 0.86, 0.78, -hl + 0.14);
      grp.add(hlBox);

      const fInd = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.15, 0.1),
        side < 0 ? leftIndMat : rightIndMat
      );
      fInd.position.set(side * 1.12, 0.78, -hl + 0.22);
      grp.add(fInd);

      const rBrake = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.08), brakeMat);
      rBrake.position.set(side * 0.86, 0.76, hl - 0.04);
      grp.add(rBrake);

      const rInd = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.14, 0.085),
        side < 0 ? leftIndMat : rightIndMat
      );
      rInd.position.set(side * 1.12, 0.76, hl - 0.04);
      grp.add(rInd);

      const mBox = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 0.1), assets.glossBlackMat);
      mBox.position.set(side * 1.35, 2.15, -hl + 0.56);
      grp.add(mBox);
    }

    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.24, 0.18), assets.darkTrimMat);
    rearBumper.position.set(0, 0.74, hl - 0.1);
    grp.add(rearBumper);
  }

  // Front & Rear crisp Indian HSRP License Plates
  const platePool = isCommercial ? assets.yellowPlateMats : assets.whitePlateMats;
  const plateMat = platePool[plateIndex % platePool.length];
  const plateW = isCommercial ? 0.52 : 0.46;
  const plateH = 0.115;
  const plateY =
    kind === 'rangeRover' || kind === 'cayenne' || kind === 'landCruiser'
      ? 0.54
      : isCommercial
      ? 0.62
      : 0.43;

  const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(plateW, plateH, 0.03), plateMat);
  frontPlate.position.set(0, plateY, -length * 0.5 + 0.04);
  grp.add(frontPlate);

  const rearPlate = new THREE.Mesh(new THREE.BoxGeometry(plateW, plateH, 0.03), plateMat);
  rearPlate.position.set(0, plateY + 0.12, length * 0.5 - 0.06);
  grp.add(rearPlate);

  // Rotating LatheGeometry Rounded Tires & Deep-Dish Multi-Spoke Forged Alloy Wheels
  const wheels: THREE.Object3D[] = [];
  const trackHalfX = width * 0.455;
  for (let aIdx = 0; aIdx < wheelBaseZ.length; aIdx++) {
    const wz = wheelBaseZ[aIdx];
    const isDualRear =
      (kind === 'heavyTruck' || kind === 'luxuryCoach' || kind === 'mountainBus') && aIdx > 0;
    const xOff = isDualRear ? trackHalfX - 0.12 : trackHalfX;
    for (const sx of [-xOff, xOff]) {
      const wheel = buildSculptedAlloyWheel(
        assets,
        wheelRadius,
        wheelWidth,
        wheelStyle,
        caliperColor,
        isDualRear
      );
      wheel.position.set(sx, wheelRadius, wz);
      grp.add(wheel);
      wheels.push(wheel);
    }
  }

  // Wrap procedural fallback inside vehicleRoot so contact shadow persists for both fallback and GLB assets
  const vehicleRoot = new THREE.Group();
  grp.name = `Fallback_${kind}`;
  vehicleRoot.add(grp);

  // Grounded AO Contact Shadow underneath every AI vehicle
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(width + 0.95, length + 1.05),
    assets.shadowMat
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  vehicleRoot.add(shadow);

  return {
    group: vehicleRoot,
    fallbackGroup: grp,
    halfLength: length * 0.5,
    halfWidth: width * 0.5,
    wheelRadius,
    wheels,
    brakeMat,
    leftIndMat,
    rightIndMat,
  };
}

export function createTrafficSystem(
  world: WorldData,
  maxAnisotropy = 4,
  assetLoader?: VehicleAssetLoader
): TrafficSystem {
  const group = new THREE.Group();
  const agents: TrafficAgent[] = [];
  let disposed = false;

  const shadowTex = createContactShadowTexture();
  const coachTex = createCoachLiveryTexture(maxAnisotropy);
  const mountainBusTex = createMountainBusLiveryTexture(maxAnisotropy);
  const cargoTex = createTrafficCargoTexture(maxAnisotropy);

  const whiteRegCodes = ['DL 01 CZ 0001', 'HR 26 EQ 7777', 'MH 01 DE 9009', 'CH 01 CK 0500'];
  const yellowRegCodes = ['HP 01 B 9600', 'PB 10 T 4820', 'HR 55 G 2218', 'HP 63 A 4108'];

  const disposables: { dispose: () => void }[] = [shadowTex, coachTex, mountainBusTex, cargoTex];

  const whitePlateMats = whiteRegCodes.map((code) => {
    const tex = createLuxuryPlateTexture(code, false, maxAnisotropy);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.3, metalness: 0.15 });
    disposables.push(tex, mat);
    return mat;
  });

  const yellowPlateMats = yellowRegCodes.map((code) => {
    const tex = createLuxuryPlateTexture(code, true, maxAnisotropy);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35, metalness: 0.15 });
    disposables.push(tex, mat);
    return mat;
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xf0f9ff,
    emissiveIntensity: 0.65,
    roughness: 0.1,
  });
  const drlMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe0f2fe,
    emissiveIntensity: 2.0,
    roughness: 0.08,
  });
  const tailRunMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.95,
    roughness: 0.16,
  });

  const assets: SharedTrafficAssets = {
    disposables,
    tireMat: new THREE.MeshStandardMaterial({ color: 0x15181e, roughness: 0.88, metalness: 0.04 }),
    alloyMat: new THREE.MeshStandardMaterial({
      color: 0xe8eef5,
      roughness: 0.12,
      metalness: 0.95,
      envMapIntensity: 1.7,
      side: THREE.DoubleSide,
    }),
    darkAlloyMat: new THREE.MeshStandardMaterial({
      color: 0x2d3748,
      roughness: 0.2,
      metalness: 0.9,
      envMapIntensity: 1.5,
      side: THREE.DoubleSide,
    }),
    chromeMat: new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.05,
      metalness: 0.98,
      envMapIntensity: 1.85,
    }),
    satinSilverMat: new THREE.MeshStandardMaterial({
      color: 0xd1dae4,
      roughness: 0.22,
      metalness: 0.88,
      envMapIntensity: 1.45,
    }),
    rotorSteelMat: new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.36,
      metalness: 0.82,
    }),
    darkTrimMat: new THREE.MeshStandardMaterial({
      color: 0x12161e,
      roughness: 0.62,
      metalness: 0.18,
    }),
    glossBlackMat: new THREE.MeshPhysicalMaterial({
      color: 0x0b0f17,
      roughness: 0.08,
      metalness: 0.28,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.6,
    }),
    wheelWellMat: new THREE.MeshStandardMaterial({
      color: 0x090b10,
      roughness: 0.95,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
    glassMat: new THREE.MeshPhysicalMaterial({
      color: 0x091526,
      roughness: 0.04,
      metalness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      envMapIntensity: 1.85,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    lensGlassMat: new THREE.MeshPhysicalMaterial({
      color: 0xe2f1ff,
      roughness: 0.04,
      metalness: 0.1,
      clearcoat: 1.0,
      envMapIntensity: 1.8,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    }),
    interiorMat: new THREE.MeshStandardMaterial({ color: 0x1a1e27, roughness: 0.82 }),
    interiorLeatherMat: new THREE.MeshStandardMaterial({ color: 0x8a5435, roughness: 0.62 }),
    headlightMat,
    drlMat,
    tailRunMat,
    caliperRedMat: new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.25,
      metalness: 0.45,
    }),
    caliperBlueMat: new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      roughness: 0.25,
      metalness: 0.55,
    }),
    coachSideMat: new THREE.MeshPhysicalMaterial({
      map: coachTex,
      roughness: 0.22,
      metalness: 0.36,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
    }),
    mountainBusSideMat: new THREE.MeshPhysicalMaterial({
      map: mountainBusTex,
      roughness: 0.28,
      metalness: 0.26,
      clearcoat: 0.75,
      clearcoatRoughness: 0.12,
    }),
    cargoBoxMat: new THREE.MeshStandardMaterial({
      map: cargoTex,
      roughness: 0.46,
      metalness: 0.32,
    }),
    shadowMat: new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.54,
    }),
    whitePlateMats,
    yellowPlateMats,
    paintPool: new Map(),
    wheelGeoCache: new Map(),
    wellGeoCache: new Map(),
  };

  disposables.push(
    assets.tireMat,
    assets.alloyMat,
    assets.darkAlloyMat,
    assets.chromeMat,
    assets.satinSilverMat,
    assets.rotorSteelMat,
    assets.darkTrimMat,
    assets.glossBlackMat,
    assets.wheelWellMat,
    assets.glassMat,
    assets.lensGlassMat,
    assets.interiorMat,
    assets.interiorLeatherMat,
    headlightMat,
    drlMat,
    tailRunMat,
    assets.caliperRedMat,
    assets.caliperBlueMat,
    assets.coachSideMat,
    assets.mountainBusSideMat,
    assets.cargoBoxMat,
    assets.shadowMat
  );

  // Curated 18-vehicle Indian Himalayan highway fleet (4 AI buses + luxury sedans/SUVs + trucks)
  const fleetRoster: {
    kind: LuxuryVehicleKind;
    color: number;
    laneDir: 1 | -1;
    speed: number;
    accel: number;
    decel: number;
    canOvertake: boolean;
  }[] = [
    { kind: 'sClass', color: 0x11151d, laneDir: 1, speed: 19.0, accel: 4.0, decel: 8.0, canOvertake: true },
    { kind: 'mountainBus', color: 0xb91c1c, laneDir: -1, speed: 11.8, accel: 1.9, decel: 5.8, canOvertake: false }, // HRTC Himachal Express Bus
    { kind: 'rangeRover', color: 0x3b424d, laneDir: -1, speed: 17.5, accel: 3.6, decel: 7.4, canOvertake: true },
    { kind: 'luxuryCoach', color: 0xe2e8f0, laneDir: 1, speed: 12.2, accel: 2.0, decel: 5.5, canOvertake: false }, // Modern Luxury Coach Bus
    { kind: 'bmw7', color: 0x0f2547, laneDir: -1, speed: 19.5, accel: 4.2, decel: 8.2, canOvertake: true },
    { kind: 'cayenne', color: 0x991b1b, laneDir: 1, speed: 20.5, accel: 4.8, decel: 8.6, canOvertake: true },
    { kind: 'heavyTruck', color: 0x1e3a8a, laneDir: -1, speed: 11.0, accel: 1.8, decel: 5.2, canOvertake: false },
    { kind: 'audiA8', color: 0x64748b, laneDir: 1, speed: 18.8, accel: 4.1, decel: 8.0, canOvertake: true },
    { kind: 'mountainBus', color: 0xd97706, laneDir: 1, speed: 11.6, accel: 1.9, decel: 5.8, canOvertake: false }, // HRTC Deluxe Mountain Bus
    { kind: 'landCruiser', color: 0xf1f5f9, laneDir: -1, speed: 16.8, accel: 3.4, decel: 7.2, canOvertake: true },
    { kind: 'deliveryVan', color: 0xe5e7eb, laneDir: 1, speed: 13.8, accel: 2.6, decel: 6.4, canOvertake: false },
    { kind: 'sClass', color: 0xcbd5e1, laneDir: -1, speed: 18.6, accel: 4.0, decel: 8.0, canOvertake: true },
    { kind: 'landCruiser', color: 0x181c24, laneDir: 1, speed: 17.2, accel: 3.4, decel: 7.2, canOvertake: true },
    { kind: 'cayenne', color: 0xd6d3d1, laneDir: -1, speed: 20.0, accel: 4.7, decel: 8.5, canOvertake: true },
    { kind: 'heavyTruck', color: 0xb45309, laneDir: 1, speed: 10.8, accel: 1.8, decel: 5.2, canOvertake: false },
    { kind: 'bmw7', color: 0xf8fafc, laneDir: 1, speed: 19.2, accel: 4.2, decel: 8.2, canOvertake: true },
    { kind: 'luxuryCoach', color: 0xf1f5f9, laneDir: -1, speed: 12.4, accel: 2.0, decel: 5.5, canOvertake: false }, // Luxury Coach Bus
    { kind: 'rangeRover', color: 0x122620, laneDir: 1, speed: 17.8, accel: 3.6, decel: 7.5, canOvertake: true },
  ];

  const count = fleetRoster.length;
  for (let i = 0; i < count; i++) {
    const spec = fleetRoster[i];
    const built = buildLuxuryTrafficVehicle(spec.kind, spec.color, i, assets);
    group.add(built.group);

    // Indian left-hand highway: forward (+s) uses -3.3m left lane, oncoming (-s) uses +3.3m right lane
    const homeLaneOffset = spec.laneDir === 1 ? -3.3 : 3.3;

    // Keep immediate player spawn & petrol station approach (s = 0..150) clear on start
    const startS = (165 + i * ((world.totalLength - 210) / count)) % world.totalLength;

    const agent: TrafficAgent = {
      id: i,
      kind: spec.kind,
      mesh: built.group,
      fallbackGroup: built.fallbackGroup,
      externalInstance: null,
      isUsingExternalModel: false,
      s: startS,
      laneDir: spec.laneDir,
      homeLaneOffset,
      laneOffset: homeLaneOffset,
      targetLaneOffset: homeLaneOffset,
      laneVelocity: 0,
      baseSpeed: spec.speed,
      currentSpeed: spec.speed,
      accelRate: spec.accel,
      decelRate: spec.decel,
      halfLength: built.halfLength,
      halfWidth: built.halfWidth,
      wheelRadius: built.wheelRadius,
      worldX: 0,
      worldY: 0,
      worldZ: 0,
      wheels: built.wheels,
      brakeMat: built.brakeMat,
      leftIndMat: built.leftIndMat,
      rightIndMat: built.rightIndMat,
      indicatorState: 'none',
      overtakeTimer: 0,
      overtakeCooldown: 2 + (i % 4),
      canOvertake: spec.canOvertake,
    };

    agents.push(agent);

    // Non-blocking external GLB/GLTF load: keeps fallback active immediately, hot-swaps if asset exists
    if (assetLoader) {
      const loaderKey = spec.kind === 'mountainBus' ? 'luxuryCoach' : spec.kind;
      void assetLoader.loadAndInstantiate(loaderKey).then((inst) => {
        if (!inst) return;
        if (disposed) {
          inst.disposeInstance();
          return;
        }
        agent.externalInstance = inst;
        agent.isUsingExternalModel = true;
        agent.mesh.add(inst.root);
        agent.fallbackGroup.visible = false;
        agent.wheels = inst.allWheelSpins;
        if (inst.boundsSize.z > 1.5) agent.halfLength = inst.boundsSize.z * 0.5;
        if (inst.boundsSize.x > 0.9) agent.halfWidth = inst.boundsSize.x * 0.5;
      });
    }
  }

  let blinkClock = 0;

  const signedDeltaS = (fromS: number, toS: number, dir: 1 | -1, totalLen: number): number => {
    let ds = (toS - fromS) * dir;
    if (ds < -totalLen * 0.5) ds += totalLen;
    if (ds > totalLen * 0.5) ds -= totalLen;
    return ds;
  };

  const update = (dt: number, playerX: number, playerZ: number, nightFactor: number) => {
    const safeDt = Math.min(dt, 0.06);
    blinkClock += safeDt;
    const blinkOn = Math.floor(blinkClock * 2.4) % 2 === 0;

    headlightMat.emissiveIntensity = 0.55 + nightFactor * 3.1;
    drlMat.emissiveIntensity = 1.8 + nightFactor * 1.1;
    tailRunMat.emissiveIntensity = 0.78 + nightFactor * 1.9;

    const totalLen = world.totalLength;

    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      const smpNow = world.getSampleByS(a.s);

      if (a.overtakeCooldown > 0) a.overtakeCooldown -= safeDt;

      // Look ahead for dangerous mountain hairpin curves so AI slows & avoids blind overtaking
      const smpAhead1 = world.getSampleByS(a.s + 26 * a.laneDir);
      const smpAhead2 = world.getSampleByS(a.s + 54 * a.laneDir);
      const maxCurveAhead = Math.max(
        Math.abs(smpNow.curvature),
        Math.abs(smpAhead1.curvature),
        Math.abs(smpAhead2.curvature)
      );

      // Zone safety check: stay cleanly in lane across bridges, tunnels, petrol junctions, Toll Plaza & sharp bends
      const isNoPassingZone =
        smpNow.isBridge ||
        smpNow.isTunnel ||
        (a.s > 115 && a.s < 255) ||
        maxCurveAhead > 0.011;

      const passingLaneOffset = -a.homeLaneOffset * 0.85;
      const isCurrentlyOvertaking = Math.abs(a.targetLaneOffset - a.homeLaneOffset) > 1.0;

      // 1. Scan traffic ahead in current lane & adjacent passing lane
      let closestAheadDist = 999;
      let closestAheadSpeed = a.baseSpeed;
      let closestAheadAgent: TrafficAgent | null = null;
      let passingLaneBlocked = false;

      for (let j = 0; j < agents.length; j++) {
        if (i === j) continue;
        const b = agents[j];
        const ds = signedDeltaS(a.s, b.s, a.laneDir, totalLen);
        const lateralGapCurrent = Math.abs(b.laneOffset - a.laneOffset);
        const lateralGapPass = Math.abs(b.laneOffset - passingLaneOffset);
        const combinedLen = a.halfLength + b.halfLength;

        if (b.laneDir === a.laneDir) {
          if (lateralGapCurrent < 2.2 && ds > 0 && ds - combinedLen < closestAheadDist) {
            closestAheadDist = ds - combinedLen;
            closestAheadSpeed = b.currentSpeed;
            closestAheadAgent = b;
          }
          if (lateralGapPass < 2.4 && ds > -24 && ds < 42) {
            passingLaneBlocked = true;
          }
        } else {
          if (lateralGapPass < 2.6 && ds > -18 && ds < 135) {
            passingLaneBlocked = true;
          }
          if (lateralGapCurrent < 2.4 && ds > 0 && ds - combinedLen < closestAheadDist) {
            closestAheadDist = ds - combinedLen;
            closestAheadSpeed = 0;
          }
        }
      }

      // 2. Player Volvo FH16 500 + Trailer proximity & yielding
      const dxP = playerX - a.worldX;
      const dzP = playerZ - a.worldZ;
      const distP = Math.hypot(dxP, dzP);
      const fX = smpNow.tx * a.laneDir;
      const fZ = smpNow.tz * a.laneDir;
      const playerForwardDist = dxP * fX + dzP * fZ;
      const playerLaneOffset = (playerX - smpNow.x) * smpNow.rx + (playerZ - smpNow.z) * smpNow.rz;

      if (distP < 52 && Math.abs(playerLaneOffset - passingLaneOffset) < 3.4) {
        passingLaneBlocked = true;
      }

      let playerAheadBlocking = false;
      if (
        playerForwardDist > 2 &&
        playerForwardDist < 34 &&
        Math.abs(playerLaneOffset - a.laneOffset) < 2.85
      ) {
        playerAheadBlocking = true;
        const playerClearDist = Math.max(0, playerForwardDist - a.halfLength - 6.5);
        if (playerClearDist < closestAheadDist) {
          closestAheadDist = playerClearDist;
          closestAheadSpeed = playerClearDist < 9 ? 0 : Math.min(closestAheadSpeed, 3.5);
        }
      }

      // 3. Smart Luxury Overtaking & Lane-Change State Machine
      if (isCurrentlyOvertaking) {
        a.overtakeTimer += safeDt;
        const hasClearedHomeLane = (() => {
          for (let j = 0; j < agents.length; j++) {
            if (i === j) continue;
            const b = agents[j];
            if (b.laneDir !== a.laneDir) continue;
            if (Math.abs(b.laneOffset - a.homeLaneOffset) < 2.2) {
              const ds = signedDeltaS(a.s, b.s, a.laneDir, totalLen);
              if (ds > -16 && ds < 18) return false;
            }
          }
          if (distP < 24 && Math.abs(playerLaneOffset - a.homeLaneOffset) < 3.0) return false;
          return true;
        })();

        if (
          (a.overtakeTimer > 2.4 && hasClearedHomeLane) ||
          isNoPassingZone ||
          passingLaneBlocked ||
          a.overtakeTimer > 7.5
        ) {
          a.targetLaneOffset = a.homeLaneOffset;
          a.overtakeCooldown = 6.5;
          a.overtakeTimer = 0;
        }
      } else if (
        a.canOvertake &&
        a.overtakeCooldown <= 0 &&
        !isNoPassingZone &&
        !passingLaneBlocked &&
        !playerAheadBlocking &&
        closestAheadAgent &&
        closestAheadDist > 7 &&
        closestAheadDist < 30 &&
        closestAheadSpeed < a.baseSpeed - 2.4
      ) {
        a.targetLaneOffset = passingLaneOffset;
        a.overtakeTimer = 0;
      }

      // 4. Smooth Lane-Change Steering & Working Left/Right Turn Indicators
      const prevLaneOffset = a.laneOffset;
      const laneDiff = a.targetLaneOffset - a.laneOffset;
      if (Math.abs(laneDiff) > 0.08) {
        a.laneOffset = THREE.MathUtils.damp(a.laneOffset, a.targetLaneOffset, 2.8, safeDt);
        const shiftingCarRight = laneDiff * a.laneDir > 0;
        a.indicatorState = shiftingCarRight ? 'right' : 'left';
      } else {
        a.laneOffset = a.targetLaneOffset;
        a.indicatorState = 'none';
      }
      a.laneVelocity = (a.laneOffset - prevLaneOffset) / Math.max(0.001, safeDt);

      // 5. Realistic Acceleration, Following Distance, Hairpin Cornering Speed & Progressive Braking
      let desiredSpeed = isCurrentlyOvertaking ? a.baseSpeed * 1.15 : a.baseSpeed;
      if (smpNow.isBridge || (a.s > 175 && a.s < 230)) {
        desiredSpeed = Math.min(desiredSpeed, 13.0);
      }
      if (maxCurveAhead > 0.012) {
        const isHeavyAI =
          a.kind === 'luxuryCoach' || a.kind === 'mountainBus' || a.kind === 'heavyTruck';
        const curveLimit = isHeavyAI
          ? Math.max(6.2, 14.5 - maxCurveAhead * 340)
          : Math.max(8.5, 19.0 - maxCurveAhead * 380);
        desiredSpeed = Math.min(desiredSpeed, curveLimit);
      }

      if (closestAheadDist < 24) {
        if (closestAheadDist < 7.5) {
          desiredSpeed = 0;
        } else {
          const factor = (closestAheadDist - 7.5) / 16.5;
          desiredSpeed = Math.min(desiredSpeed, closestAheadSpeed * (0.45 + 0.55 * factor));
        }
      }

      const prevSpeed = a.currentSpeed;
      const speedDiff = desiredSpeed - a.currentSpeed;
      if (speedDiff > 0) {
        a.currentSpeed = Math.min(desiredSpeed, a.currentSpeed + a.accelRate * safeDt);
      } else {
        a.currentSpeed = Math.max(desiredSpeed, a.currentSpeed - a.decelRate * safeDt);
      }

      // 6. Per-Vehicle Dynamic Brake Lights, Headlights & Blinking Indicators
      const actualAccel = (a.currentSpeed - prevSpeed) / Math.max(0.001, safeDt);
      const brakingHard = actualAccel < -1.2 || a.currentSpeed < 1.2 || closestAheadDist < 12;
      const brakeIntensity = brakingHard ? 3.8 : 0.55 + nightFactor * 1.7;
      const leftIndIntensity = a.indicatorState === 'left' && blinkOn ? 3.8 : 0.0;
      const rightIndIntensity = a.indicatorState === 'right' && blinkOn ? 3.8 : 0.0;
      const hlIntensity = 0.55 + nightFactor * 3.1;

      a.brakeMat.emissiveIntensity = brakeIntensity;
      a.leftIndMat.emissiveIntensity = leftIndIntensity;
      a.rightIndMat.emissiveIntensity = rightIndIntensity;

      if (a.externalInstance) {
        const extLights = a.externalInstance.lights;
        for (const m of extLights.headlights) m.emissiveIntensity = hlIntensity;
        for (const m of extLights.brakeLights) m.emissiveIntensity = brakeIntensity;
        for (const m of extLights.leftIndicators) m.emissiveIntensity = leftIndIntensity;
        for (const m of extLights.rightIndicators) m.emissiveIntensity = rightIndIntensity;
        a.externalInstance.updateAnimations(safeDt);
      }

      // 7. Advance Along Highway Spline with Realistic Lane-Change Yaw & Body Roll
      a.s = (a.s + a.currentSpeed * a.laneDir * safeDt + totalLen) % totalLen;

      const smp = world.getSampleByS(a.s);
      a.worldX = smp.x + smp.rx * a.laneOffset;
      a.worldY = smp.y + 0.02;
      a.worldZ = smp.z + smp.rz * a.laneOffset;

      a.mesh.position.set(a.worldX, a.worldY, a.worldZ);

      const baseYaw = Math.atan2(-smp.tx * a.laneDir, -smp.tz * a.laneDir);
      const steerYaw = -Math.atan2(a.laneVelocity * a.laneDir, Math.max(5.5, a.currentSpeed)) * 0.85;
      const bodyRoll = THREE.MathUtils.clamp(a.laneVelocity * a.laneDir * 0.016, -0.045, 0.045);
      const brakeDivePitch = brakingHard && a.currentSpeed > 2 ? -0.018 : 0;

      a.mesh.rotation.set(
        smp.slope * a.laneDir * 0.85 + brakeDivePitch,
        baseYaw + steerYaw,
        bodyRoll,
        'YXZ'
      );

      // 8. Accurate Wheel Rotation Proportional to Vehicle Speed & Radius
      const wDelta = (a.currentSpeed * safeDt) / a.wheelRadius;
      for (const w of a.wheels) {
        w.rotation.x -= wDelta;
      }
    }
  };

  const dispose = () => {
    disposed = true;
    const disposedSet = new Set<object>();
    const safeDispose = (item: { dispose: () => void } | null | undefined) => {
      if (item && !disposedSet.has(item)) {
        disposedSet.add(item);
        item.dispose();
      }
    };

    // Detach external GLB instances first so shared template GPU buffers are disposed only by VehicleAssetLoader
    for (const a of agents) {
      if (a.externalInstance) {
        a.mesh.remove(a.externalInstance.root);
        a.externalInstance.disposeInstance();
        a.externalInstance = null;
      }
    }

    for (const d of disposables) safeDispose(d);
    for (const a of agents) {
      safeDispose(a.brakeMat);
      safeDispose(a.leftIndMat);
      safeDispose(a.rightIndMat);
    }
    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        safeDispose(m.geometry);
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => safeDispose(mat));
        } else {
          safeDispose(m.material);
        }
      }
    });
  };

  return { group, agents, update, dispose };
}

export type ShowroomTrafficKind = 'sClass' | 'bmw7' | 'audiA8' | 'rangeRover';

export interface ShowroomTrafficVehicleHandle {
  group: THREE.Group;
  isUsingExternalModel: () => boolean;
  update: (dt: number) => void;
  dispose: () => void;
}

const SHOWROOM_CAR_COLORS: Record<ShowroomTrafficKind, number> = {
  sClass: 0x11151d, // Obsidian Black Mercedes-Benz S-Class
  bmw7: 0x0f2547, // Tanzanite Blue BMW 7 Series
  audiA8: 0x566478, // Daytona Grey Metallic Audi A8
  rangeRover: 0x1a332a, // British Racing Green Range Rover Autobiography
};

export function createShowroomTrafficCar(
  kind: ShowroomTrafficKind,
  maxAnisotropy: number,
  assetLoader?: VehicleAssetLoader,
  onModelSourceChange?: (source: 'glb' | 'fallback') => void
): ShowroomTrafficVehicleHandle {
  const shadowTex = createContactShadowTexture();
  const coachTex = createCoachLiveryTexture(maxAnisotropy);
  const cargoTex = createTrafficCargoTexture(maxAnisotropy);
  const plateTex = createLuxuryPlateTexture('DL 01 CZ 0001', false, maxAnisotropy);
  const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.3, metalness: 0.15 });

  const disposables: { dispose: () => void }[] = [shadowTex, coachTex, cargoTex, plateTex, plateMat];

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xf0f9ff,
    emissiveIntensity: 1.9,
    roughness: 0.1,
  });
  const drlMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe0f2fe,
    emissiveIntensity: 2.3,
    roughness: 0.08,
  });
  const tailRunMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 1.45,
    roughness: 0.16,
  });

  const assets: SharedTrafficAssets = {
    disposables,
    tireMat: new THREE.MeshStandardMaterial({ color: 0x15181e, roughness: 0.88, metalness: 0.04 }),
    alloyMat: new THREE.MeshStandardMaterial({
      color: 0xe8eef5,
      roughness: 0.12,
      metalness: 0.95,
      envMapIntensity: 1.8,
      side: THREE.DoubleSide,
    }),
    darkAlloyMat: new THREE.MeshStandardMaterial({
      color: 0x2d3748,
      roughness: 0.2,
      metalness: 0.9,
      envMapIntensity: 1.55,
      side: THREE.DoubleSide,
    }),
    chromeMat: new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.05,
      metalness: 0.98,
      envMapIntensity: 1.95,
    }),
    satinSilverMat: new THREE.MeshStandardMaterial({
      color: 0xd1dae4,
      roughness: 0.22,
      metalness: 0.88,
      envMapIntensity: 1.55,
    }),
    rotorSteelMat: new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.36,
      metalness: 0.82,
    }),
    darkTrimMat: new THREE.MeshStandardMaterial({
      color: 0x12161e,
      roughness: 0.62,
      metalness: 0.18,
    }),
    glossBlackMat: new THREE.MeshPhysicalMaterial({
      color: 0x0b0f17,
      roughness: 0.08,
      metalness: 0.28,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.7,
    }),
    wheelWellMat: new THREE.MeshStandardMaterial({
      color: 0x090b10,
      roughness: 0.95,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
    glassMat: new THREE.MeshPhysicalMaterial({
      color: 0x091526,
      roughness: 0.04,
      metalness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      envMapIntensity: 1.9,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    lensGlassMat: new THREE.MeshPhysicalMaterial({
      color: 0xe2f1ff,
      roughness: 0.04,
      metalness: 0.1,
      clearcoat: 1.0,
      envMapIntensity: 1.85,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    }),
    interiorMat: new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.78 }),
    interiorLeatherMat: new THREE.MeshStandardMaterial({ color: 0x9c623e, roughness: 0.58 }),
    headlightMat,
    drlMat,
    tailRunMat,
    caliperRedMat: new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.25, metalness: 0.45 }),
    caliperBlueMat: new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.25, metalness: 0.55 }),
    coachSideMat: new THREE.MeshPhysicalMaterial({ map: coachTex, roughness: 0.22, metalness: 0.36 }),
    mountainBusSideMat: new THREE.MeshPhysicalMaterial({ map: coachTex, roughness: 0.28, metalness: 0.26 }),
    cargoBoxMat: new THREE.MeshStandardMaterial({ map: cargoTex, roughness: 0.46, metalness: 0.32 }),
    shadowMat: new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.6,
    }),
    whitePlateMats: [plateMat],
    yellowPlateMats: [plateMat],
    paintPool: new Map(),
    wheelGeoCache: new Map(),
    wellGeoCache: new Map(),
  };

  disposables.push(
    assets.tireMat,
    assets.alloyMat,
    assets.darkAlloyMat,
    assets.chromeMat,
    assets.satinSilverMat,
    assets.rotorSteelMat,
    assets.darkTrimMat,
    assets.glossBlackMat,
    assets.wheelWellMat,
    assets.glassMat,
    assets.lensGlassMat,
    assets.interiorMat,
    assets.interiorLeatherMat,
    headlightMat,
    drlMat,
    tailRunMat,
    assets.caliperRedMat,
    assets.caliperBlueMat,
    assets.coachSideMat,
    assets.mountainBusSideMat,
    assets.cargoBoxMat,
    assets.shadowMat
  );

  const built = buildLuxuryTrafficVehicle(kind, SHOWROOM_CAR_COLORS[kind], 0, assets);
  built.brakeMat.emissiveIntensity = 1.45;
  disposables.push(built.brakeMat, built.leftIndMat, built.rightIndMat);

  let externalInstance: LoadedVehicleInstance | null = null;
  let disposed = false;

  if (assetLoader) {
    void assetLoader.loadAndInstantiate(kind).then((inst) => {
      if (!inst) {
        onModelSourceChange?.('fallback');
        return;
      }
      if (disposed) {
        inst.disposeInstance();
        return;
      }
      externalInstance = inst;
      for (const m of inst.lights.headlights) m.emissiveIntensity = 1.9;
      for (const m of inst.lights.brakeLights) m.emissiveIntensity = 1.3;
      built.group.add(inst.root);
      built.fallbackGroup.visible = false;
      onModelSourceChange?.('glb');
    });
  }

  return {
    group: built.group,
    isUsingExternalModel: () => externalInstance !== null,
    update: (dt: number) => {
      externalInstance?.updateAnimations(dt);
    },
    dispose: () => {
      disposed = true;
      if (externalInstance) {
        built.group.remove(externalInstance.root);
        externalInstance.disposeInstance();
        externalInstance = null;
      }
      const disposedSet = new Set<object>();
      const safeDispose = (item: { dispose: () => void } | null | undefined) => {
        if (item && !disposedSet.has(item)) {
          disposedSet.add(item);
          item.dispose();
        }
      };
      for (const d of disposables) safeDispose(d);
      built.group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          safeDispose(m.geometry);
          if (Array.isArray(m.material)) m.material.forEach((mat) => safeDispose(mat));
          else safeDispose(m.material);
        }
      });
    },
  };
}

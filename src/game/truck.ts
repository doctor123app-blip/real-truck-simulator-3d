import * as THREE from 'three';
import {
  createCabinLeatherTexture,
  createContactShadowTexture,
  createGrilleTexture,
  createLuxuryPlateTexture,
  createSeatFabricTexture,
  createTireBumpTexture,
  createTireTreadTexture,
  createTrailerBumpTexture,
  createTrailerRearTexture,
  createTrailerSideTexture,
  DynamicDashboardTexture,
  DynamicInfotainmentTexture,
} from './textures';
import { CargoType, TRUCK_PAINTS, TruckColorId, TruckTelemetry } from './types';
import { LoadedVehicleInstance, VehicleAssetLoader } from './vehicleAssetLoader';
import {
  BodyLoftStation,
  createLatheTireAndRimGeos,
  createLoftedAutomotiveBody,
  createWheelWellTubGeo,
} from './vehicleGeometry';

export interface TruckVisualRefs {
  tractorGroup: THREE.Group;
  cabSuspensionGroup: THREE.Group;
  trailerGroup: THREE.Group;
  frontWheelPivots: THREE.Group[];
  frontWheelSpins: THREE.Group[];
  rearWheelSpins: THREE.Group[];
  trailerWheelSpins: THREE.Group[];
  steeringWheelGroup: THREE.Group;
  gearStickPivot: THREE.Group;
  pedalClutch: THREE.Mesh;
  pedalBrake: THREE.Mesh;
  pedalGas: THREE.Mesh;
  wiperLeft: THREE.Group;
  wiperRight: THREE.Group;
  leftMirrorCamera: THREE.PerspectiveCamera;
  rightMirrorCamera: THREE.PerspectiveCamera;
  rearCamera: THREE.PerspectiveCamera;
  tractorRearCamera: THREE.PerspectiveCamera;
  leftMirrorGlass: THREE.Mesh;
  rightMirrorGlass: THREE.Mesh;
  headlightSpots: THREE.SpotLight[];
  headlightMeshes: THREE.MeshStandardMaterial[];
  brakeLightMats: THREE.MeshStandardMaterial[];
  reverseLightMats: THREE.MeshStandardMaterial[];
  leftIndMats: THREE.MeshStandardMaterial[];
  rightIndMats: THREE.MeshStandardMaterial[];
  markerLightMat: THREE.MeshStandardMaterial;
  cabPaintMat: THREE.MeshPhysicalMaterial;
  dashboardTex: DynamicDashboardTexture;
  infotainmentTex: DynamicInfotainmentTexture;
  cabInteriorLight: THREE.PointLight;
  cabRoofInterior: THREE.Mesh;
  setPaintColor: (id: TruckColorId) => void;
  setCockpitView: (isCockpit: boolean) => void;
  setCargoVisual: (cargoType: CargoType | null, fillPct: number) => void;
  loadExternalModels: (loader: VehicleAssetLoader) => Promise<void>;
  isUsingExternalTractor: () => boolean;
  updateVisuals: (
    telemetry: TruckTelemetry,
    dt: number,
    nowMs: number,
    wheelSpinDelta: number,
    pitchRad: number,
    rollRad: number,
    bounceY: number,
    brakeVal: number,
    throttleVal: number,
    headingRad: number,
    nightFactor: number,
    wheelSuspOffsets?: [number, number, number, number]
  ) => void;
  dispose: () => void;
}

function buildWheelUnit(
  tireMat: THREE.MeshStandardMaterial,
  _sidewallMat: THREE.MeshStandardMaterial,
  rimMat: THREE.MeshStandardMaterial,
  hubMat: THREE.MeshStandardMaterial,
  chromeMat: THREE.MeshStandardMaterial,
  caliperMat: THREE.MeshStandardMaterial,
  radius = 0.54,
  width = 0.34,
  isDual = false
): THREE.Group {
  const wheelGroup = new THREE.Group();
  const pack = createLatheTireAndRimGeos(radius, width, 0.59, 24);
  const lugGeo = new THREE.CylinderGeometry(0.017, 0.017, width * 0.92, 6);
  lugGeo.rotateZ(Math.PI / 2);

  const makeSingle = (offsetX: number, showOuterAlloy: boolean) => {
    // Rounded-shoulder heavy-duty radial truck tire (LatheGeometry)
    const tire = new THREE.Mesh(pack.tireGeo, tireMat);
    tire.position.x = offsetX;
    tire.castShadow = true;
    tire.receiveShadow = true;
    wheelGroup.add(tire);

    // Deep-dish forged Alcoa-style stepped chrome alloy barrel
    const rim = new THREE.Mesh(pack.rimGeo, rimMat);
    rim.position.x = offsetX;
    wheelGroup.add(rim);

    // Ventilated steel brake rotor recessed inside the alloy dish
    const rotor = new THREE.Mesh(pack.rotorGeo, hubMat);
    rotor.position.x = offsetX;
    wheelGroup.add(rotor);

    // Center Volvo chrome hub cap
    const hub = new THREE.Mesh(pack.hubGeo, chromeMat);
    hub.position.x = offsetX;
    wheelGroup.add(hub);

    // 6 sculpted machined alloy spokes (makes rotation razor-sharp)
    for (let i = 0; i < 3; i++) {
      const spoke = new THREE.Mesh(pack.spokeGeo, rimMat);
      spoke.position.x = offsetX;
      spoke.rotation.x = (i * Math.PI) / 3;
      wheelGroup.add(spoke);
    }

    // 10 chrome lug-bolt studs + heavy-duty red brake caliper inside the rim
    if (showOuterAlloy) {
      const boltR = radius * 0.34;
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI * 2) / 10;
        const lug = new THREE.Mesh(lugGeo, chromeMat);
        lug.position.set(offsetX, Math.sin(a) * boltR, Math.cos(a) * boltR);
        wheelGroup.add(lug);
      }

      const caliper = new THREE.Mesh(pack.caliperGeo, caliperMat);
      caliper.position.set(offsetX, radius * 0.24, -radius * 0.22);
      wheelGroup.add(caliper);
    }
  };

  if (isDual) {
    makeSingle(-0.19, true);
    makeSingle(0.19, true);
  } else {
    makeSingle(0, true);
  }

  return wheelGroup;
}

export function createVolvoFH16Truck(
  maxAnisotropy: number,
  leftMirrorTex: THREE.Texture,
  rightMirrorTex: THREE.Texture,
  isSoftwareGl: boolean
): TruckVisualRefs {
  const tractorGroup = new THREE.Group();
  const cabSuspensionGroup = new THREE.Group();
  tractorGroup.add(cabSuspensionGroup);

  const trailerGroup = new THREE.Group();

  // Procedural Textures & PBR Bump Maps
  const grilleTex = createGrilleTexture(maxAnisotropy);
  const tireTreadTex = createTireTreadTexture(maxAnisotropy);
  const tireBumpTex = createTireBumpTexture(maxAnisotropy);
  const trailerSideTex = createTrailerSideTexture(maxAnisotropy);
  const trailerBumpTex = createTrailerBumpTexture(maxAnisotropy);
  const trailerRearTex = createTrailerRearTexture(maxAnisotropy);
  const shadowTex = createContactShadowTexture();
  const cabinLeatherTex = createCabinLeatherTexture(maxAnisotropy);
  const seatFabricTex = createSeatFabricTexture(maxAnisotropy);
  const dashboardTex = new DynamicDashboardTexture(maxAnisotropy);
  const infotainmentTex = new DynamicInfotainmentTexture(maxAnisotropy);
  const plateTex = createLuxuryPlateTexture('HP 01 FH 0500', true, maxAnisotropy);

  // Materials (Premium Luxury Metallic Clearcoat + Mirror Chrome)
  const cabPaintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#b91c1c'),
    metalness: 0.64,
    roughness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.55,
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x161b24,
    roughness: 0.58,
    metalness: 0.26,
    side: THREE.DoubleSide,
  });

  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x1e242e,
    roughness: 0.56,
    metalness: 0.62,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.06,
    metalness: 0.98,
    envMapIntensity: 1.8,
  });

  const aluminumMat = new THREE.MeshStandardMaterial({
    color: 0xd8e0ea,
    roughness: 0.2,
    metalness: 0.9,
    envMapIntensity: 1.45,
  });

  const caliperMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    roughness: 0.32,
    metalness: 0.45,
  });

  const ambientLedMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.65,
    roughness: 0.2,
  });

  const plateMat = new THREE.MeshStandardMaterial({
    map: plateTex,
    roughness: 0.32,
    metalness: 0.18,
  });

  const interiorDashMat = new THREE.MeshStandardMaterial({
    map: cabinLeatherTex,
    color: 0xd8dde6,
    roughness: 0.72,
    metalness: 0.08,
  });

  const interiorLowerMat = new THREE.MeshStandardMaterial({
    color: 0x141820,
    roughness: 0.84,
    metalness: 0.1,
  });

  const interiorTrimMat = new THREE.MeshStandardMaterial({
    color: 0x2a313e,
    roughness: 0.62,
    metalness: 0.18,
  });

  const brushedTitaniumMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.26,
    metalness: 0.86,
  });

  const headlinerMat = new THREE.MeshStandardMaterial({
    color: 0x556070,
    roughness: 0.94,
    metalness: 0.02,
  });

  const seatFabricMat = new THREE.MeshStandardMaterial({
    map: seatFabricTex,
    color: 0xdbe2ea,
    roughness: 0.88,
    metalness: 0.04,
  });

  const seatBolsterMat = new THREE.MeshStandardMaterial({
    color: 0x171b23,
    roughness: 0.64,
    metalness: 0.08,
  });

  const sunVisorMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.22,
    metalness: 0.08,
    transparent: true,
    opacity: 0.76,
    depthWrite: false,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f2236,
    metalness: 0.16,
    roughness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.5,
    transparent: true,
    opacity: 0.17,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const grilleMat = new THREE.MeshStandardMaterial({
    map: grilleTex,
    roughness: 0.36,
    metalness: 0.62,
    envMapIntensity: 1.25,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    map: tireTreadTex,
    bumpMap: tireBumpTex,
    bumpScale: 0.035,
    roughness: 0.88,
    metalness: 0.05,
  });

  const sidewallMat = new THREE.MeshStandardMaterial({
    color: 0x171a1f,
    roughness: 0.85,
    metalness: 0.05,
  });

  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xe6edf5,
    roughness: 0.12,
    metalness: 0.94,
    envMapIntensity: 1.6,
    side: THREE.DoubleSide,
  });

  const hubMat = new THREE.MeshStandardMaterial({
    color: 0x1e2530,
    roughness: 0.48,
    metalness: 0.74,
  });

  // Emissive light materials
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xfef3c7,
    emissiveIntensity: 0.35,
    roughness: 0.15,
  });

  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.25,
    roughness: 0.2,
  });

  const reverseLightMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    emissive: 0xffffff,
    emissiveIntensity: 0.0,
    roughness: 0.2,
  });

  const leftIndMat = new THREE.MeshStandardMaterial({
    color: 0xb45309,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.0,
    roughness: 0.25,
  });

  const rightIndMat = new THREE.MeshStandardMaterial({
    color: 0xb45309,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.0,
    roughness: 0.25,
  });

  const markerLightMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.2,
    roughness: 0.25,
  });

  // ---------------------------------------------------
  // 1. TRACTOR CHASSIS, FUEL TANKS, 5TH WHEEL & AXLES
  // ---------------------------------------------------
  // Twin steel chassis rails
  for (const side of [-0.46, 0.46]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.28, 6.7), chassisMat);
    rail.position.set(side, 0.78, 0.85);
    rail.castShadow = true;
    tractorGroup.add(rail);
  }

  // Chassis deck plate behind cab
  const catwalk = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.08, 2.3), aluminumMat);
  catwalk.position.set(0, 0.94, 0.85);
  catwalk.receiveShadow = true;
  tractorGroup.add(catwalk);

  // Side aluminum diesel fuel tanks + luxury painted aerodynamic side skirts (left & right)
  for (const side of [-0.95, 0.95]) {
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.56, 1.55), aluminumMat);
    tank.position.set(side, 0.76, 0.65);
    tank.castShadow = true;
    tractorGroup.add(tank);

    // Fuel tank straps
    for (const zOff of [-0.45, 0.45]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.59, 0.08), chromeMat);
      strap.position.set(side, 0.76, 0.65 + zOff);
      tractorGroup.add(strap);
    }

    // Luxury painted aerodynamic side-skirt fairing with lower chrome accent strip
    const sideSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.64, 1.68), cabPaintMat);
    sideSkirt.position.set(side > 0 ? 1.24 : -1.24, 0.76, 0.66);
    sideSkirt.castShadow = true;
    tractorGroup.add(sideSkirt);

    const skirtChrome = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.055, 1.66), chromeMat);
    skirtChrome.position.set(side > 0 ? 1.25 : -1.25, 0.48, 0.66);
    tractorGroup.add(skirtChrome);

    // Side amber LED marker on skirt
    const skirtLed = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, 0.14), markerLightMat);
    skirtLed.position.set(side > 0 ? 1.27 : -1.27, 0.62, 0.66);
    tractorGroup.add(skirtLed);
  }

  // Visible Heavy-Duty Air Suspension Bellows, Shock Struts & Drive Axle Housings
  for (const axleZ of [1.72, 2.98]) {
    const axleTube = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.82, 12), chassisMat);
    axleTube.rotation.z = Math.PI / 2;
    axleTube.position.set(0, 0.54, axleZ);
    tractorGroup.add(axleTube);

    const diffHousing = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), chassisMat);
    diffHousing.position.set(0, 0.54, axleZ);
    tractorGroup.add(diffHousing);

    for (const sx of [-0.56, 0.56]) {
      // Pneumatic air-ride spring bellow
      const airBag = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.28, 12), darkTrimMat);
      airBag.position.set(sx, 0.68, axleZ + 0.18);
      tractorGroup.add(airBag);

      // Performance red hydraulic shock absorber strut
      const shock = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.36, 8), caliperMat);
      shock.position.set(sx, 0.72, axleZ - 0.16);
      shock.rotation.x = 0.22;
      tractorGroup.add(shock);
    }
  }

  // Fifth-wheel coupling plate at z = +2.35
  const fifthWheelBase = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.6, 0.14, 20), chassisMat);
  fifthWheelBase.position.set(0, 1.06, 2.35);
  tractorGroup.add(fifthWheelBase);

  // Sculpted curved rear tandem wheel-arch mudguards + hanging rubber flaps with chrome weights
  const rearArchGeo = createWheelWellTubGeo(0.62, 0.68);
  for (const side of [-1.02, 1.02]) {
    for (const axleZ of [1.72, 2.98]) {
      const arch = new THREE.Mesh(rearArchGeo, darkTrimMat);
      arch.position.set(side, 0.56, axleZ);
      tractorGroup.add(arch);
    }
    const bridgeGuard = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.07, 1.28), darkTrimMat);
    bridgeGuard.position.set(side, 1.19, 2.35);
    tractorGroup.add(bridgeGuard);

    const guardTrim = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.055, 2.55), chromeMat);
    guardTrim.position.set(side > 0 ? 1.32 : -1.32, 1.19, 2.35);
    tractorGroup.add(guardTrim);

    // Rear hanging mudflap with chrome bottom weight
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.44, 0.03), darkTrimMat);
    flap.position.set(side, 0.42, 3.62);
    tractorGroup.add(flap);
    const flapChrome = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.07, 0.036), chromeMat);
    flapChrome.position.set(side, 0.24, 3.625);
    tractorGroup.add(flapChrome);
  }

  // Rear tractor bumper & tail lights
  const rearBar = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.24, 0.22), darkTrimMat);
  rearBar.position.set(0, 0.68, 4.18);
  tractorGroup.add(rearBar);

  // Tractor contact shadow
  const tractorShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 7.6),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.55 })
  );
  tractorShadow.rotation.x = -Math.PI / 2;
  tractorShadow.position.set(0, 0.03, 0.8);
  tractorGroup.add(tractorShadow);

  // Tractor Wheels: 2 steerable front (z = -1.35) + 4 dual rear (z = 1.72 and z = 2.98)
  const frontWheelPivots: THREE.Group[] = [];
  const frontWheelSpins: THREE.Group[] = [];
  const rearWheelSpins: THREE.Group[] = [];

  for (const side of [-1.08, 1.08]) {
    const pivot = new THREE.Group();
    pivot.position.set(side, 0.54, -1.35);
    const spin = buildWheelUnit(tireMat, sidewallMat, rimMat, hubMat, chromeMat, caliperMat, 0.54, 0.34, false);
    pivot.add(spin);
    tractorGroup.add(pivot);
    frontWheelPivots.push(pivot);
    frontWheelSpins.push(spin);
  }

  for (const axleZ of [1.72, 2.98]) {
    for (const side of [-0.98, 0.98]) {
      const spin = buildWheelUnit(tireMat, sidewallMat, rimMat, hubMat, chromeMat, caliperMat, 0.54, 0.3, true);
      spin.position.set(side, 0.54, axleZ);
      tractorGroup.add(spin);
      rearWheelSpins.push(spin);
    }
  }

  // ---------------------------------------------------
  // 2. SCULPTED AERODYNAMIC VOLVO FH16 500 GLOBETROTTER XL CAB (SUSPENDED)
  // ---------------------------------------------------
  // Curved multi-station lofted aerodynamic Volvo FH16 front bumper & chin spoiler (no sharp box corners!)
  const bumperStations: BodyLoftStation[] = [
    { z: -2.62, yBot: 0.56, yMid: 0.72, yBelt: 0.86, yCenter: 0.9, wBot: 0.02, wMid: 0.02, wBelt: 0.02 },
    { z: -2.56, yBot: 0.39, yMid: 0.72, yBelt: 1.03, yCenter: 1.05, wBot: 0.94, wMid: 1.02, wBelt: 1.0 },
    { z: -2.4, yBot: 0.38, yMid: 0.72, yBelt: 1.05, yCenter: 1.07, wBot: 1.18, wMid: 1.25, wBelt: 1.23 },
    { z: -2.14, yBot: 0.4, yMid: 0.72, yBelt: 1.05, yCenter: 1.07, wBot: 1.22, wMid: 1.26, wBelt: 1.24 },
    { z: -2.08, yBot: 0.56, yMid: 0.72, yBelt: 0.88, yCenter: 0.9, wBot: 0.02, wMid: 0.02, wBelt: 0.02 },
  ];
  const frontBumper = new THREE.Mesh(createLoftedAutomotiveBody(bumperStations), darkTrimMat);
  frontBumper.castShadow = true;
  cabSuspensionGroup.add(frontBumper);

  // Curved painted bumper upper chin fascia
  const lowerLip = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.16, 0.24), cabPaintMat);
  lowerLip.position.set(0, 1.0, -2.44);
  cabSuspensionGroup.add(lowerLip);

  // Crisp Indian HSRP commercial license plate on front bumper
  const plateMesh = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 0.04), plateMat);
  plateMesh.position.set(0, 0.56, -2.6);
  cabSuspensionGroup.add(plateMesh);

  // Curved multi-station lofted aerodynamic Volvo FH16 front cab nose & swept rounded corners
  const noseStations: BodyLoftStation[] = [
    { z: -2.46, yBot: 1.24, yMid: 1.62, yBelt: 1.98, yCenter: 2.02, wBot: 0.02, wMid: 0.02, wBelt: 0.02 },
    { z: -2.38, yBot: 1.06, yMid: 1.62, yBelt: 2.16, yCenter: 2.2, wBot: 1.04, wMid: 1.08, wBelt: 1.04 },
    { z: -2.22, yBot: 1.06, yMid: 1.62, yBelt: 2.2, yCenter: 2.24, wBot: 1.22, wMid: 1.25, wBelt: 1.21 },
    { z: -1.94, yBot: 1.08, yMid: 1.64, yBelt: 2.22, yCenter: 2.24, wBot: 1.24, wMid: 1.26, wBelt: 1.22 },
    { z: -1.88, yBot: 1.24, yMid: 1.64, yBelt: 2.0, yCenter: 2.04, wBot: 0.02, wMid: 0.02, wBelt: 0.02 },
  ];
  const cabFrontNose = new THREE.Mesh(createLoftedAutomotiveBody(noseStations), cabPaintMat);
  cabFrontNose.castShadow = true;
  cabSuspensionGroup.add(cabFrontNose);

  // Signature Volvo FH16 honeycomb grille + sculpted 3D chrome surround & horizontal louvers
  const grillePanel = new THREE.Mesh(new THREE.PlaneGeometry(1.94, 0.96), grilleMat);
  grillePanel.position.set(0, 1.62, -2.415);
  grillePanel.rotation.y = Math.PI; // facing -Z
  cabSuspensionGroup.add(grillePanel);

  // 3D raised horizontal chrome FH16 louver slats across grille
  for (let i = 0; i < 6; i++) {
    const gy = 1.2 + i * 0.165;
    const louver = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.024, 0.036), chromeMat);
    louver.position.set(0, gy, -2.43);
    cabSuspensionGroup.add(louver);
  }

  // Raised 3D diagonal Volvo chrome iron-mark slash + center emblem ring
  const diagSlash = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.042, 0.04), chromeMat);
  diagSlash.position.set(0, 1.62, -2.445);
  diagSlash.rotation.z = 0.44;
  cabSuspensionGroup.add(diagSlash);

  const ironRing = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.024, 8, 20), chromeMat);
  ironRing.position.set(0, 1.62, -2.455);
  cabSuspensionGroup.add(ironRing);

  const ironBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.11, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x1e3a8a, metalness: 0.6, roughness: 0.25 })
  );
  ironBar.position.set(0, 1.62, -2.458);
  cabSuspensionGroup.add(ironBar);

  // Raised chrome surround bars around the FH16 grille
  const grilleTopTrim = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.048, 0.05), chromeMat);
  grilleTopTrim.position.set(0, 2.12, -2.425);
  cabSuspensionGroup.add(grilleTopTrim);
  const grilleBotTrim = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.048, 0.05), chromeMat);
  grilleBotTrim.position.set(0, 1.12, -2.425);
  cabSuspensionGroup.add(grilleBotTrim);
  for (const gx of [-0.99, 0.99]) {
    const grilleSideTrim = new THREE.Mesh(new THREE.BoxGeometry(0.048, 1.04, 0.05), chromeMat);
    grilleSideTrim.position.set(gx, 1.62, -2.425);
    cabSuspensionGroup.add(grilleSideTrim);
  }

  // Lower trapezoidal intake + stainless chrome bull-bar lower bumper tube
  const lowerGrille = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.34, 0.06), darkTrimMat);
  lowerGrille.position.set(0, 0.82, -2.57);
  cabSuspensionGroup.add(lowerGrille);

  for (const lgy of [0.72, 0.82, 0.92]) {
    const lSlat = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.022, 0.075), chromeMat);
    lSlat.position.set(0, lgy, -2.575);
    cabSuspensionGroup.add(lSlat);
  }

  const lowerChromeBar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 2.08, 12), chromeMat);
  lowerChromeBar.rotation.z = Math.PI / 2;
  lowerChromeBar.position.set(0, 0.42, -2.62);
  cabSuspensionGroup.add(lowerChromeBar);

  // Signature Volvo V-Shaped LED Headlight pods angled cleanly with curved bumper corners + clear glass lenses
  const drlMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe0f2fe,
    emissiveIntensity: 2.4,
    roughness: 0.08,
  });
  const lampLensGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    roughness: 0.04,
    metalness: 0.1,
    clearcoat: 1.0,
    envMapIntensity: 1.8,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
  });
  const headlightSpots: THREE.SpotLight[] = [];
  for (const side of [-1, 1] as const) {
    const lampGrp = new THREE.Group();
    lampGrp.position.set(side * 0.96, 0.85, -2.5);
    lampGrp.rotation.y = side * -0.22;

    const lampHousing = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.32, 0.14), darkTrimMat);
    lampGrp.add(lampHousing);

    const lampBezel = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.25, 0.04), chromeMat);
    lampBezel.position.set(0, 0, -0.05);
    lampGrp.add(lampBezel);

    // Dual bi-xenon LED projector lenses
    for (const px of [-0.1, 0.1]) {
      const proj = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.055, 14), headlightMat);
      proj.rotation.x = Math.PI / 2;
      proj.position.set(px, -0.01, -0.068);
      lampGrp.add(proj);
    }

    // Signature Volvo FH16 V-shaped LED DRL accent strips
    const drlUpper = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.032, 0.045), drlMat);
    drlUpper.position.set(0, 0.13, -0.072);
    drlUpper.rotation.z = side > 0 ? 0.16 : -0.16;
    lampGrp.add(drlUpper);

    const drlOuter = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.22, 0.045), drlMat);
    drlOuter.position.set(side * 0.2, 0.01, -0.072);
    drlOuter.rotation.z = side > 0 ? -0.14 : 0.14;
    lampGrp.add(drlOuter);

    // Clear reflective optical glass lens over headlight cluster
    const clearLens = new THREE.Mesh(new THREE.BoxGeometry(0.51, 0.325, 0.024), lampLensGlassMat);
    clearLens.position.set(0, 0, -0.088);
    lampGrp.add(clearLens);

    cabSuspensionGroup.add(lampGrp);

    // Lower bumper LED fog light
    const fogLamp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.05), headlightMat);
    fogLamp.position.set(side * 0.84, 0.55, -2.56);
    fogLamp.rotation.y = side * -0.18;
    cabSuspensionGroup.add(fogLamp);

    // Front corner LED indicator lamp
    const indMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.22, 0.16),
      side < 0 ? leftIndMat : rightIndMat
    );
    indMesh.position.set(side * 1.24, 0.85, -2.38);
    cabSuspensionGroup.add(indMesh);

    // Forward SpotLight beam
    const spot = new THREE.SpotLight(0xfffbeb, 0, 85, Math.PI / 4.2, 0.55, 1.35);
    spot.position.set(side * 0.94, 0.95, -2.55);
    spot.target.position.set(side * 0.8, -0.5, -26);
    cabSuspensionGroup.add(spot);
    cabSuspensionGroup.add(spot.target);
    headlightSpots.push(spot);
  }

  // Chrome lower front bumper trim bar
  const chromeBumperBar = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.052, 0.06), chromeMat);
  chromeBumperBar.position.set(0, 1.04, -2.57);
  cabSuspensionGroup.add(chromeBumperBar);

  // Twin Cab Entry Steps (aluminum grip treads) + Rear Pneumatic Air/Electric Suzie Coils
  for (const side of [-1.22, 1.22]) {
    for (const sy of [0.68, 0.96]) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.62), aluminumMat);
      step.position.set(side, sy, -0.92);
      cabSuspensionGroup.add(step);
    }
  }
  const redCoilMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 });
  const yellowCoilMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45 });
  const coilCurveL = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.35, 2.2, 0.16),
    new THREE.Vector3(-0.42, 1.65, 0.58),
    new THREE.Vector3(-0.28, 1.4, 0.95),
  ]);
  cabSuspensionGroup.add(new THREE.Mesh(new THREE.TubeGeometry(coilCurveL, 10, 0.028, 6, false), redCoilMat));
  const coilCurveR = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.35, 2.2, 0.16),
    new THREE.Vector3(0.42, 1.65, 0.58),
    new THREE.Vector3(0.28, 1.4, 0.95),
  ]);
  cabSuspensionGroup.add(new THREE.Mesh(new THREE.TubeGeometry(coilCurveR, 10, 0.028, 6, false), yellowCoilMat));

  // Cab Floor & Rear Sleeper Wall (hollow interior for authentic 1st-person cockpit!)
  const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.16, 2.28), interiorDashMat);
  cabFloor.position.set(0, 1.15, -1.04);
  cabSuspensionGroup.add(cabFloor);

  const cabBackWall = new THREE.Mesh(new THREE.BoxGeometry(2.48, 2.52, 0.24), cabPaintMat);
  cabBackWall.position.set(0, 2.42, 0.02);
  cabBackWall.castShadow = true;
  cabSuspensionGroup.add(cabBackWall);

  // Lower Side Doors + Curved Sculpted Front Wheel-Arch Fenders & Aero Side Extenders
  const frontArchGeo = createWheelWellTubGeo(0.64, 0.34);
  for (const side of [-1.2, 1.2]) {
    const doorLower = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.15, 2.18), cabPaintMat);
    doorLower.position.set(side, 1.66, -1.05);
    doorLower.castShadow = true;
    cabSuspensionGroup.add(doorLower);

    // Chrome door beltline accent & luxury chrome door handle
    const doorAccent = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 1.98), chromeMat);
    doorAccent.position.set(side + (side > 0 ? 0.06 : -0.06), 2.15, -1.06);
    cabSuspensionGroup.add(doorAccent);

    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.24), chromeMat);
    handle.position.set(side + (side > 0 ? 0.06 : -0.06), 1.82, -0.6);
    cabSuspensionGroup.add(handle);

    // Curved semicircular front wheel-arch fender
    const arch = new THREE.Mesh(frontArchGeo, darkTrimMat);
    arch.position.set(side > 0 ? 1.12 : -1.12, 0.54, -1.35);
    cabSuspensionGroup.add(arch);

    // Swept aerodynamic rear cab side wind extender bridging cab to semi-trailer
    const sideExtender = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.38, 0.54), cabPaintMat);
    sideExtender.position.set(side > 0 ? 1.2 : -1.2, 2.48, 0.34);
    sideExtender.rotation.y = side > 0 ? -0.14 : 0.14;
    sideExtender.castShadow = true;
    cabSuspensionGroup.add(sideExtender);

    // A-pillar (front windshield frame post)
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.16, 0.14), cabPaintMat);
    aPillar.position.set(side * 0.99, 2.75, -2.02);
    aPillar.rotation.x = 0.2;
    cabSuspensionGroup.add(aPillar);

    // B-pillar (rear side window post)
    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.18, 0.42), cabPaintMat);
    bPillar.position.set(side, 2.74, -0.25);
    cabSuspensionGroup.add(bPillar);

    // Side window glass
    const sideGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.94), glassMat);
    sideGlass.position.set(side, 2.7, -1.18);
    sideGlass.rotation.y = Math.PI / 2;
    cabSuspensionGroup.add(sideGlass);
  }

  // Sloped Front Windshield Glass + Realistic Ceramic Frit Framing
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(2.26, 1.12), glassMat);
  windshield.position.set(0, 2.72, -2.04);
  windshield.rotation.x = -0.2;
  windshield.renderOrder = 5;
  cabSuspensionGroup.add(windshield);

  const windshieldTopFrit = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.09, 0.03), darkTrimMat);
  windshieldTopFrit.position.set(0, 3.23, -1.94);
  windshieldTopFrit.rotation.x = -0.2;
  cabSuspensionGroup.add(windshieldTopFrit);

  const windshieldBotFrit = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.08, 0.04), darkTrimMat);
  windshieldBotFrit.position.set(0, 2.22, -2.14);
  windshieldBotFrit.rotation.x = -0.2;
  cabSuspensionGroup.add(windshieldBotFrit);

  // Cab Roof & Curved Lofted Aerodynamic Globetrotter XL High-Roof Wind Fairing
  const cabRoofInterior = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.22, 2.12), cabPaintMat);
  cabRoofInterior.position.set(0, 3.36, -0.96);
  cabRoofInterior.castShadow = true;
  cabSuspensionGroup.add(cabRoofInterior);

  // Sweeping multi-station lofted aerodynamic roof deflector rising smoothly to trailer height (3.95m)
  const roofFairingStations: BodyLoftStation[] = [
    { z: -1.98, yBot: 3.36, yMid: 3.4, yBelt: 3.44, yCenter: 3.46, wBot: 0.02, wMid: 0.02, wBelt: 0.02 },
    { z: -1.84, yBot: 3.38, yMid: 3.52, yBelt: 3.66, yCenter: 3.72, wBot: 1.06, wMid: 1.08, wBelt: 0.98 },
    { z: -1.42, yBot: 3.4, yMid: 3.62, yBelt: 3.82, yCenter: 3.89, wBot: 1.18, wMid: 1.2, wBelt: 1.1 },
    { z: -0.65, yBot: 3.42, yMid: 3.68, yBelt: 3.9, yCenter: 3.96, wBot: 1.22, wMid: 1.23, wBelt: 1.15 },
    { z: 0.18, yBot: 3.42, yMid: 3.7, yBelt: 3.94, yCenter: 3.98, wBot: 1.23, wMid: 1.24, wBelt: 1.17 },
    { z: 0.26, yBot: 3.52, yMid: 3.72, yBelt: 3.86, yCenter: 3.9, wBot: 0.02, wMid: 0.02, wBelt: 0.02 },
  ];
  const topCap = new THREE.Mesh(createLoftedAutomotiveBody(roofFairingStations), cabPaintMat);
  topCap.castShadow = true;
  cabSuspensionGroup.add(topCap);

  // Globetrotter XL illuminated front brow sign tucked smoothly into curved roof nose
  const globetrotterBrow = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.22, 0.12), darkTrimMat);
  globetrotterBrow.position.set(0, 3.58, -1.82);
  globetrotterBrow.rotation.x = -0.26;
  cabSuspensionGroup.add(globetrotterBrow);

  // Exterior Sun Visor + 5 Amber Clearance Lights
  const visor = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.16, 0.34), darkTrimMat);
  visor.position.set(0, 3.32, -2.08);
  visor.rotation.x = 0.25;
  cabSuspensionGroup.add(visor);

  for (let i = -2; i <= 2; i++) {
    const marker = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.06), markerLightMat);
    marker.position.set(i * 0.42, 3.42, -2.14);
    cabSuspensionGroup.add(marker);
  }

  // Luxury Chrome Roof Light Bar with 4 Auxiliary LED Spotlights
  const roofBarTube = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 2.08, 12), chromeMat);
  roofBarTube.rotation.z = Math.PI / 2;
  roofBarTube.position.set(0, 3.88, -1.62);
  cabSuspensionGroup.add(roofBarTube);

  for (const sx of [-0.78, -0.26, 0.26, 0.78]) {
    const podHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.12, 14), chromeMat);
    podHousing.rotation.x = Math.PI / 2;
    podHousing.position.set(sx, 3.92, -1.68);
    cabSuspensionGroup.add(podHousing);

    const podLens = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.03, 14), headlightMat);
    podLens.rotation.x = Math.PI / 2;
    podLens.position.set(sx, 3.92, -1.74);
    cabSuspensionGroup.add(podLens);

    const podHalo = new THREE.Mesh(new THREE.TorusGeometry(0.094, 0.011, 6, 16), drlMat);
    podHalo.position.set(sx, 3.92, -1.75);
    cabSuspensionGroup.add(podHalo);
  }

  // Twin Roof Chrome Air Horns
  for (const side of [-0.88, 0.88]) {
    const hornTube = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.075, 0.58, 10), chromeMat);
    hornTube.rotation.x = Math.PI / 2;
    hornTube.position.set(side, 3.89, -1.16);
    cabSuspensionGroup.add(hornTube);
  }

  // Twin Vertical Chrome Exhaust Stacks with Perforated Heat Shields behind cab
  for (const side of [-1.18, 1.18]) {
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 2.75, 12), chromeMat);
    stack.position.set(side, 2.48, 0.24);
    stack.castShadow = true;
    cabSuspensionGroup.add(stack);

    const heatShield = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 1.35, 12), aluminumMat);
    heatShield.position.set(side, 2.25, 0.24);
    cabSuspensionGroup.add(heatShield);

    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.082, 0.26, 12), chromeMat);
    tip.position.set(side, 3.88, 0.27);
    tip.rotation.x = 0.35;
    cabSuspensionGroup.add(tip);
  }

  // Windshield Wipers (animated during rain!)
  const wiperLeft = new THREE.Group();
  wiperLeft.position.set(-0.55, 2.2, -2.16);
  const bladeL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.72, 0.03), darkTrimMat);
  bladeL.position.set(0, 0.34, 0);
  wiperLeft.add(bladeL);
  cabSuspensionGroup.add(wiperLeft);

  const wiperRight = new THREE.Group();
  wiperRight.position.set(0.32, 2.2, -2.16);
  const bladeR = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.72, 0.03), darkTrimMat);
  bladeR.position.set(0, 0.34, 0);
  wiperRight.add(bladeR);
  cabSuspensionGroup.add(wiperRight);

  // ---------------------------------------------------
  // 3. ULTRA-REALISTIC VOLVO FH16 500 COCKPIT INTERIOR (RHD)
  // ---------------------------------------------------
  // Subtle interior cabin warm light (modulated smoothly between day and night)
  const cabInteriorLight = new THREE.PointLight(0xffe4c4, 0.35, 3.8, 1.7);
  cabInteriorLight.position.set(0.14, 3.06, -1.12);
  cabSuspensionGroup.add(cabInteriorLight);

  // Multi-layered wrap-around Volvo FH16 dashboard
  const dashLowerBody = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.48, 0.66), interiorLowerMat);
  dashLowerBody.position.set(0, 1.82, -1.8);
  cabSuspensionGroup.add(dashLowerBody);

  // Stitched dark leatherette upper dashboard deck
  const dashUpperDeck = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.11, 0.64), interiorDashMat);
  dashUpperDeck.position.set(0, 2.11, -1.82);
  cabSuspensionGroup.add(dashUpperDeck);

  // Brushed titanium horizontal trim bar + Luxury Ambient LED light strip across dashboard
  const dashAccentBar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.032, 0.03), brushedTitaniumMat);
  dashAccentBar.position.set(0, 2.02, -1.46);
  cabSuspensionGroup.add(dashAccentBar);

  const dashAmbientStrip = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.011, 0.018), ambientLedMat);
  dashAmbientStrip.position.set(0, 1.998, -1.456);
  cabSuspensionGroup.add(dashAmbientStrip);

  // Passenger upper dash tray & glovebox door
  const passengerTray = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.04, 0.34), interiorTrimMat);
  passengerTray.position.set(-0.68, 2.18, -1.78);
  cabSuspensionGroup.add(passengerTray);

  const gloveboxDoor = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.28, 0.04), interiorDashMat);
  gloveboxDoor.position.set(-0.68, 1.82, -1.46);
  cabSuspensionGroup.add(gloveboxDoor);

  const gloveboxLatch = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.03), brushedTitaniumMat);
  gloveboxLatch.position.set(-0.68, 1.91, -1.43);
  cabSuspensionGroup.add(gloveboxLatch);

  // Sculpted Recessed AC Vents with horizontal slats
  for (const vx of [-1.02, -0.34, 0.14, 1.02]) {
    const ventBezel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.04), interiorTrimMat);
    ventBezel.position.set(vx, 1.96, -1.46);
    cabSuspensionGroup.add(ventBezel);

    for (const sy of [-0.025, 0, 0.025]) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.01, 0.045), brushedTitaniumMat);
      slat.position.set(vx, 1.96 + sy, -1.455);
      cabSuspensionGroup.add(slat);
    }
  }

  // Sculpted Driver Instrument Binnacle Cowl (Right-Hand Drive at x = +0.52)
  const dashHood = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.065, 0.44), interiorDashMat);
  dashHood.position.set(0.52, 2.33, -1.61);
  cabSuspensionGroup.add(dashHood);

  for (const sideCheek of [-0.43, 0.43]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.28, 0.38), interiorDashMat);
    cheek.position.set(0.52 + sideCheek, 2.18, -1.58);
    cabSuspensionGroup.add(cheek);
  }

  // Live 1024px Volvo FH16 OLED Instrument Cluster Screen (clean clearance at z = -1.42)
  const clusterBezel = new THREE.Mesh(new THREE.BoxGeometry(0.81, 0.33, 0.03), interiorLowerMat);
  clusterBezel.position.set(0.52, 2.15, -1.44);
  clusterBezel.rotation.x = -0.16;
  cabSuspensionGroup.add(clusterBezel);

  const clusterPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.77, 0.295),
    new THREE.MeshBasicMaterial({ map: dashboardTex.texture })
  );
  clusterPlane.position.set(0.52, 2.15, -1.42);
  clusterPlane.rotation.x = -0.16;
  cabSuspensionGroup.add(clusterPlane);

  // Angled Volvo Sidestream Center Console + Live Navigation & Telemetry Screen
  const centerConsole = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 0.24), interiorDashMat);
  centerConsole.position.set(-0.08, 1.94, -1.53);
  centerConsole.rotation.y = 0.24;
  cabSuspensionGroup.add(centerConsole);

  const infoBezel = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.27, 0.03), brushedTitaniumMat);
  infoBezel.position.set(-0.052, 2.06, -1.405);
  infoBezel.rotation.y = 0.24;
  cabSuspensionGroup.add(infoBezel);

  const infoScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.39, 0.24),
    new THREE.MeshBasicMaterial({ map: infotainmentTex.texture })
  );
  infoScreen.position.set(-0.048, 2.06, -1.388);
  infoScreen.rotation.y = 0.24;
  cabSuspensionGroup.add(infoScreen);

  // Climate control rotary dials on lower center stack (interior hardware detail)
  for (const dx of [-0.14, -0.04, 0.06]) {
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.025, 14), brushedTitaniumMat);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(dx, 1.82, -1.41 + dx * -0.24);
    cabSuspensionGroup.add(dial);
  }

  // Steering Column Shroud + Animated Indicator & Wiper Stalks
  const steeringColumn = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.082, 0.46, 14),
    interiorLowerMat
  );
  steeringColumn.position.set(0.52, 1.94, -1.35);
  steeringColumn.rotation.x = Math.PI / 2 - 0.56;
  cabSuspensionGroup.add(steeringColumn);

  const indicatorStalk = new THREE.Group();
  indicatorStalk.position.set(0.45, 2.02, -1.24);
  const indStalkBar = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.16, 8), interiorTrimMat);
  indStalkBar.rotation.z = Math.PI / 2;
  indStalkBar.position.x = -0.08;
  indicatorStalk.add(indStalkBar);
  cabSuspensionGroup.add(indicatorStalk);

  const wiperStalk = new THREE.Group();
  wiperStalk.position.set(0.59, 2.02, -1.24);
  const wipStalkBar = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.16, 8), interiorTrimMat);
  wipStalkBar.rotation.z = Math.PI / 2;
  wipStalkBar.position.x = 0.08;
  wiperStalk.add(wipStalkBar);
  cabSuspensionGroup.add(wiperStalk);

  // Ultra-Detailed Volvo FH16 500 Steering Wheel
  const steeringWheelGroup = new THREE.Group();
  steeringWheelGroup.position.set(0.52, 2.07, -1.14);
  steeringWheelGroup.rotation.x = -0.56;

  // Thick stitched leather rim
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.025, 14, 36), interiorDashMat);
  steeringWheelGroup.add(wheelRim);

  // 12-o'clock amber top-center steering reference ring
  const topMarker = new THREE.Mesh(
    new THREE.CylinderGeometry(0.027, 0.027, 0.032, 12),
    markerLightMat
  );
  topMarker.rotation.z = Math.PI / 2;
  topMarker.position.set(0, 0.235, 0);
  steeringWheelGroup.add(topMarker);

  // Ergonomic 9 & 3 o'clock thumb grip bolsters
  for (const sx of [-0.23, 0.23]) {
    const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.055, 6, 10), seatBolsterMat);
    grip.position.set(sx, 0.02, 0.004);
    steeringWheelGroup.add(grip);
  }

  // Sculpted Volvo airbag center hub + diagonal chrome slash + blue VOLVO emblem
  const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.084, 0.052, 20), seatBolsterMat);
  wheelHub.rotation.x = Math.PI / 2;
  steeringWheelGroup.add(wheelHub);

  const hubRing = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.005, 8, 24), chromeMat);
  hubRing.position.z = 0.027;
  steeringWheelGroup.add(hubRing);

  const volvoSlash = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.01, 0.008), chromeMat);
  volvoSlash.position.z = 0.028;
  volvoSlash.rotation.z = 0.72;
  steeringWheelGroup.add(volvoSlash);

  const wheelBadge = new THREE.Mesh(
    new THREE.BoxGeometry(0.092, 0.028, 0.014),
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, metalness: 0.65, roughness: 0.26 })
  );
  wheelBadge.position.z = 0.03;
  steeringWheelGroup.add(wheelBadge);

  // Sculpted brushed titanium 4-spoke Volvo FH16 layout + multifunction thumb pods
  for (const ang of [0, Math.PI, -Math.PI * 0.36, -Math.PI * 0.64]) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.205, 0.036, 0.024), brushedTitaniumMat);
    spoke.position.set(Math.cos(ang) * 0.112, Math.sin(ang) * 0.112, -0.002);
    spoke.rotation.z = ang;
    steeringWheelGroup.add(spoke);
  }

  for (const sx of [-0.145, 0.145]) {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.05, 0.028), interiorLowerMat);
    pod.position.set(sx, 0, 0.008);
    steeringWheelGroup.add(pod);
  }

  cabSuspensionGroup.add(steeringWheelGroup);

  // Compact Volvo Automatic I-Shift Drive/Reverse Selector Console (beside driver seat)
  const selectorBase = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.28), interiorLowerMat);
  selectorBase.position.set(0.14, 1.46, -0.82);
  cabSuspensionGroup.add(selectorBase);

  const gearStickPivot = new THREE.Group();
  gearStickPivot.position.set(0.14, 1.56, -0.82);
  const stickShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.18, 10), brushedTitaniumMat);
  stickShaft.position.y = 0.09;
  gearStickPivot.add(stickShaft);
  const stickKnob = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.08, 0.075), seatBolsterMat);
  stickKnob.position.y = 0.2;
  gearStickPivot.add(stickKnob);
  cabSuspensionGroup.add(gearStickPivot);

  // Animated Automatic Floor Pedals (Brake & Accelerator — RHD)
  const pedalGeo = new THREE.BoxGeometry(0.11, 0.22, 0.03);
  const pedalClutch = new THREE.Mesh(pedalGeo, aluminumMat);
  pedalClutch.position.set(0.26, 1.38, -1.58);
  pedalClutch.rotation.x = -0.35;
  cabSuspensionGroup.add(pedalClutch);

  const pedalBrake = new THREE.Mesh(pedalGeo, aluminumMat);
  pedalBrake.position.set(0.46, 1.38, -1.58);
  pedalBrake.rotation.x = -0.35;
  cabSuspensionGroup.add(pedalBrake);

  const pedalGas = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.26, 0.03), aluminumMat);
  pedalGas.position.set(0.68, 1.36, -1.58);
  pedalGas.rotation.x = -0.35;
  cabSuspensionGroup.add(pedalGas);

  // Detailed Volvo Air-Ride Driver & Passenger Seats (Bolsters, Headrests, Armrests)
  for (const sx of [-0.58, 0.52]) {
    const seatGrp = new THREE.Group();
    seatGrp.position.set(sx, 1.24, -0.62);

    // Pneumatic accordion pedestal base
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.42), interiorLowerMat);
    base.position.y = 0.11;
    seatGrp.add(base);

    // Quilted center seat cushion + leather side bolsters
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.15, 0.54), seatFabricMat);
    cushion.position.set(0, 0.29, 0);
    seatGrp.add(cushion);

    for (const bx of [-0.25, 0.25]) {
      const cBolster = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.18, 0.56), seatBolsterMat);
      cBolster.position.set(bx, 0.31, 0);
      seatGrp.add(cBolster);
    }

    // Tall contoured backrest + side bolsters
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.78, 0.14), seatFabricMat);
    backrest.position.set(0, 0.74, 0.25);
    backrest.rotation.x = -0.11;
    seatGrp.add(backrest);

    for (const bx of [-0.25, 0.25]) {
      const bBolster = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.76, 0.18), seatBolsterMat);
      bBolster.position.set(bx, 0.74, 0.23);
      bBolster.rotation.x = -0.11;
      seatGrp.add(bBolster);
    }

    // Contoured integrated headrest with Volvo amber accent
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.13), seatBolsterMat);
    headrest.position.set(0, 1.23, 0.29);
    headrest.rotation.x = -0.08;
    seatGrp.add(headrest);

    const headAccent = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.035, 0.14), markerLightMat);
    headAccent.position.set(0, 1.15, 0.285);
    seatGrp.add(headAccent);

    // Folding inner padded armrest
    const armX = sx > 0 ? -0.32 : 0.32;
    const armrest = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.36), seatBolsterMat);
    armrest.position.set(armX, 0.62, 0.04);
    seatGrp.add(armrest);

    cabSuspensionGroup.add(seatGrp);
  }

  // Interior Door Cards, Armrests, Grab Handles & Window Sills (Left & Right)
  for (const side of [-1, 1] as const) {
    const innerX = side * 1.12;
    const doorCard = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.96, 1.98), interiorDashMat);
    doorCard.position.set(innerX, 1.72, -1.06);
    cabSuspensionGroup.add(doorCard);

    const doorArmrest = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.92), seatBolsterMat);
    doorArmrest.position.set(innerX - side * 0.04, 1.84, -1.02);
    cabSuspensionGroup.add(doorArmrest);

    // Subtle luxury ambient LED strip along interior door card
    const doorLed = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.98), ambientLedMat);
    doorLed.position.set(innerX - side * 0.038, 1.92, -1.02);
    cabSuspensionGroup.add(doorLed);

    const doorPull = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.26), brushedTitaniumMat);
    doorPull.position.set(innerX - side * 0.06, 1.98, -1.26);
    cabSuspensionGroup.add(doorPull);

    // Vertical A-pillar interior assist grab handle
    const grabHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.56, 8), interiorTrimMat);
    grabHandle.position.set(side * 1.07, 2.66, -1.91);
    grabHandle.rotation.x = 0.2;
    cabSuspensionGroup.add(grabHandle);
  }

  // Interior Roof Headliner, Overhead Storage Cabinets & Twin Tinted Sun Visors
  const headliner = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.06, 1.96), headlinerMat);
  headliner.position.set(0, 3.23, -0.98);
  cabSuspensionGroup.add(headliner);

  const overheadCabinet = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.2, 0.44), interiorTrimMat);
  overheadCabinet.position.set(0, 3.24, -1.68);
  cabSuspensionGroup.add(overheadCabinet);

  for (const vx of [-0.54, 0.54]) {
    const innerVisor = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.14, 0.025), sunVisorMat);
    innerVisor.position.set(vx, 3.13, -1.91);
    innerVisor.rotation.x = -0.22;
    cabSuspensionGroup.add(innerVisor);
  }

  // Rear Sleeper Bunk Mattress Shelf & Inner Back Wall Trim
  const rearInnerPanel = new THREE.Mesh(new THREE.BoxGeometry(2.34, 2.12, 0.05), headlinerMat);
  rearInnerPanel.position.set(0, 2.26, -0.1);
  cabSuspensionGroup.add(rearInnerPanel);

  const sleeperBunk = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.16, 0.54), seatFabricMat);
  sleeperBunk.position.set(0, 1.56, -0.35);
  cabSuspensionGroup.add(sleeperBunk);

  // ---------------------------------------------------
  // 4. FUNCTIONAL LEFT & RIGHT LIVE SIDE MIRRORS
  // ---------------------------------------------------
  const leftMirrorGlassMat = new THREE.MeshBasicMaterial({ map: leftMirrorTex });
  const rightMirrorGlassMat = new THREE.MeshBasicMaterial({ map: rightMirrorTex });

  // Mirror UV horizontal flip happens on the geometry UVs so texture stays clean for HUD too
  const makeMirrorPlaneGeo = (w: number, h: number) => {
    const g = new THREE.PlaneGeometry(w, h);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setX(i, 1 - uv.getX(i));
    }
    uv.needsUpdate = true;
    return g;
  };

  let leftMirrorGlass!: THREE.Mesh;
  let rightMirrorGlass!: THREE.Mesh;

  for (const side of [-1, 1] as const) {
    const mirrorMount = new THREE.Group();
    mirrorMount.position.set(side * 1.46, 2.48, -1.84);

    // Aerodynamic twin Volvo mirror arms
    const armTop = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.042, 0.055), darkTrimMat);
    armTop.position.set(-side * 0.15, 0.25, 0.02);
    mirrorMount.add(armTop);

    const armBot = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.042, 0.055), darkTrimMat);
    armBot.position.set(-side * 0.15, -0.25, 0.02);
    mirrorMount.add(armBot);

    // Main vertical Volvo mirror housing + luxury chrome front cap + integrated side turn-signal LED
    const shell = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.58, 0.11), darkTrimMat);
    mirrorMount.add(shell);

    const shellChromeCap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.5, 0.03), chromeMat);
    shellChromeCap.position.set(0, 0, -0.058);
    mirrorMount.add(shellChromeCap);

    const mirrorIndStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.035, 0.22, 0.045),
      side < 0 ? leftIndMat : rightIndMat
    );
    mirrorIndStrip.position.set(side * 0.125, -0.04, -0.04);
    mirrorMount.add(mirrorIndStrip);

    // Lower wide-angle blind-spot mirror housing below main glass
    const wideShell = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.1), darkTrimMat);
    wideShell.position.set(0, -0.4, 0);
    mirrorMount.add(wideShell);

    // Live reflective main mirror glass facing back toward the driver (+Z, angled inward)
    const glass = new THREE.Mesh(
      makeMirrorPlaneGeo(0.22, 0.51),
      side < 0 ? leftMirrorGlassMat : rightMirrorGlassMat
    );
    glass.position.set(0, 0, 0.062);
    glass.rotation.y = side * -0.18;
    mirrorMount.add(glass);

    // Wide-angle glass parented under main glass so both hide simultaneously during mirror render passes
    const wideGlass = new THREE.Mesh(
      makeMirrorPlaneGeo(0.2, 0.14),
      side < 0 ? leftMirrorGlassMat : rightMirrorGlassMat
    );
    wideGlass.position.set(0, -0.4, -0.005);
    wideGlass.rotation.y = side * -0.04;
    glass.add(wideGlass);

    if (side < 0) leftMirrorGlass = glass;
    else rightMirrorGlass = glass;

    cabSuspensionGroup.add(mirrorMount);
  }

  // Calibrated Rear-Facing Mirror Cameras with Accurate Road & Trailer Flank Perspective
  const leftMirrorCamera = new THREE.PerspectiveCamera(44, 256 / 384, 0.45, 260);
  leftMirrorCamera.position.set(-1.54, 2.46, -1.78);
  leftMirrorCamera.lookAt(-2.25, 1.82, 28);
  cabSuspensionGroup.add(leftMirrorCamera);

  const rightMirrorCamera = new THREE.PerspectiveCamera(44, 256 / 384, 0.45, 260);
  rightMirrorCamera.position.set(1.54, 2.46, -1.78);
  rightMirrorCamera.lookAt(2.25, 1.82, 28);
  cabSuspensionGroup.add(rightMirrorCamera);

  // ---------------------------------------------------
  // 5. ARTICULATED 12m SEMI-TRAILER (KINGPIN AT Z=0)
  // ---------------------------------------------------
  // Trailer local origin (0,0,0) = 5th-wheel kingpin! Trailer extends rearward along +Z (0 to +10.2m)
  const trailerSideMat = new THREE.MeshPhysicalMaterial({
    map: trailerSideTex,
    bumpMap: trailerBumpTex,
    bumpScale: 0.025,
    roughness: 0.38,
    metalness: 0.28,
    clearcoat: 0.38,
    clearcoatRoughness: 0.22,
  });
  const trailerBoxMats = [
    trailerSideMat, // +X right
    trailerSideMat, // -X left
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.52, metalness: 0.25 }), // +Y roof
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, metalness: 0.3 }), // -Y bottom
    new THREE.MeshStandardMaterial({ map: trailerRearTex, roughness: 0.42, metalness: 0.25 }), // +Z rear doors
    new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.48, metalness: 0.28 }), // -Z front bulkhead
  ];

  const cargoBody = new THREE.Mesh(new THREE.BoxGeometry(2.56, 2.74, 10.6), trailerBoxMats);
  cargoBody.position.set(0, 2.58, 4.35);
  cargoBody.castShadow = !isSoftwareGl;
  cargoBody.receiveShadow = true;
  trailerGroup.add(cargoBody);

  // Reefer cooling unit on front bulkhead of trailer
  const reefer = new THREE.Mesh(new THREE.BoxGeometry(1.72, 1.12, 0.42), aluminumMat);
  reefer.position.set(0, 3.25, -1.12);
  trailerGroup.add(reefer);

  // Open Heavy-Duty Flatbed Cargo Bed for Interactive Career Missions (Cement, Sand, Bricks, Steel)
  const flatbedGroup = new THREE.Group();
  flatbedGroup.visible = false;

  const deckWoodMat = new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 0.86, metalness: 0.05 });
  const deckSteelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.65 });
  const strapOrangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55, metalness: 0.08 });
  const palletWoodMat = new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.88, metalness: 0.04 });
  const cementBagMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.86, metalness: 0.04 });
  const cementBandMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.65, metalness: 0.05 });
  const sandMat = new THREE.MeshStandardMaterial({ color: 0xd4a359, roughness: 0.96, metalness: 0.02 });
  const brickMat = new THREE.MeshStandardMaterial({ color: 0xa3331c, roughness: 0.88, metalness: 0.05 });
  const steelCargoMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.32, metalness: 0.84 });

  const flatbedDeck = new THREE.Mesh(new THREE.BoxGeometry(2.54, 0.16, 10.6), deckWoodMat);
  flatbedDeck.position.set(0, 1.28, 4.35);
  flatbedDeck.castShadow = !isSoftwareGl;
  flatbedDeck.receiveShadow = true;
  flatbedGroup.add(flatbedDeck);

  // Steel headboard rack behind cab
  const headboard = new THREE.Mesh(new THREE.BoxGeometry(2.54, 1.85, 0.14), deckSteelMat);
  headboard.position.set(0, 2.28, -0.88);
  headboard.castShadow = !isSoftwareGl;
  flatbedGroup.add(headboard);

  // Low drop-side steel rails + stakes along both trailer flanks & rear tailgate
  for (const side of [-1.24, 1.24]) {
    const sideBoard = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 10.55), deckSteelMat);
    sideBoard.position.set(side, 1.56, 4.35);
    flatbedGroup.add(sideBoard);
    for (const sz of [-0.6, 1.4, 3.4, 5.4, 7.4, 9.4]) {
      const stake = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.82, 0.09), chassisMat);
      stake.position.set(side, 1.76, sz);
      flatbedGroup.add(stake);
    }
  }
  const tailGate = new THREE.Mesh(new THREE.BoxGeometry(2.54, 0.46, 0.1), deckSteelMat);
  tailGate.position.set(0, 1.57, 9.6);
  flatbedGroup.add(tailGate);

  // 5 Progressive 3D Cargo Slots along trailer deck (filled at 20%, 40%, 60%, 80%, 100%)
  interface CargoSlotRefs {
    root: THREE.Group;
    variants: Record<CargoType, THREE.Group>;
  }
  const cargoSlots: CargoSlotRefs[] = [];
  const slotZPositions = [0.25, 2.25, 4.25, 6.25, 8.25];
  const palletBaseGeo = new THREE.BoxGeometry(2.12, 0.14, 1.66);
  const cementTierGeo = new THREE.BoxGeometry(1.96, 0.34, 1.52);
  const cementBandGeo = new THREE.BoxGeometry(2.0, 0.12, 1.55);
  const sandTroughGeo = new THREE.BoxGeometry(2.24, 0.56, 1.86);
  const sandMoundGeo = new THREE.ConeGeometry(1.06, 0.92, 7);
  const brickCubeGeo = new THREE.BoxGeometry(1.98, 1.04, 1.54);
  const brickStrapGeo = new THREE.BoxGeometry(2.02, 1.08, 0.08);
  const steelBeamGeo = new THREE.BoxGeometry(0.28, 0.34, 1.84);
  const steelCoilGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.72, 14);
  const tieStrapGeo = new THREE.BoxGeometry(2.38, 0.04, 0.08);

  for (const sz of slotZPositions) {
    const slotRoot = new THREE.Group();
    slotRoot.position.set(0, 1.36, sz);
    slotRoot.visible = false;

    // 1. CEMENT BAGS PALLET
    const cementGrp = new THREE.Group();
    const cPallet = new THREE.Mesh(palletBaseGeo, palletWoodMat);
    cPallet.position.y = 0.07;
    cementGrp.add(cPallet);
    for (let tier = 0; tier < 3; tier++) {
      const bagLayer = new THREE.Mesh(cementTierGeo, cementBagMat);
      bagLayer.position.y = 0.31 + tier * 0.35;
      bagLayer.castShadow = !isSoftwareGl;
      cementGrp.add(bagLayer);
      const band = new THREE.Mesh(cementBandGeo, cementBandMat);
      band.position.y = 0.31 + tier * 0.35;
      cementGrp.add(band);
    }
    const cStrap = new THREE.Mesh(tieStrapGeo, strapOrangeMat);
    cStrap.position.y = 1.2;
    cementGrp.add(cStrap);
    slotRoot.add(cementGrp);

    // 2. WASHED RIVER SAND BULK HEAP
    const sandGrp = new THREE.Group();
    const sBase = new THREE.Mesh(sandTroughGeo, sandMat);
    sBase.position.y = 0.28;
    sandGrp.add(sBase);
    const sHeap = new THREE.Mesh(sandMoundGeo, sandMat);
    sHeap.scale.set(1.05, 0.92, 0.92);
    sHeap.position.y = 0.88;
    sHeap.castShadow = !isSoftwareGl;
    sandGrp.add(sHeap);
    slotRoot.add(sandGrp);

    // 3. KILN CLAY RED BRICKS PALLET
    const bricksGrp = new THREE.Group();
    const bPallet = new THREE.Mesh(palletBaseGeo, palletWoodMat);
    bPallet.position.y = 0.07;
    bricksGrp.add(bPallet);
    const bCube = new THREE.Mesh(brickCubeGeo, brickMat);
    bCube.position.y = 0.66;
    bCube.castShadow = !isSoftwareGl;
    bricksGrp.add(bCube);
    for (const bz of [-0.42, 0.42]) {
      const strap = new THREE.Mesh(brickStrapGeo, deckSteelMat);
      strap.position.set(0, 0.66, bz);
      bricksGrp.add(strap);
    }
    const bTie = new THREE.Mesh(tieStrapGeo, strapOrangeMat);
    bTie.position.y = 1.2;
    bricksGrp.add(bTie);
    slotRoot.add(bricksGrp);

    // 4. STRUCTURAL TMT STEEL BEAMS & COILS
    const steelGrp = new THREE.Group();
    const stPallet = new THREE.Mesh(palletBaseGeo, palletWoodMat);
    stPallet.position.y = 0.07;
    steelGrp.add(stPallet);
    for (const bx of [-0.72, -0.24, 0.24, 0.72]) {
      const beam = new THREE.Mesh(steelBeamGeo, steelCargoMat);
      beam.position.set(bx, 0.31, 0);
      beam.castShadow = !isSoftwareGl;
      steelGrp.add(beam);
    }
    const coil = new THREE.Mesh(steelCoilGeo, steelCargoMat);
    coil.rotation.z = Math.PI / 2;
    coil.position.set(0, 0.98, 0);
    coil.castShadow = !isSoftwareGl;
    steelGrp.add(coil);
    const stStrap = new THREE.Mesh(tieStrapGeo, strapOrangeMat);
    stStrap.position.y = 1.54;
    steelGrp.add(stStrap);
    slotRoot.add(steelGrp);

    flatbedGroup.add(slotRoot);
    cargoSlots.push({
      root: slotRoot,
      variants: {
        cement: cementGrp,
        sand: sandGrp,
        bricks: bricksGrp,
        steel: steelGrp,
      },
    });
  }
  trailerGroup.add(flatbedGroup);

  const setCargoVisual = (cargoType: CargoType | null, fillPct: number) => {
    if (!cargoType) {
      flatbedGroup.visible = false;
      if (!externalTrailer) {
        cargoBody.visible = true;
        reefer.visible = true;
      }
      return;
    }
    cargoBody.visible = false;
    reefer.visible = false;
    flatbedGroup.visible = true;
    const clampedFill = Math.max(0, Math.min(100, fillPct));
    for (let i = 0; i < cargoSlots.length; i++) {
      const slot = cargoSlots[i];
      const slotPct = Math.max(0, Math.min(1, (clampedFill - i * 20) / 20));
      slot.root.visible = slotPct > 0.02;
      if (slot.root.visible) {
        slot.root.scale.set(1, 0.22 + slotPct * 0.78, 1);
        slot.variants.cement.visible = cargoType === 'cement';
        slot.variants.sand.visible = cargoType === 'sand';
        slot.variants.bricks.visible = cargoType === 'bricks';
        slot.variants.steel.visible = cargoType === 'steel';
      }
    }
  };

  // Trailer chassis spine & side underrun safety bars
  const trailerFrame = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.22, 10.2), chassisMat);
  trailerFrame.position.set(0, 1.12, 4.4);
  trailerGroup.add(trailerFrame);

  for (const side of [-1.22, 1.22]) {
    // Sleek aerodynamic full-length trailer side fairing skirt + chrome lower accent trim
    const aeroSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.56, 4.7), cabPaintMat);
    aeroSkirt.position.set(side * 1.02, 0.84, 3.15);
    aeroSkirt.castShadow = !isSoftwareGl;
    trailerGroup.add(aeroSkirt);

    const aeroChrome = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.045, 4.66), chromeMat);
    aeroChrome.position.set(side * 1.025, 0.58, 3.15);
    trailerGroup.add(aeroChrome);

    // Retracted landing gear legs
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 0.14), darkTrimMat);
    leg.position.set(side * 0.72, 0.76, 0.55);
    trailerGroup.add(leg);

    // Side amber marker LEDs along trailer sill
    for (const mz of [0.8, 3.1, 5.4, 7.8, 9.2]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.065, 0.15), markerLightMat);
      m.position.set(side * 1.055, 1.22, mz);
      trailerGroup.add(m);
    }
  }

  // Trailer Rear Luxury Stainless-Chrome Underrun Bumper, HSRP Plate & Dynamic LED Tail Clusters
  const trailerBumper = new THREE.Mesh(new THREE.BoxGeometry(2.54, 0.28, 0.24), darkTrimMat);
  trailerBumper.position.set(0, 0.76, 9.65);
  trailerGroup.add(trailerBumper);

  const trailerChromeGuard = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.065, 0.06), chromeMat);
  trailerChromeGuard.position.set(0, 0.62, 9.78);
  trailerGroup.add(trailerChromeGuard);

  const trailerRearPlate = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 0.04), plateMat);
  trailerRearPlate.position.set(0, 0.78, 9.79);
  trailerGroup.add(trailerRearPlate);

  // Upper rear red LED outline markers on trailer roof corners
  for (const side of [-1.18, 1.18]) {
    const topRed = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.06), brakeLightMat);
    topRed.position.set(side, 3.88, 9.67);
    trailerGroup.add(topRed);
  }

  for (const side of [-0.94, 0.94]) {
    // Sleek signature LED tail & brake light bar
    const brakeL = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.13, 0.06), brakeLightMat);
    brakeL.position.set(side, 0.82, 9.78);
    trailerGroup.add(brakeL);

    const indL = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.13, 0.06),
      side < 0 ? leftIndMat : rightIndMat
    );
    indL.position.set(side + (side < 0 ? -0.28 : 0.28), 0.82, 9.78);
    trailerGroup.add(indL);

    const revL = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.13, 0.06), reverseLightMat);
    revL.position.set(side + (side < 0 ? 0.27 : -0.27), 0.82, 9.78);
    trailerGroup.add(revL);

    // Tractor rear cluster too (when seen from angle)
    const tBrake = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.06), brakeLightMat);
    tBrake.position.set(side * 0.92, 0.68, 4.3);
    tractorGroup.add(tBrake);

    const tInd = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.12, 0.06),
      side < 0 ? leftIndMat : rightIndMat
    );
    tInd.position.set(side * 1.12, 0.68, 4.3);
    tractorGroup.add(tInd);
  }

  // Trailer Tandem Forged Alloy Wheels (3 rear axles at z = 6.3, 7.55, 8.8)
  const trailerWheelSpins: THREE.Group[] = [];
  for (const axleZ of [6.3, 7.55, 8.8]) {
    for (const side of [-1.02, 1.02]) {
      const spin = buildWheelUnit(tireMat, sidewallMat, rimMat, hubMat, chromeMat, caliperMat, 0.52, 0.3, true);
      spin.position.set(side, 0.52, axleZ);
      trailerGroup.add(spin);
      trailerWheelSpins.push(spin);
    }
  }

  // Trailer contact shadow
  const trailerShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 11.4),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.55 })
  );
  trailerShadow.rotation.x = -Math.PI / 2;
  trailerShadow.position.set(0, 0.03, 4.35);
  trailerGroup.add(trailerShadow);

  // Wide-Angle Rear-View Backup Cameras (trailer upper bulkhead + bobtail tractor rear)
  const rearCamera = new THREE.PerspectiveCamera(84, 320 / 180, 0.35, 190);
  rearCamera.position.set(0, 3.62, 9.76);
  rearCamera.lookAt(0, 0.65, 24.5);
  trailerGroup.add(rearCamera);

  const tractorRearCamera = new THREE.PerspectiveCamera(84, 320 / 180, 0.35, 190);
  tractorRearCamera.position.set(0, 2.32, 4.34);
  tractorRearCamera.lookAt(0, 0.55, 20.0);
  tractorGroup.add(tractorRearCamera);

  // ---------------------------------------------------
  // 6. EXTERNAL GLB/GLTF ASSET BRIDGE + FALLBACK CONTAINERS
  // ---------------------------------------------------
  // Partition procedural exterior geometry cleanly so an external Volvo FH16 500 GLB/GLTF
  // can seamlessly swap in for exterior cameras while keeping the interactive 1st-person
  // cockpit, OLED dashboard, wipers, headlight SpotLights, rear cameras, and live mirrors working.
  const proceduralTractorExterior = new THREE.Group();
  proceduralTractorExterior.name = 'ProceduralTractorExterior';
  for (const child of [...tractorGroup.children]) {
    if (child !== cabSuspensionGroup && child !== tractorShadow && child !== tractorRearCamera) {
      proceduralTractorExterior.add(child);
    }
  }
  tractorGroup.add(proceduralTractorExterior);

  const alwaysActiveCabNodes = new Set<THREE.Object3D>([
    leftMirrorCamera,
    rightMirrorCamera,
    cabInteriorLight,
  ]);
  for (const spot of headlightSpots) {
    alwaysActiveCabNodes.add(spot);
    alwaysActiveCabNodes.add(spot.target);
  }
  const proceduralCabGroup = new THREE.Group();
  proceduralCabGroup.name = 'ProceduralCabAndCockpit';
  for (const child of [...cabSuspensionGroup.children]) {
    if (!alwaysActiveCabNodes.has(child)) {
      proceduralCabGroup.add(child);
    }
  }
  cabSuspensionGroup.add(proceduralCabGroup);

  const proceduralTrailerExterior = new THREE.Group();
  proceduralTrailerExterior.name = 'ProceduralTrailerExterior';
  for (const child of [...trailerGroup.children]) {
    if (child !== trailerShadow && child !== rearCamera) {
      proceduralTrailerExterior.add(child);
    }
  }
  trailerGroup.add(proceduralTrailerExterior);

  const externalTractorHost = new THREE.Group();
  externalTractorHost.name = 'ExternalVolvoFH16Host';
  externalTractorHost.visible = false;
  tractorGroup.add(externalTractorHost);

  const externalTrailerHost = new THREE.Group();
  externalTrailerHost.name = 'ExternalVolvoTrailerHost';
  externalTrailerHost.visible = false;
  trailerGroup.add(externalTrailerHost);

  let externalTractor: LoadedVehicleInstance | null = null;
  let externalTrailer: LoadedVehicleInstance | null = null;
  let isCockpitView = false;
  let currentPaintHex = '#b91c1c';
  let disposed = false;

  const syncExteriorVisibility = () => {
    const showExternalTractor = externalTractor !== null && !isCockpitView;
    externalTractorHost.visible = showExternalTractor;
    proceduralTractorExterior.visible = !showExternalTractor;
    proceduralCabGroup.visible = !showExternalTractor;

    const showExternalTrailer = externalTrailer !== null;
    externalTrailerHost.visible = showExternalTrailer;
    proceduralTrailerExterior.visible = !showExternalTrailer;
  };

  const setCockpitView = (cockpit: boolean) => {
    if (isCockpitView === cockpit) return;
    isCockpitView = cockpit;
    syncExteriorVisibility();
  };

  const loadExternalModels = async (loader: VehicleAssetLoader): Promise<void> => {
    const [tractorInst, trailerInst] = await Promise.all([
      loader.loadAndInstantiate('volvoFH16'),
      loader.loadAndInstantiate('volvoTrailer'),
    ]);

    if (disposed) {
      tractorInst?.disposeInstance();
      trailerInst?.disposeInstance();
      return;
    }

    if (tractorInst) {
      externalTractor = tractorInst;
      externalTractor.setBodyPaintHex(currentPaintHex);
      externalTractorHost.add(tractorInst.root);
    }

    if (trailerInst) {
      externalTrailer = trailerInst;
      externalTrailerHost.add(trailerInst.root);
    }

    syncExteriorVisibility();
  };

  let wiperPhase = 0;

  const setPaintColor = (id: TruckColorId) => {
    const found = TRUCK_PAINTS.find((p) => p.id === id);
    if (found) {
      currentPaintHex = found.hex;
      cabPaintMat.color.set(found.hex);
      externalTractor?.setBodyPaintHex(found.hex);
    }
  };

  const updateVisuals = (
    telemetry: TruckTelemetry,
    dt: number,
    nowMs: number,
    wheelSpinDelta: number,
    pitchRad: number,
    rollRad: number,
    bounceY: number,
    brakeVal: number,
    throttleVal: number,
    headingRad: number,
    nightFactor: number,
    wheelSuspOffsets?: [number, number, number, number]
  ) => {
    // 1. Front steering wheels + steering wheel rotation (up to ±432 deg) with subtle diesel idle vibration
    const wheelSteerRad = -telemetry.steerAngleNorm * 0.56;
    for (let i = 0; i < frontWheelPivots.length; i++) {
      frontWheelPivots[i].rotation.y = wheelSteerRad;
      if (wheelSuspOffsets) {
        frontWheelPivots[i].position.y = 0.54 + wheelSuspOffsets[i === 0 ? 0 : 1];
      }
    }
    const vibAmp = telemetry.engineOn ? 0.002 + throttleVal * 0.003 : 0;
    const wheelVib = Math.sin(nowMs * 0.075) * vibAmp;
    steeringWheelGroup.rotation.z = -telemetry.steerAngleNorm * Math.PI * 2.4 + wheelVib;

    // 2. Column stalk animations (indicator & wiper stalks)
    const indStalkTarget = telemetry.lights.leftIndicator
      ? -0.24
      : telemetry.lights.rightIndicator
      ? 0.24
      : 0;
    indicatorStalk.rotation.z = THREE.MathUtils.damp(indicatorStalk.rotation.z, indStalkTarget, 14, dt);
    const wipStalkTarget = telemetry.lights.wipers ? 0.22 : 0;
    wiperStalk.rotation.z = THREE.MathUtils.damp(wiperStalk.rotation.z, wipStalkTarget, 14, dt);

    // 3. Wheel rolling rotation + 4-corner rear axle suspension compression
    for (const w of frontWheelSpins) w.rotation.x -= wheelSpinDelta;
    for (let i = 0; i < rearWheelSpins.length; i++) {
      rearWheelSpins[i].rotation.x -= wheelSpinDelta;
      if (wheelSuspOffsets) {
        rearWheelSpins[i].position.y = 0.54 + wheelSuspOffsets[i % 2 === 0 ? 2 : 3];
      }
    }
    for (const w of trailerWheelSpins) w.rotation.x -= wheelSpinDelta * 1.03;

    // 4. Cab suspension pitch, roll, and vertical bounce (includes diesel vibration)
    cabSuspensionGroup.position.y = bounceY;
    cabSuspensionGroup.rotation.x = pitchRad;
    cabSuspensionGroup.rotation.z = rollRad;

    // 5. Animated cockpit pedals
    pedalClutch.rotation.x = -0.35 - telemetry.clutch * 0.36;
    pedalBrake.rotation.x = -0.35 - brakeVal * 0.36;
    pedalGas.rotation.x = -0.35 - throttleVal * 0.4;

    // 6. Animated 10-speed H-pattern manual / auto shifter console
    const g = telemetry.gear;
    let targetPitch = 0;
    let targetGateZ = 0;
    if (g < 0) {
      targetPitch = -0.24;
      targetGateZ = -0.18;
    } else if (g === 0) {
      targetPitch = 0;
      targetGateZ = 0;
    } else {
      const slot = ((g - 1) % 5) + 1; // 5-gate H-pattern repeated for Low (1-5) & High (6-10)
      targetPitch = slot % 2 === 1 ? 0.22 : -0.22;
      targetGateZ = slot <= 2 ? -0.14 : slot <= 4 ? 0 : 0.14;
    }
    gearStickPivot.rotation.x = THREE.MathUtils.damp(gearStickPivot.rotation.x, targetPitch, 14, dt);
    gearStickPivot.rotation.z = THREE.MathUtils.damp(gearStickPivot.rotation.z, targetGateZ, 14, dt);

    // 7. Windshield Wipers
    if (telemetry.lights.wipers) {
      wiperPhase += dt * 4.4;
      const sweep = Math.sin(wiperPhase) * 0.55 - 0.15;
      wiperLeft.rotation.z = sweep;
      wiperRight.rotation.z = sweep;
    } else {
      wiperLeft.rotation.z = THREE.MathUtils.damp(wiperLeft.rotation.z, -0.78, 8, dt);
      wiperRight.rotation.z = THREE.MathUtils.damp(wiperRight.rotation.z, -0.78, 8, dt);
    }

    // 8. Headlights, Brake Lights, Indicators, Reverse Lights & Cabin Night Fill Light
    const hl = telemetry.lights.headlights;
    const hlEmissive = hl === 2 ? 3.2 : hl === 1 ? 1.8 : 0.2;
    headlightMat.emissiveIntensity = hlEmissive;
    const spotIntensity = hl === 2 ? 95 : hl === 1 ? 45 : 0;
    const spotDist = hl === 2 ? 120 : 75;
    for (const s of headlightSpots) {
      s.intensity = spotIntensity;
      s.distance = spotDist;
    }

    cabInteriorLight.intensity = 0.35 + nightFactor * 1.85;
    ambientLedMat.emissiveIntensity = 0.35 + nightFactor * 1.45;

    const brakeEmissive = telemetry.brakeLightsOn ? 3.4 : hl > 0 ? 1.0 : 0.2;
    brakeLightMat.emissiveIntensity = brakeEmissive;

    const revEmissive = telemetry.reverseLightsOn ? 2.6 : 0.0;
    reverseLightMat.emissiveIntensity = revEmissive;

    const leftActive =
      (telemetry.lights.leftIndicator || telemetry.lights.hazards) && telemetry.indicatorBlinkOn;
    const rightActive =
      (telemetry.lights.rightIndicator || telemetry.lights.hazards) && telemetry.indicatorBlinkOn;
    const leftEmissive = leftActive ? 3.4 : 0.0;
    const rightEmissive = rightActive ? 3.4 : 0.0;
    leftIndMat.emissiveIntensity = leftEmissive;
    rightIndMat.emissiveIntensity = rightEmissive;

    // 9. Sync External GLB/GLTF Volvo FH16 500 Tractor & Semi-Trailer (wheels, suspension, lights, animations)
    if (externalTractor) {
      for (const p of externalTractor.frontWheelPivots) p.rotation.y = wheelSteerRad;
      for (const w of externalTractor.allWheelSpins) w.rotation.x -= wheelSpinDelta;
      // Subtle grounded chassis pitch/roll so tires stay planted on asphalt
      externalTractorHost.rotation.x = pitchRad * 0.45;
      externalTractorHost.rotation.z = rollRad * 0.45;

      for (const m of externalTractor.lights.headlights) m.emissiveIntensity = hlEmissive;
      for (const m of externalTractor.lights.brakeLights) m.emissiveIntensity = brakeEmissive;
      for (const m of externalTractor.lights.reverseLights) m.emissiveIntensity = revEmissive;
      for (const m of externalTractor.lights.leftIndicators) m.emissiveIntensity = leftEmissive;
      for (const m of externalTractor.lights.rightIndicators) m.emissiveIntensity = rightEmissive;
      externalTractor.updateAnimations(dt);
    }

    if (externalTrailer) {
      for (const w of externalTrailer.allWheelSpins) w.rotation.x -= wheelSpinDelta * 1.03;
      for (const m of externalTrailer.lights.brakeLights) m.emissiveIntensity = brakeEmissive;
      for (const m of externalTrailer.lights.reverseLights) m.emissiveIntensity = revEmissive;
      for (const m of externalTrailer.lights.leftIndicators) m.emissiveIntensity = leftEmissive;
      for (const m of externalTrailer.lights.rightIndicators) m.emissiveIntensity = rightEmissive;
      externalTrailer.updateAnimations(dt);
    }

    // 10. Live 3D Cockpit Dashboard Cluster & Center Volvo Navi Screen
    dashboardTex.update(telemetry, nowMs);
    infotainmentTex.update(telemetry, headingRad, nowMs);
  };

  const dispose = () => {
    disposed = true;
    // Detach & cleanly dispose external GLB instances without double-disposing shared loader geometries
    if (externalTractor) {
      externalTractorHost.remove(externalTractor.root);
      externalTractor.disposeInstance();
      externalTractor = null;
    }
    if (externalTrailer) {
      externalTrailerHost.remove(externalTrailer.root);
      externalTrailer.disposeInstance();
      externalTrailer = null;
    }

    grilleTex.dispose();
    tireTreadTex.dispose();
    tireBumpTex.dispose();
    trailerSideTex.dispose();
    trailerBumpTex.dispose();
    trailerRearTex.dispose();
    shadowTex.dispose();
    cabinLeatherTex.dispose();
    seatFabricTex.dispose();
    plateTex.dispose();
    dashboardTex.dispose();
    infotainmentTex.dispose();
    const disposeGroup = (grp: THREE.Object3D) => {
      grp.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material.dispose();
        }
      });
    };
    disposeGroup(tractorGroup);
    disposeGroup(trailerGroup);
  };

  return {
    tractorGroup,
    cabSuspensionGroup,
    trailerGroup,
    frontWheelPivots,
    frontWheelSpins,
    rearWheelSpins,
    trailerWheelSpins,
    steeringWheelGroup,
    gearStickPivot,
    pedalClutch,
    pedalBrake,
    pedalGas,
    wiperLeft,
    wiperRight,
    leftMirrorCamera,
    rightMirrorCamera,
    rearCamera,
    tractorRearCamera,
    leftMirrorGlass,
    rightMirrorGlass,
    headlightSpots,
    headlightMeshes: [headlightMat],
    brakeLightMats: [brakeLightMat],
    reverseLightMats: [reverseLightMat],
    leftIndMats: [leftIndMat],
    rightIndMats: [rightIndMat],
    markerLightMat,
    cabPaintMat,
    dashboardTex,
    infotainmentTex,
    cabInteriorLight,
    cabRoofInterior,
    setPaintColor,
    setCockpitView,
    setCargoVisual,
    loadExternalModels,
    isUsingExternalTractor: () => externalTractor !== null,
    updateVisuals,
    dispose,
  };
}

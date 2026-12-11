import * as THREE from 'three';
import { createShowroomTrafficCar, ShowroomTrafficKind, ShowroomTrafficVehicleHandle } from './traffic';
import { createVolvoFH16Truck, TruckVisualRefs } from './truck';
import { TruckColorId, TruckTelemetry } from './types';
import { VehicleAssetLoader } from './vehicleAssetLoader';

export type ShowroomVehicleId = 'volvoFH16' | ShowroomTrafficKind;

export type ShowroomCameraView = 'front' | 'rear' | 'left' | 'right' | 'top' | 'interior';

export interface ShowroomVehicleMeta {
  id: ShowroomVehicleId;
  shortName: string;
  fullName: string;
  category: string;
  specs: string;
  defaultDist: number;
  minDist: number;
  maxDist: number;
  targetY: number;
  sideDist: number;
  topDist: number;
  interiorEye: [number, number, number];
}

export const SHOWROOM_VEHICLES: ShowroomVehicleMeta[] = [
  {
    id: 'volvoFH16',
    shortName: 'Volvo FH16',
    fullName: 'Volvo FH16 500 + 12m Trailer',
    category: 'Heavy Tractor-Trailer',
    specs: '16.1L D16K · 500 HP · 10-Speed Manual / I-Shift · 12m Reefer Semi-Trailer',
    defaultDist: 17.5,
    minDist: 6.2,
    maxDist: 30.0,
    targetY: 2.0,
    sideDist: 19.5,
    topDist: 23.0,
    interiorEye: [0.52, 2.5, -4.36],
  },
  {
    id: 'sClass',
    shortName: 'Mercedes S-Class',
    fullName: 'Mercedes-Benz S-Class',
    category: 'Flagship Luxury Sedan',
    specs: '5.24m LWB · Clearcoat Obsidian · Multi-Spoke Forged Alloys',
    defaultDist: 6.8,
    minDist: 3.0,
    maxDist: 13.5,
    targetY: 0.82,
    sideDist: 7.4,
    topDist: 8.6,
    interiorEye: [0.34, 1.18, 0.22],
  },
  {
    id: 'bmw7',
    shortName: 'BMW 7 Series',
    fullName: 'BMW 7 Series',
    category: 'Executive Luxury Sedan',
    specs: '5.34m Executive · Illuminated Kidney Grille · M-Sport Calipers',
    defaultDist: 6.9,
    minDist: 3.0,
    maxDist: 13.5,
    targetY: 0.84,
    sideDist: 7.5,
    topDist: 8.8,
    interiorEye: [0.34, 1.2, 0.22],
  },
  {
    id: 'audiA8',
    shortName: 'Audi A8',
    fullName: 'Audi A8 L',
    category: 'Executive Luxury Sedan',
    specs: '5.20m Quattro · Singleframe Grille · Full-Width OLED Tail Light',
    defaultDist: 6.8,
    minDist: 3.0,
    maxDist: 13.5,
    targetY: 0.82,
    sideDist: 7.4,
    topDist: 8.6,
    interiorEye: [0.34, 1.18, 0.22],
  },
  {
    id: 'rangeRover',
    shortName: 'Range Rover',
    fullName: 'Range Rover Autobiography',
    category: 'Flagship Luxury SUV',
    specs: '5.10m L460 · Floating Gloss-Black Roof · Atlas Silver Trim',
    defaultDist: 7.1,
    minDist: 3.2,
    maxDist: 14.0,
    targetY: 1.04,
    sideDist: 7.8,
    topDist: 9.2,
    interiorEye: [0.38, 1.46, 0.2],
  },
];

export interface ShowroomStateSnapshot {
  vehicleId: ShowroomVehicleId;
  cameraView: ShowroomCameraView | 'free';
  autoRotate: boolean;
  zoomPct: number;
  modelSource: 'glb' | 'fallback';
}

function createTurntableTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  // Radial brushed studio graphite concrete gradient
  const grad = ctx.createRadialGradient(c, c, 20, c, c, c);
  grad.addColorStop(0, '#1e2636');
  grad.addColorStop(0.55, '#151b27');
  grad.addColorStop(0.88, '#0f141e');
  grad.addColorStop(1, '#0a0f1a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle concentric metallic studio turntable rings
  const ringRadii = [140, 260, 380, 468, 488];
  for (let i = 0; i < ringRadii.length; i++) {
    ctx.beginPath();
    ctx.arc(c, c, ringRadii[i], 0, Math.PI * 2);
    ctx.strokeStyle = i === 3 ? 'rgba(245, 158, 11, 0.55)' : 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = i === 3 ? 4 : 2;
    ctx.stroke();
  }

  // 360-degree compass tick marks around outer perimeter
  for (let deg = 0; deg < 360; deg += 5) {
    const rad = (deg * Math.PI) / 180;
    const isMajor = deg % 30 === 0;
    const r0 = isMajor ? 438 : 452;
    const r1 = 464;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(rad) * r0, c + Math.sin(rad) * r0);
    ctx.lineTo(c + Math.cos(rad) * r1, c + Math.sin(rad) * r1);
    ctx.strokeStyle = isMajor ? 'rgba(245, 158, 11, 0.65)' : 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = isMajor ? 3 : 1.5;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function createShowroomMirrorFallbackTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 96);
  grad.addColorStop(0, '#1e293b');
  grad.addColorStop(0.55, '#334155');
  grad.addColorStop(1, '#0f172a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 96);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createShowroomTelemetry(): TruckTelemetry {
  return {
    speedKmh: 0,
    rpm: 650,
    driveMode: 'D',
    transmissionMode: 'manual',
    gear: 1,
    gearLabel: '1',
    shiftHint: null,
    engineBrakeActive: false,
    clutch: 0,
    fuelPct: 92,
    fuelLitersRemaining: 552,
    fuelConsumptionLph: 4.2,
    fuelPricePerLiter: 90,
    airPressureBar: 9.4,
    engineTempC: 84,
    truckDamagePct: 0,
    engineOn: true,
    steerAngleNorm: 0,
    trailerAngleDeg: 0,
    trailerAttached: true,
    odometerKm: 124.8,
    zoneName: '360° Studio Showroom',
    slopePct: 0,
    lights: {
      headlights: 1,
      leftIndicator: false,
      rightIndicator: false,
      hazards: false,
      wipers: false,
    },
    brakeLightsOn: false,
    reverseLightsOn: false,
    indicatorBlinkOn: false,
    collisionFlash: 0,
    timeOfDay: 11,
    weather: 'clear',
    cameraMode: 'orbit',
    cameraOrbitPreset: 'front',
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
      cargoLabel: 'OPC 53 Cement Bags',
      cargoWeightTons: 22,
      loadProgress: 0,
      unloadProgress: 0,
      canUnload: false,
      deliveryEarned: 0,
      returnBonusEarned: 0,
      fuelExpenseInSession: 0,
      xpEarned: 0,
      destinationName: '360° Studio Showroom',
    },
    nearRefuel: false,
    isRefueling: false,
    refuelLiters: 0,
    refuelCostRupees: 0,
    playerCash: 35000,
    playerX: 0,
    playerZ: 0,
    playerHeading: 0,
    distanceToPumpM: 0,
    beaconX: null,
    beaconZ: null,
    sharpTurnWarning: null,
  };
}

/**
 * Wraps targetAngle to the closest equivalent angle modulo 2*PI relative to currentAngle
 * so camera preset transitions always glide smoothly via the shortest rotational arc.
 */
function closestEquivalentAngle(currentAngle: number, targetAngle: number): number {
  let diff = (targetAngle - currentAngle) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return currentAngle + diff;
}

export class VehicleShowroomController {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;

  private readonly maxAnisotropy: number;
  private readonly isSoftwareGl: boolean;
  private readonly assetLoader: VehicleAssetLoader;
  private readonly onStateChange?: (state: ShowroomStateSnapshot) => void;

  private readonly vehicleStage: THREE.Group;
  private readonly studioDisposables: { dispose: () => void }[] = [];
  private readonly mirrorPlaceholderTex: THREE.CanvasTexture;
  private readonly showroomTelemetry = createShowroomTelemetry();

  private volvoRigGroup: THREE.Group | null = null;
  private volvoTruck: TruckVisualRefs | null = null;
  private currentPaint: TruckColorId = 'crimson';
  private trafficHandles = new Map<ShowroomTrafficKind, ShowroomTrafficVehicleHandle>();
  private modelSources = new Map<ShowroomVehicleId, 'glb' | 'fallback'>();

  private activeVehicleId: ShowroomVehicleId = 'volvoFH16';
  private activeCameraView: ShowroomCameraView | 'free' = 'front';
  private autoRotate = false;
  private disposed = false;

  // Smoothly damped exterior spherical orbit state
  private yaw = Math.PI - 0.56;
  private targetYaw = Math.PI - 0.56;
  private pitch = 0.17;
  private targetPitch = 0.17;
  private distance = 17.5;
  private targetDistance = 17.5;

  // Smoothly damped interior 360-degree look-around state
  private interiorYaw = 0;
  private targetInteriorYaw = 0;
  private interiorPitch = -0.06;
  private targetInteriorPitch = -0.06;
  private interiorFov = 66;
  private targetInteriorFov = 66;

  // Reusable zero-GC vectors
  private readonly _targetPos = new THREE.Vector3(0, 2.0, 0);
  private readonly _desiredTargetPos = new THREE.Vector3(0, 2.0, 0);
  private readonly _camPos = new THREE.Vector3(0, 4, -18);
  private readonly _desiredCamPos = new THREE.Vector3(0, 4, -18);
  private readonly _lookAtPos = new THREE.Vector3(0, 2.0, 0);
  private readonly _desiredLookAt = new THREE.Vector3(0, 2.0, 0);

  constructor(options: {
    environment: THREE.Texture | null;
    maxAnisotropy: number;
    isSoftwareGl: boolean;
    assetLoader: VehicleAssetLoader;
    initialPaint: TruckColorId;
    width: number;
    height: number;
    onStateChange?: (state: ShowroomStateSnapshot) => void;
  }) {
    this.maxAnisotropy = options.maxAnisotropy;
    this.isSoftwareGl = options.isSoftwareGl;
    this.assetLoader = options.assetLoader;
    this.currentPaint = options.initialPaint;
    this.onStateChange = options.onStateChange;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0f1a);
    this.scene.fog = new THREE.FogExp2(0x0a0f1a, 0.0115);
    this.scene.environment = options.environment;

    this.camera = new THREE.PerspectiveCamera(48, Math.max(1, options.width) / Math.max(1, options.height), 0.12, 180);
    this.vehicleStage = new THREE.Group();
    this.scene.add(this.vehicleStage);

    this.mirrorPlaceholderTex = createShowroomMirrorFallbackTexture();
    this.studioDisposables.push(this.mirrorPlaceholderTex);

    for (const v of SHOWROOM_VEHICLES) {
      this.modelSources.set(v.id, 'fallback');
    }

    this.buildStudioEnvironment();
    this.selectVehicle('volvoFH16', true);
  }

  private buildStudioEnvironment(): void {
    // 1. Balanced 3-Point Automotive Studio Lighting (Warm Key + Cool Fill + Rim)
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x161d2b, 1.15);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff5e4, 2.65);
    keyLight.position.set(14, 22, -16);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 65;
      const d = 15;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 1.35);
    rimLight.position.set(-16, 11, 18);
    this.scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0xfef3c7, 0.72);
    fillLight.position.set(14, 7, 14);
    this.scene.add(fillLight);

    // 2. Seamless Studio Ground Floor & Brushed Turntable Pedestal
    const floorGeo = new THREE.CircleGeometry(62, 48);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0b101b,
      roughness: 0.72,
      metalness: 0.25,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.04;
    floor.receiveShadow = true;
    this.scene.add(floor);
    this.studioDisposables.push(floorGeo, floorMat);

    const turntableTex = createTurntableTexture(this.maxAnisotropy);
    const pedestalGeo = new THREE.CylinderGeometry(12.2, 12.5, 0.06, 64);
    const pedestalTopMat = new THREE.MeshStandardMaterial({
      map: turntableTex,
      roughness: 0.34,
      metalness: 0.45,
      envMapIntensity: 1.2,
    });
    const pedestalSideMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.4,
      metalness: 0.7,
    });
    const pedestal = new THREE.Mesh(pedestalGeo, [pedestalSideMat, pedestalTopMat, pedestalSideMat]);
    pedestal.position.y = -0.03;
    pedestal.receiveShadow = true;
    this.scene.add(pedestal);
    this.studioDisposables.push(turntableTex, pedestalGeo, pedestalTopMat, pedestalSideMat);

    // Subtle warm-amber recessed turntable rim ring
    const haloGeo = new THREE.RingGeometry(12.14, 12.28, 72);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    });
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.006;
    this.scene.add(halo);
    this.studioDisposables.push(haloGeo, haloMat);

    // Overhead automotive studio softbox light strips (adds crisp specular reflections)
    const stripGeo = new THREE.BoxGeometry(1.1, 0.08, 16.5);
    const stripMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    for (const sx of [-4.2, 0, 4.2]) {
      const strip = new THREE.Mesh(stripGeo, stripMat);
      strip.position.set(sx, 11.2, 0);
      this.scene.add(strip);
    }
    this.studioDisposables.push(stripGeo, stripMat);
  }

  private ensureVehicleBuilt(id: ShowroomVehicleId): void {
    if (id === 'volvoFH16') {
      if (this.volvoTruck) return;
      const truck = createVolvoFH16Truck(
        this.maxAnisotropy,
        this.mirrorPlaceholderTex,
        this.mirrorPlaceholderTex,
        this.isSoftwareGl
      );
      truck.setPaintColor(this.currentPaint);
      truck.setCockpitView(false);

      // Couple semi-trailer cleanly at 5th-wheel kingpin (z = +2.35) and center full rig on turntable
      const rigGroup = new THREE.Group();
      rigGroup.name = 'ShowroomVolvoRig';
      truck.tractorGroup.position.set(0, 0, -3.6);
      truck.trailerGroup.position.set(0, 0, -3.6 + 2.35);
      rigGroup.add(truck.tractorGroup);
      rigGroup.add(truck.trailerGroup);
      this.vehicleStage.add(rigGroup);

      this.volvoTruck = truck;
      this.volvoRigGroup = rigGroup;

      void truck.loadExternalModels(this.assetLoader).then(() => {
        if (this.disposed) return;
        this.modelSources.set('volvoFH16', truck.isUsingExternalTractor() ? 'glb' : 'fallback');
        this.emitState();
      });
    } else {
      if (this.trafficHandles.has(id)) return;
      const handle = createShowroomTrafficCar(id, this.maxAnisotropy, this.assetLoader, (source) => {
        if (this.disposed) return;
        this.modelSources.set(id, source);
        this.emitState();
      });
      this.vehicleStage.add(handle.group);
      this.trafficHandles.set(id, handle);
    }
  }

  private getActiveMeta(): ShowroomVehicleMeta {
    return SHOWROOM_VEHICLES.find((v) => v.id === this.activeVehicleId) ?? SHOWROOM_VEHICLES[0];
  }

  public selectVehicle(id: ShowroomVehicleId, immediateSnap = false): void {
    this.activeVehicleId = id;
    this.ensureVehicleBuilt(id);

    // Show only the selected vehicle on the studio turntable
    if (this.volvoRigGroup) {
      this.volvoRigGroup.visible = id === 'volvoFH16';
    }
    for (const [k, handle] of this.trafficHandles.entries()) {
      handle.group.visible = k === id;
    }

    // Frame new vehicle in dramatic 3/4 front showroom showcase angle
    const meta = this.getActiveMeta();
    this.activeCameraView = 'front';
    this.volvoTruck?.setCockpitView(false);

    this.targetYaw = Math.PI - 0.54;
    this.targetPitch = 0.17;
    this.targetDistance = meta.defaultDist;
    this.targetInteriorYaw = 0;
    this.targetInteriorPitch = -0.06;
    this.targetInteriorFov = 66;
    this._desiredTargetPos.set(0, meta.targetY, 0);

    if (immediateSnap) {
      this.yaw = this.targetYaw;
      this.pitch = this.targetPitch;
      this.distance = this.targetDistance;
      this.interiorYaw = this.targetInteriorYaw;
      this.interiorPitch = this.targetInteriorPitch;
      this.interiorFov = this.targetInteriorFov;
      this._targetPos.copy(this._desiredTargetPos);
      this.computeCameraGoal(this._camPos, this._lookAtPos);
      this.camera.fov = 48;
      this.camera.position.copy(this._camPos);
      this.camera.lookAt(this._lookAtPos);
      this.camera.updateProjectionMatrix();
    }

    this.emitState();
  }

  public setTruckPaint(paint: TruckColorId): void {
    this.currentPaint = paint;
    this.volvoTruck?.setPaintColor(paint);
  }

  public setCameraView(view: ShowroomCameraView): void {
    const meta = this.getActiveMeta();
    this.activeCameraView = view;
    this.autoRotate = false;

    const isInterior = view === 'interior';
    if (this.activeVehicleId === 'volvoFH16') {
      this.volvoTruck?.setCockpitView(isInterior);
    }

    if (isInterior) {
      this.targetInteriorYaw = 0;
      this.targetInteriorPitch = -0.06;
      this.targetInteriorFov = 66;
    } else {
      this._desiredTargetPos.set(0, meta.targetY, 0);
      if (view === 'front') {
        this.targetYaw = closestEquivalentAngle(this.yaw, Math.PI);
        this.targetPitch = 0.12;
        this.targetDistance = meta.defaultDist;
      } else if (view === 'rear') {
        this.targetYaw = closestEquivalentAngle(this.yaw, 0);
        this.targetPitch = 0.13;
        this.targetDistance = meta.defaultDist;
      } else if (view === 'left') {
        this.targetYaw = closestEquivalentAngle(this.yaw, -Math.PI / 2);
        this.targetPitch = 0.1;
        this.targetDistance = meta.sideDist;
      } else if (view === 'right') {
        this.targetYaw = closestEquivalentAngle(this.yaw, Math.PI / 2);
        this.targetPitch = 0.1;
        this.targetDistance = meta.sideDist;
      } else if (view === 'top') {
        this.targetYaw = closestEquivalentAngle(this.yaw, Math.PI / 2);
        this.targetPitch = 1.44; // High bird's-eye overhead angle
        this.targetDistance = meta.topDist;
      }
    }

    this.emitState();
  }

  /**
   * Smooth 360-degree drag handler:
   * - Exterior views: continuous unbounded 360° horizontal orbit + vertical elevation
   * - Interior view: continuous 360° in-cabin head look-around
   */
  public rotateBy(dxPx: number, dyPx: number): void {
    if (this.autoRotate) {
      this.autoRotate = false;
      this.emitState();
    }

    if (this.activeCameraView === 'interior') {
      this.targetInteriorYaw += dxPx * 0.0065;
      this.targetInteriorPitch = THREE.MathUtils.clamp(
        this.targetInteriorPitch + dyPx * 0.005,
        -0.58,
        0.58
      );
      return;
    }

    if (this.activeCameraView !== 'free') {
      this.activeCameraView = 'free';
      this.emitState();
    }

    this.targetYaw -= dxPx * 0.0075;
    this.targetPitch = THREE.MathUtils.clamp(this.targetPitch + dyPx * 0.0055, 0.05, 1.48);
  }

  /**
   * Continuous multi-touch pinch-to-zoom handler (`scaleRatio > 1` zooms in, `< 1` zooms out).
   */
  public zoomByPinchRatio(scaleRatio: number): void {
    if (!Number.isFinite(scaleRatio) || scaleRatio <= 0.1) return;
    if (this.activeCameraView === 'interior') {
      this.targetInteriorFov = THREE.MathUtils.clamp(
        this.targetInteriorFov / scaleRatio,
        42,
        82
      );
    } else {
      const meta = this.getActiveMeta();
      this.targetDistance = THREE.MathUtils.clamp(
        this.targetDistance / scaleRatio,
        meta.minDist,
        meta.maxDist
      );
    }
    this.emitState();
  }

  public zoomStep(direction: 'in' | 'out'): void {
    const factor = direction === 'in' ? 1.18 : 1 / 1.18;
    this.zoomByPinchRatio(factor);
  }

  public setAutoRotate(enabled: boolean): void {
    this.autoRotate = enabled;
    if (enabled && this.activeCameraView === 'interior') {
      const meta = this.getActiveMeta();
      this.activeCameraView = 'free';
      this.volvoTruck?.setCockpitView(false);
      this.targetPitch = 0.18;
      this.targetDistance = meta.defaultDist;
    }
    this.emitState();
  }

  public resetView(): void {
    const meta = this.getActiveMeta();
    this.autoRotate = false;
    this.activeCameraView = 'front';
    this.volvoTruck?.setCockpitView(false);
    this.targetYaw = closestEquivalentAngle(this.yaw, Math.PI - 0.54);
    this.targetPitch = 0.17;
    this.targetDistance = meta.defaultDist;
    this.targetInteriorYaw = 0;
    this.targetInteriorPitch = -0.06;
    this.targetInteriorFov = 66;
    this._desiredTargetPos.set(0, meta.targetY, 0);
    this.emitState();
  }

  public resize(width: number, height: number): void {
    this.camera.aspect = Math.max(1, width) / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  public getState(): ShowroomStateSnapshot {
    const meta = this.getActiveMeta();
    let zoomPct = 100;
    if (this.activeCameraView === 'interior') {
      zoomPct = Math.round((66 / Math.max(30, this.targetInteriorFov)) * 100);
    } else {
      zoomPct = Math.round((meta.defaultDist / Math.max(1, this.targetDistance)) * 100);
    }

    return {
      vehicleId: this.activeVehicleId,
      cameraView: this.activeCameraView,
      autoRotate: this.autoRotate,
      zoomPct,
      modelSource: this.modelSources.get(this.activeVehicleId) ?? 'fallback',
    };
  }

  private emitState(): void {
    this.onStateChange?.(this.getState());
  }

  private getPortraitFactor(): number {
    return THREE.MathUtils.clamp((1.0 - this.camera.aspect) / 0.45, 0, 1);
  }

  private computeCameraGoal(outPos: THREE.Vector3, outLook: THREE.Vector3): void {
    const meta = this.getActiveMeta();
    if (this.activeCameraView === 'interior') {
      const [ex, ey, ez] = meta.interiorEye;
      outPos.set(ex, ey, ez);
      const cp = Math.cos(this.interiorPitch);
      outLook.set(
        ex - Math.sin(this.interiorYaw) * cp * 4.0,
        ey + Math.sin(this.interiorPitch) * 4.0,
        ez - Math.cos(this.interiorYaw) * cp * 4.0
      );
      return;
    }

    const pf = this.getPortraitFactor();
    const effectiveDist = this.distance * (1 + pf * 0.48);
    const horiz = Math.cos(this.pitch) * effectiveDist;
    outPos.set(
      this._targetPos.x + Math.sin(this.yaw) * horiz,
      this._targetPos.y + Math.sin(this.pitch) * effectiveDist,
      this._targetPos.z + Math.cos(this.yaw) * horiz
    );
    outLook.copy(this._targetPos);
    outLook.y -= pf * 0.35;
  }

  public update(dt: number, nowMs: number): void {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));

    if (this.autoRotate && this.activeCameraView !== 'interior') {
      this.targetYaw += safeDt * 0.36;
    }

    const dampLambda = 11;
    this.yaw = THREE.MathUtils.damp(this.yaw, this.targetYaw, dampLambda, safeDt);
    this.pitch = THREE.MathUtils.damp(this.pitch, this.targetPitch, dampLambda, safeDt);
    this.distance = THREE.MathUtils.damp(this.distance, this.targetDistance, dampLambda, safeDt);
    this.interiorYaw = THREE.MathUtils.damp(this.interiorYaw, this.targetInteriorYaw, dampLambda, safeDt);
    this.interiorPitch = THREE.MathUtils.damp(this.interiorPitch, this.targetInteriorPitch, dampLambda, safeDt);
    this.interiorFov = THREE.MathUtils.damp(this.interiorFov, this.targetInteriorFov, dampLambda, safeDt);

    const alpha = 1 - Math.exp(-dampLambda * safeDt);
    this._targetPos.lerp(this._desiredTargetPos, alpha);

    this.computeCameraGoal(this._desiredCamPos, this._desiredLookAt);
    this._camPos.lerp(this._desiredCamPos, alpha);
    this._lookAtPos.lerp(this._desiredLookAt, alpha);

    this.camera.position.copy(this._camPos);
    this.camera.lookAt(this._lookAtPos);

    const pf = this.getPortraitFactor();
    const desiredFov =
      this.activeCameraView === 'interior'
        ? Math.min(92, this.interiorFov + pf * 12)
        : 48 + pf * 14;
    if (Math.abs(this.camera.fov - desiredFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, desiredFov, dampLambda, safeDt);
      this.camera.updateProjectionMatrix();
    }

    // Keep live OLED dashboard, headlights, and external GLB animations running cleanly in showroom
    if (this.activeVehicleId === 'volvoFH16' && this.volvoTruck) {
      this.volvoTruck.updateVisuals(
        this.showroomTelemetry,
        safeDt,
        nowMs,
        0,
        0,
        0,
        0,
        0,
        0,
        0,
        0.28
      );
    } else if (this.activeVehicleId !== 'volvoFH16') {
      this.trafficHandles.get(this.activeVehicleId)?.update(safeDt);
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.volvoTruck?.dispose();
    this.volvoTruck = null;
    this.volvoRigGroup = null;

    for (const handle of this.trafficHandles.values()) {
      handle.dispose();
    }
    this.trafficHandles.clear();

    for (const d of this.studioDisposables) {
      d.dispose();
    }
    this.studioDisposables.length = 0;
  }
}

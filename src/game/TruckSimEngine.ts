import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { TruckAudioEngine } from './audio';
import { CARGO_SPECS, DELIVERY_CONTRACTS, DIESEL_PRICE_INR, PARKING_CHALLENGES } from './modes';
import {
  createInitialPhysicsState,
  formatGearLabel,
  setAutomaticDriveMode,
  setManualGear,
  setTransmissionMode,
  shiftGearDown,
  shiftGearUp,
  spawnTruckAt,
  stepTruckPhysics,
  TruckPhysicsState,
  VOLVO_TANK_LITERS,
} from './physics';
import { createTrafficSystem, TrafficSystem } from './traffic';
import { createVolvoFH16Truck, TruckVisualRefs } from './truck';
import {
  CameraMode,
  CargoType,
  ControlInput,
  DeliveryContract,
  DriveMode,
  GameMode,
  GameplayOrbitPreset,
  GraphicsQuality,
  LightState,
  MinimapMapData,
  MissionStatus,
  ParkingChallenge,
  SavedDriveSession,
  TransmissionMode,
  TruckColorId,
  TruckTelemetry,
  WeatherType,
} from './types';
import { VehicleAssetLoader, VehicleModelKey } from './vehicleAssetLoader';
import {
  ShowroomCameraView,
  ShowroomStateSnapshot,
  ShowroomVehicleId,
  VehicleShowroomController,
} from './vehicleShowroom';
import { createWeatherSystem, WeatherSystem } from './weather';
import { createIndianMountainWorld, WorldData } from './world';

export interface EngineCallbacks {
  onTelemetry: (telemetry: TruckTelemetry) => void;
  onMissionComplete: (info: {
    mode: GameMode;
    contractId?: string | null;
    title: string;
    reward: number;
    returnBonus?: number;
    fuelExpense?: number;
    xp: number;
    cargoIntegrity: number;
  }) => void;
  onFuelExpense?: (amountRupees: number, liters: number) => void;
  onRefuelComplete?: () => void;
  onShowroomState?: (state: ShowroomStateSnapshot) => void;
  onContextLost?: (lost: boolean) => void;
}

export class TruckSimEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;

  private world: WorldData;
  private vehicleAssetLoader: VehicleAssetLoader;
  private showroom: VehicleShowroomController | null = null;
  private showroomActive = false;
  private maxAniso = 4;
  private currentPaint: TruckColorId = 'crimson';
  private truck: TruckVisualRefs;
  private traffic: TrafficSystem;
  private weatherSys: WeatherSystem;
  private audio: TruckAudioEngine;

  // Live side mirror + wide-angle rear-view backup camera render targets & HUD overlay scene
  private leftMirrorRT: THREE.WebGLRenderTarget;
  private rightMirrorRT: THREE.WebGLRenderTarget;
  private rearCameraRT: THREE.WebGLRenderTarget;
  private mirrorHudScene: THREE.Scene;
  private mirrorHudCam: THREE.OrthographicCamera;
  private mirrorHudLeftMesh: THREE.Mesh;
  private mirrorHudRightMesh: THREE.Mesh;
  private mirrorHudLeftFrame: THREE.Mesh;
  private mirrorHudRightFrame: THREE.Mesh;
  private rearHudFrame: THREE.Mesh;
  private rearHudMesh: THREE.Mesh;
  private rearHudGuideMesh: THREE.Mesh;
  private rearHudGuideTex: THREE.CanvasTexture;
  private showHudMirrors = true;
  private showRearCam = false;
  private resizeObserver: ResizeObserver | null = null;
  private viewportW = 1;
  private viewportH = 1;
  private hudLayoutMetrics = {
    topOffset: 54,
    padX: 12,
    mirrorWidth: 108,
    mirrorHeight: 152,
    rearWidth: 180,
    rearHeight: 101,
  };

  private physics: TruckPhysicsState;
  private input: ControlInput = {
    throttle: 0,
    brake: 0,
    clutch: 0,
    steerLeft: false,
    steerRight: false,
    steerAxis: null,
    horn: false,
  };
  private keys = new Set<string>();

  private lights: LightState = {
    headlights: 0,
    leftIndicator: false,
    rightIndicator: false,
    hazards: false,
    wipers: false,
  };

  private gameMode: GameMode = 'free';
  private cameraMode: CameraMode = 'chase';
  private weather: WeatherType = 'clear';
  private graphicsQuality: GraphicsQuality = 'high';
  private timeOfDay = 10.2; // 10:12 AM sunny Himalayan morning
  private autoCycleTime = true;
  private isDriving = false; // false on title showcase screen, true when playing
  private isPaused = false;
  private isRefueling = false;
  private refuelLiters = 0;
  private refuelCostRupees = 0;
  private playerCash = 35000;
  private pendingFuelCharge = 0;
  private pendingFuelLiters = 0;

  private activeContract: DeliveryContract | null = null;
  private activeParking: ParkingChallenge | null = null;
  private mission: MissionStatus = {
    active: false,
    completed: false,
    failed: false,
    title: 'Free Drive — NH-3 Himalayas',
    subtitle: 'Explore mountain roads, bridges, tunnels & village',
    distanceRemainingM: 0,
    cargoIntegrity: 100,
    timeRemainingSec: 0,
    rewardEarned: 0,
    parkingAlignment: 0,
    parkingHoldProgress: 0,
    checkpointHint: 'Follow NH-3 Mountain Highway',
    stage: 'idle',
    contractId: null,
    cargoType: 'cement',
    cargoLabel: CARGO_SPECS.cement.name,
    cargoWeightTons: CARGO_SPECS.cement.weightTons,
    loadProgress: 0,
    unloadProgress: 0,
    canUnload: false,
    deliveryEarned: 0,
    returnBonusEarned: 0,
    fuelExpenseInSession: 0,
    xpEarned: 0,
    destinationName: 'Himalayan Freight Yard',
  };

  private callbacks: EngineCallbacks;
  private frameId = 0;
  private disposed = false;
  private lastTimeMs = 0;
  private lastTelemetryMs = 0;
  private elapsedSec = 0;
  private mirrorTick = 0;
  private indicatorTimer = 0;
  private indicatorBlinkOn = false;
  private menuOrbitYaw = 0.55;
  private cameraOrbitPreset: GameplayOrbitPreset = 'rear';
  private orbitYawOffset = 0;
  private targetOrbitYawOffset = 0;
  private orbitPitch = 0.26;
  private targetOrbitPitch = 0.26;
  private orbitDist = 17.5;
  private targetOrbitDist = 17.5;
  private orbitAutoSpin = false;
  private chaseZoomScale = 1.0;
  private targetChaseZoomScale = 1.0;
  private cockpitLookYaw = 0;
  private targetCockpitLookYaw = 0;
  private cockpitLookPitch = 0;
  private targetCockpitLookPitch = 0;
  private cockpitFovOffset = 0;
  private targetCockpitFovOffset = 0;
  private smoothedFollowHeading = 0;
  private camBlendTimer = 0;
  private lastKmReported = 0;

  // Reusable math vectors (Zero GC inside render loop)
  private readonly _v1 = new THREE.Vector3();
  private readonly _v2 = new THREE.Vector3();
  private readonly _v3 = new THREE.Vector3();
  private readonly _v4 = new THREE.Vector3();
  private readonly _q1 = new THREE.Quaternion();
  private readonly _followAnchor = new THREE.Vector3();
  private readonly _camPos = new THREE.Vector3(0, 10, 20);
  private readonly _camLook = new THREE.Vector3(0, 4, 0);
  private readonly _beaconTarget = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    callbacks: EngineCallbacks,
    initialPaint: TruckColorId = 'crimson',
    initialQuality: GraphicsQuality = 'high'
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.graphicsQuality = initialQuality;

    // 1. Software WebGL probe (per Three.js skill directive)
    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    // 2. Renderer configuration
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.75));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.autoClear = false;
    const initW = Math.max(
      1,
      Math.round(container.clientWidth) ||
        Math.round(container.getBoundingClientRect().width) ||
        window.innerWidth
    );
    const initH = Math.max(
      1,
      Math.round(container.clientHeight) ||
        Math.round(container.getBoundingClientRect().height) ||
        window.innerHeight
    );
    this.viewportW = initW;
    this.viewportH = initH;
    this.renderer.setSize(initW, initH, false);
    this.renderer.setViewport(0, 0, initW, initH);

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.maxWidth = '100%';
    this.renderer.domElement.style.maxHeight = '100%';
    container.appendChild(this.renderer.domElement);

    // WebGL Context Loss safety
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    // 3. Scene & Mandatory RoomEnvironment PBR Reflections
    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const w = this.viewportW;
    const h = this.viewportH;
    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.18, 950);

    // 4. Live Side Mirrors & Rear-View Backup Camera WebGLRenderTargets
    const mirrorW = this.isSoftwareGl ? 160 : 256;
    const mirrorH = this.isSoftwareGl ? 240 : 384;
    const rearW = this.isSoftwareGl ? 224 : 320;
    const rearH = this.isSoftwareGl ? 126 : 180;
    this.leftMirrorRT = new THREE.WebGLRenderTarget(mirrorW, mirrorH, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
    });
    this.rightMirrorRT = new THREE.WebGLRenderTarget(mirrorW, mirrorH, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
    });
    this.rearCameraRT = new THREE.WebGLRenderTarget(rearW, rearH, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
    });

    // Orthographic HUD quads sampling the EXACT live side mirror & rear camera render targets
    this.mirrorHudScene = new THREE.Scene();
    this.mirrorHudCam = new THREE.OrthographicCamera(0, w, h, 0, -10, 10);

    const makeFlippedQuadGeo = () => {
      const g = new THREE.PlaneGeometry(1, 1);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        uv.setX(i, 1 - uv.getX(i)); // real mirror reflection horizontal flip
      }
      uv.needsUpdate = true;
      return g;
    };

    const frameMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
    this.mirrorHudLeftFrame = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), frameMat);
    this.mirrorHudRightFrame = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), frameMat);
    this.rearHudFrame = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ color: 0x1e293b })
    );

    this.mirrorHudLeftMesh = new THREE.Mesh(
      makeFlippedQuadGeo(),
      new THREE.MeshBasicMaterial({ map: this.leftMirrorRT.texture })
    );
    this.mirrorHudRightMesh = new THREE.Mesh(
      makeFlippedQuadGeo(),
      new THREE.MeshBasicMaterial({ map: this.rightMirrorRT.texture })
    );
    this.rearHudMesh = new THREE.Mesh(
      makeFlippedQuadGeo(),
      new THREE.MeshBasicMaterial({ map: this.rearCameraRT.texture })
    );

    // Crisp transparent distance guide lines overlay for the Rear Backup Camera Monitor
    const guideCanvas = document.createElement('canvas');
    guideCanvas.width = 320;
    guideCanvas.height = 180;
    const gctx = guideCanvas.getContext('2d')!;
    gctx.clearRect(0, 0, 320, 180);
    // Top badge bar
    gctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
    gctx.fillRect(0, 0, 320, 22);
    gctx.fillStyle = '#f8fafc';
    gctx.font = 'bold 11px monospace';
    gctx.fillText('● REAR VIEW CAM', 8, 15);
    gctx.fillStyle = '#38bdf8';
    gctx.textAlign = 'right';
    gctx.fillText('WIDE 84°', 312, 15);
    // Perspective reversing parking guide lines (Green far -> Amber mid -> Red close)
    gctx.lineWidth = 2.5;
    const drawGuideSeg = (y1: number, y2: number, xIn1: number, xIn2: number, color: string) => {
      gctx.strokeStyle = color;
      gctx.beginPath();
      gctx.moveTo(xIn1, y1);
      gctx.lineTo(xIn2, y2);
      gctx.moveTo(320 - xIn1, y1);
      gctx.lineTo(320 - xIn2, y2);
      gctx.moveTo(xIn1, y1);
      gctx.lineTo(xIn1 + 22, y1);
      gctx.moveTo(320 - xIn1, y1);
      gctx.lineTo(320 - xIn1 - 22, y1);
      gctx.stroke();
    };
    drawGuideSeg(92, 120, 96, 78, 'rgba(34, 197, 94, 0.85)');
    drawGuideSeg(122, 148, 76, 56, 'rgba(250, 204, 21, 0.9)');
    drawGuideSeg(150, 174, 54, 34, 'rgba(239, 68, 68, 0.95)');

    this.rearHudGuideTex = new THREE.CanvasTexture(guideCanvas);
    this.rearHudGuideTex.colorSpace = THREE.SRGBColorSpace;
    this.rearHudGuideMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({
        map: this.rearHudGuideTex,
        transparent: true,
        depthWrite: false,
      })
    );

    this.mirrorHudLeftMesh.position.z = 1;
    this.mirrorHudRightMesh.position.z = 1;
    this.rearHudFrame.position.z = 0;
    this.rearHudMesh.position.z = 1;
    this.rearHudGuideMesh.position.z = 2;

    this.mirrorHudScene.add(
      this.mirrorHudLeftFrame,
      this.mirrorHudRightFrame,
      this.mirrorHudLeftMesh,
      this.mirrorHudRightMesh,
      this.rearHudFrame,
      this.rearHudMesh,
      this.rearHudGuideMesh
    );
    this.layoutMirrorHudQuads(w, h);

    // 5. Build World, Reusable GLB/GLTF Loader, Volvo FH16 500 Truck, Traffic, Weather & Audio
    const maxAniso = this.isSoftwareGl ? 1 : Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.maxAniso = maxAniso;
    this.currentPaint = initialPaint;
    this.audio = new TruckAudioEngine();
    this.world = createIndianMountainWorld(maxAniso, this.isSoftwareGl);
    this.scene.add(this.world.worldGroup);

    this.vehicleAssetLoader = new VehicleAssetLoader({
      maxAnisotropy: maxAniso,
      isSoftwareGl: this.isSoftwareGl,
    });

    this.truck = createVolvoFH16Truck(
      maxAniso,
      this.leftMirrorRT.texture,
      this.rightMirrorRT.texture,
      this.isSoftwareGl
    );
    this.truck.setPaintColor(initialPaint);
    this.truck.setCockpitView(false);
    void this.truck.loadExternalModels(this.vehicleAssetLoader);
    this.scene.add(this.truck.tractorGroup);
    this.scene.add(this.truck.trailerGroup);

    this.traffic = createTrafficSystem(this.world, maxAniso, this.vehicleAssetLoader);
    this.scene.add(this.traffic.group);

    this.weatherSys = createWeatherSystem(this.scene, this.isSoftwareGl);
    this.physics = createInitialPhysicsState();
    this.placeTruckOnSpline(6);

    // Apply selected Graphics Quality preset (Low / Medium / High / Ultra)
    this.setGraphicsQuality(this.graphicsQuality, false);

    // Sync initial 3D meshes before first frame
    this.syncTruckTransforms();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Event listeners (including container ResizeObserver + Android orientation & visualViewport changes)
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleResize);
    window.visualViewport?.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(container);
    }

    // Re-sync viewport on the next layout frame (fixes Android WebView immersive bar transition)
    requestAnimationFrame(() => this.handleResize());

    this.lastTimeMs = performance.now();
    this.scheduleNextFrame();
  }

  public getHudLayoutMetrics(): {
    topOffset: number;
    padX: number;
    mirrorWidth: number;
    mirrorHeight: number;
    rearWidth: number;
    rearHeight: number;
  } {
    return { ...this.hudLayoutMetrics };
  }

  public forceResize(): void {
    this.handleResize();
  }

  private getPortraitFactor(): number {
    return THREE.MathUtils.clamp((1.0 - this.camera.aspect) / 0.45, 0, 1);
  }

  private layoutMirrorHudQuads(w: number, h: number): void {
    this.mirrorHudCam.right = w;
    this.mirrorHudCam.top = h;
    this.mirrorHudCam.updateProjectionMatrix();

    const isPortrait = h >= w;
    const border = 3;

    if (isPortrait) {
      // 9:16 Portrait mobile layout: crisp L & R side mirrors tucked cleanly beneath the 2-row top bar
      const mw = Math.max(58, Math.min(86, w * 0.19));
      const mh = Math.min(mw * 1.36, h * 0.165);
      const adjMw = mh / 1.36;
      const padX = Math.max(8, Math.min(12, w * 0.022));
      const topOffset = Math.max(78, Math.min(92, h * 0.115));
      const cy = h - topOffset - mh * 0.5;

      const leftX = padX + adjMw * 0.5;
      const rightX = w - padX - adjMw * 0.5;

      this.mirrorHudLeftMesh.position.set(leftX, cy, 1);
      this.mirrorHudLeftMesh.scale.set(adjMw, mh, 1);
      this.mirrorHudLeftFrame.position.set(leftX, cy, 0);
      this.mirrorHudLeftFrame.scale.set(adjMw + border * 2, mh + border * 2, 1);

      this.mirrorHudRightMesh.position.set(rightX, cy, 1);
      this.mirrorHudRightMesh.scale.set(adjMw, mh, 1);
      this.mirrorHudRightFrame.position.set(rightX, cy, 0);
      this.mirrorHudRightFrame.scale.set(adjMw + border * 2, mh + border * 2, 1);

      // Wide-angle 16:9 Rear-View Backup Camera centered cleanly between L & R mirrors
      const centerAvail = Math.max(110, w - 2 * (padX + adjMw) - 18);
      const rw = Math.min(centerAvail, Math.max(124, w * 0.45));
      const rh = rw * 0.5625;
      const rcy = h - topOffset - rh * 0.5;
      this.rearHudMesh.position.set(w * 0.5, rcy, 1);
      this.rearHudMesh.scale.set(rw, rh, 1);
      this.rearHudGuideMesh.position.set(w * 0.5, rcy, 2);
      this.rearHudGuideMesh.scale.set(rw, rh, 1);
      this.rearHudFrame.position.set(w * 0.5, rcy, 0);
      this.rearHudFrame.scale.set(rw + border * 2, rh + border * 2, 1);

      this.hudLayoutMetrics = {
        topOffset,
        padX,
        mirrorWidth: adjMw,
        mirrorHeight: mh,
        rearWidth: rw,
        rearHeight: rh,
      };
      return;
    }

    // Fallback landscape scaling
    const aspectRatio = 1.42;
    const maxMhByHeight = Math.max(76, h * 0.27);
    const mwByWidth = Math.max(58, Math.min(130, w * 0.105));
    const mh = Math.min(mwByWidth * aspectRatio, maxMhByHeight);
    const mw = Math.max(54, mh / aspectRatio);
    const padX = Math.max(8, Math.min(14, w * 0.012));
    const topOffset = Math.max(48, Math.min(56, h * 0.12));
    const cy = h - topOffset - mh * 0.5;

    const leftX = padX + mw * 0.5;
    const rightX = w - padX - mw * 0.5;

    this.mirrorHudLeftMesh.position.set(leftX, cy, 1);
    this.mirrorHudLeftMesh.scale.set(mw, mh, 1);
    this.mirrorHudLeftFrame.position.set(leftX, cy, 0);
    this.mirrorHudLeftFrame.scale.set(mw + border * 2, mh + border * 2, 1);

    this.mirrorHudRightMesh.position.set(rightX, cy, 1);
    this.mirrorHudRightMesh.scale.set(mw, mh, 1);
    this.mirrorHudRightFrame.position.set(rightX, cy, 0);
    this.mirrorHudRightFrame.scale.set(mw + border * 2, mh + border * 2, 1);

    const maxRhByHeight = Math.max(58, h * 0.21);
    const rwByWidth = Math.max(112, Math.min(230, w * 0.2));
    const rh = Math.min(rwByWidth * 0.5625, maxRhByHeight);
    const rw = rh / 0.5625;
    const rcy = h - topOffset - rh * 0.5;
    this.rearHudMesh.position.set(w * 0.5, rcy, 1);
    this.rearHudMesh.scale.set(rw, rh, 1);
    this.rearHudGuideMesh.position.set(w * 0.5, rcy, 2);
    this.rearHudGuideMesh.scale.set(rw, rh, 1);
    this.rearHudFrame.position.set(w * 0.5, rcy, 0);
    this.rearHudFrame.scale.set(rw + border * 2, rh + border * 2, 1);

    this.hudLayoutMetrics = {
      topOffset,
      padX,
      mirrorWidth: mw,
      mirrorHeight: mh,
      rearWidth: rw,
      rearHeight: rh,
    };
  }

  private placeTruckOnSpline(s: number): void {
    const smp = this.world.getSampleByS(s);
    // Keep left lane (Indian traffic)
    const x = smp.x - smp.rx * 3.2;
    const z = smp.z - smp.rz * 3.2;
    const heading = Math.atan2(-smp.tx, -smp.tz);
    spawnTruckAt(this.physics, x, smp.y, z, heading, 'D');
    this.physics.roadIndexHint = this.world.findClosestRoadSample(x, z).index;
  }

  // ---------------------------------------------------
  // PUBLIC CONTROLS API (Called by React HUD & Menus)
  // ---------------------------------------------------
  public unlockAudio(): void {
    this.audio.unlock();
  }

  public setMuted(muted: boolean): void {
    this.audio.setMuted(muted);
  }

  public setPlayerCash(cash: number): void {
    this.playerCash = Math.max(0, cash);
  }

  public startSession(
    mode: GameMode,
    options?: {
      contractId?: string;
      parkingId?: string;
      cargoType?: CargoType;
      weather?: WeatherType;
      timeOfDay?: number;
      paint?: TruckColorId;
      transmissionMode?: TransmissionMode;
    }
  ): void {
    this.audio.unlock();
    this.gameMode = mode;
    this.isDriving = true;
    this.isPaused = false;
    this.showRearCam = false;
    if (options?.weather) this.weather = options.weather;
    if (typeof options?.timeOfDay === 'number') this.timeOfDay = options.timeOfDay;
    if (options?.paint) this.truck.setPaintColor(options.paint);
    if (options?.transmissionMode) {
      setTransmissionMode(this.physics, options.transmissionMode, this.audio);
    }

    this.physics.airPressureBar = 9.4;
    this.physics.truckDamagePct = 0;
    this.physics.payloadWeightTons = 0;
    this.physics.trailerAttached = true;
    this.truck.trailerGroup.visible = true;
    this.isRefueling = false;
    this.refuelLiters = 0;
    this.refuelCostRupees = 0;
    this.pendingFuelCharge = 0;
    this.pendingFuelLiters = 0;

    // Auto-enable wipers if starting in rain/storm and headlights at night
    this.lights.wipers = this.weather === 'rain' || this.weather === 'storm';
    if (this.timeOfDay < 6.5 || this.timeOfDay > 18.2) {
      this.lights.headlights = 2;
    }

    this.activeContract = null;
    this.activeParking = null;

    if (mode === 'delivery' || mode === 'career') {
      const c =
        DELIVERY_CONTRACTS.find((x) => x.id === options?.contractId) || DELIVERY_CONTRACTS[0];
      const cargoType: CargoType = options?.cargoType ?? c.defaultCargo;
      const spec = CARGO_SPECS[cargoType];
      this.activeContract = c;

      // Stage 1: Blue Volvo FH16 500 starts parked in the Loading Yard with engine OFF
      const lb = this.world.loadingBayPos;
      spawnTruckAt(this.physics, lb.x, lb.y, lb.z, lb.heading, 'D');
      this.physics.engineOn = false;
      this.physics.rpm = 0;
      this.physics.fuelPct = c.startingFuelPct;
      this.physics.payloadWeightTons = 0;
      this.truck.setCargoVisual(cargoType, 0);

      // Exterior walk-up view beside parked truck & loading yard warehouse
      this.resetGameplayCameraDefaults();
      this.cameraMode = 'orbit';
      this.cameraOrbitPreset = 'free';
      this.orbitYawOffset = -0.82;
      this.targetOrbitYawOffset = -0.82;
      this.orbitPitch = 0.2;
      this.targetOrbitPitch = 0.2;
      this.orbitDist = 15.6;
      this.targetOrbitDist = 15.6;
      this.showHudMirrors = true;

      this.mission = {
        active: true,
        completed: false,
        failed: false,
        title: c.title,
        subtitle: `${spec.name} (${spec.weightTons}T) → ${c.destinationName}`,
        distanceRemainingM: Math.round(c.distanceKm * 1000),
        cargoIntegrity: 100,
        timeRemainingSec: c.timeLimitSec,
        rewardEarned: 0,
        parkingAlignment: 0,
        parkingHoldProgress: 0,
        checkpointHint: 'Step 1: Enter the Volvo FH16 driver cabin',
        stage: 'parked_outside',
        contractId: c.id,
        cargoType,
        cargoLabel: spec.name,
        cargoWeightTons: spec.weightTons,
        loadProgress: 0,
        unloadProgress: 0,
        canUnload: false,
        deliveryEarned: 0,
        returnBonusEarned: 0,
        fuelExpenseInSession: 0,
        xpEarned: 0,
        destinationName: c.destinationName,
      };
    } else if (mode === 'parking') {
      this.audio.playEngineStart();
      this.physics.fuelPct = 76;
      this.truck.setCargoVisual(null, 0);
      const p =
        PARKING_CHALLENGES.find((x) => x.id === options?.parkingId) || PARKING_CHALLENGES[0];
      this.activeParking = p;
      spawnTruckAt(
        this.physics,
        p.startOffset.x,
        this.world.yardCenter.y,
        p.startOffset.z,
        p.startOffset.heading,
        p.bayIndex === 1 ? 'R' : 'D'
      );
      this.resetGameplayCameraDefaults();
      this.cameraMode = 'chase';
      this.showHudMirrors = true;
      this.mission = {
        active: true,
        completed: false,
        failed: false,
        title: p.title,
        subtitle: p.description,
        distanceRemainingM: 0,
        cargoIntegrity: 100,
        timeRemainingSec: 180,
        rewardEarned: 0,
        parkingAlignment: 0,
        parkingHoldProgress: 0,
        checkpointHint: 'Align inside yellow bay & come to a full stop',
        stage: 'delivering',
        contractId: null,
        cargoType: 'cement',
        cargoLabel: 'Standard Semi-Trailer',
        cargoWeightTons: 20,
        loadProgress: 100,
        unloadProgress: 0,
        canUnload: false,
        deliveryEarned: 0,
        returnBonusEarned: 0,
        fuelExpenseInSession: 0,
        xpEarned: 0,
        destinationName: p.title,
      };
    } else {
      // Free Drive — spawn cleanly on NH-3 right ahead of the IndianOil Diesel Station Entrance & Signs!
      this.audio.playEngineStart();
      this.physics.fuelPct = 76;
      this.truck.setCargoVisual(null, 0);
      this.placeTruckOnSpline(6);
      this.resetGameplayCameraDefaults();
      this.cameraMode = 'cockpit';
      this.showHudMirrors = true;
      this.mission = {
        active: false,
        completed: false,
        failed: false,
        title: 'Free Drive — NH-3 Himalayas',
        subtitle: 'Explore mountain passes, Sutlej bridge, Atal tunnel & village',
        distanceRemainingM: 0,
        cargoIntegrity: 100,
        timeRemainingSec: 0,
        rewardEarned: 0,
        parkingAlignment: 0,
        parkingHoldProgress: 0,
        checkpointHint: 'Open Himalayan Highway',
        stage: 'idle',
        contractId: null,
        cargoType: 'cement',
        cargoLabel: 'Box Trailer',
        cargoWeightTons: 18,
        loadProgress: 0,
        unloadProgress: 0,
        canUnload: false,
        deliveryEarned: 0,
        returnBonusEarned: 0,
        fuelExpenseInSession: 0,
        xpEarned: 0,
        destinationName: 'NH-3 Himalayas',
      };
    }

    this.truck.setCockpitView(this.isDriving && this.cameraMode === 'cockpit');
    this.syncTruckTransforms();
    this.snapCameraImmediate();
    this.emitTelemetry(performance.now());
  }

  // Interactive Career Mission Stage Controls
  public enterCabin(): void {
    this.audio.unlock();
    if (!this.mission.active || this.mission.stage !== 'parked_outside') return;
    this.audio.playGearShift(false, false);
    this.mission.stage = 'in_cabin_engine_off';
    this.mission.checkpointHint = 'Step 2: Press Start Engine to ignite Volvo D16K 500 HP';
    this.setCameraMode('cockpit');
    this.emitTelemetry(performance.now());
  }

  public startTruckEngine(): void {
    this.audio.unlock();
    if (!this.physics.engineOn) {
      this.physics.engineOn = true;
      this.physics.rpm = 650;
      this.audio.playEngineStart();
    }
    if (this.mission.active && this.mission.stage === 'in_cabin_engine_off') {
      this.mission.stage = 'select_cargo';
      this.mission.checkpointHint = 'Step 3: Choose cargo & start forklift loading';
    }
    this.emitTelemetry(performance.now());
  }

  public toggleEngine(): void {
    this.audio.unlock();
    if (this.mission.active && this.mission.stage === 'in_cabin_engine_off') {
      this.startTruckEngine();
      return;
    }
    if (this.mission.active && this.mission.stage === 'parked_outside') {
      return;
    }
    if (this.physics.engineOn) {
      this.physics.engineOn = false;
      this.audio.playAirBrakeHiss(0.24);
    } else {
      this.physics.engineOn = true;
      this.physics.rpm = 650;
      this.audio.playEngineStart();
    }
    this.emitTelemetry(performance.now());
  }

  public selectCargoType(cargo: CargoType): void {
    this.audio.unlock();
    if (!this.mission.active || this.mission.stage !== 'select_cargo') return;
    const spec = CARGO_SPECS[cargo];
    this.mission.cargoType = cargo;
    this.mission.cargoLabel = spec.name;
    this.mission.cargoWeightTons = spec.weightTons;
    this.mission.subtitle = `${spec.name} (${spec.weightTons}T) → ${this.mission.destinationName}`;
    this.truck.setCargoVisual(cargo, 0);
    this.emitTelemetry(performance.now());
  }

  public beginCargoLoading(): void {
    this.audio.unlock();
    if (!this.mission.active || this.mission.stage !== 'select_cargo') return;
    this.mission.stage = 'loading';
    this.mission.loadProgress = 0;
    this.mission.checkpointHint = `Forklift loading ${this.mission.cargoLabel} onto trailer...`;
    // Smoothly frame the warehouse, 3D workers & forklift loading the flatbed trailer
    this.cameraMode = 'orbit';
    this.cameraOrbitPreset = 'free';
    this.truck.setCockpitView(false);
    this._camPos.copy(this.camera.position);
    this.camBlendTimer = 0.7;
    this.targetOrbitYawOffset = -1.08;
    this.targetOrbitPitch = 0.28;
    this.targetOrbitDist = 17.5;
    this.audio.playAirBrakeHiss(0.28);
    this.emitTelemetry(performance.now());
  }

  public beginCargoUnloading(): void {
    this.audio.unlock();
    if (!this.mission.active || this.mission.stage !== 'ready_to_unload') return;
    this.mission.stage = 'unloading';
    this.mission.canUnload = false;
    this.mission.unloadProgress = 0;
    this.mission.checkpointHint = `Unloading ${this.mission.cargoLabel} at ${this.mission.destinationName}...`;
    // Frame the destination depot forklift & worker unloading the trailer
    this.cameraMode = 'orbit';
    this.cameraOrbitPreset = 'free';
    this.truck.setCockpitView(false);
    this._camPos.copy(this.camera.position);
    this.camBlendTimer = 0.7;
    this.targetOrbitYawOffset = 1.05;
    this.targetOrbitPitch = 0.26;
    this.targetOrbitDist = 16.5;
    this.audio.playAirBrakeHiss(0.32);
    this.emitTelemetry(performance.now());
  }

  public returnToMenu(): void {
    this.isDriving = false;
    this.isPaused = false;
    this.showRearCam = false;
    this.input.throttle = 0;
    this.input.brake = 0;
    this.input.clutch = 0;
    this.input.steerLeft = false;
    this.input.steerRight = false;
    this.input.steerAxis = null;
    this.input.horn = false;
    this.truck.setCargoVisual(null, 0);
    this.truck.setCockpitView(false);
    this.placeTruckOnSpline(6);
    this.syncTruckTransforms();
  }

  public setPaused(paused: boolean): void {
    this.isPaused = paused;
  }

  public setControlInput(partial: Partial<ControlInput>): void {
    this.audio.unlock();
    Object.assign(this.input, partial);
  }

  public toggleReverse(): void {
    this.audio.unlock();
    const next: DriveMode = this.physics.driveMode === 'R' ? 'D' : 'R';
    setAutomaticDriveMode(this.physics, next, this.audio);
    this.emitTelemetry(performance.now());
  }

  public setDriveMode(mode: DriveMode): void {
    this.audio.unlock();
    setAutomaticDriveMode(this.physics, mode, this.audio);
    this.emitTelemetry(performance.now());
  }

  public shiftUp(): void {
    this.audio.unlock();
    shiftGearUp(this.physics, this.audio);
    this.emitTelemetry(performance.now());
  }

  public shiftDown(): void {
    this.audio.unlock();
    shiftGearDown(this.physics, this.audio);
    this.emitTelemetry(performance.now());
  }

  public setGear(targetGear: number): void {
    this.audio.unlock();
    setManualGear(this.physics, targetGear, this.audio);
    this.emitTelemetry(performance.now());
  }

  public setTransmissionMode(mode: TransmissionMode): void {
    this.audio.unlock();
    setTransmissionMode(this.physics, mode, this.audio);
    this.emitTelemetry(performance.now());
  }

  public toggleTransmissionMode(): TransmissionMode {
    const next: TransmissionMode =
      this.physics.transmissionMode === 'manual' ? 'auto' : 'manual';
    this.setTransmissionMode(next);
    return next;
  }

  public toggleRearCamera(): boolean {
    this.showRearCam = !this.showRearCam;
    this.emitTelemetry(performance.now());
    return this.showRearCam;
  }

  public getShowRearCamera(): boolean {
    return this.showRearCam;
  }

  public emergencyRefuel(): void {
    if (this.physics.fuelPct >= 8) return;
    this.physics.fuelPct = 28;
    this.physics.engineOn = true;
    this.audio.playEngineStart();
    this.emitTelemetry(performance.now());
  }

  public getSavedDriveSnapshot(): SavedDriveSession {
    return {
      version: 1,
      savedAt: Date.now(),
      mode: this.gameMode,
      contractId: this.activeContract?.id ?? null,
      parkingId: this.activeParking?.id ?? null,
      x: this.physics.x,
      y: this.physics.y,
      z: this.physics.z,
      heading: this.physics.heading,
      trailerX: this.physics.trailerX,
      trailerY: this.physics.trailerY,
      trailerZ: this.physics.trailerZ,
      trailerHeading: this.physics.trailerHeading,
      trailerAttached: this.physics.trailerAttached,
      fuelPct: this.physics.fuelPct,
      odometerKm: this.physics.odometerKm,
      transmissionMode: this.physics.transmissionMode,
      gear: this.physics.gear,
      weather: this.weather,
      timeOfDay: this.timeOfDay,
      cameraMode: this.cameraMode,
      zoneName: this.physics.zoneName,
      cargoIntegrity: this.mission.cargoIntegrity,
      timeRemainingSec: this.mission.timeRemainingSec,
    };
  }

  public resumeSavedSession(saved: SavedDriveSession, paint?: TruckColorId): void {
    this.startSession(saved.mode, {
      contractId: saved.contractId ?? undefined,
      parkingId: saved.parkingId ?? undefined,
      weather: saved.weather,
      timeOfDay: saved.timeOfDay,
      paint,
      transmissionMode: saved.transmissionMode,
    });

    // Restore exact saved truck & trailer coordinates, fuel, odometer, gearbox, and mission state
    spawnTruckAt(
      this.physics,
      saved.x,
      saved.y,
      saved.z,
      saved.heading,
      saved.gear < 0 ? 'R' : 'D'
    );
    this.physics.trailerX = saved.trailerX;
    this.physics.trailerY = saved.trailerY;
    this.physics.trailerZ = saved.trailerZ;
    this.physics.trailerHeading = saved.trailerHeading;
    this.physics.trailerAttached = saved.trailerAttached;
    this.truck.trailerGroup.visible = saved.trailerAttached;
    this.physics.fuelPct = Math.max(4, saved.fuelPct);
    this.physics.odometerKm = saved.odometerKm;
    this.lastKmReported = saved.odometerKm;
    this.physics.gear = saved.gear;
    this.physics.driveMode = saved.gear < 0 ? 'R' : 'D';
    this.physics.roadIndexHint = this.world.findClosestRoadSample(saved.x, saved.z).index;

    if (this.mission.active) {
      this.mission.cargoIntegrity = Math.max(20, Math.min(100, saved.cargoIntegrity));
      this.mission.timeRemainingSec = Math.max(25, saved.timeRemainingSec);
      if (this.activeContract) {
        const cargo: CargoType = saved.cargoType ?? this.activeContract.defaultCargo;
        const spec = CARGO_SPECS[cargo];
        this.mission.cargoType = cargo;
        this.mission.cargoLabel = spec.name;
        this.mission.cargoWeightTons = spec.weightTons;
        this.mission.stage = 'delivering';
        this.mission.loadProgress = 100;
        this.physics.engineOn = true;
        this.physics.payloadWeightTons = spec.weightTons;
        this.truck.setCargoVisual(cargo, 100);
      }
    }

    this.setCameraMode(saved.cameraMode);
    this.syncTruckTransforms();
    this.snapCameraImmediate();
    this.emitTelemetry(performance.now());
  }

  private static closestAngle(current: number, target: number): number {
    let diff = (target - current) % (Math.PI * 2);
    if (diff > Math.PI) diff -= Math.PI * 2;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff;
  }

  private resetGameplayCameraDefaults(): void {
    this.cameraOrbitPreset = 'rear';
    this.orbitYawOffset = 0;
    this.targetOrbitYawOffset = 0;
    this.orbitPitch = 0.25;
    this.targetOrbitPitch = 0.25;
    const baseDist = this.physics.trailerAttached ? 18.0 : 12.0;
    this.orbitDist = baseDist;
    this.targetOrbitDist = baseDist;
    this.orbitAutoSpin = false;
    this.chaseZoomScale = 1.0;
    this.targetChaseZoomScale = 1.0;
    this.cockpitLookYaw = 0;
    this.targetCockpitLookYaw = 0;
    this.cockpitLookPitch = 0;
    this.targetCockpitLookPitch = 0;
    this.cockpitFovOffset = 0;
    this.targetCockpitFovOffset = 0;
    this.smoothedFollowHeading = this.physics.heading;
  }

  public cycleCamera(): void {
    const order: CameraMode[] = ['cockpit', 'chase', 'side', 'orbit', 'hood'];
    const next = order[(order.indexOf(this.cameraMode) + 1) % order.length];
    this.setCameraMode(next);
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    if (mode !== 'orbit') {
      this.orbitAutoSpin = false;
    }
    if (mode === 'cockpit') {
      this.targetCockpitLookYaw = 0;
      this.targetCockpitLookPitch = 0;
    }
    this.truck.setCockpitView(this.isDriving && this.cameraMode === 'cockpit');
    this._camPos.copy(this.camera.position);
    this.camBlendTimer = 0.55;
    this.emitTelemetry(performance.now());
  }

  public setGameplayOrbitPreset(preset: GameplayOrbitPreset): void {
    const attached = this.physics.trailerAttached;
    const enteringFromNonOrbit = this.cameraMode !== 'orbit';
    this.cameraMode = 'orbit';
    this.cameraOrbitPreset = preset;
    this.truck.setCockpitView(false);

    if (enteringFromNonOrbit) {
      this._camPos.copy(this.camera.position);
      this.camBlendTimer = 0.55;
    }

    if (preset === 'front') {
      this.targetOrbitYawOffset = TruckSimEngine.closestAngle(this.orbitYawOffset, Math.PI);
      this.targetOrbitPitch = 0.16;
      this.targetOrbitDist = attached ? 15.5 : 10.5;
      this.orbitAutoSpin = false;
    } else if (preset === 'rear') {
      this.targetOrbitYawOffset = TruckSimEngine.closestAngle(this.orbitYawOffset, 0);
      this.targetOrbitPitch = 0.24;
      this.targetOrbitDist = attached ? 18.5 : 12.0;
      this.orbitAutoSpin = false;
    } else if (preset === 'left') {
      this.targetOrbitYawOffset = TruckSimEngine.closestAngle(this.orbitYawOffset, -Math.PI / 2);
      this.targetOrbitPitch = 0.17;
      this.targetOrbitDist = attached ? 20.5 : 12.8;
      this.orbitAutoSpin = false;
    } else if (preset === 'right') {
      this.targetOrbitYawOffset = TruckSimEngine.closestAngle(this.orbitYawOffset, Math.PI / 2);
      this.targetOrbitPitch = 0.17;
      this.targetOrbitDist = attached ? 20.5 : 12.8;
      this.orbitAutoSpin = false;
    } else if (preset === 'top') {
      this.targetOrbitYawOffset = TruckSimEngine.closestAngle(this.orbitYawOffset, 0);
      this.targetOrbitPitch = 1.38;
      this.targetOrbitDist = attached ? 25.5 : 16.5;
      this.orbitAutoSpin = false;
    } else if (preset === 'bottom') {
      this.targetOrbitYawOffset = TruckSimEngine.closestAngle(this.orbitYawOffset, 0.58);
      this.targetOrbitPitch = -0.14;
      this.targetOrbitDist = attached ? 13.0 : 9.2;
      this.orbitAutoSpin = false;
    } else if (preset === 'fullOrbit') {
      this.targetOrbitPitch = 0.25;
      this.targetOrbitDist = attached ? 19.5 : 13.0;
      this.orbitAutoSpin = true;
    } else {
      this.orbitAutoSpin = false;
    }

    this.emitTelemetry(performance.now());
  }

  public pinchGameplayZoom(scaleRatio: number): void {
    if (!Number.isFinite(scaleRatio) || scaleRatio <= 0) return;
    if (this.cameraMode === 'orbit') {
      this.targetOrbitDist = THREE.MathUtils.clamp(this.targetOrbitDist / scaleRatio, 6.2, 32.0);
    } else if (this.cameraMode === 'chase' || this.cameraMode === 'side') {
      this.targetChaseZoomScale = THREE.MathUtils.clamp(
        this.targetChaseZoomScale / scaleRatio,
        0.58,
        1.75
      );
    } else {
      // Cockpit / Hood smooth optical FOV zoom
      const fovDelta = (1 - scaleRatio) * 34;
      this.targetCockpitFovOffset = THREE.MathUtils.clamp(
        this.targetCockpitFovOffset + fovDelta,
        -20,
        16
      );
    }
  }

  public zoomGameplayCamera(direction: 'in' | 'out'): void {
    const ratio = direction === 'in' ? 1.18 : 1 / 1.18;
    this.pinchGameplayZoom(ratio);
    this.emitTelemetry(performance.now());
  }

  public resetGameplayCameraLook(): void {
    if (this.cameraMode === 'cockpit' || this.cameraMode === 'hood') {
      this.targetCockpitLookYaw = 0;
      this.targetCockpitLookPitch = 0;
      this.targetCockpitFovOffset = 0;
    } else if (this.cameraMode === 'chase' || this.cameraMode === 'side') {
      this.targetChaseZoomScale = 1.0;
    } else {
      this.setGameplayOrbitPreset('rear');
      return;
    }
    this.emitTelemetry(performance.now());
  }

  private getGameplayZoomPct(): number {
    if (this.cameraMode === 'orbit') {
      const baseDist = this.physics.trailerAttached ? 18.0 : 12.0;
      return Math.round((baseDist / Math.max(0.1, this.targetOrbitDist)) * 100);
    }
    if (this.cameraMode === 'chase' || this.cameraMode === 'side') {
      return Math.round((1 / Math.max(0.1, this.targetChaseZoomScale)) * 100);
    }
    return Math.round((68 / Math.max(36, 68 + this.targetCockpitFovOffset)) * 100);
  }

  public getVehicleAssetStatus(): Record<VehicleModelKey, 'external' | 'fallback'> {
    return this.vehicleAssetLoader.getAssetStatus();
  }

  public toggleHudMirrors(): boolean {
    this.showHudMirrors = !this.showHudMirrors;
    this.emitTelemetry(performance.now());
    return this.showHudMirrors;
  }

  public getShowHudMirrors(): boolean {
    return this.showHudMirrors;
  }

  public cycleHeadlights(): void {
    this.lights.headlights = ((this.lights.headlights + 1) % 3) as 0 | 1 | 2;
  }

  public toggleLeftIndicator(): void {
    this.lights.hazards = false;
    this.lights.leftIndicator = !this.lights.leftIndicator;
    if (this.lights.leftIndicator) this.lights.rightIndicator = false;
  }

  public toggleRightIndicator(): void {
    this.lights.hazards = false;
    this.lights.rightIndicator = !this.lights.rightIndicator;
    if (this.lights.rightIndicator) this.lights.leftIndicator = false;
  }

  public toggleHazards(): void {
    this.lights.hazards = !this.lights.hazards;
    if (this.lights.hazards) {
      this.lights.leftIndicator = false;
      this.lights.rightIndicator = false;
    }
  }

  public toggleWipers(): void {
    this.lights.wipers = !this.lights.wipers;
  }

  public setWeather(w: WeatherType): void {
    this.weather = w;
    if (w === 'rain' || w === 'storm') this.lights.wipers = true;
    else this.lights.wipers = false;
  }

  public setTimeOfDay(hour: number, autoCycle = false): void {
    this.timeOfDay = ((hour % 24) + 24) % 24;
    this.autoCycleTime = autoCycle;
    if (this.timeOfDay < 6.2 || this.timeOfDay > 18.4) {
      if (this.lights.headlights === 0) this.lights.headlights = 2;
    }
  }

  public setTruckPaint(paint: TruckColorId): void {
    this.currentPaint = paint;
    this.truck.setPaintColor(paint);
    this.showroom?.setTruckPaint(paint);
  }

  // ---------------------------------------------------
  // 360-DEGREE VEHICLE SHOWROOM VIEWER API
  // ---------------------------------------------------
  public openShowroom(vehicleId: ShowroomVehicleId = 'volvoFH16'): ShowroomStateSnapshot {
    if (!this.showroom) {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.showroom = new VehicleShowroomController({
        environment: this.scene.environment,
        maxAnisotropy: this.maxAniso,
        isSoftwareGl: this.isSoftwareGl,
        assetLoader: this.vehicleAssetLoader,
        initialPaint: this.currentPaint,
        width: w,
        height: h,
        onStateChange: (state) => this.callbacks.onShowroomState?.(state),
      });
    }
    this.showroomActive = true;
    this.showroom.setTruckPaint(this.currentPaint);
    this.showroom.selectVehicle(vehicleId, true);
    const snap = this.showroom.getState();
    this.callbacks.onShowroomState?.(snap);
    return snap;
  }

  public closeShowroom(): void {
    this.showroomActive = false;
  }

  public selectShowroomVehicle(vehicleId: ShowroomVehicleId): void {
    this.showroom?.selectVehicle(vehicleId);
  }

  public setShowroomCameraView(view: ShowroomCameraView): void {
    this.showroom?.setCameraView(view);
  }

  public dragShowroom(dx: number, dy: number): void {
    this.showroom?.rotateBy(dx, dy);
  }

  public pinchShowroom(scaleRatio: number): void {
    this.showroom?.zoomByPinchRatio(scaleRatio);
  }

  public zoomShowroom(direction: 'in' | 'out'): void {
    this.showroom?.zoomStep(direction);
  }

  public setShowroomAutoRotate(enabled: boolean): void {
    this.showroom?.setAutoRotate(enabled);
  }

  public resetShowroomView(): void {
    this.showroom?.resetView();
  }

  public getShowroomState(): ShowroomStateSnapshot | null {
    return this.showroom?.getState() ?? null;
  }

  public toggleTrailerAttached(): void {
    if (this.activeContract || this.activeParking) return; // keep trailer attached during missions
    if (Math.abs(this.physics.speedMs) > 1.2) return;
    this.physics.trailerAttached = !this.physics.trailerAttached;
    this.truck.trailerGroup.visible = this.physics.trailerAttached;
    if (this.physics.trailerAttached) {
      const backX = Math.sin(this.physics.heading);
      const backZ = Math.cos(this.physics.heading);
      this.physics.trailerX = this.physics.x + backX * 2.35;
      this.physics.trailerY = this.physics.y;
      this.physics.trailerZ = this.physics.z + backZ * 2.35;
      this.physics.trailerHeading = this.physics.heading;
    }
    this.audio.playAirBrakeHiss(0.35);
  }

  public setGraphicsQuality(quality: GraphicsQuality, emit = true): void {
    this.graphicsQuality = quality;
    const dpr = window.devicePixelRatio || 1;
    let targetDpr = 1;
    let shadowsOn = false;
    let mirrorW = 160;
    let mirrorH = 240;
    let exposure = 1.08;

    if (!this.isSoftwareGl) {
      if (quality === 'low') {
        targetDpr = 1;
        shadowsOn = false;
        mirrorW = 128;
        mirrorH = 192;
        exposure = 1.04;
      } else if (quality === 'medium') {
        targetDpr = Math.min(dpr, 1.25);
        shadowsOn = true;
        mirrorW = 192;
        mirrorH = 288;
        exposure = 1.07;
      } else if (quality === 'high') {
        targetDpr = Math.min(dpr, 1.65);
        shadowsOn = true;
        mirrorW = 256;
        mirrorH = 384;
        exposure = 1.09;
      } else {
        // ultra
        targetDpr = Math.min(dpr, 2.0);
        shadowsOn = true;
        mirrorW = 320;
        mirrorH = 480;
        exposure = 1.12;
      }
    }

    this.renderer.setPixelRatio(targetDpr);
    this.renderer.shadowMap.enabled = shadowsOn;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.toneMappingExposure = exposure;

    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h, false);
    this.layoutMirrorHudQuads(w, h);
    this.leftMirrorRT.setSize(mirrorW, mirrorH);
    this.rightMirrorRT.setSize(mirrorW, mirrorH);
    const rearW = this.isSoftwareGl ? 224 : quality === 'low' ? 224 : quality === 'ultra' ? 400 : 320;
    const rearH = Math.round(rearW * 0.5625);
    this.rearCameraRT.setSize(rearW, rearH);

    this.world.applyQuality(quality);
    this.weatherSys.applyQuality(quality, this.isSoftwareGl);

    if (emit) {
      this.emitTelemetry(performance.now());
    }
  }

  public getGraphicsQuality(): GraphicsQuality {
    return this.graphicsQuality;
  }

  public getMinimapData(): MinimapMapData {
    return this.world.minimapData;
  }

  public getTrafficPositions(): { x: number; z: number }[] {
    return this.traffic.agents.map((a) => ({ x: a.worldX, z: a.worldZ }));
  }

  public refuelNow(): void {
    // Bring slowly rolling truck to a gentle halt at the pump so progressive refueling runs smoothly
    if (Math.abs(this.physics.speedMs) < 3.5) {
      this.physics.speedMs = 0;
    }
    this.audio.playAirBrakeHiss(0.28);
  }

  public resetTruckOnRoad(): void {
    if (this.activeParking) {
      const p = this.activeParking;
      spawnTruckAt(
        this.physics,
        p.startOffset.x,
        this.world.yardCenter.y,
        p.startOffset.z,
        p.startOffset.heading,
        p.bayIndex === 1 ? 'R' : 'D'
      );
    } else {
      const closest = this.world.findClosestRoadSample(
        this.physics.x,
        this.physics.z,
        this.physics.roadIndexHint
      );
      this.placeTruckOnSpline(closest.sample.s);
    }
    this.syncTruckTransforms();
    this.snapCameraImmediate();
  }

  public dragOrbit(dx: number, dy: number): void {
    if (!this.isDriving) return;

    if (this.cameraMode === 'cockpit') {
      // Smooth 360-degree interior head look-around inside the Volvo FH16 500 cab
      this.targetCockpitLookYaw -= dx * 0.0056;
      this.targetCockpitLookPitch = THREE.MathUtils.clamp(
        this.targetCockpitLookPitch - dy * 0.0044,
        -0.52,
        0.62
      );
      return;
    }

    // Seamlessly transition Chase / Side / Hood into 360° Free-Look Orbit with zero camera jump
    if (this.cameraMode !== 'orbit') {
      this.computeRigAnchor(this._v4);
      const relX = this.camera.position.x - this._v4.x;
      const relY = this.camera.position.y - this._v4.y;
      const relZ = this.camera.position.z - this._v4.z;
      const dist = THREE.MathUtils.clamp(Math.hypot(relX, relY, relZ), 6.5, 30.0);
      const worldYaw = Math.atan2(relX, relZ);
      const horiz = Math.hypot(relX, relZ);
      const pitch = THREE.MathUtils.clamp(Math.atan2(relY, Math.max(0.01, horiz)), -0.14, 1.42);

      let yawOff = worldYaw - this.smoothedFollowHeading;
      while (yawOff > Math.PI) yawOff -= Math.PI * 2;
      while (yawOff < -Math.PI) yawOff += Math.PI * 2;

      this.orbitYawOffset = yawOff;
      this.targetOrbitYawOffset = yawOff;
      this.orbitPitch = pitch;
      this.targetOrbitPitch = pitch;
      this.orbitDist = dist;
      this.targetOrbitDist = dist;
      this.cameraMode = 'orbit';
      this.cameraOrbitPreset = 'free';
      this.orbitAutoSpin = false;
      this.truck.setCockpitView(false);
    } else if (this.orbitAutoSpin || this.cameraOrbitPreset !== 'free') {
      this.orbitAutoSpin = false;
      this.cameraOrbitPreset = 'free';
    }

    this.targetOrbitYawOffset -= dx * 0.0068;
    this.targetOrbitPitch = THREE.MathUtils.clamp(
      this.targetOrbitPitch + dy * 0.0052,
      -0.16,
      1.44
    );
  }

  public getAndClearDeltaKm(): number {
    const delta = Math.max(0, this.physics.odometerKm - this.lastKmReported);
    this.lastKmReported = this.physics.odometerKm;
    return delta;
  }

  // ---------------------------------------------------
  // INPUT MERGING (KEYBOARD + TOUCH)
  // ---------------------------------------------------
  private getMergedInput(): ControlInput {
    const kGas = this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0;
    const kBrake = this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0;
    const kClutch = this.keys.has('KeyC') ? 1 : 0;
    const kLeft = this.keys.has('KeyA') || this.keys.has('ArrowLeft');
    const kRight = this.keys.has('KeyD') || this.keys.has('ArrowRight');
    const kHorn = this.keys.has('KeyH');

    return {
      throttle: Math.max(this.input.throttle, kGas),
      brake: Math.max(this.input.brake, kBrake),
      clutch: Math.max(this.input.clutch, kClutch),
      steerLeft: this.input.steerLeft || kLeft,
      steerRight: this.input.steerRight || kRight,
      steerAxis: kLeft || kRight ? null : this.input.steerAxis,
      horn: this.input.horn || kHorn,
    };
  }

  // ---------------------------------------------------
  // SIMULATION & RENDER LOOP (Software-WebGL Safe)
  // ---------------------------------------------------
  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 70);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.disposed) return;

    // Auto-sync WebGL viewport whenever container size settles (Android WebView / dvh / orientation)
    const cw = Math.round(this.container.clientWidth || window.innerWidth);
    const ch = Math.round(this.container.clientHeight || window.innerHeight);
    if (cw > 0 && ch > 0 && (cw !== this.viewportW || ch !== this.viewportH)) {
      this.handleResize();
    }

    const nowMs = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastTimeMs) / 1000));
    this.lastTimeMs = nowMs;

    // Dedicated 360-degree Vehicle Showroom render mode (pauses driving loop cleanly)
    if (this.showroomActive && this.showroom) {
      this.showroom.update(dt, nowMs);
      this.renderer.setRenderTarget(null);
      this.renderer.setScissorTest(false);
      this.renderer.setViewport(0, 0, this.viewportW, this.viewportH);
      this.renderer.clear();
      this.renderer.render(this.showroom.scene, this.showroom.camera);
      this.scheduleNextFrame();
      return;
    }

    if (!this.isPaused) {
      this.elapsedSec += dt;

      // Dynamic Day/Night cycle progression
      if (this.autoCycleTime) {
        this.timeOfDay = (this.timeOfDay + dt * 0.085) % 24;
      }

      // Indicator blink timer & relay tick-tock audio
      const anyInd =
        this.lights.leftIndicator || this.lights.rightIndicator || this.lights.hazards;
      if (anyInd) {
        this.indicatorTimer += dt;
        if (this.indicatorTimer >= 0.42) {
          this.indicatorTimer = 0;
          this.indicatorBlinkOn = !this.indicatorBlinkOn;
          if (this.isDriving) this.audio.playIndicatorTick(this.indicatorBlinkOn);
        }
      } else {
        this.indicatorBlinkOn = false;
        this.indicatorTimer = 0;
      }

      // Weather & Atmosphere update
      this._v1.set(this.physics.x, this.physics.y, this.physics.z);
      const envState = this.weatherSys.update(
        dt,
        this.timeOfDay,
        this.weather,
        this._v1,
        this.scene
      );
      this.world.setNightMode(envState.nightFactor);
      this.world.setRoadWetness(envState.wetness);
      this.world.updateEnvironment(
        dt,
        this.elapsedSec,
        this.physics.x,
        this.physics.y,
        this.physics.z
      );

      // Update AI Traffic
      this.traffic.update(dt, this.physics.x, this.physics.z, envState.nightFactor);

      // Step Truck Physics (lock drivetrain during yard boarding, cargo selection, forklift loading & unloading)
      const drivingLocked =
        this.mission.active &&
        (this.mission.stage === 'parked_outside' ||
          this.mission.stage === 'in_cabin_engine_off' ||
          this.mission.stage === 'select_cargo' ||
          this.mission.stage === 'loading' ||
          this.mission.stage === 'unloading');

      const mergedInput: ControlInput =
        this.isDriving && !drivingLocked
          ? this.getMergedInput()
          : {
              throttle: 0,
              brake: 1,
              clutch: 0,
              steerLeft: false,
              steerRight: false,
              steerAxis: null,
              horn: this.isDriving ? this.getMergedInput().horn : false,
            };

      const wetGrip = this.weather === 'storm' ? 0.74 : this.weather === 'rain' ? 0.84 : 1.0;
      const stepRes = stepTruckPhysics(
        this.physics,
        mergedInput,
        dt,
        this.world,
        this.traffic.agents,
        this.audio,
        wetGrip
      );

      // Animate Loading Yard Forklift, Yard Workers & Destination Unloading Forklifts
      this.world.updateYardAnimation(
        dt,
        this.elapsedSec,
        this.mission.active && this.mission.stage === 'loading',
        this.mission.loadProgress,
        this.mission.cargoType,
        this.activeContract?.id ?? null,
        this.mission.active && this.mission.stage === 'unloading',
        this.mission.unloadProgress
      );

      // Progressive IndianOil Highway Diesel Refueling with Real Game-Money Deduction (₹90/L)
      if (this.isDriving) {
        const dxPump = Math.abs(this.physics.x - this.world.refuelPosition.x);
        const dzPump = Math.abs(this.physics.z - this.world.refuelPosition.z);
        const inFuelBay = dxPump < 6.4 && dzPump < 11.8;
        const stoppedAtPump = inFuelBay && Math.abs(this.physics.speedMs) < 1.8;
        if (stoppedAtPump && this.physics.fuelPct < 99.85 && this.playerCash >= 1) {
          this.isRefueling = true;
          const desiredPct = Math.min(100 - this.physics.fuelPct, dt * 11.5);
          const maxAffordableLiters = this.playerCash / DIESEL_PRICE_INR;
          const actualLiters = Math.min(desiredPct * 6.0, maxAffordableLiters);
          const actualPct = actualLiters / 6.0;
          const stepCost = actualLiters * DIESEL_PRICE_INR;

          if (actualLiters > 0.001) {
            this.physics.fuelPct = Math.min(100, this.physics.fuelPct + actualPct);
            this.refuelLiters += actualLiters;
            this.refuelCostRupees += stepCost;
            this.mission.fuelExpenseInSession += stepCost;
            this.playerCash = Math.max(0, this.playerCash - stepCost);
            this.pendingFuelCharge += stepCost;
            this.pendingFuelLiters += actualLiters;
            if (this.pendingFuelCharge >= 90) {
              const bill = Math.round(this.pendingFuelCharge);
              const lts = this.pendingFuelLiters;
              this.pendingFuelCharge = 0;
              this.pendingFuelLiters = 0;
              this.callbacks.onFuelExpense?.(bill, lts);
            }
          }

          if (this.physics.fuelPct >= 99.92 || this.playerCash < 1) {
            if (this.physics.fuelPct >= 99.92) this.physics.fuelPct = 100;
            this.isRefueling = false;
            if (this.pendingFuelCharge >= 1) {
              const bill = Math.round(this.pendingFuelCharge);
              const lts = this.pendingFuelLiters;
              this.pendingFuelCharge = 0;
              this.pendingFuelLiters = 0;
              this.callbacks.onFuelExpense?.(bill, lts);
            }
            this.audio.playAirBrakeHiss(0.36);
            this.callbacks.onRefuelComplete?.();
          }
        } else {
          if (this.isRefueling && this.pendingFuelCharge >= 1) {
            const bill = Math.round(this.pendingFuelCharge);
            const lts = this.pendingFuelLiters;
            this.pendingFuelCharge = 0;
            this.pendingFuelLiters = 0;
            this.callbacks.onFuelExpense?.(bill, lts);
          }
          this.isRefueling = false;
          if (dxPump > 12 || dzPump > 18) {
            this.refuelLiters = 0;
            this.refuelCostRupees = 0;
          }
        }

        // Update Mission / Career / Delivery / Parking Objectives
        this.updateMissionLogic(dt, stepRes.impactDamage);
      } else {
        this.isRefueling = false;
        this.world.updateBeacon(null, this.elapsedSec, false);
      }

      // Apply transforms to 3D Volvo tractor & semi-trailer
      this.syncTruckTransforms();

      const telemetry = this.buildTelemetry(mergedInput);
      this.truck.updateVisuals(
        telemetry,
        dt,
        nowMs,
        stepRes.wheelSpinDelta,
        this.physics.suspPitch,
        this.physics.suspRoll,
        this.physics.suspBounce,
        mergedInput.brake,
        mergedInput.throttle,
        this.physics.heading,
        envState.nightFactor,
        this.physics.wheelSuspOffsets
      );

      // Continuous procedural Volvo D16K inline-6 diesel, VEB+ engine brake, turbo, reverse beep, horn, rain, and tire audio
      this.audio.updateContinuous(
        this.physics.rpm,
        mergedInput.throttle,
        this.physics.engineOn && this.isDriving,
        mergedInput.horn && this.isDriving,
        this.isDriving ? envState.rainIntensity : 0,
        this.isDriving ? Math.abs(this.physics.speedMs) * 3.6 : 0,
        envState.wetness,
        this.physics.engineBrakeActive && this.isDriving,
        this.physics.gear < 0 && this.isDriving
      );

      // Update Main Camera
      this.updateCamera(dt);

      // Emit throttled telemetry (~18Hz) to React HUD
      if (nowMs - this.lastTelemetryMs > 55) {
        this.lastTelemetryMs = nowMs;
        this.callbacks.onTelemetry(telemetry);
      }
    }

    // ---------------------------------------------------
    // RENDER PASSES: LIVE SIDE MIRRORS + REAR CAMERA + MAIN SCENE + HUD MONITORS
    // ---------------------------------------------------
    this.renderFrame();
    this.scheduleNextFrame();
  }

  private renderFrame(): void {
    const rearCamActive = this.isDriving && (this.showRearCam || this.physics.gear < 0);
    const renderMirrors = this.isDriving && (this.cameraMode === 'cockpit' || this.showHudMirrors);

    // 1. Render Live Left/Right Side Mirrors & Rear-View Backup Camera into RenderTargets
    if (renderMirrors || rearCamActive) {
      this.mirrorTick++;
      this.truck.tractorGroup.updateMatrixWorld(true);
      this.truck.trailerGroup.updateMatrixWorld(true);

      if (renderMirrors) {
        const doLeft = !this.isSoftwareGl || this.mirrorTick % 2 === 0;
        const doRight = !this.isSoftwareGl || this.mirrorTick % 2 === 1;

        this.truck.leftMirrorGlass.visible = false;
        this.truck.rightMirrorGlass.visible = false;

        if (doLeft) {
          this.renderer.setRenderTarget(this.leftMirrorRT);
          this.renderer.clear();
          this.renderer.render(this.scene, this.truck.leftMirrorCamera);
        }
        if (doRight) {
          this.renderer.setRenderTarget(this.rightMirrorRT);
          this.renderer.clear();
          this.renderer.render(this.scene, this.truck.rightMirrorCamera);
        }

        this.truck.leftMirrorGlass.visible = true;
        this.truck.rightMirrorGlass.visible = true;
      }

      if (rearCamActive && (!this.isSoftwareGl || this.mirrorTick % 2 === 0)) {
        const activeRearCam = this.physics.trailerAttached
          ? this.truck.rearCamera
          : this.truck.tractorRearCamera;
        this.renderer.setRenderTarget(this.rearCameraRT);
        this.renderer.clear();
        this.renderer.render(this.scene, activeRearCam);
      }

      this.renderer.setRenderTarget(null);
    }

    // 2. Render Main 3D Viewport (explicitly reset full viewport & scissor for Android WebGL drivers)
    this.renderer.setRenderTarget(null);
    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, this.viewportW, this.viewportH);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);

    // 3. Render Live Side Mirrors & Rear-View Backup Camera HUD Overlays
    if (this.isDriving && (this.showHudMirrors || rearCamActive)) {
      this.mirrorHudLeftFrame.visible = this.showHudMirrors;
      this.mirrorHudRightFrame.visible = this.showHudMirrors;
      this.mirrorHudLeftMesh.visible = this.showHudMirrors;
      this.mirrorHudRightMesh.visible = this.showHudMirrors;

      this.rearHudFrame.visible = rearCamActive;
      this.rearHudMesh.visible = rearCamActive;
      this.rearHudGuideMesh.visible = rearCamActive;

      this.renderer.setViewport(0, 0, this.viewportW, this.viewportH);
      this.renderer.clearDepth();
      this.renderer.render(this.mirrorHudScene, this.mirrorHudCam);
    }
  }

  private syncTruckTransforms(): void {
    this.truck.tractorGroup.position.set(this.physics.x, this.physics.y, this.physics.z);
    this.truck.tractorGroup.rotation.set(this.physics.pitch, this.physics.heading, 0, 'YXZ');

    this.truck.trailerGroup.position.set(
      this.physics.trailerX,
      this.physics.trailerY,
      this.physics.trailerZ
    );
    this.truck.trailerGroup.rotation.set(
      this.physics.trailerPitch,
      this.physics.trailerHeading,
      0,
      'YXZ'
    );
  }

  private computeRigAnchor(out: THREE.Vector3): THREE.Vector3 {
    // Center exterior camera smoothly on tractor + trailer rig so full Volvo FH16 stays framed
    const backShift = this.physics.trailerAttached ? 2.55 : 0.35;
    const h = this.physics.trailerAttached
      ? TruckSimEngine.closestAngle(this.physics.heading, this.physics.trailerHeading) * 0.35 +
        this.physics.heading * 0.65
      : this.physics.heading;
    out.set(
      this.physics.x + Math.sin(h) * backShift,
      this.physics.y + 2.15,
      this.physics.z + Math.cos(h) * backShift
    );
    return out;
  }

  /**
   * Anti-clipping safety clamp for all exterior gameplay cameras (Chase, Side-Follow, 360° Orbit).
   * Prevents camera from intersecting road asphalt, mountain terrain, bridges, petrol station
   * canopy/shop/pillars, toll booths, or Atal Rock Tunnel walls & ceiling.
   */
  private clampExteriorCameraSafe(pos: THREE.Vector3, anchor: THREE.Vector3): void {
    const ground = this.world.getGroundHeightAt(pos.x, pos.z, this.physics.roadIndexHint);

    // 1. Keep strictly above road / bridge / yard / mountain terrain
    const minGroundY = ground.height + 0.52;
    if (pos.y < minGroundY) {
      pos.y = minGroundY;
    }

    // 2. Prevent clipping into petrol station shop, pillars, pump islands, or toll booths
    const plaza = this.world.resolvePlazaCollision(pos.x, pos.z, 0.9);
    if (plaza.hit) {
      pos.x = plaza.x;
      pos.z = plaza.z;
    }

    // 3. Avoid slicing right through the petrol station canopy roof slab (y ~ 5.6..7.2m)
    const pumpDx = Math.abs(pos.x - this.world.refuelPosition.x);
    const pumpDz = Math.abs(pos.z - this.world.refuelPosition.z);
    if (pumpDx < 9.5 && pumpDz < 13.5) {
      const canopyBaseY = this.world.refuelPosition.y;
      if (pos.y > canopyBaseY + 5.15 && pos.y < canopyBaseY + 7.4) {
        pos.y = pos.y < canopyBaseY + 6.2 ? canopyBaseY + 5.15 : canopyBaseY + 7.45;
      }
    }

    // 4. Keep cleanly inside all 3 Mountain Tunnel arches (9.5m radius, 10m crown) without clipping
    const truckSmp = this.world.samples[this.physics.roadIndexHint];
    if (ground.roadSample.isTunnel || truckSmp?.isTunnel) {
      const smp = ground.roadSample.isTunnel ? ground.roadSample : truckSmp;
      pos.y = Math.min(pos.y, smp.y + 6.8);
      const dx = pos.x - smp.x;
      const dz = pos.z - smp.z;
      const lat = dx * smp.rx + dz * smp.rz;
      const maxLat = 6.8;
      if (Math.abs(lat) > maxLat) {
        const pull = Math.sign(lat) * (Math.abs(lat) - maxLat);
        pos.x -= smp.rx * pull;
        pos.z -= smp.rz * pull;
      }
    }

    // Ensure camera never collapses onto the anchor point
    if (pos.distanceToSquared(anchor) < 12.25) {
      this._v3.subVectors(pos, anchor);
      if (this._v3.lengthSq() < 0.001) {
        this._v3.set(0, 1, 1);
      }
      this._v3.normalize().multiplyScalar(3.5);
      pos.copy(anchor).add(this._v3);
      if (pos.y < minGroundY) pos.y = minGroundY;
    }
  }

  private snapCameraImmediate(): void {
    this.camBlendTimer = 0;
    this.truck.tractorGroup.updateMatrixWorld(true);
    this.smoothedFollowHeading = this.physics.heading;
    this.computeRigAnchor(this._followAnchor);

    const pf = this.getPortraitFactor();
    const distBoost = 1 + pf * 0.42;

    if (this.cameraMode === 'cockpit') {
      // Right-hand-drive Volvo FH16 driver eye-level position inside cab
      this._v1.set(0.52, 2.5, -0.76);
      this.truck.cabSuspensionGroup.localToWorld(this._v1);
      this._camPos.copy(this._v1);

      this._v2.set(0.46, 2.28 - pf * 0.12, -24);
      this.truck.cabSuspensionGroup.localToWorld(this._v2);
      this._camLook.copy(this._v2);
      this.camera.fov = 68 + pf * 14;
      this.camera.updateProjectionMatrix();
    } else if (this.cameraMode === 'hood') {
      this._v1.set(0, 3.18, -2.05);
      this.truck.cabSuspensionGroup.localToWorld(this._v1);
      this._camPos.copy(this._v1);
      this._v2.set(0, 2.55 - pf * 0.15, -26);
      this.truck.cabSuspensionGroup.localToWorld(this._v2);
      this._camLook.copy(this._v2);
      this.camera.fov = 64 + pf * 14;
      this.camera.updateProjectionMatrix();
    } else if (this.cameraMode === 'side') {
      const rightX = Math.cos(this.physics.heading);
      const rightZ = -Math.sin(this.physics.heading);
      const fwdX = -Math.sin(this.physics.heading);
      const fwdZ = -Math.cos(this.physics.heading);
      const sideDist = (this.physics.trailerAttached ? 14.5 : 10.5) * distBoost;
      this._camPos.set(
        this._followAnchor.x + rightX * sideDist + fwdX * 1.8,
        this._followAnchor.y + 1.85 + pf * 0.7,
        this._followAnchor.z + rightZ * sideDist + fwdZ * 1.8
      );
      this.clampExteriorCameraSafe(this._camPos, this._followAnchor);
      this._camLook.set(this._followAnchor.x, this._followAnchor.y - pf * 0.75, this._followAnchor.z);
      this.camera.fov = 56 + pf * 15;
      this.camera.updateProjectionMatrix();
    } else if (this.cameraMode === 'orbit') {
      const worldYaw = this.smoothedFollowHeading + this.orbitYawOffset;
      const effDist = this.orbitDist * distBoost;
      const horiz = Math.cos(this.orbitPitch) * effDist;
      this._camPos.set(
        this._followAnchor.x + Math.sin(worldYaw) * horiz,
        this._followAnchor.y + Math.sin(this.orbitPitch) * effDist,
        this._followAnchor.z + Math.cos(worldYaw) * horiz
      );
      this.clampExteriorCameraSafe(this._camPos, this._followAnchor);
      this._camLook.set(this._followAnchor.x, this._followAnchor.y - pf * 0.75, this._followAnchor.z);
      this.camera.fov = 58 + pf * 15;
      this.camera.updateProjectionMatrix();
    } else {
      const backX = Math.sin(this.physics.heading);
      const backZ = Math.cos(this.physics.heading);
      const dist = (this.physics.trailerAttached ? 17.5 : 11.5) * this.chaseZoomScale * distBoost;
      this._camPos.set(
        this.physics.x + backX * dist,
        this.physics.y + (this.physics.trailerAttached ? 6.4 : 4.8) * (1 + pf * 0.16),
        this.physics.z + backZ * dist
      );
      this.clampExteriorCameraSafe(this._camPos, this._followAnchor);
      this._camLook.set(this.physics.x, this.physics.y + 2.4 - pf * 1.1, this.physics.z);
      this.camera.fov = 60 + pf * 15;
      this.camera.updateProjectionMatrix();
    }
    this.camera.position.copy(this._camPos);
    this.camera.lookAt(this._camLook);
  }

  private updateCamera(dt: number): void {
    this.truck.tractorGroup.updateMatrixWorld(true);
    if (this.camBlendTimer > 0) {
      this.camBlendTimer = Math.max(0, this.camBlendTimer - dt);
    }

    const pf = this.getPortraitFactor();
    const distBoost = 1 + pf * 0.42;

    if (!this.isDriving) {
      // Cinematic Title Showcase Orbit framing the complete Volvo FH16 500 cleanly in the upper window of 9:16 portrait
      this.menuOrbitYaw += dt * 0.22;
      const r = 13.8 + pf * 8.4;
      this._camPos.set(
        this.physics.x + Math.sin(this.menuOrbitYaw) * r,
        this.physics.y + 4.4 + pf * 1.4 + Math.sin(this.menuOrbitYaw * 0.5) * 0.55,
        this.physics.z + Math.cos(this.menuOrbitYaw) * r
      );
      this._camLook.set(this.physics.x, this.physics.y + 2.1 - pf * 3.1, this.physics.z + 0.8);
      this.camera.position.copy(this._camPos);
      this.camera.lookAt(this._camLook);
      const menuFov = 60 + pf * 14;
      if (Math.abs(this.camera.fov - menuFov) > 0.1) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, menuFov, 6, dt);
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    // Smoothly track combined tractor+trailer anchor & heading (eliminates vibration & shaking)
    this.computeRigAnchor(this._v4);
    this._followAnchor.lerp(this._v4, 1 - Math.exp(-14 * dt));

    const rawFollowHeading = this.physics.trailerAttached
      ? this.physics.heading +
        (TruckSimEngine.closestAngle(this.physics.heading, this.physics.trailerHeading) -
          this.physics.heading) *
          0.32
      : this.physics.heading;
    const wrappedHeadingTarget = TruckSimEngine.closestAngle(
      this.smoothedFollowHeading,
      rawFollowHeading
    );
    this.smoothedFollowHeading = THREE.MathUtils.damp(
      this.smoothedFollowHeading,
      wrappedHeadingTarget,
      6.5,
      dt
    );

    // Smoothly damp zoom & interior look parameters
    this.chaseZoomScale = THREE.MathUtils.damp(this.chaseZoomScale, this.targetChaseZoomScale, 8, dt);
    this.cockpitFovOffset = THREE.MathUtils.damp(
      this.cockpitFovOffset,
      this.targetCockpitFovOffset,
      8,
      dt
    );

    if (this.cameraMode === 'cockpit') {
      // First-person RHD Volvo FH16 driver seat with 360° finger-swipe cab free-look & smooth zoom
      this.cockpitLookYaw = THREE.MathUtils.damp(
        this.cockpitLookYaw,
        this.targetCockpitLookYaw,
        12,
        dt
      );
      this.cockpitLookPitch = THREE.MathUtils.damp(
        this.cockpitLookPitch,
        this.targetCockpitLookPitch,
        12,
        dt
      );

      this._v1.set(0.52, 2.5, -0.76);
      this.truck.cabSuspensionGroup.localToWorld(this._v1);

      // Compute driver look ray in cab-local space (subtle steering glance when facing forward)
      const forwardWeight = Math.max(0, Math.cos(this.cockpitLookYaw));
      const lookYaw = this.cockpitLookYaw - this.physics.steerNorm * 0.1 * forwardWeight;
      const lookPitch = this.cockpitLookPitch - (0.014 + pf * 0.018) * forwardWeight;
      const cosP = Math.cos(lookPitch);
      const localLookX = -Math.sin(lookYaw) * cosP * 22;
      const localLookY = Math.sin(lookPitch) * 22;
      const localLookZ = -Math.cos(lookYaw) * cosP * 22;

      this._v2.set(0.52 + localLookX, 2.5 + localLookY, -0.76 + localLookZ);
      this.truck.cabSuspensionGroup.localToWorld(this._v2);

      if (this.camBlendTimer > 0 && this._camPos.distanceToSquared(this._v1) > 0.0004) {
        this._camPos.lerp(this._v1, 1 - Math.exp(-12 * dt));
      } else {
        this.camBlendTimer = 0;
        this._camPos.copy(this._v1);
      }
      this.camera.position.copy(this._camPos);
      this._camLook.lerp(this._v2, 1 - Math.exp(-18 * dt));
      this.camera.lookAt(this._camLook);

      const targetFov = THREE.MathUtils.clamp(
        68 + pf * 14 + this.cockpitFovOffset + Math.min(7, Math.abs(this.physics.speedMs) * 0.24),
        48,
        96
      );
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
      this.camera.updateProjectionMatrix();
    } else if (this.cameraMode === 'hood') {
      this._v1.set(0, 3.16, -2.02);
      this.truck.cabSuspensionGroup.localToWorld(this._v1);
      this._v2.set(this.physics.steerNorm * 1.8, 2.45 - pf * 0.18, -24);
      this.truck.cabSuspensionGroup.localToWorld(this._v2);

      if (this.camBlendTimer > 0 && this._camPos.distanceToSquared(this._v1) > 0.0004) {
        this._camPos.lerp(this._v1, 1 - Math.exp(-12 * dt));
      } else {
        this.camBlendTimer = 0;
        this._camPos.copy(this._v1);
      }
      this.camera.position.copy(this._camPos);
      this._camLook.lerp(this._v2, 1 - Math.exp(-15 * dt));
      this.camera.lookAt(this._camLook);

      const targetFov = THREE.MathUtils.clamp(64 + pf * 14 + this.cockpitFovOffset, 46, 92);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
      this.camera.updateProjectionMatrix();
    } else if (this.cameraMode === 'side') {
      // Cinematic Side-Follow Camera gliding beside the moving Volvo FH16 500 + trailer
      const h = this.smoothedFollowHeading;
      const rightX = Math.cos(h);
      const rightZ = -Math.sin(h);
      const fwdX = -Math.sin(h);
      const fwdZ = -Math.cos(h);
      const baseSideDist =
        (this.physics.trailerAttached ? 15.2 : 10.6) * this.chaseZoomScale * distBoost;
      const speedLead = THREE.MathUtils.clamp(this.physics.speedMs * 0.14, -2.0, 3.2);
      const sideHeight =
        (this.physics.trailerAttached ? 2.1 : 1.55) * Math.sqrt(this.chaseZoomScale) + pf * 0.7;

      this._v1.set(
        this._followAnchor.x + rightX * baseSideDist + fwdX * (1.8 + speedLead),
        this._followAnchor.y + sideHeight,
        this._followAnchor.z + rightZ * baseSideDist + fwdZ * (1.8 + speedLead)
      );
      this.clampExteriorCameraSafe(this._v1, this._followAnchor);

      const blendRate = this.camBlendTimer > 0 ? 10 : 7.5;
      this._camPos.lerp(this._v1, 1 - Math.exp(-blendRate * dt));
      this._v2.set(
        this._followAnchor.x + fwdX * (1.2 + speedLead * 0.45),
        this._followAnchor.y - 0.15 - pf * 0.85,
        this._followAnchor.z + fwdZ * (1.2 + speedLead * 0.45)
      );
      this._camLook.lerp(this._v2, 1 - Math.exp(-10 * dt));
      this.camera.position.copy(this._camPos);
      this.camera.lookAt(this._camLook);

      const targetFov = 55 + pf * 15 + Math.min(7, Math.abs(this.physics.speedMs) * 0.22);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
      this.camera.updateProjectionMatrix();
    } else if (this.cameraMode === 'orbit') {
      // Full 360-Degree Gameplay Free-Look / Preset Orbit Tracking Moving Truck Smoothly
      if (this.orbitAutoSpin) {
        this.targetOrbitYawOffset += dt * 0.48;
      }

      this.orbitYawOffset = THREE.MathUtils.damp(
        this.orbitYawOffset,
        this.targetOrbitYawOffset,
        10.5,
        dt
      );
      this.orbitPitch = THREE.MathUtils.damp(this.orbitPitch, this.targetOrbitPitch, 10.5, dt);
      this.orbitDist = THREE.MathUtils.damp(this.orbitDist, this.targetOrbitDist, 9.5, dt);

      const worldYaw = this.smoothedFollowHeading + this.orbitYawOffset;
      const effDist = this.orbitDist * distBoost;
      const horiz = Math.cos(this.orbitPitch) * effDist;
      const anchorY =
        this.cameraOrbitPreset === 'bottom'
          ? this._followAnchor.y - 0.2
          : this._followAnchor.y;

      this._v1.set(
        this._followAnchor.x + Math.sin(worldYaw) * horiz,
        anchorY + Math.sin(this.orbitPitch) * effDist,
        this._followAnchor.z + Math.cos(worldYaw) * horiz
      );
      this.clampExteriorCameraSafe(this._v1, this._followAnchor);

      const posRate = this.camBlendTimer > 0 ? 10 : 14;
      this._camPos.lerp(this._v1, 1 - Math.exp(-posRate * dt));
      this._v2.set(
        this._followAnchor.x,
        (this.cameraOrbitPreset === 'bottom' ? this._followAnchor.y + 0.15 : this._followAnchor.y) -
          pf * 0.75,
        this._followAnchor.z
      );
      this._camLook.lerp(this._v2, 1 - Math.exp(-14 * dt));
      this.camera.position.copy(this._camPos);
      this.camera.lookAt(this._camLook);

      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 58 + pf * 15, 6, dt);
      this.camera.updateProjectionMatrix();
    } else {
      // Smooth Damped Third-Person Exterior Chase Camera framed to keep the complete Volvo FH16 500 above portrait HUD controls
      const dist = (this.physics.trailerAttached ? 17.5 : 11.5) * this.chaseZoomScale * distBoost;
      const height =
        (this.physics.trailerAttached ? 6.4 : 4.8) *
        (0.45 + 0.55 * this.chaseZoomScale) *
        (1 + pf * 0.16);

      this._v1.set(
        this.physics.x + Math.sin(this.smoothedFollowHeading) * dist,
        this.physics.y + height,
        this.physics.z + Math.cos(this.smoothedFollowHeading) * dist
      );
      this.clampExteriorCameraSafe(this._v1, this._followAnchor);

      const blendRate = this.camBlendTimer > 0 ? 10 : 7.0;
      this._camPos.lerp(this._v1, 1 - Math.exp(-blendRate * dt));
      this._v2.set(
        this.physics.x - Math.sin(this.physics.heading) * 4.5,
        this.physics.y + 2.4 - pf * 1.15,
        this.physics.z - Math.cos(this.physics.heading) * 4.5
      );
      this._camLook.lerp(this._v2, 1 - Math.exp(-10 * dt));
      this.camera.position.copy(this._camPos);
      this.camera.lookAt(this._camLook);

      const targetFov = 58 + pf * 15 + Math.min(10, Math.abs(this.physics.speedMs) * 0.35);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  private updateMissionLogic(dt: number, impactDamage: number): void {
    if (!this.mission.active || this.mission.completed || this.mission.failed) {
      this.world.updateBeacon(null, this.elapsedSec, this.isRefueling);
      return;
    }

    if (this.activeContract) {
      const stg = this.mission.stage;

      // Stages 1-3: Parked outside, Inside cabin (engine off), Selecting cargo (no timer countdown yet)
      if (stg === 'parked_outside' || stg === 'in_cabin_engine_off' || stg === 'select_cargo') {
        this.world.updateBeacon(null, this.elapsedSec, this.isRefueling);
        return;
      }

      // Stage 4: Animated Forklift Loading (0% -> 100%)
      if (stg === 'loading') {
        this.world.updateBeacon(null, this.elapsedSec, this.isRefueling);
        this.mission.loadProgress = Math.min(100, this.mission.loadProgress + dt * 13.8);
        this.truck.setCargoVisual(this.mission.cargoType, this.mission.loadProgress);
        this.physics.payloadWeightTons =
          (this.mission.cargoWeightTons * this.mission.loadProgress) / 100;

        if (this.mission.loadProgress >= 100) {
          this.mission.loadProgress = 100;
          this.physics.payloadWeightTons = this.mission.cargoWeightTons;
          this.mission.stage = 'delivering';
          this.mission.checkpointHint = `GPS Active — Drive out via IndianOil & NH-3 to ${this.activeContract.destinationName}`;
          this.audio.playAirBrakeHiss(0.46);
          this.setCameraMode('cockpit');
        }
        return;
      }

      // Stage 6: Animated Cargo Unloading at Destination Depot (0% -> 100%)
      if (stg === 'unloading') {
        const depot = this.world.deliveryDepots.find((d) => d.contractId === this.activeContract!.id);
        if (depot) {
          this._beaconTarget.set(depot.x, depot.y, depot.z);
          this.world.updateBeacon(this._beaconTarget, this.elapsedSec, this.isRefueling);
        }
        this.mission.unloadProgress = Math.min(100, this.mission.unloadProgress + dt * 18.5);
        const remainingPct = Math.max(0, 100 - this.mission.unloadProgress);
        this.truck.setCargoVisual(this.mission.cargoType, remainingPct);
        this.physics.payloadWeightTons = (this.mission.cargoWeightTons * remainingPct) / 100;

        if (this.mission.unloadProgress >= 100) {
          this.mission.unloadProgress = 100;
          this.physics.payloadWeightTons = 0;
          this.truck.setCargoVisual(this.mission.cargoType, 0);

          const spec = CARGO_SPECS[this.mission.cargoType];
          const deliveryPay = Math.round(
            this.activeContract.reward *
              spec.rateMultiplier *
              (0.68 + (this.mission.cargoIntegrity / 100) * 0.32)
          );
          this.mission.deliveryEarned = deliveryPay;
          this.mission.rewardEarned = deliveryPay;
          this.mission.stage = 'returning';
          // Add extra time for the return-to-base journey so driver can refuel & cruise back safely
          this.mission.timeRemainingSec = Math.max(this.mission.timeRemainingSec, 260);
          this.mission.checkpointHint =
            'Cargo Unloaded! Follow Return GPS back to Base Garage (+Return Bonus)';
          this.audio.playAirBrakeHiss(0.5);
          this.setCameraMode('cockpit');
        }
        return;
      }

      // Driving stages: Delivering, Ready to Unload, Returning to Base
      if (impactDamage > 0.5) {
        if (stg === 'delivering' || stg === 'ready_to_unload') {
          this.mission.cargoIntegrity = Math.max(
            0,
            this.mission.cargoIntegrity - impactDamage * 1.25
          );
        }
      }

      this.mission.timeRemainingSec = Math.max(0, this.mission.timeRemainingSec - dt);
      if (this.mission.timeRemainingSec <= 0) {
        this.mission.failed = true;
        this.mission.failReason = 'Delivery schedule expired on the Himalayan route.';
        return;
      }
      if ((stg === 'delivering' || stg === 'ready_to_unload') && this.mission.cargoIntegrity <= 15) {
        this.mission.failed = true;
        this.mission.failReason = 'Cargo severely damaged from collisions.';
        return;
      }

      if (stg === 'delivering' || stg === 'ready_to_unload') {
        const depot = this.world.deliveryDepots.find((d) => d.contractId === this.activeContract!.id);
        const targetSmp = this.world.getSampleByS(this.activeContract.targetS);
        const tx = depot ? depot.x : targetSmp.x;
        const ty = depot ? depot.y : targetSmp.y;
        const tz = depot ? depot.z : targetSmp.z;
        this._beaconTarget.set(tx, ty, tz);
        this.world.updateBeacon(this._beaconTarget, this.elapsedSec, this.isRefueling);

        const directDist = Math.hypot(this.physics.x - tx, this.physics.z - tz);
        const currS = this.world.samples[this.physics.roadIndexHint]?.s ?? 0;
        let splineDist = this.activeContract.targetS - currS;
        if (splineDist < -this.world.totalLength * 0.5) splineDist += this.world.totalLength;
        if (splineDist < 0) splineDist = directDist;
        this.mission.distanceRemainingM =
          Math.min(directDist, splineDist) < 75 ? directDist : splineDist;

        if (directDist < 18.5) {
          if (Math.abs(this.physics.speedMs) < 1.8) {
            this.mission.stage = 'ready_to_unload';
            this.mission.canUnload = true;
            this.mission.checkpointHint = 'Parked in Delivery Zone — Tap UNLOAD CARGO!';
          } else {
            this.mission.stage = 'delivering';
            this.mission.canUnload = false;
            this.mission.checkpointHint = 'Inside Delivery Zone — Apply Brakes to stop & unload!';
          }
        } else {
          this.mission.stage = 'delivering';
          this.mission.canUnload = false;
          if (this.physics.fuelPct < 22) {
            this.mission.checkpointHint = 'LOW DIESEL! Stop at IndianOil Station to refuel';
          } else {
            this.mission.checkpointHint = `Follow GPS along NH-3 → ${this.activeContract.destinationName}`;
          }
        }
      } else if (stg === 'returning') {
        const base = this.world.loadingBayPos;
        this._beaconTarget.set(base.x, base.y, base.z);
        this.world.updateBeacon(this._beaconTarget, this.elapsedSec, this.isRefueling);

        const directDist = Math.hypot(this.physics.x - base.x, this.physics.z - base.z);
        this.mission.distanceRemainingM = directDist;

        if (directDist < 15.5) {
          this.mission.checkpointHint = 'Inside Starting Garage — Stop truck to finish mission!';
          if (Math.abs(this.physics.speedMs) < 1.8) {
            const retBonus = this.activeContract.returnBonus;
            const totalPay = this.mission.deliveryEarned + retBonus;
            const xpGain = Math.round(totalPay / 22);
            this.mission.returnBonusEarned = retBonus;
            this.mission.rewardEarned = totalPay;
            this.mission.xpEarned = xpGain;
            this.mission.stage = 'completed';
            this.mission.completed = true;
            this.mission.checkpointHint = 'Mission Complete! Next career job unlocked.';
            this.audio.playAirBrakeHiss(0.55);
            this.callbacks.onMissionComplete({
              mode: this.gameMode,
              contractId: this.activeContract.id,
              title: this.activeContract.title,
              reward: totalPay,
              returnBonus: retBonus,
              fuelExpense: Math.round(this.mission.fuelExpenseInSession),
              xp: xpGain,
              cargoIntegrity: Math.round(this.mission.cargoIntegrity),
            });
          }
        } else if (this.physics.fuelPct < 20) {
          this.mission.checkpointHint = 'LOW DIESEL! Refuel at IndianOil before entering Garage';
        } else {
          this.mission.checkpointHint = 'Return to Base Garage (Himalayan Freight Yard)';
        }
      }
    } else if (this.activeParking) {
      if (impactDamage > 0.5) {
        this.mission.cargoIntegrity = Math.max(0, this.mission.cargoIntegrity - impactDamage * 1.4);
      }
      this.mission.timeRemainingSec = Math.max(0, this.mission.timeRemainingSec - dt);
      if (this.mission.timeRemainingSec <= 0) {
        this.mission.failed = true;
        this.mission.failReason = 'Parking timer expired.';
        return;
      }

      const bay = this.world.parkingBays[this.activeParking.bayIndex];
      this._beaconTarget.set(bay.x, bay.y, bay.z);
      this.world.updateBeacon(this._beaconTarget, this.elapsedSec, this.isRefueling);

      const rigCenterX =
        this.physics.trailerX + Math.sin(this.physics.trailerHeading) * 3.4;
      const rigCenterZ =
        this.physics.trailerZ + Math.cos(this.physics.trailerHeading) * 3.4;

      const dx = rigCenterX - bay.x;
      const dz = rigCenterZ - bay.z;
      const dist = Math.hypot(dx, dz);
      this.mission.distanceRemainingM = dist;

      const angleDiff = (a: number, b: number) => {
        let d = a - b;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        return Math.abs(d);
      };

      const hErr = angleDiff(this.physics.heading, bay.heading);
      const tErr = angleDiff(this.physics.trailerHeading, bay.heading);

      const posScore = THREE.MathUtils.clamp(1 - dist / 14, 0, 1);
      const angScore = THREE.MathUtils.clamp(1 - (hErr + tErr) / 1.4, 0, 1);
      const alignPct = Math.round(posScore * 65 + angScore * 35);
      this.mission.parkingAlignment = alignPct;

      const isAligned = dist < 3.6 && hErr < 0.28 && tErr < 0.32;
      const isStopped = Math.abs(this.physics.speedMs) < 0.6;

      if (isAligned && isStopped) {
        this.mission.checkpointHint = 'Perfect alignment! Holding position...';
        this.mission.parkingHoldProgress = Math.min(1, this.mission.parkingHoldProgress + dt / 1.6);
        if (this.mission.parkingHoldProgress >= 1) {
          this.mission.completed = true;
          this.mission.stage = 'completed';
          this.mission.rewardEarned = this.activeParking.reward;
          this.mission.xpEarned = Math.round(this.activeParking.reward / 20);
          this.audio.playAirBrakeHiss(0.45);
          this.callbacks.onMissionComplete({
            mode: 'parking',
            title: this.activeParking.title,
            reward: this.activeParking.reward,
            xp: this.mission.xpEarned,
            cargoIntegrity: Math.round(this.mission.cargoIntegrity),
          });
        }
      } else {
        this.mission.parkingHoldProgress = Math.max(0, this.mission.parkingHoldProgress - dt * 0.8);
        if (isAligned && !isStopped) {
          this.mission.checkpointHint = 'Aligned! Apply Brake to come to a complete stop';
        } else {
          this.mission.checkpointHint = 'Guide tractor & trailer squarely into yellow bay';
        }
      }
    }
  }

  private buildTelemetry(mergedInput: ControlInput): TruckTelemetry {
    let trailerAngle = this.physics.heading - this.physics.trailerHeading;
    while (trailerAngle > Math.PI) trailerAngle -= Math.PI * 2;
    while (trailerAngle < -Math.PI) trailerAngle += Math.PI * 2;

    const dxPump = Math.abs(this.physics.x - this.world.refuelPosition.x);
    const dzPump = Math.abs(this.physics.z - this.world.refuelPosition.z);
    const distanceToPumpM = Math.hypot(
      this.physics.x - this.world.refuelPosition.x,
      this.physics.z - this.world.refuelPosition.z
    );
    const nearRefuel = dxPump < 7.2 && dzPump < 14.5 && this.physics.fuelPct < 99.5;
    const hasBeacon =
      this.mission.active &&
      !this.mission.completed &&
      !this.mission.failed &&
      (this.mission.stage === 'delivering' ||
        this.mission.stage === 'ready_to_unload' ||
        this.mission.stage === 'unloading' ||
        this.mission.stage === 'returning' ||
        this.activeParking !== null);

    return {
      speedKmh: Math.abs(this.physics.speedMs) * 3.6,
      rpm: this.physics.rpm,
      driveMode: this.physics.driveMode,
      transmissionMode: this.physics.transmissionMode,
      gear: this.physics.gear,
      gearLabel: formatGearLabel(this.physics.gear, this.physics.transmissionMode),
      shiftHint: this.physics.shiftHint,
      engineBrakeActive: this.physics.engineBrakeActive,
      clutch: mergedInput.clutch,
      fuelPct: this.physics.fuelPct,
      fuelLitersRemaining: (this.physics.fuelPct / 100) * VOLVO_TANK_LITERS,
      fuelConsumptionLph: this.physics.fuelConsumptionLph,
      fuelPricePerLiter: DIESEL_PRICE_INR,
      airPressureBar: this.physics.airPressureBar,
      engineTempC: this.physics.engineTempC,
      truckDamagePct: this.physics.truckDamagePct,
      engineOn: this.physics.engineOn,
      steerAngleNorm: this.physics.steerNorm,
      trailerAngleDeg: THREE.MathUtils.radToDeg(trailerAngle),
      trailerAttached: this.physics.trailerAttached,
      odometerKm: this.physics.odometerKm,
      zoneName: this.physics.zoneName,
      slopePct: this.physics.slopePct,
      sharpTurnWarning: this.physics.sharpTurnWarning,
      lights: { ...this.lights },
      brakeLightsOn: mergedInput.brake > 0.08,
      reverseLightsOn: this.physics.driveMode === 'R',
      indicatorBlinkOn: this.indicatorBlinkOn,
      collisionFlash: this.physics.collisionFlash,
      timeOfDay: this.timeOfDay,
      weather: this.weather,
      cameraMode: this.cameraMode,
      cameraOrbitPreset: this.cameraOrbitPreset,
      cameraZoomPct: this.getGameplayZoomPct(),
      graphicsQuality: this.graphicsQuality,
      mission: { ...this.mission },
      nearRefuel,
      isRefueling: this.isRefueling,
      refuelLiters: this.refuelLiters,
      refuelCostRupees: Math.round(this.refuelCostRupees),
      playerCash: Math.round(this.playerCash),
      playerX: this.physics.x,
      playerZ: this.physics.z,
      playerHeading: this.physics.heading,
      distanceToPumpM,
      beaconX: hasBeacon ? this._beaconTarget.x : null,
      beaconZ: hasBeacon ? this._beaconTarget.z : null,
    };
  }

  private emitTelemetry(nowMs: number): void {
    this.lastTelemetryMs = nowMs;
    this.callbacks.onTelemetry(this.buildTelemetry(this.getMergedInput()));
  }

  // ---------------------------------------------------
  // DOM EVENT HANDLERS
  // ---------------------------------------------------
  private handleResize = (): void => {
    if (this.disposed) return;
    // Prefer clientWidth/clientHeight so CSS 90°-rotated landscape fallback reports true logical (W x H)
    const w = Math.max(
      1,
      Math.round(this.container.clientWidth) ||
        Math.round(this.container.getBoundingClientRect().width) ||
        window.innerWidth
    );
    const h = Math.max(
      1,
      Math.round(this.container.clientHeight) ||
        Math.round(this.container.getBoundingClientRect().height) ||
        window.innerHeight
    );
    this.viewportW = w;
    this.viewportH = h;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.75));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.showroom?.resize(w, h);
    this.renderer.setSize(w, h, false);
    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, w, h);
    this.layoutMirrorHudQuads(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (!this.isDriving) return;
    this.audio.unlock();
    if (
      ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)
    ) {
      e.preventDefault();
    }
    const wasDown = this.keys.has(e.code);
    this.keys.add(e.code);
    if (wasDown) return;

    switch (e.code) {
      case 'KeyR':
      case 'Tab':
        e.preventDefault();
        this.toggleReverse();
        break;
      case 'KeyE':
      case 'ShiftRight':
        e.preventDefault();
        this.shiftUp();
        break;
      case 'KeyQ':
      case 'ControlRight':
        e.preventDefault();
        this.shiftDown();
        break;
      case 'KeyN':
        this.setGear(0);
        break;
      case 'KeyG':
        this.toggleTransmissionMode();
        break;
      case 'KeyB':
        this.toggleRearCamera();
        break;
      case 'KeyV':
        this.cycleCamera();
        break;
      case 'KeyL':
        this.cycleHeadlights();
        break;
      case 'KeyZ':
        this.toggleLeftIndicator();
        break;
      case 'KeyX':
        this.toggleRightIndicator();
        break;
      case 'KeyM':
        this.toggleHudMirrors();
        break;
      case 'KeyK':
        this.toggleWipers();
        break;
      case 'KeyI':
        this.toggleEngine();
        break;
      default:
        break;
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onContextLost?.(true);
  };

  private handleContextRestored = (): void => {
    this.callbacks.onContextLost?.(false);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleResize);
    window.visualViewport?.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.leftMirrorRT.dispose();
    this.rightMirrorRT.dispose();
    this.rearCameraRT.dispose();
    this.rearHudGuideTex.dispose();
    this.mirrorHudLeftMesh.geometry.dispose();
    this.mirrorHudRightMesh.geometry.dispose();
    this.mirrorHudLeftFrame.geometry.dispose();
    this.mirrorHudRightFrame.geometry.dispose();
    this.rearHudFrame.geometry.dispose();
    this.rearHudMesh.geometry.dispose();
    this.rearHudGuideMesh.geometry.dispose();
    (this.mirrorHudLeftMesh.material as THREE.Material).dispose();
    (this.mirrorHudRightMesh.material as THREE.Material).dispose();
    (this.mirrorHudLeftFrame.material as THREE.Material).dispose();
    (this.rearHudFrame.material as THREE.Material).dispose();
    (this.rearHudMesh.material as THREE.Material).dispose();
    (this.rearHudGuideMesh.material as THREE.Material).dispose();

    this.showroom?.dispose();
    this.showroom = null;
    this.world.dispose();
    this.truck.dispose();
    this.traffic.dispose();
    this.vehicleAssetLoader.dispose();
    this.weatherSys.dispose();
    this.audio.dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

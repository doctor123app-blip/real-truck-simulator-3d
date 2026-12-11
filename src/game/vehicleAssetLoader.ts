import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

export type VehicleModelKey =
  | 'volvoFH16'
  | 'volvoTrailer'
  | 'sClass'
  | 'bmw7'
  | 'audiA8'
  | 'rangeRover'
  | 'cayenne'
  | 'landCruiser'
  | 'luxuryCoach'
  | 'deliveryVan'
  | 'heavyTruck';

export interface VehicleModelSpec {
  key: VehicleModelKey;
  displayName: string;
  fileBase: string;
  primaryFile: string;
  altFile: string;
  targetLength: number; // meters along Z
  targetWidth: number; // meters along X
  targetHeight: number; // meters along Y
  zCenterOffset: number; // local Z center in simulator space (-Z = front, +Z = rear)
  defaultFacing: '+Z' | '-Z'; // glTF 2.0 standard models face +Z
  wheelRadius: number;
  frontAxleSplitZ: number; // local Z threshold separating front steerable wheels from rear wheels
  isHero: boolean;
}

export const VEHICLE_MODELS_BASE_URL = '/models';

/**
 * Canonical registry of external GLB/GLTF vehicle models supported by REAL TRUCK SIMULATOR 3D.
 * Drop .glb (recommended, Draco-compressed for Android) or .gltf files into /public/models/.
 */
export const VEHICLE_MODEL_MANIFEST: Record<VehicleModelKey, VehicleModelSpec> = {
  volvoFH16: {
    key: 'volvoFH16',
    displayName: 'Volvo FH16 500 Tractor',
    fileBase: 'volvo-fh16-500',
    primaryFile: 'volvo-fh16-500.glb',
    altFile: 'volvo-fh16-500.gltf',
    targetLength: 6.85,
    targetWidth: 2.52,
    targetHeight: 3.95,
    zCenterOffset: 0.8,
    defaultFacing: '+Z',
    wheelRadius: 0.54,
    frontAxleSplitZ: 0.25,
    isHero: true,
  },
  volvoTrailer: {
    key: 'volvoTrailer',
    displayName: 'Volvo Semi-Trailer (12m)',
    fileBase: 'volvo-trailer',
    primaryFile: 'volvo-trailer.glb',
    altFile: 'volvo-trailer.gltf',
    targetLength: 10.9,
    targetWidth: 2.56,
    targetHeight: 3.95,
    zCenterOffset: 4.35,
    defaultFacing: '+Z',
    wheelRadius: 0.52,
    frontAxleSplitZ: -99,
    isHero: true,
  },
  sClass: {
    key: 'sClass',
    displayName: 'Mercedes-Benz S-Class',
    fileBase: 'mercedes-s-class',
    primaryFile: 'mercedes-s-class.glb',
    altFile: 'mercedes-s-class.gltf',
    targetLength: 5.24,
    targetWidth: 1.95,
    targetHeight: 1.5,
    zCenterOffset: 0,
    defaultFacing: '+Z',
    wheelRadius: 0.37,
    frontAxleSplitZ: 0,
    isHero: false,
  },
  bmw7: {
    key: 'bmw7',
    displayName: 'BMW 7 Series',
    fileBase: 'bmw-7-series',
    primaryFile: 'bmw-7-series.glb',
    altFile: 'bmw-7-series.gltf',
    targetLength: 5.34,
    targetWidth: 1.98,
    targetHeight: 1.54,
    zCenterOffset: 0,
    defaultFacing: '+Z',
    wheelRadius: 0.37,
    frontAxleSplitZ: 0,
    isHero: false,
  },
  audiA8: {
    key: 'audiA8',
    displayName: 'Audi A8',
    fileBase: 'audi-a8',
    primaryFile: 'audi-a8.glb',
    altFile: 'audi-a8.gltf',
    targetLength: 5.2,
    targetWidth: 1.95,
    targetHeight: 1.49,
    zCenterOffset: 0,
    defaultFacing: '+Z',
    wheelRadius: 0.37,
    frontAxleSplitZ: 0,
    isHero: false,
  },
  rangeRover: {
    key: 'rangeRover',
    displayName: 'Range Rover Autobiography',
    fileBase: 'range-rover-autobiography',
    primaryFile: 'range-rover-autobiography.glb',
    altFile: 'range-rover-autobiography.gltf',
    targetLength: 5.1,
    targetWidth: 2.02,
    targetHeight: 1.87,
    zCenterOffset: 0,
    defaultFacing: '+Z',
    wheelRadius: 0.43,
    frontAxleSplitZ: 0,
    isHero: false,
  },
  cayenne: {
    key: 'cayenne',
    displayName: 'Porsche Cayenne',
    fileBase: 'porsche-cayenne',
    primaryFile: 'porsche-cayenne.glb',
    altFile: 'porsche-cayenne.gltf',
    targetLength: 4.94,
    targetWidth: 2.04,
    targetHeight: 1.7,
    zCenterOffset: 0,
    defaultFacing: '+Z',
    wheelRadius: 0.41,
    frontAxleSplitZ: 0,
    isHero: false,
  },
  landCruiser: {
    key: 'landCruiser',
    displayName: 'Toyota Land Cruiser',
    fileBase: 'toyota-land-cruiser',
    primaryFile: 'toyota-land-cruiser.glb',
    altFile: 'toyota-land-cruiser.gltf',
    targetLength: 5.02,
    targetWidth: 2.02,
    targetHeight: 1.92,
    zCenterOffset: 0,
    defaultFacing: '+Z',
    wheelRadius: 0.43,
    frontAxleSplitZ: 0,
    isHero: false,
  },
  luxuryCoach: {
    key: 'luxuryCoach',
    displayName: 'Luxury Highway Coach',
    fileBase: 'luxury-coach',
    primaryFile: 'luxury-coach.glb',
    altFile: 'luxury-coach.gltf',
    targetLength: 10.8,
    targetWidth: 2.52,
    targetHeight: 3.55,
    zCenterOffset: 0,
    defaultFacing: '+Z',
    wheelRadius: 0.48,
    frontAxleSplitZ: 0,
    isHero: false,
  },
  deliveryVan: {
    key: 'deliveryVan',
    displayName: 'Commercial Delivery Van',
    fileBase: 'delivery-van',
    primaryFile: 'delivery-van.glb',
    altFile: 'delivery-van.gltf',
    targetLength: 5.85,
    targetWidth: 2.12,
    targetHeight: 2.68,
    zCenterOffset: 0,
    defaultFacing: '+Z',
    wheelRadius: 0.39,
    frontAxleSplitZ: 0,
    isHero: false,
  },
  heavyTruck: {
    key: 'heavyTruck',
    displayName: 'Heavy Freight Truck',
    fileBase: 'heavy-truck',
    primaryFile: 'heavy-truck.glb',
    altFile: 'heavy-truck.gltf',
    targetLength: 8.1,
    targetWidth: 2.48,
    targetHeight: 3.45,
    zCenterOffset: 0,
    defaultFacing: '+Z',
    wheelRadius: 0.5,
    frontAxleSplitZ: 0,
    isHero: false,
  },
};

export interface DiscoveredVehicleLights {
  headlights: THREE.MeshStandardMaterial[];
  brakeLights: THREE.MeshStandardMaterial[];
  reverseLights: THREE.MeshStandardMaterial[];
  leftIndicators: THREE.MeshStandardMaterial[];
  rightIndicators: THREE.MeshStandardMaterial[];
  paintMaterials: THREE.MeshStandardMaterial[];
}

export interface LoadedVehicleInstance {
  key: VehicleModelKey;
  sourceUrl: string;
  root: THREE.Group;
  frontWheelPivots: THREE.Group[];
  frontWheelSpins: THREE.Object3D[];
  rearWheelSpins: THREE.Object3D[];
  allWheelSpins: THREE.Object3D[];
  lights: DiscoveredVehicleLights;
  mixer: THREE.AnimationMixer | null;
  boundsSize: THREE.Vector3;
  updateAnimations: (dt: number) => void;
  setBodyPaintHex: (hex: string | number) => void;
  disposeInstance: () => void;
}

export interface VehicleAssetLoaderOptions {
  maxAnisotropy: number;
  isSoftwareGl: boolean;
  isMobile?: boolean;
  baseUrl?: string;
}

interface CachedVehicleTemplate {
  key: VehicleModelKey;
  sourceUrl: string;
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  hasSkinnedMesh: boolean;
  boundsSize: THREE.Vector3;
}

const GLB_MAGIC_UINT32 = 0x46546c67; // 'glTF' in little-endian
const DRACO_DECODER_CDN = 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/';

const WHEEL_NAME_RE = /(?:^|[^a-z])(wheel|tire|tyre|rim|roda|rad|w_fl|w_fr|w_rl|w_rr|wheel_fl|wheel_fr|wheel_rl|wheel_rr)(?:[^a-z]|$)/i;
const STEERING_WHEEL_EXCLUDE_RE = /steer|cockpit|interior|spare|fifth|5th/i;
const HEADLIGHT_RE = /headlight|head_light|headlamp|front_light|drl|daytime|faro/i;
const BRAKELIGHT_RE = /brake|taillight|tail_light|tail_lamp|stoplight|stop_light|rear_light/i;
const REVERSELIGHT_RE = /reverse|backup_light|reversing/i;
const LEFT_IND_RE = /(?:indicator|blinker|turn|signal).*(?:left|_l\b|\bl_)|(?:left|\bl_).*(?:indicator|blinker|turn|signal)/i;
const RIGHT_IND_RE = /(?:indicator|blinker|turn|signal).*(?:right|_r\b|\br_)|(?:right|\br_).*(?:indicator|blinker|turn|signal)/i;
const PAINT_MAT_RE = /carpaint|car_paint|body_paint|cab_paint|chassis_paint|exterior_paint|paint_body|^paint$|^body$/i;
const GLASS_MAT_RE = /glass|window|windshield|windscreen|lens|visor/i;

function detectMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

/**
 * Reusable, Android-optimized GLB/GLTF 3D vehicle asset loader with:
 * - Zero-error Vite SPA HTML fallback protection (validates binary magic bytes / JSON before parse)
 * - Automatic real-world scale, ground-contact (y=0), and -Z forward orientation normalization
 * - Automatic wheel discovery + true axle-center pivot wrapping for smooth rolling & front steering
 * - PBR material preservation, mobile texture anisotropy capping, and shadow filtering
 * - Per-model caching so multiple traffic vehicles share GPU geometry & texture buffers
 * - AnimationMixer support for glTF animation clips
 */
export class VehicleAssetLoader {
  private readonly maxAnisotropy: number;
  private readonly isSoftwareGl: boolean;
  private readonly isMobile: boolean;
  private readonly baseUrl: string;

  private gltfLoader: GLTFLoader | null = null;
  private dracoLoader: DRACOLoader | null = null;
  private cache = new Map<VehicleModelKey, CachedVehicleTemplate | null>();
  private inFlight = new Map<VehicleModelKey, Promise<CachedVehicleTemplate | null>>();
  private assetStatus = new Map<VehicleModelKey, 'external' | 'fallback'>();
  private disposed = false;

  constructor(options: VehicleAssetLoaderOptions) {
    this.isSoftwareGl = options.isSoftwareGl;
    this.isMobile = options.isMobile ?? detectMobileDevice();
    this.baseUrl = (options.baseUrl ?? VEHICLE_MODELS_BASE_URL).replace(/\/+$/, '');
    // Cap anisotropy tightly on Android mobile GPUs to keep frame times smooth
    const cap = this.isSoftwareGl ? 1 : this.isMobile ? 2 : 4;
    this.maxAnisotropy = Math.min(cap, Math.max(1, options.maxAnisotropy));

    for (const key of Object.keys(VEHICLE_MODEL_MANIFEST) as VehicleModelKey[]) {
      this.assetStatus.set(key, 'fallback');
    }
  }

  public getAssetStatus(): Record<VehicleModelKey, 'external' | 'fallback'> {
    const out = {} as Record<VehicleModelKey, 'external' | 'fallback'>;
    for (const [k, v] of this.assetStatus.entries()) {
      out[k] = v;
    }
    return out;
  }

  public hasExternalModel(key: VehicleModelKey): boolean {
    return this.assetStatus.get(key) === 'external';
  }

  /**
   * Loads (or retrieves from cache) the external GLB/GLTF for a vehicle key and creates an
   * independent scene instance sharing GPU geometries and textures.
   * Returns `null` cleanly if no external model file is installed yet (so fallback stays active).
   */
  public async loadAndInstantiate(key: VehicleModelKey): Promise<LoadedVehicleInstance | null> {
    if (this.disposed) return null;
    const template = await this.loadTemplate(key);
    if (!template || this.disposed) return null;
    return this.instantiateFromTemplate(template);
  }

  private getOrCreateLoader(): GLTFLoader {
    if (this.gltfLoader) return this.gltfLoader;
    const loader = new GLTFLoader();
    const draco = new DRACOLoader();
    draco.setDecoderPath(DRACO_DECODER_CDN);
    loader.setDRACOLoader(draco);
    this.dracoLoader = draco;
    this.gltfLoader = loader;
    return loader;
  }

  private async loadTemplate(key: VehicleModelKey): Promise<CachedVehicleTemplate | null> {
    if (this.cache.has(key)) {
      return this.cache.get(key) ?? null;
    }
    const existing = this.inFlight.get(key);
    if (existing) return existing;

    const task = this.fetchAndParseTemplate(key)
      .then((tpl) => {
        if (!this.disposed) {
          this.cache.set(key, tpl);
          this.assetStatus.set(key, tpl ? 'external' : 'fallback');
        }
        this.inFlight.delete(key);
        return tpl;
      })
      .catch(() => {
        if (!this.disposed) {
          this.cache.set(key, null);
          this.assetStatus.set(key, 'fallback');
        }
        this.inFlight.delete(key);
        return null;
      });

    this.inFlight.set(key, task);
    return task;
  }

  private async fetchAndParseTemplate(key: VehicleModelKey): Promise<CachedVehicleTemplate | null> {
    const spec = VEHICLE_MODEL_MANIFEST[key];
    const candidates = [
      { url: `${this.baseUrl}/${spec.primaryFile}`, isGlb: true },
      { url: `${this.baseUrl}/${spec.altFile}`, isGlb: false },
    ];

    for (const candidate of candidates) {
      if (this.disposed) return null;
      const payload = await this.safeFetchAssetPayload(candidate.url, candidate.isGlb);
      if (!payload) continue;

      const gltf = await this.parsePayload(payload, `${this.baseUrl}/`);
      if (!gltf || !gltf.scene || this.disposed) continue;

      return this.normalizeAndOptimizeTemplate(spec, candidate.url, gltf);
    }

    return null;
  }

  /**
   * Safeguards against Vite dev/preview SPA fallback returning HTTP 200 text/html (index.html)
   * for missing static files. Validates magic bytes for .glb and JSON header for .gltf before parse.
   */
  private async safeFetchAssetPayload(
    url: string,
    isGlb: boolean
  ): Promise<ArrayBuffer | string | null> {
    try {
      const res = await fetch(url, { cache: 'default' });
      if (!res.ok) return null;

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('text/html')) {
        return null;
      }

      if (isGlb) {
        const buffer = await res.arrayBuffer();
        if (buffer.byteLength < 12) return null;
        const magic = new DataView(buffer).getUint32(0, true);
        if (magic !== GLB_MAGIC_UINT32) return null;
        return buffer;
      } else {
        const text = await res.text();
        const trimmed = text.trimStart();
        if (!trimmed.startsWith('{')) return null;
        const parsed = JSON.parse(trimmed) as { asset?: { version?: string } };
        if (!parsed || typeof parsed !== 'object' || !parsed.asset) return null;
        return trimmed;
      }
    } catch {
      return null;
    }
  }

  private parsePayload(data: ArrayBuffer | string, resourcePath: string): Promise<GLTF | null> {
    const loader = this.getOrCreateLoader();
    return new Promise((resolve) => {
      loader.parse(
        data,
        resourcePath,
        (gltf) => resolve(gltf),
        () => resolve(null)
      );
    });
  }

  /**
   * Normalizes an external GLB/GLTF model into REAL TRUCK SIMULATOR 3D's exact coordinate frame:
   * - Forward facing -Z, right +X, up +Y
   * - Uniform real-world scale matching targetLength (clamped safely against extreme aspect ratios)
   * - Tires resting flush on ground at y = 0
   * - Android-optimized PBR textures, frustum culling, and shadow filtering
   */
  private normalizeAndOptimizeTemplate(
    spec: VehicleModelSpec,
    sourceUrl: string,
    gltf: GLTF
  ): CachedVehicleTemplate {
    const normalizedRoot = new THREE.Group();
    normalizedRoot.name = `ExternalVehicle_${spec.key}`;

    const rawScene = gltf.scene;
    rawScene.updateMatrixWorld(true);

    // 1. Measure raw bounding box to detect sideways-exported assets and exact dimensions
    const rawBox = new THREE.Box3().setFromObject(rawScene);
    const rawSize = new THREE.Vector3();
    rawBox.getSize(rawSize);

    const orientationWrapper = new THREE.Group();
    orientationWrapper.add(rawScene);

    // If vehicle length was exported along X instead of Z, rotate 90° so length runs along Z
    if (rawSize.x > rawSize.z * 1.15) {
      orientationWrapper.rotation.y = Math.PI / 2;
    }
    if (spec.defaultFacing === '+Z') {
      orientationWrapper.rotation.y += Math.PI;
    }

    normalizedRoot.add(orientationWrapper);
    normalizedRoot.updateMatrixWorld(true);

    // 2. Compute oriented bounds and uniform real-world scale
    const orientedBox = new THREE.Box3().setFromObject(orientationWrapper);
    const orientedSize = new THREE.Vector3();
    orientedBox.getSize(orientedSize);

    const measuredLength = Math.max(0.01, orientedSize.z);
    let uniformScale = spec.targetLength / measuredLength;

    // Protect against weirdly scaled accessories inflating length or width excessively
    const projectedWidth = orientedSize.x * uniformScale;
    const projectedHeight = orientedSize.y * uniformScale;
    if (projectedWidth > spec.targetWidth * 1.35) {
      uniformScale = (spec.targetWidth * 1.18) / Math.max(0.01, orientedSize.x);
    }
    if (projectedHeight > spec.targetHeight * 1.45) {
      uniformScale = Math.min(uniformScale, (spec.targetHeight * 1.2) / Math.max(0.01, orientedSize.y));
    }

    orientationWrapper.scale.setScalar(uniformScale);
    normalizedRoot.updateMatrixWorld(true);

    // 3. Place tires flush at y = 0, centered on X = 0, and aligned to spec.zCenterOffset
    const scaledBox = new THREE.Box3().setFromObject(orientationWrapper);
    const scaledCenter = new THREE.Vector3();
    const boundsSize = new THREE.Vector3();
    scaledBox.getCenter(scaledCenter);
    scaledBox.getSize(boundsSize);

    orientationWrapper.position.set(
      -scaledCenter.x,
      -scaledBox.min.y,
      spec.zCenterOffset - scaledCenter.z
    );
    normalizedRoot.updateMatrixWorld(true);

    // 4. Android GPU Optimization & PBR Material Preservation
    let hasSkinnedMesh = false;
    const tmpMeshBox = new THREE.Box3();
    const tmpMeshSize = new THREE.Vector3();

    normalizedRoot.traverse((obj) => {
      if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
        hasSkinnedMesh = true;
      }
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      mesh.frustumCulled = true;

      tmpMeshBox.setFromObject(mesh);
      tmpMeshBox.getSize(tmpMeshSize);
      const maxDim = Math.max(tmpMeshSize.x, tmpMeshSize.y, tmpMeshSize.z);

      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      let isTransparentGlass = false;

      for (const m of mats) {
        if (!m) continue;
        const std = m as THREE.MeshStandardMaterial;
        const matName = `${m.name} ${mesh.name}`;

        if (std.transparent || GLASS_MAT_RE.test(matName)) {
          isTransparentGlass = true;
        }

        if (std.isMeshStandardMaterial || (std as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial) {
          // Preserve studio PBR materials and enhance reflections under RoomEnvironment
          std.envMapIntensity = Math.max(std.envMapIntensity ?? 1.0, spec.isHero ? 1.5 : 1.35);

          // Cap texture anisotropy for Android GPU fillrate & memory bandwidth
          const maps: (THREE.Texture | null | undefined)[] = [
            std.map,
            std.normalMap,
            std.roughnessMap,
            std.metalnessMap,
            std.aoMap,
            std.emissiveMap,
          ];
          for (const tex of maps) {
            if (!tex) continue;
            tex.anisotropy = Math.min(tex.anisotropy || this.maxAnisotropy, this.maxAnisotropy);
            tex.generateMipmaps = true;
            tex.needsUpdate = true;
          }
          if (std.map) std.map.colorSpace = THREE.SRGBColorSpace;
          if (std.emissiveMap) std.emissiveMap.colorSpace = THREE.SRGBColorSpace;
        }
      }

      // Skip shadow casting on tiny screws/badges/glass or on software WebGL for high mobile FPS
      const shouldCastShadow = !this.isSoftwareGl && !isTransparentGlass && maxDim >= (this.isMobile ? 0.35 : 0.22);
      mesh.castShadow = shouldCastShadow;
      mesh.receiveShadow = !isTransparentGlass;
    });

    return {
      key: spec.key,
      sourceUrl,
      scene: normalizedRoot,
      animations: gltf.animations ?? [],
      hasSkinnedMesh,
      boundsSize,
    };
  }

  private instantiateFromTemplate(template: CachedVehicleTemplate): LoadedVehicleInstance {
    const spec = VEHICLE_MODEL_MANIFEST[template.key];
    const root = (
      template.hasSkinnedMesh ? SkeletonUtils.clone(template.scene) : template.scene.clone(true)
    ) as THREE.Group;
    root.updateMatrixWorld(true);

    // 1. Auto-discover & axle-center wheels (spinning + front steerable pivots)
    const { frontWheelPivots, frontWheelSpins, rearWheelSpins, allWheelSpins } =
      this.rigDiscoveredWheels(root, spec);

    // 2. Discover & isolate dynamic light & paint materials per instance (keeping textures/geometries shared!)
    const clonedMaterials: THREE.Material[] = [];
    const lights = this.discoverAndIsolateMaterials(root, spec.isHero, clonedMaterials);

    // 3. Setup AnimationMixer if the GLB/GLTF includes animations
    let mixer: THREE.AnimationMixer | null = null;
    if (template.animations.length > 0) {
      mixer = new THREE.AnimationMixer(root);
      for (const clip of template.animations) {
        const action = mixer.clipAction(clip);
        action.play();
      }
    }

    const updateAnimations = (dt: number) => {
      if (mixer) {
        mixer.update(dt);
      }
    };

    const setBodyPaintHex = (hex: string | number) => {
      for (const mat of lights.paintMaterials) {
        mat.color.set(hex);
      }
    };

    const disposeInstance = () => {
      if (mixer) {
        mixer.stopAllAction();
        mixer.uncacheRoot(root);
      }
      // Dispose only per-instance cloned materials; shared geometries & textures belong to template cache
      for (const mat of clonedMaterials) {
        mat.dispose();
      }
    };

    return {
      key: template.key,
      sourceUrl: template.sourceUrl,
      root,
      frontWheelPivots,
      frontWheelSpins,
      rearWheelSpins,
      allWheelSpins,
      lights,
      mixer,
      boundsSize: template.boundsSize.clone(),
      updateAnimations,
      setBodyPaintHex,
      disposeInstance,
    };
  }

  /**
   * Finds wheel nodes by standard automotive naming conventions and wraps each wheel inside
   * a cleanly axle-centered pivot so rotating `.rotation.x` rolls smoothly even if the source
   * GLB exported wheel geometry with its origin at (0,0,0).
   */
  private rigDiscoveredWheels(
    root: THREE.Group,
    spec: VehicleModelSpec
  ): {
    frontWheelPivots: THREE.Group[];
    frontWheelSpins: THREE.Object3D[];
    rearWheelSpins: THREE.Object3D[];
    allWheelSpins: THREE.Object3D[];
  } {
    const candidates: THREE.Object3D[] = [];

    const visit = (node: THREE.Object3D) => {
      const name = node.name || '';
      if (
        node !== root &&
        WHEEL_NAME_RE.test(name) &&
        !STEERING_WHEEL_EXCLUDE_RE.test(name)
      ) {
        candidates.push(node);
        return; // Don't collect sub-parts (rim/brake/lug) inside an already-matched wheel group
      }
      for (const child of node.children) {
        visit(child);
      }
    };
    visit(root);

    const frontWheelPivots: THREE.Group[] = [];
    const frontWheelSpins: THREE.Object3D[] = [];
    const rearWheelSpins: THREE.Object3D[] = [];
    const allWheelSpins: THREE.Object3D[] = [];

    root.updateMatrixWorld(true);
    const invRootMat = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const box = new THREE.Box3();
    const worldCenter = new THREE.Vector3();
    const rootCenter = new THREE.Vector3();
    const size = new THREE.Vector3();

    for (const wheelNode of candidates) {
      if (!wheelNode.parent) continue;

      box.setFromObject(wheelNode);
      if (box.isEmpty()) continue;
      box.getSize(size);
      // Skip tiny stray nodes (e.g. lug nuts) or giant misnamed chassis meshes
      const maxDim = Math.max(size.x, size.y, size.z);
      if (maxDim < 0.22 || maxDim > 1.85) continue;

      box.getCenter(worldCenter);
      rootCenter.copy(worldCenter).applyMatrix4(invRootMat);

      const isFront = rootCenter.z < spec.frontAxleSplitZ;

      const spinGroup = new THREE.Group();
      spinGroup.name = `${wheelNode.name}_SpinPivot`;

      // Attach pivots directly to normalized root (identity rotation & scale: -Z forward, +X right, +Y up)
      // so rotation.x -= delta always rolls forward and steerPivot.rotation.y steers accurately!
      if (isFront) {
        const steerPivot = new THREE.Group();
        steerPivot.name = `${wheelNode.name}_SteerPivot`;
        steerPivot.position.copy(rootCenter);
        root.add(steerPivot);
        steerPivot.add(spinGroup);
        root.updateMatrixWorld(true);
        spinGroup.attach(wheelNode);
        frontWheelPivots.push(steerPivot);
        frontWheelSpins.push(spinGroup);
      } else {
        spinGroup.position.copy(rootCenter);
        root.add(spinGroup);
        root.updateMatrixWorld(true);
        spinGroup.attach(wheelNode);
        rearWheelSpins.push(spinGroup);
      }

      allWheelSpins.push(spinGroup);
    }

    return { frontWheelPivots, frontWheelSpins, rearWheelSpins, allWheelSpins };
  }

  private discoverAndIsolateMaterials(
    root: THREE.Group,
    includePaint: boolean,
    clonedRegistry: THREE.Material[]
  ): DiscoveredVehicleLights {
    const lights: DiscoveredVehicleLights = {
      headlights: [],
      brakeLights: [],
      reverseLights: [],
      leftIndicators: [],
      rightIndicators: [],
      paintMaterials: [],
    };

    const cloneMap = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    const isolate = (mat: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial => {
      const hit = cloneMap.get(mat);
      if (hit) return hit;
      const cloned = mat.clone();
      cloneMap.set(mat, cloned);
      clonedRegistry.push(cloned);
      return cloned;
    };

    const addedHead = new Set<THREE.MeshStandardMaterial>();
    const addedBrake = new Set<THREE.MeshStandardMaterial>();
    const addedRev = new Set<THREE.MeshStandardMaterial>();
    const addedLeft = new Set<THREE.MeshStandardMaterial>();
    const addedRight = new Set<THREE.MeshStandardMaterial>();
    const addedPaint = new Set<THREE.MeshStandardMaterial>();

    root.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      const wasArray = Array.isArray(mesh.material);
      const mats = wasArray ? [...(mesh.material as THREE.Material[])] : [mesh.material as THREE.Material];
      let replaced = false;

      for (let i = 0; i < mats.length; i++) {
        const m = mats[i];
        if (!m || !(m as THREE.MeshStandardMaterial).isMeshStandardMaterial) continue;
        const std = m as THREE.MeshStandardMaterial;
        const label = `${std.name} ${mesh.name}`;

        if (LEFT_IND_RE.test(label)) {
          const c = isolate(std);
          c.emissive.setHex(0xf59e0b);
          mats[i] = c;
          replaced = true;
          if (!addedLeft.has(c)) {
            addedLeft.add(c);
            lights.leftIndicators.push(c);
          }
        } else if (RIGHT_IND_RE.test(label)) {
          const c = isolate(std);
          c.emissive.setHex(0xf59e0b);
          mats[i] = c;
          replaced = true;
          if (!addedRight.has(c)) {
            addedRight.add(c);
            lights.rightIndicators.push(c);
          }
        } else if (REVERSELIGHT_RE.test(label)) {
          const c = isolate(std);
          c.emissive.setHex(0xffffff);
          mats[i] = c;
          replaced = true;
          if (!addedRev.has(c)) {
            addedRev.add(c);
            lights.reverseLights.push(c);
          }
        } else if (BRAKELIGHT_RE.test(label)) {
          const c = isolate(std);
          c.emissive.setHex(0xef4444);
          mats[i] = c;
          replaced = true;
          if (!addedBrake.has(c)) {
            addedBrake.add(c);
            lights.brakeLights.push(c);
          }
        } else if (HEADLIGHT_RE.test(label)) {
          const c = isolate(std);
          c.emissive.setHex(0xfef3c7);
          mats[i] = c;
          replaced = true;
          if (!addedHead.has(c)) {
            addedHead.add(c);
            lights.headlights.push(c);
          }
        } else if (includePaint && PAINT_MAT_RE.test(label) && !GLASS_MAT_RE.test(label)) {
          const c = isolate(std);
          mats[i] = c;
          replaced = true;
          if (!addedPaint.has(c)) {
            addedPaint.add(c);
            lights.paintMaterials.push(c);
          }
        }
      }

      if (replaced) {
        mesh.material = wasArray ? mats : mats[0];
      }
    });

    return lights;
  }

  public dispose(): void {
    this.disposed = true;
    const disposed = new Set<object>();
    const safeDispose = (item: { dispose: () => void } | null | undefined) => {
      if (item && !disposed.has(item)) {
        disposed.add(item);
        item.dispose();
      }
    };

    for (const tpl of this.cache.values()) {
      if (!tpl) continue;
      tpl.scene.traverse((obj) => {
        if (!(obj as THREE.Mesh).isMesh) return;
        const mesh = obj as THREE.Mesh;
        safeDispose(mesh.geometry);
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of mats) {
          if (!mat) continue;
          const std = mat as THREE.MeshStandardMaterial;
          safeDispose(std.map);
          safeDispose(std.normalMap);
          safeDispose(std.roughnessMap);
          safeDispose(std.metalnessMap);
          safeDispose(std.aoMap);
          safeDispose(std.emissiveMap);
          safeDispose(mat);
        }
      });
    }

    this.cache.clear();
    this.inFlight.clear();
    if (this.dracoLoader) {
      this.dracoLoader.dispose();
      this.dracoLoader = null;
    }
    this.gltfLoader = null;
  }
}

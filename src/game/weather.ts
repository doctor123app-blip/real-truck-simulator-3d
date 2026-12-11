import * as THREE from 'three';
import { GraphicsQuality, WeatherType } from './types';

export interface WeatherSystem {
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  rainPoints: THREE.LineSegments;
  starPoints: THREE.Points;
  skyDome: THREE.Mesh;
  applyQuality: (quality: GraphicsQuality, isSoftwareGl: boolean) => void;
  update: (
    dt: number,
    timeOfDay: number,
    weather: WeatherType,
    focusPos: THREE.Vector3,
    scene: THREE.Scene
  ) => { nightFactor: number; wetness: number; rainIntensity: number };
  dispose: () => void;
}

const SKY_VERT = `
varying vec3 vWorldDir;
void main() {
  vWorldDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_FRAG = `
uniform vec3 uZenithColor;
uniform vec3 uHorizonColor;
uniform vec3 uGroundColor;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uSunIntensity;
uniform float uCloudCover;
uniform float uCloudDarkness;
uniform float uTime;
varying vec3 vWorldDir;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = p * 2.04 + vec2(17.1, 9.2);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec3 dir = normalize(vWorldDir);
  float elev = dir.y;

  // Smooth atmospheric Rayleigh gradient from horizon to zenith
  float skyT = pow(clamp(elev, 0.0, 1.0), 0.58);
  vec3 sky = mix(uHorizonColor, uZenithColor, skyT);
  if (elev < 0.0) {
    sky = mix(uHorizonColor, uGroundColor, clamp(-elev * 4.0, 0.0, 1.0));
  }

  // Solar Mie scattering glow & crisp solar disc
  float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
  float sunHalo = pow(sunDot, 10.0) * 0.42 + pow(sunDot, 96.0) * 0.65;
  float sunDisc = smoothstep(0.9982, 0.9994, sunDot) * 2.2;
  sky += uSunColor * (sunHalo + sunDisc) * uSunIntensity;

  // Soft procedural Himalayan cloud deck above horizon
  if (elev > 0.025) {
    vec2 uv = dir.xz / (elev + 0.14) * 1.45 + vec2(uTime * 0.012, uTime * 0.005);
    float n = fbm(uv);
    float cloudMask = smoothstep(0.62 - uCloudCover * 0.34, 0.86 - uCloudCover * 0.18, n);
    cloudMask *= smoothstep(0.025, 0.22, elev);

    // Silver-lining sunlight illumination on cloud edges
    float sunLit = 0.55 + 0.45 * pow(sunDot, 3.0);
    vec3 cloudBright = mix(vec3(0.96, 0.97, 0.99), uSunColor * 1.15, 0.32 * uSunIntensity);
    vec3 cloudShadow = mix(uHorizonColor * 0.72, vec3(0.18, 0.22, 0.28), uCloudDarkness);
    vec3 cloudCol = mix(cloudShadow, cloudBright, sunLit * (1.0 - uCloudDarkness * 0.55));
    sky = mix(sky, cloudCol, cloudMask * (0.45 + uCloudCover * 0.5));
  }

  gl_FragColor = vec4(sky, 1.0);
}
`;

export function createWeatherSystem(
  scene: THREE.Scene,
  isSoftwareGl: boolean
): WeatherSystem {
  // Warm Sun / Cool Moon Directional Key Light
  const sunLight = new THREE.DirectionalLight(0xfff4e0, 2.35);
  sunLight.castShadow = !isSoftwareGl;
  if (!isSoftwareGl) {
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    const d = 64;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 260;
    sunLight.shadow.bias = -0.0004;
    sunLight.shadow.normalBias = 0.025;
    sunLight.shadow.radius = 2.5;
  }
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Cool Sky / Warm Himalayan Earth Hemisphere Fill Light
  const hemiLight = new THREE.HemisphereLight(0x8ec5fc, 0x4b4237, 0.92);
  scene.add(hemiLight);

  // Horizon-matched Exponential Fog
  scene.fog = new THREE.FogExp2(0xa5cbe8, 0.0014);
  scene.background = new THREE.Color(0xa5cbe8);

  // Photorealistic Procedural Atmospheric Sky Dome with Sun Disc & Volumetric Clouds
  const skyUniforms = {
    uZenithColor: { value: new THREE.Color('#2563ab') },
    uHorizonColor: { value: new THREE.Color('#a7cde8') },
    uGroundColor: { value: new THREE.Color('#3b4238') },
    uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3).normalize() },
    uSunColor: { value: new THREE.Color('#fff4d6') },
    uSunIntensity: { value: 1.0 },
    uCloudCover: { value: 0.35 },
    uCloudDarkness: { value: 0.15 },
    uTime: { value: 0 },
  };
  const skyGeo = new THREE.SphereGeometry(760, 28, 18);
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.frustumCulled = false;
  skyDome.renderOrder = -10;
  scene.add(skyDome);

  // 3D Falling Rain Streaks around the player camera
  const maxRainCount = isSoftwareGl ? 320 : 1200;
  let activeRainCount = maxRainCount;
  const rainPositions = new Float32Array(maxRainCount * 6);
  const rainSeeds = new Float32Array(maxRainCount * 3);
  for (let i = 0; i < maxRainCount; i++) {
    rainSeeds[i * 3] = (Math.random() - 0.5) * 62;
    rainSeeds[i * 3 + 1] = Math.random() * 28;
    rainSeeds[i * 3 + 2] = (Math.random() - 0.5) * 62;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: 0xdbeafe,
    transparent: true,
    opacity: 0.48,
  });
  const rainPoints = new THREE.LineSegments(rainGeo, rainMat);
  rainPoints.frustumCulled = false;
  rainPoints.visible = false;
  scene.add(rainPoints);

  // Night Himalayan Starfield dome
  const starCount = 460;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.44;
    const r = 680;
    starPos[i * 3] = Math.cos(theta) * Math.sin(phi) * r;
    starPos[i * 3 + 1] = Math.cos(phi) * r;
    starPos[i * 3 + 2] = Math.sin(theta) * Math.sin(phi) * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xe2e8f0,
    size: 2.2,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0,
    fog: false,
  });
  const starPoints = new THREE.Points(starGeo, starMat);
  starPoints.frustumCulled = false;
  scene.add(starPoints);

  // Reusable colors (zero GC in loop)
  const cDayZenith = new THREE.Color('#225ea8');
  const cDayHorizon = new THREE.Color('#a7cde8');
  const cSunsetZenith = new THREE.Color('#2b3669');
  const cSunsetHorizon = new THREE.Color('#e88a50');
  const cNightZenith = new THREE.Color('#040711');
  const cNightHorizon = new THREE.Color('#10192b');
  const cStormSky = new THREE.Color('#3b4656');
  const cFogSky = new THREE.Color('#bcc7d1');
  const cSunDay = new THREE.Color('#fff5e0');
  const cSunSunset = new THREE.Color('#ff9648');
  const cMoon = new THREE.Color('#9db4dc');

  const workZenith = new THREE.Color();
  const workHorizon = new THREE.Color();
  const workSun = new THREE.Color();
  let cloudClock = 0;

  const applyQuality = (quality: GraphicsQuality, softGl: boolean) => {
    if (softGl) {
      sunLight.castShadow = false;
      activeRainCount = Math.min(maxRainCount, quality === 'low' ? 160 : 300);
      rainGeo.setDrawRange(0, activeRainCount * 2);
      return;
    }

    if (quality === 'low') {
      sunLight.castShadow = false;
      activeRainCount = Math.min(maxRainCount, 350);
    } else if (quality === 'medium') {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(1024, 1024);
      sunLight.shadow.radius = 2;
      activeRainCount = Math.min(maxRainCount, 650);
    } else if (quality === 'high') {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(2048, 2048);
      sunLight.shadow.radius = 2.5;
      activeRainCount = Math.min(maxRainCount, 950);
    } else {
      // Ultra
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(2048, 2048);
      sunLight.shadow.radius = 3.2;
      activeRainCount = maxRainCount;
    }
    if (sunLight.shadow.map) {
      sunLight.shadow.map.dispose();
      sunLight.shadow.map = null;
    }
    rainGeo.setDrawRange(0, activeRainCount * 2);
  };

  const update = (
    dt: number,
    timeOfDay: number,
    weather: WeatherType,
    focusPos: THREE.Vector3,
    targetScene: THREE.Scene
  ) => {
    cloudClock += dt;

    // 6:00 sunrise, 12:00 zenith, 18:00 sunset, 0:00 midnight
    const sunAngle = ((timeOfDay - 6) / 24) * Math.PI * 2;
    const sunElevation = Math.sin(sunAngle); // -1..+1
    const sunHoriz = Math.cos(sunAngle);

    const dayWeight = THREE.MathUtils.smoothstep(sunElevation, -0.14, 0.24);
    const sunsetWeight = Math.exp(-Math.pow((sunElevation - 0.04) * 5.2, 2));
    const nightFactor = 1 - dayWeight;

    // Atmospheric Zenith & Horizon blend
    workZenith.copy(cNightZenith).lerp(cDayZenith, dayWeight);
    workZenith.lerp(cSunsetZenith, sunsetWeight * 0.65);

    workHorizon.copy(cNightHorizon).lerp(cDayHorizon, dayWeight);
    workHorizon.lerp(cSunsetHorizon, sunsetWeight * 0.8);

    let rainIntensity = 0;
    let wetness = 0;
    let fogDensity = 0.0012;
    let cloudCover = 0.34;
    let cloudDarkness = 0.14;

    if (weather === 'rain') {
      rainIntensity = 0.68;
      wetness = 0.82;
      fogDensity = 0.0044;
      cloudCover = 0.84;
      cloudDarkness = 0.58;
      workZenith.lerp(cStormSky, 0.65 * dayWeight + 0.2);
      workHorizon.lerp(cStormSky, 0.6 * dayWeight + 0.22);
    } else if (weather === 'storm') {
      rainIntensity = 1.0;
      wetness = 1.0;
      fogDensity = 0.0068;
      cloudCover = 0.96;
      cloudDarkness = 0.82;
      workZenith.lerp(cStormSky, 0.85);
      workHorizon.lerp(cStormSky, 0.82);
    } else if (weather === 'fog') {
      rainIntensity = 0;
      wetness = 0.3;
      fogDensity = 0.011;
      cloudCover = 0.72;
      cloudDarkness = 0.28;
      workZenith.lerp(cFogSky, dayWeight * 0.72 + 0.15);
      workHorizon.lerp(cFogSky, dayWeight * 0.82 + 0.15);
    }

    (targetScene.background as THREE.Color).copy(workHorizon);
    if (targetScene.fog instanceof THREE.FogExp2) {
      targetScene.fog.color.copy(workHorizon);
      targetScene.fog.density = fogDensity;
    }

    // Update Sky Dome Shader Uniforms
    skyDome.position.copy(focusPos);
    skyUniforms.uZenithColor.value.copy(workZenith);
    skyUniforms.uHorizonColor.value.copy(workHorizon);
    skyUniforms.uGroundColor.value.setHex(nightFactor > 0.5 ? 0x0b101a : 0x3b4238);
    skyUniforms.uSunDir.value
      .set(sunHoriz * 0.8, Math.max(0.03, sunElevation), 0.38)
      .normalize();

    const weatherDim =
      weather === 'storm' ? 0.44 : weather === 'rain' ? 0.65 : weather === 'fog' ? 0.72 : 1.0;
    workSun.copy(cMoon).lerp(cSunDay, dayWeight).lerp(cSunSunset, sunsetWeight * 0.8);
    skyUniforms.uSunColor.value.copy(workSun);
    skyUniforms.uSunIntensity.value = dayWeight * weatherDim;
    skyUniforms.uCloudCover.value = cloudCover;
    skyUniforms.uCloudDarkness.value = Math.min(1, cloudDarkness + nightFactor * 0.55);
    skyUniforms.uTime.value = cloudClock;

    // Position Sun / Moon relative to player so directional shadow frustum stays crisp around truck
    const dist = 115;
    const lightY = Math.max(24, Math.abs(sunElevation) * dist + 18);
    sunLight.position.set(
      focusPos.x + sunHoriz * dist * 0.78,
      focusPos.y + lightY,
      focusPos.z + 44
    );
    sunLight.target.position.copy(focusPos);
    sunLight.target.updateMatrixWorld();

    sunLight.color.copy(workSun);
    sunLight.intensity = THREE.MathUtils.lerp(0.45, 2.45, dayWeight) * weatherDim;

    hemiLight.color.copy(workHorizon);
    hemiLight.groundColor.setHex(nightFactor > 0.5 ? 0x161b26 : 0x4c4439);
    hemiLight.intensity = THREE.MathUtils.lerp(0.36, 0.96, dayWeight) * weatherDim;

    // Night stars
    starPoints.position.set(focusPos.x, focusPos.y, focusPos.z);
    starMat.opacity = Math.max(0, nightFactor - (weather === 'clear' ? 0.15 : 0.78));
    starPoints.visible = starMat.opacity > 0.02;

    // Update falling rain streaks
    if (rainIntensity > 0.05) {
      rainPoints.visible = true;
      rainMat.opacity = 0.28 + rainIntensity * 0.34;
      const fallSpeed = 25 + rainIntensity * 14;
      const windX = weather === 'storm' ? 5.8 : 1.6;
      const streakLen = 0.85 + rainIntensity * 0.7;
      const posAttr = rainGeo.attributes.position as THREE.BufferAttribute;

      for (let i = 0; i < activeRainCount; i++) {
        let ry = rainSeeds[i * 3 + 1] - fallSpeed * dt;
        if (ry < -2) ry += 28;
        rainSeeds[i * 3 + 1] = ry;

        const rx = focusPos.x + rainSeeds[i * 3];
        const yWorld = focusPos.y + ry;
        const rz = focusPos.z + rainSeeds[i * 3 + 2];

        const base = i * 6;
        posAttr.array[base] = rx;
        posAttr.array[base + 1] = yWorld;
        posAttr.array[base + 2] = rz;
        posAttr.array[base + 3] = rx - windX * 0.04;
        posAttr.array[base + 4] = yWorld - streakLen;
        posAttr.array[base + 5] = rz;
      }
      posAttr.needsUpdate = true;
    } else {
      rainPoints.visible = false;
    }

    return { nightFactor, wetness, rainIntensity };
  };

  const dispose = () => {
    skyGeo.dispose();
    skyMat.dispose();
    rainGeo.dispose();
    rainMat.dispose();
    starGeo.dispose();
    starMat.dispose();
  };

  return { sunLight, hemiLight, rainPoints, starPoints, skyDome, applyQuality, update, dispose };
}

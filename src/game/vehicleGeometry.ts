import * as THREE from 'three';

/**
 * Station definition for multi-station parametric 3D automotive surface lofting.
 * Coordinate system: -Z = front, +Z = rear, +Y = up, +X = right.
 */
export interface BodyLoftStation {
  z: number;
  yBot: number;
  yMid: number;
  yBelt: number;
  yCenter: number;
  wBot: number;
  wMid: number;
  wBelt: number;
  wCrown?: number; // optional inner crown width (defaults to wBelt * 0.58)
}

export interface WheelArchSpec {
  z: number;
  y: number;
  radius: number;
  flare?: number;
}

/**
 * Generates a smooth, watertight, curved 3D automotive body hull via multi-station
 * cross-section lofting with carved semicircular wheel-arch cutouts and subtle fender flares.
 */
export function createLoftedAutomotiveBody(
  stations: BodyLoftStation[],
  arches: WheelArchSpec[] = []
): THREE.BufferGeometry {
  // 13 vertices per closed symmetric cross-section ring (CW viewed from front -Z -> +Z)
  // Ring order:
  // 0: bottom center
  // 1: +X rocker bottom
  // 2: +X lower door bulge
  // 3: +X mid door/fender flare
  // 4: +X shoulder / beltline
  // 5: +X upper deck crown
  // 6: top center crown
  // 7: -X upper deck crown
  // 8: -X shoulder / beltline
  // 9: -X mid door/fender flare
  // 10: -X lower door bulge
  // 11: -X rocker bottom
  // 12: bottom center (closed seam for crisp UVs)
  const ringCount = 13;
  const stationCount = stations.length;

  const positions = new Float32Array(stationCount * ringCount * 3);
  const uvs = new Float32Array(stationCount * ringCount * 2);

  const zMin = stations[0].z;
  const zMax = stations[stationCount - 1].z;
  const zSpan = Math.max(0.01, zMax - zMin);

  for (let s = 0; s < stationCount; s++) {
    const st = stations[s];
    const vCoord = (st.z - zMin) / zSpan;

    // Evaluate semicircular wheel-arch lift & subtle outward fender lip flare
    let archLiftY = 0;
    let archFlareX = 0;
    for (let a = 0; a < arches.length; a++) {
      const arch = arches[a];
      const dz = st.z - arch.z;
      const absDz = Math.abs(dz);
      if (absDz < arch.radius) {
        const arcY = arch.y + Math.sqrt(Math.max(0, arch.radius * arch.radius - dz * dz));
        if (arcY > st.yBot) {
          archLiftY = Math.max(archLiftY, arcY - st.yBot);
        }
        const t = 1 - absDz / arch.radius;
        archFlareX = Math.max(archFlareX, (arch.flare ?? 0.036) * Math.sin(t * Math.PI * 0.5));
      } else if (absDz < arch.radius * 1.28) {
        // Gentle fender shoulder blend around the wheel arch
        const t = 1 - (absDz - arch.radius) / (arch.radius * 0.28);
        archFlareX = Math.max(archFlareX, (arch.flare ?? 0.036) * 0.45 * t * t);
      }
    }

    const yBotSide = st.yBot + archLiftY;
    const yLowerCurve = Math.max(yBotSide + 0.05, THREE.MathUtils.lerp(st.yBot, st.yMid, 0.46));
    const yMidEff = Math.max(yLowerCurve + 0.04, st.yMid);
    const yBeltEff = Math.max(yMidEff + 0.04, st.yBelt);
    const yCrownSide = THREE.MathUtils.lerp(yBeltEff, st.yCenter, 0.72);

    const wBotEff = st.wBot + archFlareX * 0.5;
    const wLowerEff = THREE.MathUtils.lerp(st.wBot, st.wMid, 0.72) + archFlareX;
    const wMidEff = st.wMid + archFlareX * 0.85;
    const wBeltEff = st.wBelt + archFlareX * 0.25;
    const wCrownEff = st.wCrown ?? st.wBelt * 0.56;

    const ring: [number, number][] = [
      [0, st.yBot],
      [wBotEff, yBotSide],
      [wLowerEff, yLowerCurve],
      [wMidEff, yMidEff],
      [wBeltEff, yBeltEff],
      [wCrownEff, yCrownSide],
      [0, st.yCenter],
      [-wCrownEff, yCrownSide],
      [-wBeltEff, yBeltEff],
      [-wMidEff, yMidEff],
      [-wLowerEff, yLowerCurve],
      [-wBotEff, yBotSide],
      [0, st.yBot],
    ];

    for (let p = 0; p < ringCount; p++) {
      const idx = s * ringCount + p;
      positions[idx * 3] = ring[p][0];
      positions[idx * 3 + 1] = ring[p][1];
      positions[idx * 3 + 2] = st.z;

      uvs[idx * 2] = p / (ringCount - 1);
      uvs[idx * 2 + 1] = vCoord;
    }
  }

  const indices: number[] = [];
  for (let s = 0; s < stationCount - 1; s++) {
    for (let p = 0; p < ringCount - 1; p++) {
      const a = s * ringCount + p;
      const b = s * ringCount + (p + 1);
      const c = (s + 1) * ringCount + p;
      const d = (s + 1) * ringCount + (p + 1);
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Station definition for curved automotive tumblehome glass greenhouse & roof arches.
 */
export interface GreenhouseStation {
  z: number;
  yBase: number;
  yTop: number;
  yCrown: number;
  wBase: number;
  wTop: number;
}

/**
 * Builds a smooth, curved, tumblehome-tapered cabin greenhouse shell (wrap-around windshield,
 * inward-sloping side glass, curved rear window) + matching crowned roof panel.
 */
export function createLoftedGreenhouse(stations: GreenhouseStation[]): {
  glassGeo: THREE.BufferGeometry;
  roofGeo: THREE.BufferGeometry;
} {
  // 9 points across top arch from +X base -> +X mid glass -> +X roof rail -> center roof -> -X roof rail -> -X mid glass -> -X base
  const ringCount = 9;
  const n = stations.length;
  const pos = new Float32Array(n * ringCount * 3);
  const uv = new Float32Array(n * ringCount * 2);

  const zMin = stations[0].z;
  const zSpan = Math.max(0.01, stations[n - 1].z - zMin);

  for (let s = 0; s < n; s++) {
    const st = stations[s];
    const vCoord = (st.z - zMin) / zSpan;
    const yMid = THREE.MathUtils.lerp(st.yBase, st.yTop, 0.54);
    const wMid = THREE.MathUtils.lerp(st.wBase, st.wTop, 0.44) + 0.015;
    const yUpperCrown = THREE.MathUtils.lerp(st.yTop, st.yCrown, 0.72);
    const wUpperCrown = st.wTop * 0.52;

    const ring: [number, number][] = [
      [st.wBase, st.yBase],
      [wMid, yMid],
      [st.wTop, st.yTop],
      [wUpperCrown, yUpperCrown],
      [0, st.yCrown],
      [-wUpperCrown, yUpperCrown],
      [-st.wTop, st.yTop],
      [-wMid, yMid],
      [-st.wBase, st.yBase],
    ];

    for (let p = 0; p < ringCount; p++) {
      const idx = s * ringCount + p;
      pos[idx * 3] = ring[p][0];
      pos[idx * 3 + 1] = ring[p][1];
      pos[idx * 3 + 2] = st.z;
      uv[idx * 2] = p / (ringCount - 1);
      uv[idx * 2 + 1] = vCoord;
    }
  }

  const indices: number[] = [];
  for (let s = 0; s < n - 1; s++) {
    for (let p = 0; p < ringCount - 1; p++) {
      const a = s * ringCount + p;
      const b = s * ringCount + (p + 1);
      const c = (s + 1) * ringCount + p;
      const d = (s + 1) * ringCount + (p + 1);
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const glassGeo = new THREE.BufferGeometry();
  glassGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  glassGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  glassGeo.setIndex(indices);
  glassGeo.computeVertexNormals();

  // Separate crowned roof cap strip spanning stations 1..n-2 (between windshield top & rear glass top)
  const roofStart = 1;
  const roofEnd = Math.max(roofStart + 1, n - 2);
  const rCount = roofEnd - roofStart + 1;
  const rRing = 5; // +wTop -> +wCrown -> center -> -wCrown -> -wTop
  const rPos = new Float32Array(rCount * rRing * 3);
  const rUv = new Float32Array(rCount * rRing * 2);

  for (let i = 0; i < rCount; i++) {
    const st = stations[roofStart + i];
    const yUp = THREE.MathUtils.lerp(st.yTop, st.yCrown, 0.76) + 0.014;
    const yC = st.yCrown + 0.018;
    const wT = st.wTop * 0.99;
    const wC = st.wTop * 0.52;
    const pts: [number, number][] = [
      [wT, st.yTop + 0.01],
      [wC, yUp],
      [0, yC],
      [-wC, yUp],
      [-wT, st.yTop + 0.01],
    ];
    for (let p = 0; p < rRing; p++) {
      const idx = i * rRing + p;
      rPos[idx * 3] = pts[p][0];
      rPos[idx * 3 + 1] = pts[p][1];
      rPos[idx * 3 + 2] = st.z;
      rUv[idx * 2] = p / (rRing - 1);
      rUv[idx * 2 + 1] = i / Math.max(1, rCount - 1);
    }
  }

  const rIdx: number[] = [];
  for (let i = 0; i < rCount - 1; i++) {
    for (let p = 0; p < rRing - 1; p++) {
      const a = i * rRing + p;
      const b = i * rRing + (p + 1);
      const c = (i + 1) * rRing + p;
      const d = (i + 1) * rRing + (p + 1);
      rIdx.push(a, b, c);
      rIdx.push(b, d, c);
    }
  }

  const roofGeo = new THREE.BufferGeometry();
  roofGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
  roofGeo.setAttribute('uv', new THREE.BufferAttribute(rUv, 2));
  roofGeo.setIndex(rIdx);
  roofGeo.computeVertexNormals();

  return { glassGeo, roofGeo };
}

/**
 * Helper to create an angled 3D pillar or chrome trim strut connecting two exact 3D points.
 */
export function createStrutBetween(
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  thicknessX: number,
  thicknessZ: number,
  mat: THREE.Material
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = dir.length();
  const geo = new THREE.BoxGeometry(thicknessX, len, thicknessZ);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.addVectors(p1, p2).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

/**
 * Generates a realistic rounded-shoulder automotive tire + deep-dish concave alloy rim barrel
 * using LatheGeometry (revolved profile) instead of sharp flat cylinders!
 * Oriented with rotational axis along X so wheel spin is around rotation.x.
 */
export function createLatheTireAndRimGeos(
  radius: number,
  width: number,
  rimRatio = 0.67,
  segments = 20
): {
  tireGeo: THREE.BufferGeometry;
  rimGeo: THREE.BufferGeometry;
  rotorGeo: THREE.BufferGeometry;
  hubGeo: THREE.BufferGeometry;
  spokeGeo: THREE.BufferGeometry;
  caliperGeo: THREE.BufferGeometry;
} {
  const hw = width * 0.5;
  const rRim = radius * rimRatio;
  const rMidSide = THREE.MathUtils.lerp(rRim, radius, 0.56);
  const rShoulder = radius * 0.965;

  // Rounded Michelin/Pirelli tire profile revolved around Y, then rotated to X axis
  const tirePts = [
    new THREE.Vector2(rRim * 0.96, -hw * 0.86),
    new THREE.Vector2(rMidSide, -hw * 1.03),
    new THREE.Vector2(rShoulder, -hw * 0.94),
    new THREE.Vector2(radius, -hw * 0.72),
    new THREE.Vector2(radius * 1.006, 0),
    new THREE.Vector2(radius, hw * 0.72),
    new THREE.Vector2(rShoulder, hw * 0.94),
    new THREE.Vector2(rMidSide, hw * 1.03),
    new THREE.Vector2(rRim * 0.96, hw * 0.86),
  ];
  const tireGeo = new THREE.LatheGeometry(tirePts, segments);
  tireGeo.rotateZ(Math.PI / 2);
  tireGeo.computeVertexNormals();

  // Deep-dish stepped forged alloy barrel (monotonic profile for crisp outward normals)
  const rimPts = [
    new THREE.Vector2(rRim * 0.98, -hw * 0.92),
    new THREE.Vector2(rRim * 1.02, -hw * 0.84),
    new THREE.Vector2(rRim * 0.86, -hw * 0.7),
    new THREE.Vector2(rRim * 0.84, 0),
    new THREE.Vector2(rRim * 0.86, hw * 0.7),
    new THREE.Vector2(rRim * 1.02, hw * 0.84),
    new THREE.Vector2(rRim * 0.98, hw * 0.92),
  ];
  const rimGeo = new THREE.LatheGeometry(rimPts, segments);
  rimGeo.rotateZ(Math.PI / 2);
  rimGeo.computeVertexNormals();

  // Ventilated brake rotor disc recessed inside the alloy spokes
  const rotorGeo = new THREE.CylinderGeometry(rRim * 0.76, rRim * 0.76, width * 0.56, 16);
  rotorGeo.rotateZ(Math.PI / 2);

  // Center alloy hub cap
  const hubGeo = new THREE.CylinderGeometry(rRim * 0.24, rRim * 0.27, width * 0.94, 12);
  hubGeo.rotateZ(Math.PI / 2);

  // Sculpted spoke bar (placed across both faces of the concave rim)
  const spokeGeo = new THREE.BoxGeometry(width * 0.84, radius * 0.075, rRim * 1.88);
  const caliperGeo = new THREE.BoxGeometry(width * 0.54, rRim * 0.42, rRim * 0.26);

  return { tireGeo, rimGeo, rotorGeo, hubGeo, spokeGeo, caliperGeo };
}

/**
 * Generates a curved dark wheel-well arch liner tucked inside each carved wheel arch.
 * Cylinder axis aligns with X (axle width), semicircle arches over +Y spanning Z (-r..+r).
 */
export function createWheelWellTubGeo(archRadius: number, depth = 0.42): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(
    archRadius * 0.96,
    archRadius * 0.96,
    depth,
    14,
    1,
    false,
    0,
    Math.PI
  );
  geo.rotateZ(Math.PI / 2);
  return geo;
}

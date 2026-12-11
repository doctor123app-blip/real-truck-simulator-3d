import * as THREE from 'three';
import { TruckAudioEngine } from './audio';
import { TrafficAgent } from './traffic';
import { ControlInput, DriveMode, TransmissionMode } from './types';
import { WorldData } from './world';

// Authentic 10-speed heavy-duty Volvo FH16 500 gearbox ratios (1st Crawler -> 10th Overdrive)
export const MANUAL_10_RATIOS = [
  14.2, // 1st Crawler (steep Himalayan ghat launch)
  10.9, // 2nd Low
  8.4,  // 3rd
  6.5,  // 4th
  5.0,  // 5th (Top of Low Range)
  3.85, // 6th (Range Splitter -> High Range)
  2.95, // 7th
  2.26, // 8th
  1.74, // 9th
  1.34, // 10th Overdrive Highway Cruise
];
export const REVERSE_GEAR_RATIO = -11.6;
export const FINAL_DRIVE_RATIO = 3.08;
export const VOLVO_TANK_LITERS = 600;

export interface TruckPhysicsState {
  x: number;
  y: number;
  z: number;
  heading: number; // radians, 0 = facing -Z
  pitch: number; // road slope pitch
  speedMs: number; // signed forward speed (m/s)
  rpm: number;
  driveMode: DriveMode; // 'D' (Forward) | 'R' (Reverse)
  transmissionMode: TransmissionMode; // 'manual' (10-speed) | 'auto'
  gear: number; // -1 = R, 0 = N, 1..10 = 10-speed forward gears
  shiftHint: 'up' | 'down' | null;
  engineBrakeActive: boolean;
  shiftClutchTimer: number; // brief torque cut during gear change for authentic shift feel
  steerNorm: number; // -1 (left) .. +1 (right)
  engineOn: boolean;
  fuelPct: number; // 0..100 (600L twin tanks)
  fuelConsumptionLph: number; // live L/100km
  airPressureBar: number;
  engineTempC: number;
  odometerKm: number;
  payloadWeightTons: number;
  truckDamagePct: number;
  trailerAttached: boolean;
  trailerX: number;
  trailerY: number;
  trailerZ: number;
  trailerHeading: number;
  trailerPitch: number;
  // 4-point Cab air-spring suspension + 4-corner wheel travel
  suspPitch: number;
  suspPitchVel: number;
  suspRoll: number;
  suspRollVel: number;
  suspBounce: number;
  suspBounceVel: number;
  wheelSuspOffsets: [number, number, number, number]; // [FL, FR, RL, RR] vertical hub compression
  simTimeSec: number; // pause-safe deterministic simulation clock
  roadIndexHint: number;
  zoneName: string;
  slopePct: number;
  sharpTurnWarning: 'left' | 'right' | null;
  collisionFlash: number;
  lastCollisionDamage: number;
  wasBrakingHard: boolean;
}

export function createInitialPhysicsState(): TruckPhysicsState {
  return {
    x: -3.2,
    y: 4.0,
    z: -12,
    heading: 0,
    pitch: 0,
    speedMs: 0,
    rpm: 650,
    driveMode: 'D',
    transmissionMode: 'manual',
    gear: 1,
    shiftHint: null,
    engineBrakeActive: false,
    shiftClutchTimer: 0,
    steerNorm: 0,
    engineOn: true,
    fuelPct: 86,
    fuelConsumptionLph: 0,
    airPressureBar: 9.2,
    engineTempC: 82,
    odometerKm: 0,
    payloadWeightTons: 0,
    truckDamagePct: 0,
    trailerAttached: true,
    trailerX: -3.2,
    trailerY: 4.0,
    trailerZ: -12 + 2.35,
    trailerHeading: 0,
    trailerPitch: 0,
    suspPitch: 0,
    suspPitchVel: 0,
    suspRoll: 0,
    suspRollVel: 0,
    suspBounce: 0,
    suspBounceVel: 0,
    wheelSuspOffsets: [0, 0, 0, 0],
    simTimeSec: 0,
    roadIndexHint: 0,
    zoneName: 'NH-3 Mountain Highway',
    slopePct: 0,
    sharpTurnWarning: null,
    collisionFlash: 0,
    lastCollisionDamage: 0,
    wasBrakingHard: false,
  };
}

export function formatGearLabel(gear: number, mode: TransmissionMode): string {
  if (gear < 0) return 'R';
  if (gear === 0) return 'N';
  return mode === 'auto' ? `D${gear}` : `${gear}`;
}

export function spawnTruckAt(
  st: TruckPhysicsState,
  x: number,
  y: number,
  z: number,
  heading: number,
  driveMode: DriveMode = 'D'
): void {
  st.x = x;
  st.y = y;
  st.z = z;
  st.heading = heading;
  st.pitch = 0;
  st.speedMs = 0;
  st.rpm = 650;
  st.driveMode = driveMode;
  st.gear = driveMode === 'R' ? -1 : 1;
  st.shiftHint = null;
  st.engineBrakeActive = false;
  st.shiftClutchTimer = 0;
  st.steerNorm = 0;
  st.engineOn = true;
  st.suspPitch = 0;
  st.suspPitchVel = 0;
  st.suspRoll = 0;
  st.suspRollVel = 0;
  st.suspBounce = 0;
  st.suspBounceVel = 0;
  st.wheelSuspOffsets = [0, 0, 0, 0];
  st.sharpTurnWarning = null;
  st.collisionFlash = 0;

  // Position trailer cleanly aligned behind tractor 5th-wheel hitch (+2.35m along +Z local)
  const backX = Math.sin(heading);
  const backZ = Math.cos(heading);
  st.trailerX = x + backX * 2.35;
  st.trailerY = y;
  st.trailerZ = z + backZ * 2.35;
  st.trailerHeading = heading;
  st.trailerPitch = 0;
}

export function setTransmissionMode(
  st: TruckPhysicsState,
  mode: TransmissionMode,
  audio: TruckAudioEngine
): void {
  if (st.transmissionMode === mode) return;
  st.transmissionMode = mode;
  if (mode === 'auto' && st.gear === 0) {
    st.gear = st.driveMode === 'R' ? -1 : 1;
  }
  audio.playGearShift(false, true);
}

export function setManualGear(
  st: TruckPhysicsState,
  targetGear: number,
  audio: TruckAudioEngine
): void {
  const clamped = Math.max(-1, Math.min(10, Math.round(targetGear)));
  if (clamped === st.gear) return;

  // Prevent slamming directly into Reverse while moving fast forward (or vice versa)
  if (clamped === -1 && st.speedMs > 2.8) {
    audio.playGearShift(true, false);
    return;
  }
  if (clamped >= 1 && st.speedMs < -2.4) {
    audio.playGearShift(true, false);
    return;
  }

  const prevGear = st.gear;
  const crossedRange =
    (prevGear >= 1 && prevGear <= 5 && clamped >= 6) ||
    (prevGear >= 6 && clamped >= 1 && clamped <= 5);

  st.gear = clamped;
  st.driveMode = clamped < 0 ? 'R' : 'D';
  st.shiftClutchTimer = crossedRange ? 0.19 : 0.12;

  if (clamped === -1 && st.speedMs > 0) {
    st.speedMs = Math.min(st.speedMs, 1.2);
  } else if (clamped >= 1 && st.speedMs < 0) {
    st.speedMs = Math.max(st.speedMs, -1.2);
  }

  audio.playGearShift(false, crossedRange);
}

export function shiftGearUp(st: TruckPhysicsState, audio: TruckAudioEngine): void {
  if (st.transmissionMode === 'auto') {
    // Switching gears manually automatically engages 10-speed manual mode for instant control
    st.transmissionMode = 'manual';
  }
  const next = st.gear < 0 ? 0 : Math.min(10, st.gear + 1);
  setManualGear(st, next, audio);
}

export function shiftGearDown(st: TruckPhysicsState, audio: TruckAudioEngine): void {
  if (st.transmissionMode === 'auto') {
    st.transmissionMode = 'manual';
  }
  const next = st.gear > 1 ? st.gear - 1 : st.gear === 1 ? 0 : -1;
  setManualGear(st, next, audio);
}

export function setAutomaticDriveMode(
  st: TruckPhysicsState,
  mode: DriveMode,
  audio: TruckAudioEngine
): void {
  if (mode === 'R') {
    if (st.speedMs > 2.8) {
      st.speedMs = Math.min(st.speedMs, 1.4);
    }
    st.driveMode = 'R';
    st.gear = -1;
    st.shiftClutchTimer = 0.14;
    audio.playGearShift(false, false);
    return;
  }

  // Forward 'D'
  if (st.speedMs < -1.5) {
    st.speedMs = Math.max(st.speedMs, -1.2);
  }
  st.driveMode = 'D';
  if (st.gear <= 0) {
    st.gear = 1;
  }
  st.shiftClutchTimer = 0.12;
  audio.playGearShift(false, false);
}

export function stepTruckPhysics(
  st: TruckPhysicsState,
  input: ControlInput,
  dt: number,
  world: WorldData,
  trafficAgents: TrafficAgent[],
  audio: TruckAudioEngine,
  wetGripFactor: number // 1.0 dry, 0.78 rain
): { wheelSpinDelta: number; impactDamage: number } {
  const safeDt = Math.min(dt, 0.05);
  st.simTimeSec += safeDt;
  st.lastCollisionDamage = 0;

  if (st.shiftClutchTimer > 0) {
    st.shiftClutchTimer = Math.max(0, st.shiftClutchTimer - safeDt);
  }

  // 1. Steering input with realistic hydraulic speed-sensitive self-centering
  let targetSteer = 0;
  if (input.steerAxis !== null) {
    targetSteer = THREE.MathUtils.clamp(input.steerAxis, -1, 1);
  } else {
    if (input.steerLeft) targetSteer -= 1;
    if (input.steerRight) targetSteer += 1;
  }

  const speedAbs = Math.abs(st.speedMs);
  const steerSpeed = targetSteer === 0 ? 5.6 + speedAbs * 0.14 : 6.4;
  st.steerNorm = THREE.MathUtils.damp(st.steerNorm, targetSteer, steerSpeed, safeDt);

  // 2. Ground Slope, Zone & Dangerous Mountain Turn Look-Ahead
  const hasFuel = st.fuelPct > 0.05;
  const throttleEff = st.engineOn && hasFuel ? input.throttle : 0;

  const fwdX = -Math.sin(st.heading);
  const fwdZ = -Math.cos(st.heading);
  const gInfo = world.getGroundHeightAt(st.x, st.z, st.roadIndexHint);
  st.roadIndexHint = gInfo.roadIndex;
  st.zoneName = gInfo.zoneLabel ?? gInfo.roadSample.zone;

  const sampleFwdDot = fwdX * gInfo.roadSample.tx + fwdZ * gInfo.roadSample.tz;
  const roadSlope = gInfo.onYard ? 0 : gInfo.roadSample.slope * sampleFwdDot;
  st.slopePct = roadSlope * 100;

  // Scan 25m..85m ahead along NH-3 for dangerous mountain hairpin turns
  if (!gInfo.onYard && speedAbs > 3.5) {
    const dirSign = sampleFwdDot >= 0 ? 1 : -1;
    let peakCurv = 0;
    for (const lookM of [28, 52, 78]) {
      const ahead = world.getSampleByS(gInfo.roadSample.s + lookM * dirSign);
      const c = ahead.curvature * dirSign;
      if (Math.abs(c) > Math.abs(peakCurv)) peakCurv = c;
    }
    if (Math.abs(peakCurv) > 0.0145) {
      st.sharpTurnWarning = peakCurv > 0 ? 'right' : 'left';
    } else {
      st.sharpTurnWarning = null;
    }
  } else {
    st.sharpTurnWarning = null;
  }

  // 3. 10-Speed Manual & Automatic Volvo FH16 500 Drivetrain
  const wheelRad = 0.54;
  const wheelRpm = (st.speedMs / (2 * Math.PI * wheelRad)) * 60;

  // Automatic 10-speed I-Shift selector when transmissionMode === 'auto'
  if (st.transmissionMode === 'auto') {
    if (st.driveMode === 'D') {
      if (st.gear < 1) st.gear = 1;
      const currRatio = MANUAL_10_RATIOS[st.gear - 1];
      const projectedRpm = Math.abs(wheelRpm * currRatio * FINAL_DRIVE_RATIO);
      const upshiftThreshold = roadSlope > 0.04 ? 2040 : 1860;
      const downshiftThreshold = roadSlope > 0.04 ? 1160 : 960;

      if (projectedRpm > upshiftThreshold && st.gear < 10 && throttleEff > 0.14) {
        const crossedRange = st.gear === 5;
        st.gear += 1;
        st.shiftClutchTimer = crossedRange ? 0.14 : 0.08;
        audio.playGearShift(false, crossedRange);
      } else if (projectedRpm < downshiftThreshold && st.gear > 1) {
        const crossedRange = st.gear === 6;
        st.gear -= 1;
        audio.playGearShift(false, crossedRange);
      }
    } else {
      st.gear = -1;
    }
  } else {
    // Manual mode keeps driveMode synced to active gear
    st.driveMode = st.gear < 0 ? 'R' : 'D';
  }

  const activeRatio =
    st.gear < 0
      ? REVERSE_GEAR_RATIO
      : st.gear === 0
      ? 0
      : MANUAL_10_RATIOS[Math.max(0, Math.min(9, st.gear - 1))];

  const coupledRpm = activeRatio !== 0 ? Math.abs(wheelRpm * activeRatio * FINAL_DRIVE_RATIO) : 0;

  let accel = 0;
  const payloadKg = st.trailerAttached ? Math.max(0, st.payloadWeightTons) * 580 : 0;
  const massKg = st.trailerAttached ? 15200 + payloadKg : 9800;
  const clutchVal = THREE.MathUtils.clamp(input.clutch || 0, 0, 1);
  const clutchEngagement =
    st.shiftClutchTimer > 0 ? 0.15 : Math.max(0, 1 - clutchVal * 1.15);
  st.engineBrakeActive = false;
  st.shiftHint = null;

  if (!st.engineOn || !hasFuel) {
    st.rpm = THREE.MathUtils.damp(st.rpm, 0, 5.0, safeDt);
  } else if (st.gear === 0 || clutchVal > 0.72) {
    // Neutral or full clutch depression: engine revs freely with throttle, zero propulsion!
    const freeRevTarget = 630 + throttleEff * 1720;
    st.rpm = THREE.MathUtils.damp(st.rpm, freeRevTarget, throttleEff > 0.05 ? 7.5 : 4.2, safeDt);
    st.shiftHint = st.gear === 0 && speedAbs < 1.5 && throttleEff > 0.25 ? 'up' : null;
  } else {
    // Clutch engagement slip at low launch speeds (1st/2nd/R) or partial clutch slip
    const clutchSlip =
      st.shiftClutchTimer > 0
        ? 0.2
        : Math.max(
            clutchVal * 0.85,
            st.gear <= 2 || st.gear === -1
              ? Math.max(0, 1 - speedAbs / 3.8)
              : Math.max(0, 1 - speedAbs / 1.8) * 0.45
          );

    const idleFloor = 630 + throttleEff * 580 * clutchSlip;
    const rawTargetRpm = Math.max(idleFloor, coupledRpm);
    st.rpm = THREE.MathUtils.damp(st.rpm, Math.min(2420, rawTargetRpm), 8.5, safeDt);

    // Volvo D16K 500 HP (2,800 Nm peak torque @ 950..1550 RPM) torque curve
    let torqueNorm = 1.0;
    if (st.rpm < 920) {
      // Lugging in too high a gear on a hill reduces available pull!
      const lugFloor = st.gear <= 2 || st.gear === -1 ? 0.85 : 0.42;
      torqueNorm = THREE.MathUtils.lerp(lugFloor, 1.0, Math.max(0, (st.rpm - 550) / 370));
    } else if (st.rpm > 1850) {
      torqueNorm = Math.max(0.12, 1 - (st.rpm - 1850) / 560);
    }

    // Soft governor rev limiter above 2320 RPM in current gear
    const revLimiterCut = st.rpm > 2320 ? Math.max(0, 1 - (st.rpm - 2320) / 90) : 1.0;
    const damagePowerMult = Math.max(0.68, 1 - st.truckDamagePct * 0.0028);
    const maxEngineTorqueNm = 2850 * damagePowerMult;

    if (st.gear > 0) {
      if (st.speedMs < -0.1 && throttleEff > 0.05) {
        accel += throttleEff * 9.2 * clutchEngagement;
      } else {
        const driveTorque =
          throttleEff * maxEngineTorqueNm * torqueNorm * revLimiterCut * clutchEngagement;
        const wheelForce = (driveTorque * activeRatio * FINAL_DRIVE_RATIO * 0.89) / wheelRad;
        accel += (wheelForce / massKg) * wetGripFactor;
      }
    } else {
      // Reverse Gear (-1)
      if (st.speedMs > 0.1 && throttleEff > 0.05) {
        accel -= throttleEff * 9.2 * clutchEngagement;
      } else {
        const driveTorque =
          throttleEff * maxEngineTorqueNm * 0.86 * revLimiterCut * clutchEngagement;
        const wheelForce = (driveTorque * REVERSE_GEAR_RATIO * FINAL_DRIVE_RATIO * 0.86) / wheelRad;
        accel += (wheelForce / massKg) * wetGripFactor;
      }
    }

    // Volvo VEB+ Engine Compression / Jake Brake when coasting off-throttle in gear (disengaged if clutch held)
    if (throttleEff < 0.05 && speedAbs > 1.2 && clutchVal < 0.35) {
      const gearBrakeFactor = Math.min(2.6, Math.abs(activeRatio) * 0.22);
      const jakeActive = st.rpm > 1340 && st.gear >= 1 && st.gear <= 7 && speedAbs > 3.2;
      st.engineBrakeActive = jakeActive;
      const compressionDecel = 0.48 + (jakeActive ? gearBrakeFactor * 0.82 : gearBrakeFactor * 0.22);
      accel -= Math.sign(st.speedMs) * compressionDecel;
    }

    // Manual 10-speed Shift Advisory Indicator (▲ Shift Up / ▼ Shift Down)
    if (st.transmissionMode === 'manual') {
      if (st.gear >= 1 && st.gear < 10 && st.rpm > 1920) {
        st.shiftHint = 'up';
      } else if (st.gear > 1 && coupledRpm < 880 && (throttleEff > 0.25 || roadSlope > 0.035)) {
        st.shiftHint = 'down';
      }
    }
  }

  // Gravity along Himalayan mountain ghat incline (with smart hill-hold at standstill)
  const hillHold = speedAbs < 0.25 && throttleEff < 0.05 && input.brake < 0.05 && st.gear !== 0;
  if (!hillHold) {
    accel -= 9.81 * roadSlope * 0.72;
  }

  // Aerodynamic drag + heavy tire rolling resistance
  if (speedAbs > 0.05) {
    const rollingRes = 0.165 * Math.sign(st.speedMs);
    const aeroDrag = 0.00115 * st.speedMs * Math.abs(st.speedMs);
    accel -= rollingRes + aeroDrag;
  }

  // Service Air Brakes (with realistic air reservoir consumption & fade resistance)
  const airEfficiency = THREE.MathUtils.clamp((st.airPressureBar - 4.2) / 3.8, 0.55, 1.0);
  const brakePower = input.brake * 9.8 * wetGripFactor * airEfficiency;
  if (input.brake > 0.05) {
    if (speedAbs > 0.14) {
      accel -= Math.sign(st.speedMs) * brakePower;
    } else {
      st.speedMs = 0;
      accel = 0;
    }
    st.airPressureBar = Math.max(5.2, st.airPressureBar - input.brake * 0.34 * safeDt);
    if (input.brake > 0.55 && speedAbs > 3.0) {
      st.wasBrakingHard = true;
    }
  } else {
    if (st.wasBrakingHard) {
      st.wasBrakingHard = false;
      audio.playAirBrakeHiss(0.34);
    }
    if (st.engineOn) {
      st.airPressureBar = Math.min(9.6, st.airPressureBar + 0.48 * safeDt);
    }
  }

  const prevSpeed = st.speedMs;
  st.speedMs += accel * safeDt;

  // Enforce clean Forward / Reverse / Neutral speed limits
  if (st.gear > 0) {
    if (st.speedMs < 0 && (throttleEff > 0.05 || input.brake > 0.05 || hillHold)) {
      st.speedMs = 0;
    } else if (st.speedMs < -2.2) {
      st.speedMs = -2.2;
    }
    if (st.speedMs > 32.0) st.speedMs = 32.0; // ~115 km/h governed 10th overdrive max
  } else if (st.gear < 0) {
    if (st.speedMs > 0 && (throttleEff > 0.05 || input.brake > 0.05 || hillHold)) {
      st.speedMs = 0;
    } else if (st.speedMs > 1.5) {
      st.speedMs = 1.5;
    }
    if (st.speedMs < -6.4) st.speedMs = -6.4; // ~23 km/h reverse max
  } else {
    // Neutral coast bounds
    st.speedMs = THREE.MathUtils.clamp(st.speedMs, -8.0, 32.0);
  }

  // Standstill settle when off pedals
  if (Math.abs(st.speedMs) < 0.09 && throttleEff < 0.05 && Math.abs(roadSlope) < 0.04) {
    st.speedMs = 0;
  }

  const actualAccel = (st.speedMs - prevSpeed) / safeDt;

  // 4. Heavy Truck Steering Kinematics with Mountain Hairpin Lateral Grip Physics
  const wheelbase = 3.85;
  const maxSteerAngle = THREE.MathUtils.lerp(0.6, 0.25, Math.min(1, speedAbs / 26));
  const steerAngle = -st.steerNorm * maxSteerAngle;
  let yawRate = (st.speedMs / wheelbase) * Math.tan(steerAngle);

  // Realistic front-tire lateral grip limit on fast wet/mountain turns (subtle understeer!)
  const maxLatAccel = (st.trailerAttached ? 5.6 : 6.6) * wetGripFactor;
  const requestedLatAccel = Math.abs(st.speedMs * yawRate);
  if (requestedLatAccel > maxLatAccel && speedAbs > 5.0) {
    const gripRatio = maxLatAccel / requestedLatAccel;
    yawRate *= 0.45 + 0.55 * gripRatio;
    // Slight scrubbing speed loss when pushing tires past cornering grip
    st.speedMs *= Math.max(0.95, 1 - (1 - gripRatio) * 0.35 * safeDt);
  }

  st.heading += yawRate * safeDt;

  // Advance tractor position
  st.x += -Math.sin(st.heading) * st.speedMs * safeDt;
  st.z += -Math.cos(st.heading) * st.speedMs * safeDt;
  st.odometerKm += (Math.abs(st.speedMs) * safeDt) / 1000;

  // 5. Realistic Load & Gear-Dependent Diesel Fuel Consumption + Engine Coolant Temp
  if (st.engineOn && hasFuel) {
    const loadMult = st.trailerAttached ? 1.05 + st.payloadWeightTons * 0.022 : 0.82;
    const hillMult = 1 + Math.max(0, roadSlope) * 4.8;
    const rpmNorm = THREE.MathUtils.clamp((st.rpm - 550) / 1850, 0, 1);
    // Real-time liters per second calibrated so IndianOil refueling stops matter on long heavy hauls
    const litersPerSec = 0.055 + throttleEff * 0.62 * loadMult * hillMult + rpmNorm * 0.18;
    const pctDrain = (litersPerSec / VOLVO_TANK_LITERS) * 100;
    st.fuelPct = Math.max(0, st.fuelPct - pctDrain * safeDt);

    // Instantaneous fuel economy readout (L/100km when moving, or idle L/h equivalent)
    const speedKmh = speedAbs * 3.6;
    const displayL100 =
      speedKmh > 4
        ? THREE.MathUtils.clamp((litersPerSec * 1200) / Math.max(8, speedKmh), 16, 98)
        : 3.8 + throttleEff * 14;
    st.fuelConsumptionLph = THREE.MathUtils.damp(st.fuelConsumptionLph, displayL100, 3.5, safeDt);

    const climbHeat = Math.max(0, roadSlope) * 76 + st.payloadWeightTons * 0.14;
    const airflowCool = Math.min(9, speedAbs * 0.3);
    const targetTemp = THREE.MathUtils.clamp(
      80 + throttleEff * 14 + rpmNorm * 9 + climbHeat - airflowCool,
      74,
      108
    );
    st.engineTempC = THREE.MathUtils.damp(st.engineTempC, targetTemp, 0.35, safeDt);
  } else {
    st.fuelConsumptionLph = THREE.MathUtils.damp(st.fuelConsumptionLph, 0, 4, safeDt);
    st.engineTempC = THREE.MathUtils.damp(st.engineTempC, 65, 0.15, safeDt);
  }

  // 6. Road Boundary / Guardrail / Bridge / Tunnel Collision Detection
  const postGround = world.getGroundHeightAt(st.x, st.z, st.roadIndexHint);
  st.roadIndexHint = postGround.roadIndex;

  let impactDamage = 0;

  if (postGround.onYard) {
    const col = world.resolvePlazaCollision(st.x, st.z, 1.45);
    if (col.hit) {
      st.x = col.x;
      st.z = col.z;
      if (speedAbs > 1.8) {
        impactDamage = Math.max(impactDamage, speedAbs * 0.85);
      }
      st.speedMs *= -0.18;
    }
  } else {
    const smp = postGround.roadSample;
    const inSlipRoadJunction =
      smp.x < 12 &&
      smp.x > -20 &&
      ((smp.z < -12 && smp.z > -54) || (smp.z < -100 && smp.z > -146));
    const inRightLayby = world.isNearOpenLayby(st.x, st.z);

    // Clear drivable corridor inside continuous guardrails (±8.55m), tunnel curbs (±8.18m), and bridges (±8.5m)
    // accounting for Volvo FH16 1.25m half-width
    const baseMaxLat =
      smp.isTunnel || smp.isBridge ? smp.width * 0.5 - 1.15 : smp.width * 0.5 - 0.55;
    const leftLimit = -baseMaxLat;
    const rightLimit = inRightLayby ? smp.width * 0.5 + 5.2 : baseMaxLat;

    const lat = postGround.lateralOffset;
    if (lat > rightLimit || (lat < leftLimit && !inSlipRoadJunction)) {
      const clampedLat = THREE.MathUtils.clamp(lat, leftLimit, rightLimit);
      st.x = smp.x + smp.rx * clampedLat;
      st.z = smp.z + smp.rz * clampedLat;

      // Smooth realistic guardrail sliding instead of sudden harsh bounce
      if (speedAbs > 4.2) {
        impactDamage = Math.max(impactDamage, (speedAbs - 3.5) * 0.72);
        st.speedMs *= 0.82;
      } else {
        st.speedMs *= 0.92;
      }

      const roadYaw = Math.atan2(-smp.tx, -smp.tz);
      let diff = roadYaw - st.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) < Math.PI * 0.5) {
        st.heading += diff * 0.16;
      }
    }
  }

  // 7. Traffic Vehicle & AI Bus Collision Detection
  const truckRadius = 2.15;
  for (let i = 0; i < trafficAgents.length; i++) {
    const a = trafficAgents[i];
    const dx = st.x - a.worldX;
    const dz = st.z - a.worldZ;
    const minDist = truckRadius + Math.max(a.halfWidth, a.halfLength * 0.58);
    const distSq = dx * dx + dz * dz;
    if (distSq < minDist * minDist && distSq > 0.001) {
      const dist = Math.sqrt(distSq);
      const nx = dx / dist;
      const nz = dz / dist;
      const push = minDist - dist + 0.15;
      st.x += nx * push;
      st.z += nz * push;

      const relSpeed = Math.abs(st.speedMs) + Math.abs(a.currentSpeed) * 0.5;
      if (relSpeed > 1.8) {
        impactDamage = Math.max(impactDamage, relSpeed * 1.8);
      }
      st.speedMs *= -0.25;
      a.currentSpeed = 0;
    }
  }

  if (impactDamage > 0.5 && st.collisionFlash < 0.25) {
    st.collisionFlash = Math.min(1, 0.45 + impactDamage * 0.04);
    st.lastCollisionDamage = impactDamage;
    st.truckDamagePct = Math.min(100, st.truckDamagePct + impactDamage * 0.65);
    audio.playCollision(Math.min(1, impactDamage / 12));
  }

  // Smooth ground height & slope pitch alignment
  const finalG = world.getGroundHeightAt(st.x, st.z, st.roadIndexHint);
  st.y = THREE.MathUtils.damp(st.y, finalG.height, 18, safeDt);
  const targetPitch = Math.atan(roadSlope) * 0.92;
  st.pitch = THREE.MathUtils.damp(st.pitch, targetPitch, 8, safeDt);

  // 8. Articulated 5th-Wheel Semi-Trailer Kinematics (works forward AND reverse!)
  const kingpinOffset = 2.35;
  const kpX = st.x + Math.sin(st.heading) * kingpinOffset;
  const kpZ = st.z + Math.cos(st.heading) * kingpinOffset;

  if (st.trailerAttached) {
    const trailerWheelbase = 7.6;
    let angleDiff = st.heading - st.trailerHeading;
    while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
    while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

    const dTrailerHeading = (st.speedMs / trailerWheelbase) * Math.sin(angleDiff);
    st.trailerHeading += dTrailerHeading * safeDt;

    // Anti-jackknife clamp (±68 degrees)
    let clampedDiff = st.heading - st.trailerHeading;
    while (clampedDiff > Math.PI) clampedDiff -= Math.PI * 2;
    while (clampedDiff < -Math.PI) clampedDiff += Math.PI * 2;
    const maxArtic = 1.18;
    if (Math.abs(clampedDiff) > maxArtic) {
      st.trailerHeading = st.heading - Math.sign(clampedDiff) * maxArtic;
    }

    st.trailerX = kpX;
    st.trailerZ = kpZ;

    const rearX = kpX + Math.sin(st.trailerHeading) * 7.6;
    const rearZ = kpZ + Math.cos(st.trailerHeading) * 7.6;
    const rearG = world.getGroundHeightAt(rearX, rearZ, st.roadIndexHint);
    st.trailerY = st.y;
    const targetTrailerPitch = Math.atan2(st.y - rearG.height, 7.6);
    st.trailerPitch = THREE.MathUtils.damp(st.trailerPitch, targetTrailerPitch, 10, safeDt);
  }

  // 9. Realistic 4-Corner Air-Spring + Damper Suspension & Diesel Cab Vibration
  const shiftKick = st.shiftClutchTimer > 0.05 ? -0.012 : 0;
  const targetSuspPitch = THREE.MathUtils.clamp(-actualAccel * 0.0115 + shiftKick, -0.072, 0.078);
  const lateralG = st.speedMs * yawRate;
  const targetSuspRoll = THREE.MathUtils.clamp(lateralG * 0.019, -0.085, 0.085);

  // Second-order damped harmonic springs for authentic heavy-cab sway & weight transfer
  const pitchSpringAcc = (targetSuspPitch - st.suspPitch) * 44 - st.suspPitchVel * 7.4;
  st.suspPitchVel += pitchSpringAcc * safeDt;
  st.suspPitch = THREE.MathUtils.clamp(st.suspPitch + st.suspPitchVel * safeDt, -0.085, 0.085);

  const rollSpringAcc = (targetSuspRoll - st.suspRoll) * 38 - st.suspRollVel * 6.8;
  st.suspRollVel += rollSpringAcc * safeDt;
  st.suspRoll = THREE.MathUtils.clamp(st.suspRoll + st.suspRollVel * safeDt, -0.095, 0.095);

  // Road surface roughness + bridge expansion joints + deterministic diesel idle vibration
  const dieselFreq = 19 + (st.rpm / 2400) * 32;
  const dieselAmp = st.engineOn && hasFuel ? 0.0042 + throttleEff * 0.0052 : 0;
  const engineVib = Math.sin(st.simTimeSec * dieselFreq) * dieselAmp;
  const speedScale = Math.min(1, speedAbs / 10);
  const bridgeBump = finalG.roadSample.isBridge
    ? Math.sin(st.odometerKm * 1800) * speedScale * 0.018
    : 0;
  const mountainRipple =
    (Math.sin(st.odometerKm * 920) * 0.022 + Math.cos(st.odometerKm * 2150) * 0.011) * speedScale;
  const roadInput = mountainRipple + bridgeBump + engineVib;

  const springForce = (roadInput - st.suspBounce) * 58 - st.suspBounceVel * 8.4;
  st.suspBounceVel += springForce * safeDt;
  st.suspBounce = THREE.MathUtils.clamp(st.suspBounce + st.suspBounceVel * safeDt, -0.085, 0.085);

  // Per-corner wheel vertical suspension articulation [FL, FR, RL, RR]
  const bumpL = Math.sin(st.odometerKm * 1120 + 0.4) * speedScale * 0.045;
  const bumpR = Math.sin(st.odometerKm * 1120 + 2.3) * speedScale * 0.045;
  const pitchComp = st.suspPitch * 0.65;
  const rollComp = st.suspRoll * 0.55;
  st.wheelSuspOffsets[0] = THREE.MathUtils.clamp(-pitchComp - rollComp + bumpL, -0.08, 0.09);
  st.wheelSuspOffsets[1] = THREE.MathUtils.clamp(-pitchComp + rollComp + bumpR, -0.08, 0.09);
  st.wheelSuspOffsets[2] = THREE.MathUtils.clamp(pitchComp - rollComp - bumpL * 0.6, -0.08, 0.09);
  st.wheelSuspOffsets[3] = THREE.MathUtils.clamp(pitchComp + rollComp - bumpR * 0.6, -0.08, 0.09);

  st.collisionFlash = Math.max(0, st.collisionFlash - safeDt * 1.9);

  const wheelSpinDelta = (st.speedMs * safeDt) / wheelRad;
  return { wheelSpinDelta, impactDamage };
}

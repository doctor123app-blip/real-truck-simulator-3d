export class TruckAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  // Volvo FH16 500 D16K 16.1L Inline-6 4-Stroke Diesel Engine Stack
  private engineOsc1: OscillatorNode | null = null; // 1.0x firing fundamental (rpm/60 * 3 Hz)
  private engineOsc2: OscillatorNode | null = null; // 2.0x harmonic exhaust pulse
  private knockOsc: OscillatorNode | null = null;   // 1.5x diesel injection clatter harmonic
  private subOsc: OscillatorNode | null = null;     // 0.5x deep crank thump
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  // Deep twin-stack chrome exhaust resonator & rumble
  private exhaustOsc: OscillatorNode | null = null;
  private exhaustFilter: BiquadFilterNode | null = null;
  private exhaustGain: GainNode | null = null;
  private exhaustNoiseFilter: BiquadFilterNode | null = null;
  private exhaustNoiseGain: GainNode | null = null;

  // Volvo VEB+ Compression Engine Brake (Jake Brake) pulsing exhaust roar
  private jakeOsc: OscillatorNode | null = null;
  private jakeLfo: OscillatorNode | null = null;
  private jakeGain: GainNode | null = null;
  private jakeFilter: BiquadFilterNode | null = null;

  // Heavy truck reverse warning beeper (1060 Hz pulsed tone)
  private reverseBeepOsc: OscillatorNode | null = null;
  private reverseBeepGain: GainNode | null = null;

  // Turbocharger spool & wastegate tracking
  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;
  private prevThrottle = 0;
  private lastBlowOffMs = 0;

  // Tire & road rolling noise (dry asphalt rumble + wet road spray)
  private tireFilter: BiquadFilterNode | null = null;
  private tireGain: GainNode | null = null;

  // Dual-tone air horn
  private hornOsc1: OscillatorNode | null = null;
  private hornOsc2: OscillatorNode | null = null;
  private hornGain: GainNode | null = null;

  // Ambient rain
  private rainGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private unlocked = false;
  private muted = false;

  private createDieselSaturationCurve(): Float32Array<ArrayBuffer> {
    const samples = 256;
    const curve = new Float32Array(new ArrayBuffer(samples * 4));
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      // Warm asymmetric cast-iron diesel compression saturation
      curve[i] = Math.tanh(x * 2.15 + 0.08 * x * x);
    }
    return curve;
  }

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.45;
      this.masterGain.connect(this.ctx.destination);

      // Shared white noise buffer for tire/road rolling, air brakes, range splitter, rain, and impacts
      const bufSize = this.ctx.sampleRate * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // 1. Volvo D16K 16.1L Inline-6 Diesel Engine with Warm Saturation
      const shaper = this.ctx.createWaveShaper();
      shaper.curve = this.createDieselSaturationCurve();
      shaper.oversample = '2x';

      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 185;
      this.engineFilter.Q.value = 2.1;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.0;

      this.engineOsc1 = this.ctx.createOscillator();
      this.engineOsc1.type = 'sawtooth';
      this.engineOsc1.frequency.value = 30;

      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = 'triangle';
      this.engineOsc2.frequency.value = 60;

      this.knockOsc = this.ctx.createOscillator();
      this.knockOsc.type = 'square';
      this.knockOsc.frequency.value = 45;
      const knockGain = this.ctx.createGain();
      knockGain.gain.value = 0.22;

      this.subOsc = this.ctx.createOscillator();
      this.subOsc.type = 'sine';
      this.subOsc.frequency.value = 15;
      const subGain = this.ctx.createGain();
      subGain.gain.value = 0.68;

      this.engineOsc1.connect(shaper);
      this.engineOsc2.connect(shaper);
      this.knockOsc.connect(knockGain);
      knockGain.connect(shaper);
      this.subOsc.connect(subGain);
      subGain.connect(this.engineFilter);

      shaper.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.masterGain);

      this.engineOsc1.start();
      this.engineOsc2.start();
      this.knockOsc.start();
      this.subOsc.start();

      // 1b. Deep twin-stack chrome exhaust resonator & low-frequency diesel chuff
      this.exhaustFilter = this.ctx.createBiquadFilter();
      this.exhaustFilter.type = 'bandpass';
      this.exhaustFilter.frequency.value = 88;
      this.exhaustFilter.Q.value = 1.75;

      this.exhaustGain = this.ctx.createGain();
      this.exhaustGain.gain.value = 0;

      this.exhaustOsc = this.ctx.createOscillator();
      this.exhaustOsc.type = 'sawtooth';
      this.exhaustOsc.frequency.value = 45;
      this.exhaustOsc.connect(this.exhaustFilter);
      this.exhaustFilter.connect(this.exhaustGain);
      this.exhaustGain.connect(this.masterGain);
      this.exhaustOsc.start();

      const exhaustNoiseSrc = this.ctx.createBufferSource();
      exhaustNoiseSrc.buffer = this.noiseBuffer;
      exhaustNoiseSrc.loop = true;
      this.exhaustNoiseFilter = this.ctx.createBiquadFilter();
      this.exhaustNoiseFilter.type = 'lowpass';
      this.exhaustNoiseFilter.frequency.value = 165;
      this.exhaustNoiseFilter.Q.value = 1.1;
      this.exhaustNoiseGain = this.ctx.createGain();
      this.exhaustNoiseGain.gain.value = 0;
      exhaustNoiseSrc.connect(this.exhaustNoiseFilter);
      this.exhaustNoiseFilter.connect(this.exhaustNoiseGain);
      this.exhaustNoiseGain.connect(this.masterGain);
      exhaustNoiseSrc.start();

      // 1c. Volvo VEB+ Compression Engine Brake (staccato heavy diesel exhaust retarder)
      this.jakeFilter = this.ctx.createBiquadFilter();
      this.jakeFilter.type = 'bandpass';
      this.jakeFilter.frequency.value = 215;
      this.jakeFilter.Q.value = 1.4;

      const jakeModGain = this.ctx.createGain();
      jakeModGain.gain.value = 0.55;

      this.jakeGain = this.ctx.createGain();
      this.jakeGain.gain.value = 0;

      this.jakeOsc = this.ctx.createOscillator();
      this.jakeOsc.type = 'sawtooth';
      this.jakeOsc.frequency.value = 72;

      this.jakeLfo = this.ctx.createOscillator();
      this.jakeLfo.type = 'square';
      this.jakeLfo.frequency.value = 24;
      const jakeLfoDepth = this.ctx.createGain();
      jakeLfoDepth.gain.value = 0.45;
      this.jakeLfo.connect(jakeLfoDepth);
      jakeLfoDepth.connect(jakeModGain.gain);

      this.jakeOsc.connect(this.jakeFilter);
      this.jakeFilter.connect(jakeModGain);
      jakeModGain.connect(this.jakeGain);
      this.jakeGain.connect(this.masterGain);

      this.jakeOsc.start();
      this.jakeLfo.start();

      // 1d. Heavy Commercial Reverse Backup Beeper
      this.reverseBeepOsc = this.ctx.createOscillator();
      this.reverseBeepOsc.type = 'sine';
      this.reverseBeepOsc.frequency.value = 1060;
      this.reverseBeepGain = this.ctx.createGain();
      this.reverseBeepGain.gain.value = 0;
      this.reverseBeepOsc.connect(this.reverseBeepGain);
      this.reverseBeepGain.connect(this.masterGain);
      this.reverseBeepOsc.start();

      // 2. Variable-Geometry Turbocharger Spool Whistle
      this.turboOsc = this.ctx.createOscillator();
      this.turboOsc.type = 'sine';
      this.turboOsc.frequency.value = 960;
      this.turboGain = this.ctx.createGain();
      this.turboGain.gain.value = 0;
      this.turboOsc.connect(this.turboGain);
      this.turboGain.connect(this.masterGain);
      this.turboOsc.start();

      // 3. Tire & Road rolling sound (scales smoothly with truck speed & road wetness)
      const tireSrc = this.ctx.createBufferSource();
      tireSrc.buffer = this.noiseBuffer;
      tireSrc.loop = true;

      this.tireFilter = this.ctx.createBiquadFilter();
      this.tireFilter.type = 'bandpass';
      this.tireFilter.frequency.value = 160;
      this.tireFilter.Q.value = 0.9;

      this.tireGain = this.ctx.createGain();
      this.tireGain.gain.value = 0;

      tireSrc.connect(this.tireFilter);
      this.tireFilter.connect(this.tireGain);
      this.tireGain.connect(this.masterGain);
      tireSrc.start();

      // 4. Dual-tone Volvo / Indian highway air horn
      this.hornGain = this.ctx.createGain();
      this.hornGain.gain.value = 0;
      const hornFilter = this.ctx.createBiquadFilter();
      hornFilter.type = 'bandpass';
      hornFilter.frequency.value = 620;
      hornFilter.Q.value = 1.2;

      this.hornOsc1 = this.ctx.createOscillator();
      this.hornOsc1.type = 'sawtooth';
      this.hornOsc1.frequency.value = 277;
      this.hornOsc2 = this.ctx.createOscillator();
      this.hornOsc2.type = 'sawtooth';
      this.hornOsc2.frequency.value = 349;

      this.hornOsc1.connect(hornFilter);
      this.hornOsc2.connect(hornFilter);
      hornFilter.connect(this.hornGain);
      this.hornGain.connect(this.masterGain);
      this.hornOsc1.start();
      this.hornOsc2.start();

      // 5. Ambient rain loop
      const rainSrc = this.ctx.createBufferSource();
      rainSrc.buffer = this.noiseBuffer;
      rainSrc.loop = true;
      const rainFilter = this.ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 1400;
      rainFilter.Q.value = 0.7;
      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0;
      rainSrc.connect(rainFilter);
      rainFilter.connect(this.rainGain);
      this.rainGain.connect(this.masterGain);
      rainSrc.start();

      this.unlocked = true;
    } catch {
      // Ignore if audio context blocked
    }
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.45, this.ctx.currentTime, 0.05);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public playEngineStart(): void {
    if (!this.unlocked || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // Heavy 24V diesel starter crank followed by D16K compression catch roar
    const crank = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(190, now);
    filt.frequency.linearRampToValueAtTime(420, now + 0.55);
    filt.frequency.exponentialRampToValueAtTime(160, now + 0.95);

    const g = this.ctx.createGain();
    crank.type = 'sawtooth';
    crank.frequency.setValueAtTime(22, now);
    crank.frequency.linearRampToValueAtTime(26, now + 0.35);
    crank.frequency.linearRampToValueAtTime(52, now + 0.58);
    crank.frequency.exponentialRampToValueAtTime(30, now + 0.95);

    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.14);
    g.gain.setValueAtTime(0.28, now + 0.52);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.0);

    crank.connect(filt);
    filt.connect(g);
    g.connect(this.masterGain);
    crank.start(now);
    crank.stop(now + 1.05);
  }

  public updateContinuous(
    rpm: number,
    throttle: number,
    engineOn: boolean,
    hornActive: boolean,
    rainIntensity: number,
    speedKmh = 0,
    roadWetness = 0,
    engineBrakeActive = false,
    isReverse = false
  ): void {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;

    if (
      this.engineOsc1 &&
      this.engineOsc2 &&
      this.knockOsc &&
      this.subOsc &&
      this.engineFilter &&
      this.engineGain
    ) {
      // Exact 4-stroke inline-6 firing fundamental: (RPM / 60) * 3 Hz
      const safeRpm = Math.max(540, Math.min(2500, rpm));
      const rpmNorm = Math.max(0, Math.min(1, (safeRpm - 550) / 1850));
      const firingFreq = (safeRpm / 60) * 3; // 600 rpm -> 30 Hz, 1800 rpm -> 90 Hz

      this.engineOsc1.frequency.setTargetAtTime(firingFreq, now, 0.035);
      this.engineOsc2.frequency.setTargetAtTime(firingFreq * 2.0, now, 0.035);
      this.knockOsc.frequency.setTargetAtTime(firingFreq * 1.5, now, 0.035);
      this.subOsc.frequency.setTargetAtTime(firingFreq * 0.5, now, 0.035);

      // Rich load-responsive diesel combustion cutoff
      const cutoff = 135 + rpmNorm * 460 + throttle * 380;
      this.engineFilter.frequency.setTargetAtTime(cutoff, now, 0.045);

      const targetVol = engineOn ? 0.2 + throttle * 0.17 + rpmNorm * 0.11 : 0;
      this.engineGain.gain.setTargetAtTime(targetVol, now, 0.055);

      // Deep twin-stack exhaust growl swells under steep Himalayan climbs
      if (
        this.exhaustOsc &&
        this.exhaustFilter &&
        this.exhaustGain &&
        this.exhaustNoiseFilter &&
        this.exhaustNoiseGain
      ) {
        this.exhaustOsc.frequency.setTargetAtTime(firingFreq * 1.33, now, 0.04);
        this.exhaustFilter.frequency.setTargetAtTime(
          74 + rpmNorm * 145 + throttle * 115,
          now,
          0.055
        );
        const exhaustVol = engineOn ? 0.12 + throttle * 0.21 + rpmNorm * 0.09 : 0;
        this.exhaustGain.gain.setTargetAtTime(exhaustVol, now, 0.055);

        this.exhaustNoiseFilter.frequency.setTargetAtTime(
          120 + rpmNorm * 230 + throttle * 290,
          now,
          0.055
        );
        const noiseVol = engineOn ? 0.05 + throttle * 0.17 + rpmNorm * 0.06 : 0;
        this.exhaustNoiseGain.gain.setTargetAtTime(noiseVol, now, 0.065);
      }

      // Volvo VEB+ Compression Engine Brake staccato exhaust roar
      if (this.jakeOsc && this.jakeLfo && this.jakeGain && this.jakeFilter) {
        this.jakeOsc.frequency.setTargetAtTime(firingFreq * 1.05, now, 0.04);
        this.jakeLfo.frequency.setTargetAtTime(Math.max(12, firingFreq * 0.48), now, 0.04);
        this.jakeFilter.frequency.setTargetAtTime(160 + rpmNorm * 280, now, 0.05);
        const jakeTarget = engineOn && engineBrakeActive ? 0.16 + rpmNorm * 0.14 : 0;
        this.jakeGain.gain.setTargetAtTime(jakeTarget, now, 0.05);
      }
    }

    // Reverse backup beeper (clean 0.45s ON / 0.45s OFF cycle)
    if (this.reverseBeepGain) {
      const beepCycleOn = isReverse && engineOn && Math.floor(now * 2.2) % 2 === 0;
      this.reverseBeepGain.gain.setTargetAtTime(beepCycleOn ? 0.055 : 0, now, 0.012);
    }

    if (this.turboOsc && this.turboGain) {
      const boost =
        engineOn && rpm > 1120 ? ((rpm - 1120) / 1280) * (0.32 + throttle * 0.68) : 0;
      this.turboOsc.frequency.setTargetAtTime(920 + boost * 1550, now, 0.07);
      this.turboGain.gain.setTargetAtTime(boost * 0.052, now, 0.07);

      // Heavy-truck turbo wastegate flutter on throttle lift-off / upshift
      const nowMs = performance.now();
      if (
        engineOn &&
        this.prevThrottle > 0.52 &&
        throttle < 0.15 &&
        rpm > 1360 &&
        nowMs - this.lastBlowOffMs > 1050
      ) {
        this.lastBlowOffMs = nowMs;
        this.playTurboBlowOff();
      }
    }
    this.prevThrottle = throttle;

    // Tire & road rolling sound proportional to road speed + wet asphalt spray
    if (this.tireFilter && this.tireGain) {
      const speedNorm = Math.min(1, Math.max(0, speedKmh / 100));
      const targetCutoff = 130 + speedNorm * 420 + roadWetness * 650;
      const targetGain =
        engineOn && speedKmh > 2 ? (0.04 + speedNorm * 0.24) * (1 + roadWetness * 0.4) : 0;
      this.tireFilter.frequency.setTargetAtTime(targetCutoff, now, 0.07);
      this.tireGain.gain.setTargetAtTime(targetGain, now, 0.08);
    }

    if (this.hornGain) {
      this.hornGain.gain.setTargetAtTime(hornActive ? 0.34 : 0, now, 0.025);
    }

    if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(rainIntensity * 0.16, now, 0.15);
    }
  }

  public playGearShift(grind = false, rangeSplit = false): void {
    if (!this.unlocked || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // Mechanical heavy truck shift linkage clunk (or synchro grind if forced)
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = grind ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(grind ? 195 : 132, now);
    osc.frequency.exponentialRampToValueAtTime(grind ? 88 : 46, now + (grind ? 0.2 : 0.095));
    g.gain.setValueAtTime(grind ? 0.32 : 0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (grind ? 0.23 : 0.11));
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.25);

    // Pneumatic shifter air-assist click (stronger pneumatic hiss when crossing Low 1-5 <-> High 6-10 range!)
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(rangeSplit ? 2800 : 2100, now);
    filt.frequency.exponentialRampToValueAtTime(rangeSplit ? 1100 : 1400, now + (rangeSplit ? 0.2 : 0.08));
    filt.Q.value = rangeSplit ? 1.8 : 1.2;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(rangeSplit ? 0.2 : 0.11, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + (rangeSplit ? 0.22 : 0.09));
    src.connect(filt);
    filt.connect(ng);
    ng.connect(this.masterGain);
    src.start(now);
    src.stop(now + (rangeSplit ? 0.24 : 0.1));
  }

  public playAirBrakeHiss(duration = 0.36): void {
    if (!this.unlocked || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(2400, now);
    filt.frequency.exponentialRampToValueAtTime(880, now + duration);
    filt.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + duration + 0.03);
  }

  private playTurboBlowOff(): void {
    if (!this.unlocked || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(1950, now);
    filt.frequency.exponentialRampToValueAtTime(920, now + 0.24);
    filt.Q.value = 3.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.095, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.27);
  }

  public playIndicatorTick(on: boolean): void {
    if (!this.unlocked || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(on ? 980 : 720, now);
    g.gain.setValueAtTime(0.045, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  public playCollision(intensity: number): void {
    if (!this.unlocked || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const amt = Math.min(1, Math.max(0.2, intensity));

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.25);
    g.gain.setValueAtTime(0.45 * amt, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.3);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 650;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.32 * amt, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    src.connect(filt);
    filt.connect(ng);
    ng.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.24);
  }

  public dispose(): void {
    try {
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.unlocked = false;
  }
}

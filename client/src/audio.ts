// Procedural audio engine: gothic music loops and sound effects synthesized
// with WebAudio — no audio files needed, works fully offline.
// Music: a slow minor-key organ/pad progression (menu) and a tenser battle
// variant with a heartbeat-like pulse. SFX: short synthesized blips.

type OscType = OscillatorType;

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private chordIndex = 0;
  soundOn = true;
  musicOn = true;
  mode: "menu" | "battle" | null = null;

  private ensure(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.16;
      this.musicGain.connect(this.master);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return this.ctx;
  }

  unlock() {
    this.ensure();
  }

  setSound(on: boolean) {
    this.soundOn = on;
  }
  setMusic(on: boolean) {
    this.musicOn = on;
    if (!on) this.stopMusic();
    else if (this.mode) this.startMusic(this.mode);
  }

  // ----- music -----
  startMusic(mode: "menu" | "battle") {
    if (!this.musicOn) {
      this.mode = mode;
      return;
    }
    const ctx = this.ensure();
    if (!ctx) return;
    if (this.mode === mode && this.musicTimer !== null) return;
    this.stopMusic();
    this.mode = mode;
    this.chordIndex = 0;
    const step = () => this.playChord();
    step();
    this.musicTimer = window.setInterval(step, mode === "battle" ? 2100 : 2600);
  }

  stopMusic() {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    this.mode = null;
  }

  private tone(
    dest: GainNode,
    freq: number,
    start: number,
    dur: number,
    type: OscType,
    vol: number,
  ) {
    if (!this.ctx || !this.master) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    const t0 = Math.max(0, start);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.08, dur / 3));
    gain.gain.setValueAtTime(vol, Math.max(t0, start + dur - 0.3));
    gain.gain.linearRampToValueAtTime(0, t0 + dur);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  private playChord() {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain) return;
    // A minor gothic progression: Am – F – C – E (battle adds low pulse).
    const chords: number[][] = [
      [110, 220, 261.63, 329.63],
      [87.31, 174.61, 220, 261.63],
      [98, 196, 246.94, 293.66],
      [82.41, 164.81, 207.65, 246.94],
    ];
    const chord = chords[this.chordIndex % chords.length]!;
    this.chordIndex++;
    const now = ctx.currentTime;
    const dur = this.mode === "battle" ? 2.1 : 2.6;
    for (const f of chord) {
      this.tone(this.musicGain, f, now, dur, "triangle", 0.16);
      this.tone(this.musicGain, f * 2, now, dur, "sine", 0.05);
    }
    // Sparse bell melody note.
    const melody = [440, 523.25, 659.25, 523.25, 587.33, 440, 392, 329.63];
    const note = melody[(this.chordIndex * 3) % melody.length]!;
    this.tone(this.musicGain, note, now + dur * 0.4, 0.7, "sine", 0.12);
    if (this.mode === "battle" && this.musicGain) {
      // War-drum pulse.
      for (let i = 0; i < 4; i++) {
        this.tone(this.musicGain, 55, now + i * (dur / 4), 0.16, "sine", 0.5);
      }
    }
  }

  // ----- sfx -----
  private blip(freqA: number, freqB: number, dur: number, type: OscType, vol: number) {
    if (!this.soundOn) return;
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqA, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqB), now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  shoot() {
    this.blip(880, 320, 0.09, "square", 0.05);
  }
  hit() {
    this.blip(220, 90, 0.08, "sawtooth", 0.06);
  }
  explosion() {
    this.blip(160, 40, 0.35, "sawtooth", 0.16);
  }
  freeze() {
    this.blip(1200, 1800, 0.18, "sine", 0.09);
  }
  thunder() {
    this.blip(1400, 120, 0.22, "square", 0.11);
  }
  heal() {
    this.blip(520, 880, 0.25, "sine", 0.09);
  }
  towerHit() {
    this.blip(120, 55, 0.2, "sawtooth", 0.14);
  }
  cardDraw() {
    this.blip(660, 990, 0.12, "triangle", 0.08);
  }
  merge() {
    this.blip(523, 1046, 0.2, "triangle", 0.1);
  }
  // ----- 打击感分档 impact sounds (2026-12-20) -----
  // Synthesized thumps: a pitched sine drop (the body) layered
  // with a filtered noise burst (the crack). Each tier has its
  // own weight so 平A / 普通 / 高级 / 传说 are told apart by ear.
  // Internal per-sound throttles are a second guard against
  // multi-target stacking (the engine throttles first).
  private lastAt: Record<string, number> = {};
  private noiseBuf: AudioBuffer | null = null;

  private gate(key: string, gapMs: number): boolean {
    const now = performance.now();
    if (now - (this.lastAt[key] ?? -1e9) < gapMs) return false;
    this.lastAt[key] = now;
    return true;
  }

  private thump(freqA: number, freqB: number, dur: number, vol: number) {
    if (!this.soundOn) return;
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freqA, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(28, freqB), now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  private noise(dur: number, vol: number, filterType: BiquadFilterType, freqA: number, freqB: number) {
    if (!this.soundOn) return;
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    if (!this.noiseBuf) {
      const len = Math.floor(ctx.sampleRate * 0.6);
      this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freqA, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqB), now + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  // 平A命中： a dry tick, quiet enough to hear every shot without
  // fatigue. Crit: brighter crack + a real thump under it.
  aaHit() {
    if (!this.gate("aaHit", 60)) return;
    this.blip(1500, 720, 0.05, "square", 0.028);
    this.noise(0.045, 0.035, "highpass", 2600, 1800);
  }
  aaCrit() {
    if (!this.gate("aaCrit", 80)) return;
    this.blip(1900, 640, 0.09, "square", 0.05);
    this.thump(210, 64, 0.16, 0.16);
    this.noise(0.09, 0.07, "bandpass", 3200, 1200);
  }

  // 普通卡落地： weight grows with star, still clearly below 高级.
  normalImpact(star: number) {
    if (!this.gate("normalImpact", 55)) return;
    const k = Math.max(1, Math.min(4, star));
    this.thump(150 + k * 22, 52, 0.13 + k * 0.035, 0.1 + k * 0.035);
    this.noise(0.1 + k * 0.03, 0.05 + k * 0.02, "lowpass", 900 + k * 350, 220);
    if (k >= 4) this.blip(880, 1320, 0.14, "triangle", 0.05);
  }

  // 高级卡起势： a short rising whoosh at the staff orb.
  advancedCast() {
    if (!this.gate("advancedCast", 90)) return;
    this.noise(0.22, 0.045, "bandpass", 500, 2400);
    this.blip(520, 940, 0.16, "sine", 0.035);
  }
  // 高级卡命中/落地： deep thump + crack + a metallic ping tail.
  advancedImpact() {
    if (!this.gate("advancedImpact", 80)) return;
    this.thump(190, 44, 0.3, 0.26);
    this.noise(0.24, 0.13, "lowpass", 2400, 180);
    this.blip(1560, 1180, 0.18, "triangle", 0.045);
  }

  // 传说卡手动首放起势： low swell, rising shimmer, bell strike.
  legendaryCast() {
    if (!this.gate("legendaryCast", 200)) return;
    this.thump(88, 55, 0.55, 0.2);
    this.noise(0.5, 0.05, "bandpass", 380, 3200);
    this.blip(660, 1320, 0.4, "sine", 0.06);
    this.blip(990, 1980, 0.34, "sine", 0.04);
  }
  // 传说卡命中： sub drop + crash + bell — the heaviest beat.
  legendaryImpact() {
    if (!this.gate("legendaryImpact", 150)) return;
    this.thump(150, 30, 0.55, 0.4);
    this.noise(0.45, 0.2, "lowpass", 3200, 90);
    this.blip(1175, 880, 0.5, "triangle", 0.07);
    this.blip(587, 440, 0.6, "sine", 0.09);
  }

  // 古龙吐息点火： a roaring exhale, every breath.
  dragonBreath() {
    if (!this.gate("dragonBreath", 180)) return;
    this.noise(0.7, 0.16, "lowpass", 1400, 240);
    this.thump(96, 40, 0.6, 0.24);
    this.blip(196, 98, 0.5, "sawtooth", 0.05);
  }

  // ----- 元素反应触发音 (2026-12-21) -----
  // One short, tell-apart-by-ear cue per reaction, layered from the
  // same thump/noise/blip primitives as the impact tiers. A global
  // gate keeps a field of simultaneous reactions from stacking into
  // noise; the counter chip and plates carry the rest.
  reaction(key: string) {
    if (!this.gate("reaction", 90)) return;
    switch (key) {
      case "vaporize": // 蒸发： steam hiss lifting away
        this.noise(0.32, 0.09, "highpass", 1800, 5200);
        this.blip(620, 1240, 0.24, "sine", 0.06);
        break;
      case "overload": // 超载： the explosion itself, with a crack
        this.thump(170, 38, 0.34, 0.3);
        this.noise(0.26, 0.16, "lowpass", 3200, 160);
        this.blip(1500, 300, 0.16, "square", 0.05);
        break;
      case "freeze": // 冻结： two crystal pings, ice locking shut
        this.blip(1568, 2093, 0.16, "sine", 0.08);
        this.blip(2093, 2637, 0.2, "sine", 0.06);
        this.noise(0.12, 0.04, "highpass", 4200, 6000);
        break;
      case "burning": // 燃烧： low crackle catching
        this.noise(0.4, 0.1, "lowpass", 900, 260);
        this.blip(392, 196, 0.3, "sawtooth", 0.045);
        break;
      case "swirl": // 扩散： a whoosh sweeping outward
        this.noise(0.34, 0.11, "bandpass", 500, 2600);
        this.blip(520, 1040, 0.26, "triangle", 0.05);
        break;
    }
  }

  victory() {
    if (!this.soundOn) return;
    const ctx = this.ensure();
    if (!ctx || !this.musicGain) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.tone(this.musicGain!, f, now + i * 0.14, 0.5, "triangle", 0.25);
    });
  }
  defeat() {
    if (!this.soundOn) return;
    const ctx = this.ensure();
    if (!ctx || !this.musicGain) return;
    const now = ctx.currentTime;
    [329.63, 261.63, 220, 164.81].forEach((f, i) => {
      this.tone(this.musicGain!, f, now + i * 0.2, 0.6, "triangle", 0.22);
    });
  }
}

export const audio = new AudioEngine();

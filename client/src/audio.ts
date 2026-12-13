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

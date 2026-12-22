import type { SceneId } from "./story";

// A small synth engine: everything you hear is generated live, so there are no audio files or licenses.
const ROOTS: Record<SceneId, number[]> = {
  bay: [45, 41, 48, 43], wynwood: [50, 46, 53, 48], ocho: [40, 45, 47, 40],
  circle: [38, 38, 45, 43], mangrove: [36, 43, 41, 36], tower: [43, 45, 41, 48], dawn: [48, 43, 45, 41],
};
const TEMPO: Record<SceneId, number> = { bay: 98, wynwood: 112, ocho: 104, circle: 76, mangrove: 72, tower: 104, dawn: 96 };
const CALM = new Set<SceneId>(["circle", "mangrove"]);
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export class Synth {
  private ctx = new AudioContext();
  private out = this.ctx.createGain();
  private echo = this.ctx.createDelay(1);
  private noise: AudioBuffer;
  private scene: SceneId = "bay";
  private step = 0;
  private next = 0;
  private timer: ReturnType<typeof setInterval>;

  constructor() {
    const limiter = this.ctx.createDynamicsCompressor();
    this.out.gain.value = 0;
    this.out.connect(limiter).connect(this.ctx.destination);
    const feedback = this.ctx.createGain();
    feedback.gain.value = 0.38;
    this.echo.delayTime.value = 0.29;
    this.echo.connect(feedback).connect(this.echo);
    this.echo.connect(this.out);
    this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate / 2, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.next = this.ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 40);
    void this.ctx.resume();
    this.setMuted(false);
  }

  setScene(scene: SceneId) {
    this.scene = scene;
  }
  setMuted(muted: boolean) {
    this.out.gain.setTargetAtTime(muted ? 0 : 0.5, this.ctx.currentTime, 0.4);
  }
  dispose() {
    clearInterval(this.timer);
    void this.ctx.close();
  }

  /** Rising sparkle when a choice is made */
  chime() {
    const root = ROOTS[this.scene][0] ?? 45;
    [24, 31, 36, 43].forEach((n, i) => this.tone(root + n, this.ctx.currentTime + i * 0.06, 0.35, "triangle", 0.12, 6000));
  }

  private schedule() {
    const len = 60 / TEMPO[this.scene] / 4;
    // Skip ahead after the tab was asleep instead of playing a burst of old notes.
    if (this.next < this.ctx.currentTime - 0.5) this.next = this.ctx.currentTime + 0.05;
    while (this.next < this.ctx.currentTime + 0.15) {
      this.beat(this.step, this.next, len);
      this.step = (this.step + 1) % 64;
      this.next += len;
    }
  }

  private beat(s: number, t: number, len: number) {
    const root = ROOTS[this.scene][Math.floor(s / 16) % 4] ?? 45;
    const calm = CALM.has(this.scene);
    const q = s % 16;
    if (q === 0) for (const n of [12, 15, 19, 24]) this.tone(root + n, t, len * 16, "sawtooth", 0.028, calm ? 700 : 1100, 0.5);
    if (!calm || q % 4 === 0) this.tone(root - (q % 8 === 6 ? 0 : 12), t, len * 0.9, "sawtooth", 0.15, 420);
    const arp = [0, 7, 12, 15, 19, 15, 12, 7][s % 8] ?? 0;
    if (!calm || s % 2 === 0) this.tone(root + 24 + arp, t, len * 1.4, "square", 0.022, 2600);
    if (calm) return;
    if (q % 4 === 0) this.kick(t);
    if (q % 8 === 4) this.hit(t, 0.22, 1400, 0.2);
    if (q % 2 === 0) this.hit(t, 0.05, 8000, 0.04);
  }

  private tone(midi: number, t: number, dur: number, type: OscillatorType, vol: number, cutoff: number, attack = 0.005) {
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    const lp = this.ctx.createBiquadFilter();
    osc.type = type;
    osc.frequency.value = hz(midi);
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(cutoff, t);
    lp.frequency.exponentialRampToValueAtTime(cutoff * 0.35, t + dur);
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(vol, t + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(lp).connect(amp).connect(this.out);
    if (type !== "sawtooth") amp.connect(this.echo);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  private kick(t: number) {
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    amp.gain.setValueAtTime(0.5, t);
    amp.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    osc.connect(amp).connect(this.out);
    osc.start(t);
    osc.stop(t + 0.3);
  }

  private hit(t: number, vol: number, freq: number, dur: number) {
    const src = this.ctx.createBufferSource();
    const amp = this.ctx.createGain();
    const hp = this.ctx.createBiquadFilter();
    src.buffer = this.noise;
    hp.type = "highpass";
    hp.frequency.value = freq;
    amp.gain.setValueAtTime(vol, t);
    amp.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(hp).connect(amp).connect(this.out);
    src.start(t);
    src.stop(t + dur + 0.02);
  }
}

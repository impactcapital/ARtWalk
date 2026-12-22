import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { MOODS, city, landmark, makeUniforms, palms, sky, sparks, water } from "./scenery";
import type { SceneId } from "./story";

export type XRMode = "immersive-vr" | "immersive-ar";
export interface Page {
  place: string;
  text: string;
  choices: string[];
}

const EYE = 1.7;
const PALMS: Record<SceneId, [number, number, number][]> = {
  bay: [[-11, -17, 1], [-14.5, -23, 1.25], [12, -19, 1.1], [17, -28, 1.35], [-23, -34, 1.2]],
  wynwood: [], mangrove: [],
  ocho: [[-10, -13, 0.8], [10, -17, 0.9], [-11, -30, 1], [11, -36, 1]],
  circle: [[-17, -22, 1.1], [18, -25, 1.2]],
  tower: [[-13, -26, 1.1], [13, -27, 1.05], [-18, -38, 1.3], [19, -40, 1.25]],
  dawn: [[-10, -15, 1.1], [12, -18, 1.2], [18, -29, 1.4], [-19, -30, 1.3]],
};

export async function xrModes(): Promise<XRMode[]> {
  const xr = navigator.xr;
  if (!xr) return [];
  const modes: XRMode[] = ["immersive-vr", "immersive-ar"];
  const ok = await Promise.all(modes.map((m) => xr.isSessionSupported(m).catch(() => false)));
  return modes.filter((_, i) => ok[i]);
}

export class World {
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(60, 1, 0.05, 900);
  private stage = new THREE.Group();
  private content = new THREE.Group();
  private mirror = new THREE.Group();
  private panel = new THREE.Group();
  private uniforms = makeUniforms();
  private skyMesh = sky(this.uniforms);
  private clock = new THREE.Clock();
  private look = { yaw: 0, pitch: 0.04, toYaw: 0, toPitch: 0.04 };
  private gyro: THREE.Quaternion | null = null;
  private gyroYaw: number | null = null;
  private quality = Math.min(window.devicePixelRatio, 1.75);
  private frames = { n: 0, time: 0 };
  private tabletop = false;
  private calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  private page: Page = { place: "", text: "", choices: [] };
  private current: SceneId | null = null;
  private stop = new AbortController();

  constructor(canvas: HTMLCanvasElement, private onChoice: (index: number) => void) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    this.renderer.xr.enabled = true;
    this.renderer.setClearColor(0x000000, 0);
    this.composer = new EffectComposer(this.renderer);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.6, 0.86);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.mirror.scale.y = -1;
    this.stage.add(this.skyMesh, this.mirror, this.content, water(this.uniforms));
    this.camera.position.set(0, EYE, 4);
    this.scene.add(this.stage, this.panel);
    this.panel.visible = false;
    for (const i of [0, 1]) this.addController(i);

    const { signal } = this.stop;
    window.addEventListener("resize", () => this.resize(), { signal });
    this.addLook(canvas, signal);
    this.resize();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  // ── Story ────────────────────────────────────────────────────────────────

  setPage(sceneId: SceneId, page: Page) {
    this.page = page;
    if (sceneId !== this.current) this.build(sceneId);
    this.drawPanel();
  }

  private build(id: SceneId) {
    this.current = id;
    const mood = MOODS[id], u = this.uniforms;
    u.uZenith.value.set(mood.zenith); u.uMiddle.value.set(mood.middle); u.uHorizon.value.set(mood.horizon);
    u.uSun.value.set(mood.sun); u.uWater.value.set(mood.water); u.uNeonA.value.set(mood.neon[0]); u.uNeonB.value.set(mood.neon[1]);
    u.uSunY.value = mood.sunY; u.uStars.value = mood.stars;

    free(this.content);
    this.content.clear();
    this.mirror.clear();
    const layout = id === "wynwood" || id === "ocho" ? "canal" : id === "bay" || id === "dawn" ? "skyline" : "far";
    this.content.add(city(u, layout, 11 + id.length * 7), palms(PALMS[id], mood.neon[0]), landmark(id), sparks(mood.neon[1], id === "mangrove" || id === "circle" ? 420 : 130));
    this.mirror.add(...this.content.clone().children);
    // Water sorts between the reflections below it and the light beams above it.
    this.content.traverse((o) => { if (isGlass(o)) o.renderOrder = 6; });
    this.mirror.traverse((o) => { if (isGlass(o)) o.renderOrder = 1; });
    this.sizeSparks();
    Object.assign(this.look, { toYaw: 0, toPitch: id === "tower" ? 0.17 : id === "ocho" || id === "wynwood" ? 0.1 : 0.04 });
  }

  /** Point sprites ignore the size of their parent, so the tabletop city needs them shrunk by hand. */
  private sizeSparks() {
    this.content.traverse((o) => {
      if (o instanceof THREE.Points) (o.material as THREE.PointsMaterial).size = 0.13 * (this.tabletop ? 0.008 : 1);
    });
  }

  // ── Frame ────────────────────────────────────────────────────────────────

  private frame() {
    const dt = Math.min(this.clock.getDelta(), 0.1), t = this.clock.elapsedTime, xr = this.renderer.xr.isPresenting;
    this.uniforms.uTime.value = this.calm ? t * 0.25 : t;
    for (const group of [this.content, this.mirror]) group.traverse((o) => animate(o, t, dt));

    if (xr) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    const l = this.look, ease = 1 - Math.exp(-dt * 5);
    l.yaw += (l.toYaw - l.yaw) * ease;
    l.pitch += (l.toPitch - l.pitch) * ease;
    const sway = this.calm ? 0 : 1;
    this.camera.position.set(Math.sin(t * 0.3) * 0.25 * sway, EYE + Math.sin(t * 0.8) * 0.07 * sway, 4);
    this.camera.quaternion.setFromEuler(new THREE.Euler(l.pitch, l.yaw, Math.sin(t * 0.55) * 0.012 * sway, "YXZ"));
    if (this.gyro) this.camera.quaternion.premultiply(this.gyro);
    this.composer.render();
    this.tune(dt);
  }

  /** Lowers resolution on slow phones until motion is smooth. */
  private tune(dt: number) {
    this.frames.n++;
    this.frames.time += dt;
    if (this.frames.n < 45) return;
    const average = this.frames.time / this.frames.n;
    this.frames = { n: 0, time: 0 };
    if (average > 1 / 34 && this.quality > 0.7) {
      this.quality = Math.max(0.7, this.quality * 0.8);
      if (this.quality < 1) this.bloom.enabled = false;
      this.resize();
    }
  }

  private resize() {
    if (this.renderer.xr.isPresenting) return;
    const w = window.innerWidth, h = window.innerHeight, tall = h > w;
    this.renderer.setPixelRatio(this.quality);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.quality);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.fov = tall ? 74 : 56;
    // Lift the horizon so the story text never sits on top of the view.
    this.camera.setViewOffset(w, h, 0, h * (tall ? 0.2 : 0.1), w, h);
    this.camera.updateProjectionMatrix();
  }

  // ── Looking around ───────────────────────────────────────────────────────

  private addLook(canvas: HTMLCanvasElement, signal: AbortSignal) {
    let last: { x: number; y: number } | null = null;
    canvas.addEventListener("pointerdown", (e) => { last = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); }, { signal });
    canvas.addEventListener("pointermove", (e) => {
      if (!last) return;
      const k = 2.2 / Math.min(window.innerWidth, 900);
      this.look.toYaw = clamp(this.look.toYaw + (e.clientX - last.x) * k, 1.35);
      this.look.toPitch = clamp(this.look.toPitch + (e.clientY - last.y) * k, 0.7);
      last = { x: e.clientX, y: e.clientY };
    }, { signal });
    for (const type of ["pointerup", "pointercancel"] as const) canvas.addEventListener(type, () => { last = null; }, { signal });
  }

  /** Must be called from a tap: iPhones ask for motion permission. Returns false if unavailable or refused. */
  async enableMotion(): Promise<boolean> {
    if (typeof DeviceOrientationEvent === "undefined") return false;
    const ask = (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission;
    if (ask && (await ask().catch(() => "denied")) !== "granted") return false;
    const euler = new THREE.Euler(), base = new THREE.Quaternion(), tilt = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2);
    const up = new THREE.Vector3(0, 1, 0), z = new THREE.Vector3(0, 0, 1), rad = THREE.MathUtils.degToRad;
    window.addEventListener("deviceorientation", (e) => {
      if (e.alpha === null || e.beta === null || e.gamma === null) return;
      base.setFromEuler(euler.set(rad(e.beta), rad(e.alpha), -rad(e.gamma), "YXZ")).multiply(tilt);
      base.multiply(new THREE.Quaternion().setFromAxisAngle(z, -rad(screen.orientation?.angle ?? 0)));
      // Whatever way the phone first points becomes "forward".
      this.gyroYaw ??= new THREE.Euler().setFromQuaternion(base, "YXZ").y;
      this.gyro = new THREE.Quaternion().setFromAxisAngle(up, -this.gyroYaw).multiply(base);
    }, { signal: this.stop.signal });
    return true;
  }

  // ── Headsets and AR ──────────────────────────────────────────────────────

  async enterXR(mode: XRMode, onEnd: () => void) {
    if (!navigator.xr) throw new Error("WebXR is not available");
    const session = await navigator.xr.requestSession(mode, { optionalFeatures: ["local-floor", "hand-tracking"] });
    const ar = mode === "immersive-ar";
    this.camera.clearViewOffset();
    this.camera.position.set(0, 0, 0);
    this.camera.quaternion.identity();
    this.tabletop = ar;
    this.sizeSparks();
    this.skyMesh.visible = !ar;
    this.mirror.visible = !ar;
    this.uniforms.uClear.value = ar ? 1 : 0;
    // AR: the whole city becomes a glowing model about two meters wide, at table height.
    this.stage.scale.setScalar(ar ? 0.008 : 1);
    this.stage.position.set(0, ar ? 0.8 : 0, ar ? -0.8 : -4);
    this.panel.position.set(0, ar ? 1.42 : 1.75, ar ? -1.25 : -2.7);
    this.panel.scale.setScalar(ar ? 0.36 : 1);
    this.panel.visible = true;
    session.addEventListener("end", () => {
      this.panel.visible = false;
      this.tabletop = false;
      this.sizeSparks();
      this.skyMesh.visible = this.mirror.visible = true;
      this.uniforms.uClear.value = 0;
      this.stage.scale.setScalar(1);
      this.stage.position.set(0, 0, 0);
      this.resize();
      onEnd();
    });
    this.renderer.xr.setReferenceSpaceType("local-floor");
    await this.renderer.xr.setSession(session);
  }

  private addController(index: number) {
    const hand = this.renderer.xr.getController(index);
    const line = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -4)]);
    const ray = new THREE.Line(line, new THREE.LineBasicMaterial({ color: "#2ff3e0" }));
    ray.visible = false;
    hand.addEventListener("connected", (e) => { ray.visible = e.data.targetRayMode === "tracked-pointer"; });
    hand.addEventListener("disconnected", () => { ray.visible = false; });
    hand.addEventListener("select", () => {
      hand.updateMatrixWorld();
      const caster = new THREE.Raycaster();
      caster.ray.origin.setFromMatrixPosition(hand.matrixWorld);
      caster.ray.direction.set(0, 0, -1).transformDirection(hand.matrixWorld);
      const hit = caster.intersectObjects(this.panel.children, false).find((h) => typeof h.object.userData["choice"] === "number");
      if (hit) this.onChoice(hit.object.userData["choice"] as number);
    });
    hand.add(ray);
    this.scene.add(hand);
  }

  /** Story and choices as glowing signs, for inside a headset where web page text is not visible. */
  private drawPanel() {
    free(this.panel);
    this.panel.clear();
    const story = sign(1024, 560, (g) => {
      g.fillStyle = "rgba(8,10,34,0.86)"; g.fillRect(0, 0, 1024, 560);
      g.fillStyle = "#2ff3e0"; g.font = "600 38px 'Josefin Sans', sans-serif"; g.fillText(this.page.place, 48, 74);
      g.fillStyle = "#fff4e2"; g.font = "400 40px 'Josefin Sans', sans-serif";
      wrap(g, this.page.text, 928).forEach((line, i) => g.fillText(line, 48, 140 + i * 52));
    });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.2), story);
    board.position.y = 0.62;
    this.panel.add(board);
    this.page.choices.forEach((label, i) => {
      const button = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.26), sign(1024, 121, (g) => {
        g.fillStyle = "#ff4f9a"; g.fillRect(0, 0, 1024, 121);
        g.fillStyle = "#0a0a22"; g.font = "700 46px 'Josefin Sans', sans-serif"; g.fillText(label, 40, 78);
      }));
      button.position.y = -0.18 - i * 0.31;
      button.userData = { choice: i };
      this.panel.add(button);
    });
  }

  dispose() {
    this.stop.abort();
    this.renderer.setAnimationLoop(null);
    void this.renderer.xr.getSession()?.end();
    free(this.stage);
    free(this.panel);
    this.composer.dispose();
    this.renderer.dispose();
  }
}

function animate(o: THREE.Object3D, t: number, dt: number) {
  const { spin, bob, phase, flap, y } = o.userData as { spin?: number; bob?: number; phase?: number; flap?: number; y?: number };
  if (spin) o.rotation.y += spin * dt;
  if (bob) {
    const base = y ?? (o.userData["y"] = o.position.y as number);
    o.position.y = (base as number) + Math.sin(t * 1.1 + (phase ?? 0)) * bob;
  }
  if (flap) o.rotation.z = flap * (0.15 + Math.sin(t * 4.2 + (o.parent?.userData["phase"] as number | undefined ?? 0)) * 0.5);
}

function isGlass(o: THREE.Object3D): boolean {
  const m = (o as THREE.Mesh).material as THREE.Material | undefined;
  return !Array.isArray(m) && m?.transparent === true;
}

function free(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    mesh.geometry?.dispose();
    for (const m of [mesh.material ?? []].flat()) {
      (m as THREE.MeshBasicMaterial).map?.dispose();
      m.dispose();
    }
  });
}

function sign(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.MeshBasicMaterial {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d");
  if (g) draw(g);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map, transparent: true, side: THREE.DoubleSide });
}

function wrap(g: CanvasRenderingContext2D, text: string, max: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (g.measureText(next).width > max && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  return line ? [...lines, line] : lines;
}

function clamp(v: number, limit: number): number {
  return Math.max(-limit, Math.min(limit, v));
}

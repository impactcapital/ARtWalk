import * as THREE from "three";
import type { SceneId } from "./story";

export interface Mood {
  zenith: string; middle: string; horizon: string; sun: string;
  /** Sun height, roughly -0.2 (set) to 0.5 */
  sunY: number;
  stars: number;
  water: string;
  neon: [string, string];
}

export const MOODS: Record<SceneId, Mood> = {
  bay: { zenith: "#101a4a", middle: "#c2307e", horizon: "#ff9a56", sun: "#ffe08a", sunY: 0.13, stars: 0.15, water: "#04243a", neon: ["#ff4f9a", "#2ff3e0"] },
  wynwood: { zenith: "#08102e", middle: "#3b1d6b", horizon: "#e8467c", sun: "#ff7a9c", sunY: 0.03, stars: 0.5, water: "#071a33", neon: ["#ffd23f", "#ff4f9a"] },
  ocho: { zenith: "#12103a", middle: "#8a2452", horizon: "#ff7b3d", sun: "#ffc15e", sunY: 0.06, stars: 0.4, water: "#1a1430", neon: ["#ff7b3d", "#2ff3e0"] },
  circle: { zenith: "#030b1f", middle: "#0b3350", horizon: "#1f9aa0", sun: "#c9fff4", sunY: 0.24, stars: 1, water: "#02161f", neon: ["#2ff3e0", "#d6fff8"] },
  mangrove: { zenith: "#01110f", middle: "#043a35", horizon: "#12806b", sun: "#a8ffd8", sunY: 0.3, stars: 0.3, water: "#02201c", neon: ["#5dffb0", "#2ff3e0"] },
  tower: { zenith: "#0d1140", middle: "#5b2a7d", horizon: "#ff8a8a", sun: "#ffd0b0", sunY: -0.02, stars: 0.6, water: "#0a1738", neon: ["#ffd9a0", "#ff4f9a"] },
  dawn: { zenith: "#3f7fc4", middle: "#ffa3a0", horizon: "#ffe3a8", sun: "#fff6d8", sunY: 0.17, stars: 0, water: "#1c6f86", neon: ["#ff6f91", "#17b8b0"] },
};

const SKY = /* glsl */ `
  uniform vec3 uZenith, uMiddle, uHorizon, uSun;
  uniform float uSunY, uStars, uTime;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  vec3 skyColor(vec3 dir, float detail) {
    float h = clamp(dir.y, 0.0, 1.0);
    vec3 c = mix(uHorizon, uMiddle, smoothstep(0.0, 0.22, h));
    c = mix(c, uZenith, smoothstep(0.16, 0.72, h));
    // thin evening clouds
    float a = atan(dir.x, -dir.z);
    float cloud = sin(a * 5.0 + h * 34.0) * 0.5 + sin(a * 11.0 - h * 61.0 + 1.7) * 0.3 + sin(a * 23.0 + h * 90.0) * 0.2;
    c += uSun * smoothstep(0.35, 1.0, cloud) * 0.16 * smoothstep(0.03, 0.12, h) * (1.0 - smoothstep(0.22, 0.45, h));
    // sun, cut into slats like a deco louver
    vec3 s = normalize(vec3(0.0, uSunY, -1.0));
    float d = distance(normalize(dir), s);
    float disc = 1.0 - smoothstep(0.2, 0.204, d);
    float below = (s.y - dir.y) / 0.2;
    float slat = below < 0.0 ? 1.0 : smoothstep(below * 0.55, below * 0.55 + 0.07, fract(below * 6.0));
    c = mix(c, mix(uSun, uHorizon * 1.15, clamp(below * 0.5 + 0.5, 0.0, 1.0)), disc * mix(1.0, slat, detail));
    c += uSun * 0.34 * exp(-d * 4.2);
    vec2 cell = floor(vec2(a * 90.0, dir.y * 130.0));
    float star = step(0.9965, hash(cell)) * (0.5 + 0.5 * sin(uTime * 2.0 + hash(cell + 3.0) * 40.0));
    return c + star * uStars * smoothstep(0.2, 0.5, h) * detail;
  }`;

export type Uniforms = Record<
  "uZenith" | "uMiddle" | "uHorizon" | "uSun" | "uWater" | "uNeonA" | "uNeonB", { value: THREE.Color }
> & Record<"uSunY" | "uStars" | "uTime" | "uClear", { value: number }>;

export function makeUniforms(): Uniforms {
  const m = MOODS.bay;
  return {
    uZenith: { value: new THREE.Color(m.zenith) }, uMiddle: { value: new THREE.Color(m.middle) },
    uHorizon: { value: new THREE.Color(m.horizon) }, uSun: { value: new THREE.Color(m.sun) },
    uWater: { value: new THREE.Color(m.water) }, uNeonA: { value: new THREE.Color(m.neon[0]) },
    uNeonB: { value: new THREE.Color(m.neon[1]) }, uSunY: { value: m.sunY }, uStars: { value: m.stars },
    uTime: { value: 0 }, uClear: { value: 0 },
  };
}

export function sky(uniforms: Uniforms): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(400, 48, 32),
    new THREE.ShaderMaterial({
      uniforms, side: THREE.BackSide, depthWrite: false,
      vertexShader: `varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `${SKY} varying vec3 vDir;
        void main() {
          gl_FragColor = vec4(skyColor(normalize(vDir), 1.0), 1.0);
          #include <colorspace_fragment>
        }`,
    })
  );
  mesh.renderOrder = -10;
  return mesh;
}

/** Real reflections of the same sky, over a mirrored copy of the city that shows through from below. */
export function water(uniforms: Uniforms): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(260, 64).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false,
      vertexShader: `varying vec3 vPos, vWorld; void main() { vPos = position; vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `${SKY} uniform vec3 uWater; uniform float uClear; varying vec3 vPos, vWorld;
        float wave(vec2 p) {
          float t = uTime;
          return sin(p.x * 0.9 + t * 0.9) * 0.5 + sin(p.y * 1.7 - t * 1.6 + sin(p.x * 0.6) * 1.4) * 0.6
            + sin((p.x + p.y) * 2.9 + t * 2.1) * 0.28 + sin((p.x * 1.3 - p.y) * 5.3 - t * 2.9) * 0.14;
        }
        void main() {
          vec2 p = vPos.xz + vec2(0.0, -uTime * 2.2);
          float dist = length(vPos.xz);
          float calm = 0.075 / (1.0 + dist * 0.035);
          float e = 0.06, h = wave(p);
          vec3 n = normalize(vec3((h - wave(p + vec2(e, 0.0))) / e * calm, 1.0, (h - wave(p + vec2(0.0, e))) / e * calm));
          vec3 v = normalize(vWorld - cameraPosition);
          vec3 r = reflect(v, n); r.y = abs(r.y);
          float fres = 0.1 + 0.9 * pow(1.0 - max(dot(-v, n), 0.0), 3.0);
          vec3 c = mix(uWater, skyColor(normalize(r), 0.0), fres);
          float glint = pow(max(dot(normalize(r), normalize(vec3(0.0, max(uSunY, 0.03), -1.0))), 0.0), 220.0);
          c += uSun * glint * 0.9;
          float edge = 1.0 - smoothstep(200.0, 258.0, dist);
          gl_FragColor = vec4(c, mix(mix(0.62, 0.9, smoothstep(20.0, 160.0, dist)), 0.55, uClear) * mix(1.0, edge, uClear));
          #include <colorspace_fragment>
        }`,
    })
  );
  mesh.renderOrder = 5;
  return mesh;
}

function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

type Layout = "skyline" | "canal" | "far";

/** Flooded deco towers: lit windows, rounded eyebrow bands and neon spines, drawn in one shader. */
export function city(uniforms: Uniforms, layout: Layout, seed: number): THREE.InstancedMesh {
  const r = rng(seed);
  const spots: THREE.Matrix4[] = [];
  const push = (x: number, z: number, w: number, h: number, d: number) => {
    spots.push(new THREE.Matrix4().compose(new THREE.Vector3(x, h / 2 - 1.5, z), new THREE.Quaternion(), new THREE.Vector3(w, h, d)));
    if (h > 26 && r() > 0.35) push(x, z, w * 0.62, h * (1.18 + r() * 0.15), d * 0.62);
  };
  if (layout === "canal") {
    for (let i = 0; i < 15; i++) for (const side of [-1, 1]) {
      const w = 9 + r() * 6;
      push(side * (13 + w / 2 + r() * 2.5), 6 - i * 11, w, 9 + r() * 15 + i * 1.3, 9.4);
    }
  }
  const n = layout === "canal" ? 34 : 86;
  for (let i = 0; i < n; i++) {
    const a = -1.45 + (2.9 * (i + r() * 0.8)) / n;
    const dist = (layout === "far" ? 135 : 95) + r() * 60;
    const middle = Math.exp(-((a + 0.42) ** 2) * 7) + 0.75 * Math.exp(-((a - 0.55) ** 2) * 11);
    // Leave the sun a gap to sink into.
    const gap = Math.min(1, Math.abs(a) / 0.16);
    push(Math.sin(a) * dist, -Math.cos(a) * dist, 6 + r() * 9, (7 + r() * 13 + middle * (24 + r() * 30)) * (0.25 + 0.75 * gap), 6 + r() * 9);
  }
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `varying vec3 vN, vP; flat varying vec3 vS; flat varying float vSeed; varying float vDist;
      void main() {
        vN = normal; vS = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vP = (position + 0.5) * vS; vSeed = fract(instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.71);
        vDist = length((instanceMatrix * vec4(position, 1.0)).xz);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `uniform vec3 uHorizon, uMiddle, uNeonA, uNeonB; uniform float uTime, uStars;
      varying vec3 vN, vP; flat varying vec3 vS; flat varying float vSeed; varying float vDist;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); }
      void main() {
        bool side = abs(vN.x) > 0.5;
        float u = side ? vP.z : vP.x, wide = side ? vS.z : vS.x;
        vec3 wall = mix(vec3(0.035, 0.04, 0.1), uMiddle * 0.32, 0.35 + 0.3 * vSeed) * (side ? 0.75 : 1.0);
        vec3 c = wall;
        if (abs(vN.y) < 0.5) {
          vec2 cell = vec2(u / 1.15, vP.y / 1.5), id = floor(cell), f = fract(cell);
          float lit = step(0.5 + 0.22 * sin(vSeed * 40.0), hash(id + vSeed * 91.0));
          float pane = smoothstep(0.14, 0.2, f.x) * smoothstep(0.86, 0.8, f.x) * smoothstep(0.24, 0.3, f.y) * smoothstep(0.8, 0.74, f.y);
          vec3 lamp = mix(vec3(1.0, 0.78, 0.46), uNeonB, step(0.86, hash(id + 7.0)));
          c += lamp * pane * lit * (0.42 + 0.5 * hash(id + 2.0));
          vec3 neon = fract(vSeed * 7.0) > 0.5 ? uNeonA : uNeonB;
          float spine = smoothstep(0.24, 0.05, abs(u - wide * 0.5)) * step(0.55, fract(vSeed * 13.0));
          float crown = smoothstep(0.26, 0.08, abs(vS.y - vP.y - 0.35)) + smoothstep(0.2, 0.06, abs(vS.y - vP.y - 1.25));
          float hum = 0.88 + 0.12 * sin(uTime * 3.0 + vSeed * 50.0);
          c += neon * (spine * smoothstep(0.0, vS.y, vP.y) + crown * step(0.3, fract(vSeed * 29.0))) * 1.5 * hum;
        }
        float haze = smoothstep(18.0, 210.0, vDist) * 0.5;
        gl_FragColor = vec4(mix(c, uHorizon * 0.7 + uMiddle * 0.12, haze), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, spots.length);
  spots.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.frustumCulled = false;
  return mesh;
}

export const glow = (color: string, boost = 1.6) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(boost) });
const ink = () => new THREE.MeshBasicMaterial({ color: "#0a0a22" });

export function palms(spots: [number, number, number][], rim: string): THREE.Group {
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, -2, 0), new THREE.Vector3(0.3, 4, 0), new THREE.Vector3(1.5, 8.5, 0));
  const trunk = new THREE.TubeGeometry(curve, 12, 0.17, 6);
  const verts: number[] = [];
  for (let f = 0; f < 11; f++) {
    const a = (f / 11) * Math.PI * 2 + 0.3, len = 3.4 + (f % 3) * 0.4;
    const at = (t: number): [number, number, number] => [1.5 + Math.cos(a) * len * t, 8.5 + 1.5 * t - 3.3 * t * t, Math.sin(a) * len * t];
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) {
      const t0 = i / 9, t1 = (i + 0.62) / 9, p = at(t0), q = at(t1), w = 1.0 * Math.sin(Math.PI * (0.12 + t0 * 0.85));
      verts.push(...p, ...q, q[0] - Math.sin(a) * w * s, q[1] - 0.45 * w, q[2] + Math.cos(a) * w * s);
    }
  }
  const leaves = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  const leafMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(rim).multiplyScalar(0.16).add(new THREE.Color("#0a0a22")), side: THREE.DoubleSide });
  const trunkMat = ink();
  const group = new THREE.Group();
  spots.forEach(([x, z, s], i) => {
    const palm = new THREE.Group();
    palm.add(new THREE.Mesh(trunk, trunkMat), new THREE.Mesh(leaves, leafMat));
    palm.position.set(x, 0, z);
    palm.scale.setScalar(s);
    palm.rotation.y = i * 2.1;
    group.add(palm);
  });
  return group;
}

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  if (g) draw(g);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const PAINT = ["#ff4f9a", "#2ff3e0", "#ffd23f", "#ff7b3d", "#7a5cff", "#fff3e0"];

/** Generated murals: a watching face, a flamingo wave, and deco sunbursts. Original art, new for each seed. */
function mural(seed: number): THREE.CanvasTexture {
  return canvasTexture(768, 512, (g) => {
    const r = rng(seed * 7919 + 3), pick = () => PAINT[Math.floor(r() * PAINT.length)] ?? "#fff";
    g.fillStyle = ["#141046", "#0b2f4a", "#3a0f45"][seed % 3] ?? "#141046";
    g.fillRect(0, 0, 768, 512);
    const cx = 200 + r() * 368, cy = 210 + r() * 100;
    for (let i = 0; i < 26; i++) {
      g.beginPath(); g.moveTo(cx, cy);
      g.arc(cx, cy, 900, (i / 26) * Math.PI * 2, ((i + 0.5) / 26) * Math.PI * 2);
      g.fillStyle = `${PAINT[(i + seed) % 4] ?? "#fff"}55`; g.fill();
    }
    for (let b = 0; b < 5; b++) {
      g.beginPath(); g.moveTo(0, 512);
      const base = 330 + b * 40, amp = 24 + r() * 40, k = 0.006 + r() * 0.01, ph = r() * 6;
      for (let x = 0; x <= 768; x += 12) g.lineTo(x, base + Math.sin(x * k + ph) * amp);
      g.lineTo(768, 512); g.fillStyle = pick(); g.fill();
    }
    // The face
    g.fillStyle = pick(); g.beginPath(); g.ellipse(cx, cy, 118, 158, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = pick(); g.beginPath(); g.ellipse(cx, cy, 118, 158, 0, -Math.PI / 2, Math.PI / 2); g.fill();
    for (const s of [-1, 1]) {
      g.fillStyle = "#fff8ec"; g.beginPath(); g.ellipse(cx + s * 48, cy - 22, 34, 19, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#0a0a22"; g.beginPath(); g.arc(cx + s * 48, cy - 22, 13, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = "#0a0a22"; g.lineWidth = 9; g.lineCap = "round";
    g.beginPath(); g.moveTo(cx, cy - 26); g.quadraticCurveTo(cx + 24, cy + 34, cx - 8, cy + 38); g.stroke();
    g.fillStyle = "#ff2f5e"; g.beginPath(); g.ellipse(cx, cy + 86, 40, 16, 0, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 90; i++) {
      g.fillStyle = pick(); g.globalAlpha = 0.75;
      g.beginPath(); g.arc(r() * 768, r() * 512, 1 + r() * 6, 0, Math.PI * 2); g.fill();
    }
  });
}

function domino(a: number, b: number): THREE.Group {
  const face = canvasTexture(128, 256, (g) => {
    g.fillStyle = "#fff4e2"; g.fillRect(0, 0, 128, 256);
    g.fillStyle = "#ff7b3d"; g.fillRect(14, 125, 100, 6);
    const pips = (n: number, top: number) => {
      const k = [32, 64, 96], at: [number, number][] = [];
      for (let i = 0; i < n; i++) at.push([k[i % 3] ?? 64, k[Math.floor(i / 3)] ?? 64]);
      g.fillStyle = "#10143c";
      for (const [x, y] of at) { g.beginPath(); g.arc(x, top + y, 10, 0, Math.PI * 2); g.fill(); }
    };
    pips(a, 0); pips(b, 128);
  });
  const front = new THREE.MeshBasicMaterial({ map: face }), edge = glow("#2ff3e0", 1.3);
  const group = new THREE.Group();
  group.add(new THREE.Mesh(new THREE.BoxGeometry(1.5, 3, 0.36), [edge, edge, edge, edge, front, front]));
  return group;
}

function flamingo(): THREE.Group {
  const pink = glow("#ff6fa8", 1.15), deep = glow("#ff3d80", 1.2), bird = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 10), pink);
  body.scale.set(0.75, 0.6, 1.35);
  const neckLine = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.1, -0.5), new THREE.Vector3(0, 0.05, -1.2), new THREE.Vector3(0, 0.3, -1.7), new THREE.Vector3(0, 0.2, -2.1)]);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.4, 6).rotateX(-Math.PI / 2 - 0.5), ink());
  beak.position.set(0, 0.1, -2.35);
  const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.9).rotateX(Math.PI / 2), deep);
  legs.position.z = 1.5;
  bird.add(body, new THREE.Mesh(new THREE.TubeGeometry(neckLine, 14, 0.09, 6), pink), beak, legs);
  for (const s of [-1, 1]) {
    const wing = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([0, 0, -0.45, s * 1.2, 0, -0.55, 0, 0, 0.55, s * 1.2, 0, -0.55, s * 2.3, 0, 0.15, 0, 0, 0.55], 3));
    const mesh = new THREE.Mesh(wing, new THREE.MeshBasicMaterial({ color: "#ff7fb2", side: THREE.DoubleSide }));
    mesh.userData = { flap: s };
    bird.add(mesh);
  }
  return bird;
}

function flock(): THREE.Group {
  const group = new THREE.Group();
  [[0, 0], [-3.4, 2.6], [3.4, 2.8], [-6.6, 5.4], [6.9, 5.2], [-10, 8]].forEach(([x = 0, z = 0], i) => {
    const b = flamingo();
    b.position.set(x, 8 + (i % 2) * 0.6, -22 + z);
    b.userData = { bob: 0.35, phase: i * 0.9 };
    group.add(b);
  });
  return group;
}

/** Light that fades along its length. fromTip: brightest at the point of a cone. */
const beamMaterial = (color: string, strength = 1, fromTip = false) =>
  new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { c: { value: new THREE.Color(color) }, k: { value: strength }, tip: { value: fromTip ? 1 : 0 } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 c; uniform float k, tip; varying vec2 vUv; void main() { gl_FragColor = vec4(c, pow(mix(1.0 - vUv.y, vUv.y, tip), 1.6 + tip) * k); }`,
  });

/** The landmark for each scene. Movement is described in userData so the reflected copy moves too. */
export function landmark(scene: SceneId): THREE.Group {
  const g = new THREE.Group();
  if (scene === "bay" || scene === "dawn") g.add(flock());
  if (scene === "wynwood") {
    for (let i = 0; i < 8; i++) {
      const side = i % 2 ? 1 : -1, wall = new THREE.Group();
      const art = new THREE.Mesh(new THREE.PlaneGeometry(13, 8.7), new THREE.MeshBasicMaterial({ map: mural(i + 1) }));
      const frame = new THREE.Mesh(new THREE.PlaneGeometry(13.4, 9.1), glow(i % 4 < 2 ? "#ffd23f" : "#ff4f9a", 1.7));
      frame.position.z = -0.05;
      wall.add(frame, art);
      wall.position.set(side * 9.6, 5.3, -11 - Math.floor(i / 2) * 15);
      wall.rotation.y = -side * 0.95;
      g.add(wall);
    }
  }
  if (scene === "ocho") {
    for (let i = 0; i < 16; i++) {
      const t = i / 15, tile = domino(1 + ((i * 5) % 9), 1 + ((i * 7) % 9));
      tile.position.set(Math.sin(t * Math.PI * 2.1) * 6.5, 2.6 + t * 7.5, -10 - t * 21);
      tile.rotation.set(0.2, t * 4, 0.35 * Math.sin(i));
      tile.userData = { bob: 0.3, phase: i * 0.7, spin: 0.24 };
      g.add(tile);
    }
  }
  if (scene === "circle") {
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2, x = Math.cos(a) * 8, z = -19 + Math.sin(a) * 8;
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.42, 10 + (i % 5) * 2.4, 14, 1, true), beamMaterial(i % 3 ? "#2ff3e0" : "#d6fff8", 0.5));
      beam.position.set(x, (10 + (i % 5) * 2.4) / 2, z);
      const stone = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.09, 8, 24).rotateX(Math.PI / 2), glow("#d6fff8", 1.4));
      stone.position.set(x, 0.12, z);
      g.add(beam, stone);
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(8, 0.07, 8, 96).rotateX(Math.PI / 2), glow("#2ff3e0", 1.8));
    ring.position.set(0, 0.1, -19);
    g.add(ring);
  }
  if (scene === "mangrove") {
    const r = rng(77), bark = new THREE.MeshBasicMaterial({ color: "#04211f" }), lit = glow("#5dffb0", 1.2);
    for (let i = 0; i < 60; i++) {
      const side = i % 2 ? 1 : -1, z = 2 - Math.floor(i / 2) * 1.7, w = 3.2 + r() * 2.4, top = 5 + r() * 3.4;
      const line = new THREE.QuadraticBezierCurve3(new THREE.Vector3(side * w, -1.2, z), new THREE.Vector3(side * (w - 0.5 - r()), top * 0.85, z + r() - 0.5), new THREE.Vector3(side * (r() * 2.4 - 0.9), top, z + r() * 2 - 1));
      g.add(new THREE.Mesh(new THREE.TubeGeometry(line, 16, 0.09 + r() * 0.13, 6), i % 9 === 0 ? lit : bark));
    }
  }
  if (scene === "tower") {
    const z = -88, stone = new THREE.MeshBasicMaterial({ color: "#e8a27c" });
    const windows = canvasTexture(256, 512, (c) => {
      c.fillStyle = "#e39c7a"; c.fillRect(0, 0, 256, 512);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 6; x++) { c.fillStyle = (x * 7 + y * 5) % 4 ? "#fff1b8" : "#6b3350"; c.fillRect(20 + x * 38, 14 + y * 31, 20, 20); }
    });
    const faced = new THREE.MeshBasicMaterial({ map: windows });
    const box = (w: number, h: number, y: number, m: THREE.Material) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), m);
      b.position.set(0, y + h / 2, z);
      g.add(b);
    };
    box(26, 1.4, 7.1, stone);
    const arches = canvasTexture(512, 160, (c) => {
      c.fillStyle = "#a85f6e"; c.fillRect(0, 0, 512, 160);
      for (let x = 0; x < 9; x++) { c.fillStyle = "#ffe3a0"; c.beginPath(); c.arc(40 + x * 54, 66, 17, Math.PI, 0); c.lineTo(57 + x * 54, 132); c.lineTo(23 + x * 54, 132); c.fill(); }
    });
    box(26, 8.6, -1.5, new THREE.MeshBasicMaterial({ map: arches })); box(13, 27, 6.5, faced); box(14, 0.8, 33.5, stone); box(9.4, 7, 34.3, faced); box(10.2, 0.6, 41.3, stone); box(5.4, 4.5, 41.9, stone);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 3.4, 8, 1, true), glow("#ffe9b0", 1.5));
    drum.position.set(0, 48, z);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(2.3, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), stone);
    dome.position.set(0, 49.6, z);
    g.add(drum, dome);
    for (let i = 0; i < 4; i++) {
      const cone = new THREE.ConeGeometry(5, 70, 24, 1, true).translate(0, -35, 0).rotateX(-Math.PI / 2 - 0.12);
      const beam = new THREE.Mesh(cone, beamMaterial("#ffe3a0", 0.3, true));
      const arm = new THREE.Group();
      arm.position.set(0, 48, z);
      arm.rotation.y = (i * Math.PI) / 2;
      arm.userData = { spin: 0.28 };
      arm.add(beam);
      g.add(arm);
    }
  }
  return g;
}

export function sparks(color: string, count: number): THREE.Points {
  const r = rng(5), pos: number[] = [];
  for (let i = 0; i < count; i++) pos.push((r() - 0.5) * 44, r() * 14, 4 - r() * 56);
  const geo = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({ color, size: 0.13, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
}

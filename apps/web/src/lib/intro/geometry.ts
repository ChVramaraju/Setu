/**
 * Deterministic 3D Geometry Generators for the Setu Cinematic Intro
 *
 * All 5 morph target formations share the exact same particle buffer count:
 *   0. aUniverse      — Deep multi-depth stardust + emerging horizon beam (preserved)
 *   1. aWave          — Three interwoven silk-like sinusoidal ribbons (preserved)
 *   2. aConstellation — Open-portal intersecting 3D orbital ellipses + 8 nodes (preserved)
 *   3. aEmblem        — Symmetrical Setu arch + 4 orbs + lotus emblem (preserved as Scene 04!)
 *   4. aBridge        — Final cosmic golden bridge, sweeping ribbons above/below & ember cosmos
 */

export interface ParticleGeometryData {
  count: number;
  universe: Float32Array;
  wave: Float32Array;
  constellation: Float32Array;
  emblem: Float32Array;
  bridge: Float32Array;
  size: Float32Array;
  seed: Float32Array;
  colorMix: Float32Array;
  role: Float32Array; // 0 = ribbon/core, 1 = ambient depth dust, 2 = node/lotus highlight, 3 = reflection
}

/** Deterministic Mulberry32 PRNG — identical output across SSR/client/runs. */
export function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Shared horizontal y-offset for the Scene 04 emblem reflection plane (preserved). */
export const EMBLEM_HORIZON_Y = -0.72;

/** Outer circular halo radius for Scene 04 emblem (preserved). */
export const EMBLEM_HALO_RADIUS = 2.48;

/** Final Scene 05 cosmic bridge center deck Y position (world space). */
export const BRIDGE_DECK_Y = -0.58;

/** Half-width of the level central bridge span before perspective wings angle downward. */
export const BRIDGE_CENTER_HALF = 2.75;

/** Compute the Y height along the smoothly curved perspective golden bridge deck. */
export function sampleBridgeDeckY(x: number): number {
  const absX = Math.abs(x);
  if (absX <= 2.15) return BRIDGE_DECK_Y;
  // Smooth architectural ease into the angled perspective wings (no robotic kink!)
  const d = absX - 2.15;
  const smooth = d * d / (d + 1.45);
  return BRIDGE_DECK_Y - smooth * 0.088;
}

/**
 * Sample a point along one of the lush flowing golden energy ribbons in Scene 05.
 * Ribbons sweep dramatically high at the outer edges and weave tightly behind/around
 * the central horizon bridge & silhouettes — matching the cosmic bridge reference!
 */
export function sampleCosmicRibbon(
  ribbonIndex: number,
  u: number,
  span = 18.8,
  isUnderBridge = false,
): [number, number, number] {
  const x = (u - 0.5) * span;
  const n = x / (span * 0.5); // -1 .. 1
  const absN = Math.abs(n);

  if (isUnderBridge) {
    // Sweeping mirrored streams curving downward off both outer bridge wings
    const idx = ribbonIndex % 8;
    const phase = idx * 0.85 + 0.3;
    const drop = Math.pow(Math.max(0, absN - 0.12), 1.45) * (1.2 + (idx % 3) * 0.55);
    const wave =
      Math.sin(n * Math.PI * (1.45 + (idx % 4) * 0.25) + phase) * (0.18 + absN * 0.38);
    const y = sampleBridgeDeckY(x) - 0.18 - drop * 0.58 + wave * (0.4 + absN * 0.6);
    const z = -0.45 + Math.cos(n * Math.PI * 1.2 + phase) * 0.62 - (idx % 3) * 0.16;
    return [x, y, z];
  }

  // Upper/behind flowing energy ribbons soaring high at the wings & pinching luminous behind bridge
  const lift = Math.pow(absN, 1.85) * (1.35 + (ribbonIndex % 5) * 0.32);
  const freq = 1.15 + (ribbonIndex % 6) * 0.24;
  const phase = ribbonIndex * 0.72;
  const amp = 0.22 + (ribbonIndex % 4) * 0.1 + absN * 0.42;
  const baseHorizon = BRIDGE_DECK_Y + 0.28 + (ribbonIndex % 3) * 0.08;
  const y = baseHorizon + lift + Math.sin(n * Math.PI * freq + phase) * amp;
  const z = -0.55 - (ribbonIndex % 4) * 0.22 + Math.cos(n * Math.PI * 1.35 + phase) * 0.45;
  return [x, y, z];
}

/** Compute a point along one of the 3 Scene 02 silk wave ribbons (preserved). */
export function sampleSilkWave(ribbonIndex: number, u: number, span = 14.8): [number, number, number] {
  const x = (u - 0.5) * span;
  const n = x / (span * 0.5);
  if (ribbonIndex === 0) {
    const y = Math.sin(n * Math.PI * 1.38 - 0.3) * 0.96 + Math.cos(n * Math.PI * 0.55) * 0.32;
    const z = Math.cos(n * Math.PI * 1.2) * 0.72;
    return [x, y, z];
  }
  if (ribbonIndex === 1) {
    const y = Math.sin(n * Math.PI * 1.15 + 1.05) * 0.88 - 0.24;
    const z = Math.sin(n * Math.PI * 1.5 - 0.4) * 0.85;
    return [x, y, z];
  }
  const y = -Math.sin(n * Math.PI * 1.65 + 0.5) * 0.68 - 0.32;
  const z = Math.cos(n * Math.PI * 0.92 + 1.1) * 0.95 - 0.15;
  return [x, y, z];
}

export interface OrbitSpec {
  rx: number;
  ry: number;
  tiltX: number;
  tiltY: number;
  tiltZ: number;
  offsetY: number;
}

/** 4 wide open-portal intersecting orbital ellipses for Scene 03 (preserved). */
export const FAMILY_ORBITS: readonly OrbitSpec[] = [
  { rx: 3.95, ry: 1.72, tiltX: 0.32, tiltY: 0.22, tiltZ: 0.12, offsetY: 0.06 },
  { rx: 3.55, ry: 1.98, tiltX: -0.44, tiltY: -0.26, tiltZ: -0.28, offsetY: 0.02 },
  { rx: 4.35, ry: 1.48, tiltX: 0.18, tiltY: 0.44, tiltZ: 0.38, offsetY: -0.04 },
  { rx: 2.85, ry: 2.22, tiltX: 0.52, tiltY: -0.35, tiltZ: 0.18, offsetY: 0.04 },
];

export function sampleOrbitPoint(spec: OrbitSpec, angle: number): [number, number, number] {
  let x = Math.cos(angle) * spec.rx;
  let y = Math.sin(angle) * spec.ry;
  let z = 0;

  const cosX = Math.cos(spec.tiltX);
  const sinX = Math.sin(spec.tiltX);
  let y1 = y * cosX - z * sinX;
  const z1 = y * sinX + z * cosX;
  y = y1;
  z = z1;

  const cosY = Math.cos(spec.tiltY);
  const sinY = Math.sin(spec.tiltY);
  const x2 = x * cosY + z * sinY;
  const z2 = -x * sinY + z * cosY;
  x = x2;
  z = z2;

  const cosZ = Math.cos(spec.tiltZ);
  const sinZ = Math.sin(spec.tiltZ);
  const x3 = x * cosZ - y * sinZ;
  y1 = x * sinZ + y * cosZ;
  return [x3, y1 + spec.offsetY, z];
}

/** 8 luminous generational nodes anchored along the orbits (Scene 03 — preserved). */
export const FAMILY_NODE_POSITIONS: ReadonlyArray<[number, number, number]> = [
  sampleOrbitPoint(FAMILY_ORBITS[0], 0.55),
  sampleOrbitPoint(FAMILY_ORBITS[0], 3.72),
  sampleOrbitPoint(FAMILY_ORBITS[1], 1.12),
  sampleOrbitPoint(FAMILY_ORBITS[1], 4.25),
  sampleOrbitPoint(FAMILY_ORBITS[2], 0.18),
  sampleOrbitPoint(FAMILY_ORBITS[2], 3.35),
  sampleOrbitPoint(FAMILY_ORBITS[3], 2.05),
  sampleOrbitPoint(FAMILY_ORBITS[3], 5.15),
];

/** Sample a point on the Scene 04 embracing family shoulder curve (preserved). */
export function sampleEmbraceCurve(t: number): [number, number] {
  const x = t * 2.02;
  const absT = Math.abs(t);
  const shoulder = Math.exp(-Math.pow((absT - 0.56) / 0.28, 2)) * 1.24;
  const dip = Math.exp(-Math.pow(absT / 0.25, 2)) * 0.58;
  const footDrop = Math.pow(absT, 2.35) * 0.88;
  const y = EMBLEM_HORIZON_Y + 0.02 + shoulder + dip * 0.24 + (1 - absT * absT) * 0.24 - footDrop * 0.36;
  const blend = Math.max(0, 1 - Math.pow(Math.max(0, absT - 0.84) / 0.16, 2));
  return [x, EMBLEM_HORIZON_Y + (y - EMBLEM_HORIZON_Y) * blend];
}

/** Sample a point on the Scene 04 lower radiant Setu bridge arch (preserved). */
export function sampleBridgeArch(t: number): [number, number] {
  const x = t * 1.88;
  const arch = Math.cos(t * Math.PI * 0.5) * 0.96;
  return [x, EMBLEM_HORIZON_Y + arch];
}

/** 4 luminous generational head orbs inside the Scene 04 emblem (preserved). */
export const EMBLEM_ORBS: ReadonlyArray<{ x: number; y: number; r: number; warm: number }> = [
  { x: -1.14, y: EMBLEM_HORIZON_Y + 1.66, r: 0.22, warm: 0.14 },
  { x: 1.14, y: EMBLEM_HORIZON_Y + 1.66, r: 0.22, warm: 0.14 },
  { x: -0.37, y: EMBLEM_HORIZON_Y + 1.2, r: 0.14, warm: 0.45 },
  { x: 0.37, y: EMBLEM_HORIZON_Y + 1.2, r: 0.14, warm: 0.45 },
];

/** Sample a point on the Scene 04 symmetrical horizon ribbon wings (preserved). */
export function sampleWingRibbon(side: -1 | 1, u: number, strand: number): [number, number, number] {
  const x = side * (1.88 + u * 6.8);
  const env = Math.sin(u * Math.PI * 0.82);
  const wave =
    strand === 0
      ? Math.sin(u * Math.PI * 1.75 - 0.25) * (0.34 + u * 0.35) * env + 0.08 * u
      : Math.sin(u * Math.PI * 1.25 + 1.0) * (0.26 + u * 0.24) * env - 0.04;
  const z = Math.sin(u * Math.PI * 1.1 + strand * 1.5) * 0.65 * u;
  return [x, EMBLEM_HORIZON_Y + 0.02 + wave, z];
}

function setVec3(arr: Float32Array, index: number, x: number, y: number, z: number): void {
  const o = index * 3;
  arr[o] = x;
  arr[o + 1] = y;
  arr[o + 2] = z;
}

function sampleLotusPollen(rand: () => number): [number, number, number] {
  const angle = Math.PI * (0.14 + rand() * 0.72);
  const r = 0.24 + rand() * 0.62;
  return [
    Math.cos(angle) * r * 1.18,
    EMBLEM_HORIZON_Y + 0.05 + Math.sin(angle) * r * 0.92,
    (rand() - 0.5) * 0.22,
  ];
}

/** Build all 5 deterministic particle morph buffer attributes. */
export function buildParticleGeometryData(count: number, seedValue = 202606): ParticleGeometryData {
  const rand = createSeededRandom(seedValue);
  const universe = new Float32Array(count * 3);
  const wave = new Float32Array(count * 3);
  const constellation = new Float32Array(count * 3);
  const emblem = new Float32Array(count * 3);
  const bridge = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const seed = new Float32Array(count);
  const colorMix = new Float32Array(count);
  const role = new Float32Array(count);

  const coreDustLimit = Math.floor(count * 0.16);
  const beamEnd = Math.floor(count * 0.54);

  for (let i = 0; i < count; i++) {
    const f = i / count;
    const s = rand();
    seed[i] = s;

    // ------------------------------------------------------------------
    // 1. UNIVERSE (Scene 01 — preserved)
    // ------------------------------------------------------------------
    if (i < coreDustLimit) {
      const radius = 3.2 + rand() * 8.6;
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      setVec3(
        universe,
        i,
        radius * Math.sin(phi) * Math.cos(theta) * 1.45,
        radius * Math.sin(phi) * Math.sin(theta) * 0.88,
        (rand() - 0.5) * 9.5 - 1.2,
      );
      role[i] = 1;
      size[i] = 0.72 + rand() * 1.75;
      colorMix[i] = rand() < 0.34 ? 0.48 : 0.08 + rand() * 0.2;
    } else if (i < beamEnd) {
      const x = (rand() - 0.5) * 15.6;
      const spreadY = Math.pow(rand(), 2.0) * (rand() < 0.5 ? -1 : 1) * 0.34;
      const z = (rand() - 0.5) * 1.3;
      setVec3(universe, i, x, spreadY, z);
      role[i] = 0;
      size[i] = 0.8 + Math.pow(rand(), 2.2) * 2.1;
      colorMix[i] = Math.abs(spreadY) < 0.07 ? 0.82 : rand() < 0.32 ? 0.48 : 0.12;
    } else {
      const x = (rand() - 0.5) * 16.0;
      const bandY = (rand() - 0.5) * (0.8 + Math.abs(x) * 0.14);
      const z = (rand() - 0.5) * 3.8;
      setVec3(universe, i, x, bandY, z);
      role[i] = 0;
      size[i] = 0.6 + rand() * 1.55;
      colorMix[i] = rand() < 0.4 ? 0.5 : 0.14;
    }

    // ------------------------------------------------------------------
    // 2. SILK WAVES (Scene 02 — preserved)
    // ------------------------------------------------------------------
    if (i < coreDustLimit) {
      const o = i * 3;
      setVec3(wave, i, universe[o] * 1.04, universe[o + 1] * 0.95, universe[o + 2] * 0.92);
    } else {
      const ribbonIdx = i % 3;
      const u = rand();
      const [bx, by, bz] = sampleSilkWave(ribbonIdx, u);
      const edgeFlare = Math.pow(Math.abs(u - 0.5) * 2, 1.35) * 0.32 + 0.12;
      const isCoreFilament = rand() < 0.38;
      const dy = isCoreFilament ? (rand() - 0.5) * 0.07 : (rand() - 0.5) * edgeFlare * 2.8;
      const dz = (rand() - 0.5) * (isCoreFilament ? 0.12 : 0.65);
      setVec3(wave, i, bx, by + dy, bz + dz);
    }

    // ------------------------------------------------------------------
    // 3. FAMILY CONSTELLATION (Scene 03 — preserved)
    // ------------------------------------------------------------------
    if (i < coreDustLimit) {
      const theta = rand() * Math.PI * 2;
      const r = 4.2 + rand() * 5.2;
      setVec3(
        constellation,
        i,
        Math.cos(theta) * r * 1.35,
        Math.sin(theta) * r * 0.78,
        (rand() - 0.5) * 6.5 - 1.5,
      );
    } else if (f < 0.24) {
      const theta = rand() * Math.PI * 2;
      const r = 2.15 + Math.pow(rand(), 0.7) * 0.85;
      setVec3(
        constellation,
        i,
        Math.cos(theta) * r * 1.25,
        Math.sin(theta) * r * 0.72,
        (rand() - 0.5) * 1.2,
      );
      if (rand() < 0.5) colorMix[i] = 0.52;
    } else if (f < 0.38) {
      const nodeIdx = i % FAMILY_NODE_POSITIONS.length;
      const [nx, ny, nz] = FAMILY_NODE_POSITIONS[nodeIdx];
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      const r = Math.pow(rand(), 0.78) * 0.22;
      setVec3(
        constellation,
        i,
        nx + r * Math.sin(phi) * Math.cos(theta),
        ny + r * Math.sin(phi) * Math.sin(theta),
        nz + r * Math.cos(phi),
      );
      role[i] = 2;
    } else if (f < 0.86) {
      const orbit = FAMILY_ORBITS[i % FAMILY_ORBITS.length];
      const angle = rand() * Math.PI * 2;
      const [ox, oy, oz] = sampleOrbitPoint(orbit, angle);
      const scatter = rand() < 0.55 ? 0.055 : 0.24;
      setVec3(
        constellation,
        i,
        ox + (rand() - 0.5) * scatter,
        oy + (rand() - 0.5) * scatter,
        oz + (rand() - 0.5) * scatter,
      );
    } else {
      const side = i % 2 === 0 ? -1 : 1;
      const u = rand();
      const x = side * (3.2 + u * 5.4);
      const y = Math.sin(u * Math.PI * 1.35 + side * 0.4) * (0.45 + u * 0.85);
      const z = Math.cos(u * Math.PI * 1.05) * 0.75 * u;
      setVec3(constellation, i, x, y + (rand() - 0.5) * 0.3, z + (rand() - 0.5) * 0.35);
    }

    // ------------------------------------------------------------------
    // 4. SETU ARCH, ORBS & LOTUS EMBLEM (Scene 04 — preserved as Step 1!)
    // ------------------------------------------------------------------
    if (f < 0.14) {
      const theta = rand() * Math.PI * 2;
      const r = 3.0 + rand() * 5.0;
      const yBias = EMBLEM_HORIZON_Y + 0.95 + Math.sin(theta) * r * 0.58;
      setVec3(emblem, i, Math.cos(theta) * r * 1.32, yBias, (rand() - 0.5) * 4.2 - 1.2);
      role[i] = 1;
    } else if (f < 0.30) {
      const arcAngle = rand() * Math.PI;
      const haloR = EMBLEM_HALO_RADIUS + (rand() - 0.5) * (rand() < 0.65 ? 0.045 : 0.22);
      const hx = Math.cos(arcAngle) * haloR;
      const hy = EMBLEM_HORIZON_Y + Math.sin(arcAngle) * haloR;
      setVec3(emblem, i, hx, hy, (rand() - 0.5) * 0.14);
      colorMix[i] = rand() < 0.3 ? 0.72 : 0.16;
    } else if (f < 0.50) {
      const t = (rand() - 0.5) * 2;
      const [ex, ey] = sampleEmbraceCurve(t);
      const thickness = rand() < 0.62 ? 0.042 : 0.13;
      setVec3(
        emblem,
        i,
        ex + (rand() - 0.5) * thickness,
        ey + (rand() - 0.5) * thickness * 1.1,
        (rand() - 0.5) * 0.12,
      );
      colorMix[i] = rand() < 0.35 ? 0.85 : 0.1;
    } else if (f < 0.65) {
      const t = (rand() - 0.5) * 2;
      const [bx, by] = sampleBridgeArch(t);
      const thickness = rand() < 0.65 ? 0.036 : 0.115;
      setVec3(
        emblem,
        i,
        bx + (rand() - 0.5) * thickness * 0.65,
        by + (rand() - 0.5) * thickness,
        (rand() - 0.5) * 0.1,
      );
      colorMix[i] = rand() < 0.45 ? 0.88 : 0.08;
    } else if (f < 0.72) {
      const orb = EMBLEM_ORBS[i % EMBLEM_ORBS.length];
      const theta = rand() * Math.PI * 2;
      const r = orb.r * (0.72 + rand() * 0.72);
      setVec3(emblem, i, orb.x + Math.cos(theta) * r, orb.y + Math.sin(theta) * r, (rand() - 0.5) * 0.14);
      colorMix[i] = orb.warm + rand() * 0.25;
      role[i] = 2;
    } else if (f < 0.78) {
      const [lx, ly, lz] = sampleLotusPollen(rand);
      setVec3(emblem, i, lx, ly, lz);
      colorMix[i] = 0.5 + rand() * 0.3;
      role[i] = 2;
    } else if (f < 0.92) {
      const side: -1 | 1 = i % 2 === 0 ? -1 : 1;
      const strand = (i >> 1) % 2;
      const u = Math.pow(rand(), 0.88);
      const [wx, wy, wz] = sampleWingRibbon(side, u, strand);
      const flare = 0.04 + u * 0.22;
      setVec3(emblem, i, wx, wy + (rand() - 0.5) * flare, wz + (rand() - 0.5) * flare * 1.1);
    } else {
      const mirrorT = (rand() - 0.5) * 2;
      const useArch = rand() < 0.5;
      const [mx, my] = useArch ? sampleBridgeArch(mirrorT) : sampleEmbraceCurve(mirrorT);
      const depth = Math.max(0, my - EMBLEM_HORIZON_Y);
      const rx = mx + (rand() - 0.5) * (0.34 + depth * 0.28);
      const ry = EMBLEM_HORIZON_Y - 0.04 - depth * 0.44 - rand() * 0.06;
      setVec3(emblem, i, rx, ry, (rand() - 0.5) * 0.2);
      role[i] = 3;
      colorMix[i] = rand() < 0.5 ? 0.48 : 0.14;
    }

    // ------------------------------------------------------------------
    // 5. COSMIC GOLDEN BRIDGE, FLOWING RIBBONS & EMBER UNIVERSE (Scene 05!)
    // ------------------------------------------------------------------
    if (f < 0.54) {
      // Sweeping golden energy ribbons arcing above/behind the bridge (dense & luminous!)
      const ribbonIdx = i % 14;
      const u = rand();
      const [rx, ry, rz] = sampleCosmicRibbon(ribbonIdx, u, 19.2, false);
      const isTightCore = rand() < 0.45;
      const scatterY = isTightCore ? (rand() - 0.5) * 0.08 : (rand() - 0.5) * (0.32 + Math.abs(u - 0.5) * 0.9);
      const scatterZ = (rand() - 0.5) * (isTightCore ? 0.14 : 0.65);
      setVec3(bridge, i, rx, ry + scatterY, rz + scatterZ);
    } else if (f < 0.72) {
      // Mirrored golden streams cascading underneath the angled bridge wings
      const ribbonIdx = i % 8;
      const u = rand();
      // Keep direct center beneath the bridge cleaner so SETU wordmark shines legibly!
      const [rx, ry, rz] = sampleCosmicRibbon(ribbonIdx, u, 19.4, true);
      const scatter = rand() < 0.48 ? 0.09 : 0.42;
      setVec3(bridge, i, rx, ry + (rand() - 0.5) * scatter, rz + (rand() - 0.5) * scatter * 1.1);
    } else if (f < 0.84) {
      // Razor-sharp shimmering dust hugging the glowing bridge deck top rail & underside
      const x = (rand() - 0.5) * 18.8;
      const yDeck = sampleBridgeDeckY(x);
      const onTop = rand() < 0.76;
      const dy = onTop ? (rand() - 0.15) * 0.08 : -0.24 + (rand() - 0.5) * 0.07;
      setVec3(bridge, i, x, yDeck + dy, (rand() - 0.5) * 0.25);
    } else {
      // Swirling golden cosmic ember specks floating across upper & lower cosmos (matches ref!)
      const x = (rand() - 0.5) * 19.0;
      const y = (rand() - 0.46) * 10.6;
      const z = (rand() - 0.5) * 6.5 - 0.8;
      setVec3(bridge, i, x, y, z);
    }
  }

  return { count, universe, wave, constellation, emblem, bridge, size, seed, colorMix, role };
}

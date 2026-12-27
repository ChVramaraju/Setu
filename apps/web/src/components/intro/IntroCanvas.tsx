"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { COSMIC_BRIDGE, getQualityConfig, MIDNIGHT_EMBRACE } from "@/lib/intro/constants";
import {
  BRIDGE_DECK_Y,
  buildParticleGeometryData,
  createSeededRandom,
  EMBLEM_HALO_RADIUS,
  EMBLEM_HORIZON_Y,
  EMBLEM_ORBS,
  FAMILY_ORBITS,
  sampleBridgeArch,
  sampleBridgeDeckY,
  sampleCosmicRibbon,
  sampleEmbraceCurve,
  sampleOrbitPoint,
  sampleSilkWave,
  sampleWingRibbon,
} from "@/lib/intro/geometry";
import {
  BACKDROP_FRAGMENT_SHADER,
  BACKDROP_VERTEX_SHADER,
  BOKEH_FRAGMENT_SHADER,
  BOKEH_VERTEX_SHADER,
  BRIDGE_DECK_FRAGMENT_SHADER,
  COSMIC_STAR_FRAGMENT_SHADER,
  COSMIC_STAR_VERTEX_SHADER,
  ENERGY_RIBBON_CURTAIN_FRAGMENT_SHADER,
  FILAMENT_FRAGMENT_SHADER,
  FILAMENT_VERTEX_SHADER,
  HORIZON_BEAM_FRAGMENT_SHADER,
  HORIZON_BEAM_VERTEX_SHADER,
  LOTUS_PETAL_FRAGMENT_SHADER,
  MIRROR_FLOOR_FRAGMENT_SHADER,
  ORB_GLOW_FRAGMENT_SHADER,
  PARTICLE_FRAGMENT_SHADER,
  PARTICLE_VERTEX_SHADER,
  SILHOUETTE_FRAGMENT_SHADER,
  SOFT_RAY_FRAGMENT_SHADER,
  SUSPENSION_FILAMENT_FRAGMENT_SHADER,
} from "@/lib/intro/shaders";

/** Shared mutable state object mutated by GSAP timeline (zero React re-renders per frame). */
export interface IntroMotionState {
  elapsed: number;
  // Scenes 01–04 (preserved!)
  w1: number;
  w2: number;
  w3: number;
  beamProgress: number;
  beamOpacity: number;
  waveFilamentOpacity: number;
  waveFilamentReveal: number;
  orbitFilamentOpacity: number;
  orbitFilamentReveal: number;
  rayOpacity: number;
  emblemArcOpacity: number;
  emblemArcReveal: number;
  mirrorOpacity: number;
  bloomMoment: number;
  emblemFocus: number;
  // Scene 04 -> Scene 05 Cosmic Bridge morph (Steps 2–8!)
  w4: number;
  cosmic: number;
  bridgeFlare: number;
  bridgeDeckOpacity: number;
  bridgeDeckReveal: number;
  bridgeRibbonOpacity: number;
  bridgeRibbonReveal: number;
  silhouetteOpacity: number;
  silhouetteReveal: number;
  filamentOpacity: number;
  filamentReveal: number;
  starOpacity: number;
  scene05Settle: number;
  camX: number;
  camY: number;
  camZ: number;
  camRoll: number;
  lookY: number;
}

interface IntroCanvasProps {
  motionStateRef: React.MutableRefObject<IntroMotionState>;
  isPausedRef: React.MutableRefObject<boolean>;
  onWebGLUnavailable: () => void;
}

function buildFilamentLine(
  points: Array<[number, number, number]>,
  material: THREE.ShaderMaterial,
): THREE.Line {
  const positions = new Float32Array(points.length * 3);
  const progress = new Float32Array(points.length);
  for (let i = 0; i < points.length; i++) {
    positions[i * 3] = points[i][0];
    positions[i * 3 + 1] = points[i][1];
    positions[i * 3 + 2] = points[i][2];
    progress[i] = points.length > 1 ? i / (points.length - 1) : 0;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aLineProgress", new THREE.BufferAttribute(progress, 1));
  return new THREE.Line(geometry, material);
}

function buildRibbonCurtainGeometry(
  points: Array<[number, number, number]>,
  halfHeight: number,
): THREE.BufferGeometry {
  const count = points.length;
  const positions = new Float32Array(count * 2 * 3);
  const uvs = new Float32Array(count * 2 * 2);
  const indices: number[] = [];

  for (let i = 0; i < count; i++) {
    const u = count > 1 ? i / (count - 1) : 0;
    const [x, y, z] = points[i];
    const flare = 0.6 + Math.pow(Math.abs(u - 0.5) * 2, 1.2) * 0.9;
    const h = halfHeight * flare;

    const top = i * 2;
    const bot = top + 1;

    positions[top * 3] = x;
    positions[top * 3 + 1] = y + h;
    positions[top * 3 + 2] = z;
    uvs[top * 2] = u;
    uvs[top * 2 + 1] = 1;

    positions[bot * 3] = x;
    positions[bot * 3 + 1] = y - h;
    positions[bot * 3 + 2] = z;
    uvs[bot * 2] = u;
    uvs[bot * 2 + 1] = 0;

    if (i < count - 1) {
      indices.push(top, bot, top + 2, bot, bot + 2, top + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/** Build the smoothly curved perspective architectural bridge deck mesh with clean span UVs. */
function buildBridgeDeckGeometry(segments = 80, span = 19.6): THREE.BufferGeometry {
  const positions = new Float32Array((segments + 1) * 2 * 3);
  const uvs = new Float32Array((segments + 1) * 2 * 2);
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const x = (u - 0.5) * span;
    const yTop = sampleBridgeDeckY(x);
    const thickness = 0.24 + Math.max(0, Math.abs(x) - 2.75) * 0.022;

    const topIdx = i * 2;
    const botIdx = topIdx + 1;

    positions[topIdx * 3] = x;
    positions[topIdx * 3 + 1] = yTop;
    positions[topIdx * 3 + 2] = 0.02;
    uvs[topIdx * 2] = u;
    uvs[topIdx * 2 + 1] = 1;

    positions[botIdx * 3] = x;
    positions[botIdx * 3 + 1] = yTop - thickness;
    positions[botIdx * 3 + 2] = 0.02;
    uvs[botIdx * 2] = u;
    uvs[botIdx * 2 + 1] = 0;

    if (i < segments) {
      const a = topIdx;
      const b = botIdx;
      const c = topIdx + 2;
      const d = botIdx + 2;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

export function IntroCanvas({
  motionStateRef,
  isPausedRef,
  onWebGLUnavailable,
}: IntroCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const probe = document.createElement("canvas");
    const gl =
      probe.getContext("webgl2", { antialias: true, powerPreference: "high-performance" }) ||
      probe.getContext("webgl", { antialias: true });
    if (!gl) {
      onWebGLUnavailable();
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const quality = getQualityConfig(width);
    const encodeInline = quality.useBloom ? 0.0 : 1.0;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      });
    } catch {
      onWebGLUnavailable();
      return;
    }

    const pixelRatio = Math.min(window.devicePixelRatio || 1, quality.maxPixelRatio);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height);
    renderer.setClearColor(new THREE.Color(MIDNIGHT_EMBRACE.deepAbyss), 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.domElement.setAttribute("aria-hidden", "true");
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    container.appendChild(renderer.domElement);

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      onWebGLUnavailable();
    };
    renderer.domElement.addEventListener("webglcontextlost", handleContextLost, false);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / Math.max(height, 1), 0.1, 80);
    camera.position.set(0, 0.08, 11.4);

    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (quality.useBloom) {
      composer = new EffectComposer(renderer);
      composer.setPixelRatio(pixelRatio);
      composer.setSize(width, height);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.34, 0.48, 0.78);
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
    }

    const disposables: Array<{ dispose: () => void }> = [];

    // 1. Dual-atmosphere Volumetric Backdrop (Midnight Plum Scenes 01–04 -> Cosmic Navy Scene 05)
    const backdropMat = new THREE.ShaderMaterial({
      vertexShader: BACKDROP_VERTEX_SHADER,
      fragmentShader: BACKDROP_FRAGMENT_SHADER,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        uTime: { value: 0 },
        uPulse: { value: 0 },
        uBloomMoment: { value: 0 },
        uEmblemFocus: { value: 0 },
        uCosmic: { value: 0 },
        uBridgeFlare: { value: 0 },
        uAspect: { value: width / Math.max(height, 1) },
        uEncodeSRGB: { value: encodeInline },
      },
    });
    const backdropGeo = new THREE.PlaneGeometry(2, 2);
    const backdropMesh = new THREE.Mesh(backdropGeo, backdropMat);
    backdropMesh.frustumCulled = false;
    backdropMesh.renderOrder = -10;
    scene.add(backdropMesh);
    disposables.push(backdropGeo, backdropMat);

    const computeEmblemOffsetY = (aspect: number) => (aspect < 0.78 ? 0.68 : 0.48);
    const computeAspectZoom = (aspect: number) => {
      if (aspect >= 1.45) return 1.0;
      if (aspect >= 1.05) return 1.12;
      if (aspect >= 0.75) return 1.32;
      return Math.min(1.88, 1.08 / Math.max(aspect, 0.45));
    };

    // 2. Primary GPU Morphing Particle System (5 morph states including Scene 05 cosmic bridge!)
    const densityAlpha = quality.tier === "desktop" ? 0.78 : quality.tier === "tablet" ? 0.82 : 0.95;
    const pData = buildParticleGeometryData(quality.particleCount);
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(pData.universe, 3));
    pGeo.setAttribute("aUniverse", new THREE.BufferAttribute(pData.universe, 3));
    pGeo.setAttribute("aWave", new THREE.BufferAttribute(pData.wave, 3));
    pGeo.setAttribute("aConstellation", new THREE.BufferAttribute(pData.constellation, 3));
    pGeo.setAttribute("aEmblem", new THREE.BufferAttribute(pData.emblem, 3));
    pGeo.setAttribute("aBridge", new THREE.BufferAttribute(pData.bridge, 3));
    pGeo.setAttribute("aSize", new THREE.BufferAttribute(pData.size, 1));
    pGeo.setAttribute("aSeed", new THREE.BufferAttribute(pData.seed, 1));
    pGeo.setAttribute("aColorMix", new THREE.BufferAttribute(pData.colorMix, 1));
    pGeo.setAttribute("aRole", new THREE.BufferAttribute(pData.role, 1));

    const particleMat = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERTEX_SHADER,
      fragmentShader: PARTICLE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uW1: { value: 0 },
        uW2: { value: 0 },
        uW3: { value: 0 },
        uW4: { value: 0 },
        uBeamProgress: { value: -1.1 },
        uScene05Settle: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uSizeScale: { value: width < 640 ? 1.22 : 1.14 },
        uEmblemOffsetY: { value: computeEmblemOffsetY(width / Math.max(height, 1)) },
        uDensityAlpha: { value: densityAlpha },
        uEncodeSRGB: { value: encodeInline },
      },
    });
    const particlePoints = new THREE.Points(pGeo, particleMat);
    particlePoints.frustumCulled = false;
    particlePoints.renderOrder = 2;
    scene.add(particlePoints);
    disposables.push(pGeo, particleMat);

    // 3. Scene 01 Horizon Travelling Spark Beam (preserved)
    const beamGeo = new THREE.PlaneGeometry(17.5, 0.95);
    const beamMat = new THREE.ShaderMaterial({
      vertexShader: HORIZON_BEAM_VERTEX_SHADER,
      fragmentShader: HORIZON_BEAM_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uReveal: { value: -1.1 },
        uOpacity: { value: 1 },
        uEncodeSRGB: { value: encodeInline },
      },
    });
    const beamMesh = new THREE.Mesh(beamGeo, beamMat);
    beamMesh.position.set(0, 0, 0.12);
    scene.add(beamMesh);
    disposables.push(beamGeo, beamMat);

    // 4. Scene 02 Woven Silk Wave Filaments (preserved)
    const waveGroup = new THREE.Group();
    const waveMaterials: THREE.ShaderMaterial[] = [];
    for (let r = 0; r < 3; r++) {
      const pts: Array<[number, number, number]> = [];
      for (let i = 0; i <= quality.ribbonSegments; i++) {
        pts.push(sampleSilkWave(r, i / quality.ribbonSegments));
      }
      const mat = new THREE.ShaderMaterial({
        vertexShader: FILAMENT_VERTEX_SHADER,
        fragmentShader: FILAMENT_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uColor: {
            value: new THREE.Color(r === 1 ? MIDNIGHT_EMBRACE.copperAmber : MIDNIGHT_EMBRACE.champagneGold),
          },
          uOpacity: { value: 0 },
          uReveal: { value: 0 },
          uTime: { value: 0 },
          uEncodeSRGB: { value: encodeInline },
        },
      });
      const line = buildFilamentLine(pts, mat);
      waveGroup.add(line);
      waveMaterials.push(mat);
      disposables.push(line.geometry, mat);
    }
    scene.add(waveGroup);

    // 5. Scene 03 Open-Portal Orbital Ellipse Filaments (preserved)
    const orbitGroup = new THREE.Group();
    const orbitMaterials: THREE.ShaderMaterial[] = [];
    FAMILY_ORBITS.forEach((spec, idx) => {
      const pts: Array<[number, number, number]> = [];
      const steps = 128;
      for (let i = 0; i <= steps; i++) {
        pts.push(sampleOrbitPoint(spec, (i / steps) * Math.PI * 2));
      }
      const mat = new THREE.ShaderMaterial({
        vertexShader: FILAMENT_VERTEX_SHADER,
        fragmentShader: FILAMENT_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uColor: {
            value: new THREE.Color(idx % 2 === 1 ? MIDNIGHT_EMBRACE.copperAmber : MIDNIGHT_EMBRACE.champagneGold),
          },
          uOpacity: { value: 0 },
          uReveal: { value: 0 },
          uTime: { value: 0 },
          uEncodeSRGB: { value: encodeInline },
        },
      });
      const line = buildFilamentLine(pts, mat);
      orbitGroup.add(line);
      orbitMaterials.push(mat);
      disposables.push(line.geometry, mat);
    });
    scene.add(orbitGroup);

    // 6. Soft Volumetric Vertical Rays for Scene 03/04 (preserved)
    const rayGroup = new THREE.Group();
    const rayMaterials: THREE.ShaderMaterial[] = [];
    const rayRand = createSeededRandom(9090);
    const sharedRayGeo = new THREE.PlaneGeometry(0.95, 8.6);
    disposables.push(sharedRayGeo);
    for (let i = 0; i < quality.rayCount; i++) {
      const norm = quality.rayCount > 1 ? i / (quality.rayCount - 1) - 0.5 : 0;
      const x = norm * 12.8 + (rayRand() - 0.5) * 1.4;
      const z = -2.2 - rayRand() * 2.5;
      const mat = new THREE.ShaderMaterial({
        vertexShader: HORIZON_BEAM_VERTEX_SHADER,
        fragmentShader: SOFT_RAY_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uOpacity: { value: 0 },
          uEncodeSRGB: { value: encodeInline },
        },
      });
      const mesh = new THREE.Mesh(sharedRayGeo, mat);
      mesh.position.set(x, 1.35, z);
      mesh.scale.x = 0.7 + rayRand() * 1.35;
      rayGroup.add(mesh);
      rayMaterials.push(mat);
      disposables.push(mat);
    }
    scene.add(rayGroup);

    // 7. Scene 04 Existing Setu Arch, 4 Orbs & Lotus Emblem (preserved — dissolves in Step 2!)
    const emblemGroup = new THREE.Group();
    const emblemMaterials: THREE.ShaderMaterial[] = [];
    const addEmblemLine = (
      pts: Array<[number, number, number]>,
      colorHex: string,
      weight: number,
    ) => {
      const mat = new THREE.ShaderMaterial({
        vertexShader: FILAMENT_VERTEX_SHADER,
        fragmentShader: FILAMENT_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uColor: { value: new THREE.Color(colorHex) },
          uOpacity: { value: 0 },
          uReveal: { value: 0 },
          uTime: { value: 0 },
          uEncodeSRGB: { value: encodeInline },
        },
      });
      mat.userData.weight = weight;
      const line = buildFilamentLine(pts, mat);
      emblemGroup.add(line);
      emblemMaterials.push(mat);
      disposables.push(line.geometry, mat);
    };

    const haloPts: Array<[number, number, number]> = [];
    for (let i = 0; i <= 128; i++) {
      const a = (i / 128) * Math.PI;
      haloPts.push([
        Math.cos(a) * EMBLEM_HALO_RADIUS,
        EMBLEM_HORIZON_Y + Math.sin(a) * EMBLEM_HALO_RADIUS,
        0,
      ]);
    }
    addEmblemLine(haloPts, MIDNIGHT_EMBRACE.champagneGold, 0.58);

    const embracePts: Array<[number, number, number]> = [];
    for (let i = 0; i <= 120; i++) {
      const [ex, ey] = sampleEmbraceCurve((i / 120) * 2 - 1);
      embracePts.push([ex, ey, 0.04]);
    }
    addEmblemLine(embracePts, MIDNIGHT_EMBRACE.incandescentCore, 0.85);

    const archPts: Array<[number, number, number]> = [];
    for (let i = 0; i <= 96; i++) {
      const [ax, ay] = sampleBridgeArch((i / 96) * 2 - 1);
      archPts.push([ax, ay, 0.06]);
    }
    addEmblemLine(archPts, MIDNIGHT_EMBRACE.champagneGold, 0.9);

    ([-1, 1] as const).forEach((side) => {
      const wingPts: Array<[number, number, number]> = [];
      for (let i = 0; i <= 72; i++) {
        wingPts.push(sampleWingRibbon(side, i / 72, 0));
      }
      addEmblemLine(wingPts, MIDNIGHT_EMBRACE.champagneGold, 0.42);
    });

    const orbGeo = new THREE.PlaneGeometry(1, 1);
    disposables.push(orbGeo);
    const orbMaterials: THREE.ShaderMaterial[] = [];
    EMBLEM_ORBS.forEach((orb) => {
      const mat = new THREE.ShaderMaterial({
        vertexShader: HORIZON_BEAM_VERTEX_SHADER,
        fragmentShader: ORB_GLOW_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uCoreColor: { value: new THREE.Color(MIDNIGHT_EMBRACE.warmLuminousGold) },
          uRimColor: {
            value: new THREE.Color(
              orb.warm > 0.25 ? MIDNIGHT_EMBRACE.copperAmber : MIDNIGHT_EMBRACE.champagneGold,
            ),
          },
          uOpacity: { value: 0 },
          uEncodeSRGB: { value: encodeInline },
        },
      });
      const mesh = new THREE.Mesh(orbGeo, mat);
      mesh.position.set(orb.x, orb.y, 0.08);
      const scale = orb.r * 4.2;
      mesh.scale.set(scale, scale, 1);
      emblemGroup.add(mesh);
      orbMaterials.push(mat);
      disposables.push(mat);
    });

    const petalGeo = new THREE.PlaneGeometry(1, 1);
    petalGeo.translate(0, 0.5, 0);
    disposables.push(petalGeo);
    const petalMat = new THREE.ShaderMaterial({
      vertexShader: HORIZON_BEAM_VERTEX_SHADER,
      fragmentShader: LOTUS_PETAL_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uOpacity: { value: 0 },
        uEncodeSRGB: { value: encodeInline },
      },
    });
    disposables.push(petalMat);
    const petalSpecs = [
      { angle: 0, h: 0.64, w: 0.28 },
      { angle: 0.36, h: 0.56, w: 0.24 },
      { angle: -0.36, h: 0.56, w: 0.24 },
      { angle: 0.72, h: 0.46, w: 0.22 },
      { angle: -0.72, h: 0.46, w: 0.22 },
      { angle: 1.06, h: 0.36, w: 0.19 },
      { angle: -1.06, h: 0.36, w: 0.19 },
    ];
    petalSpecs.forEach((p, idx) => {
      const petal = new THREE.Mesh(petalGeo, petalMat);
      petal.position.set(0, EMBLEM_HORIZON_Y + 0.02, 0.12 - idx * 0.004);
      petal.rotation.z = p.angle;
      petal.scale.set(p.w, p.h, 1);
      emblemGroup.add(petal);
    });

    const floorGeo = new THREE.PlaneGeometry(13.5, 1.85);
    const floorMat = new THREE.ShaderMaterial({
      vertexShader: HORIZON_BEAM_VERTEX_SHADER,
      fragmentShader: MIRROR_FLOOR_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uOpacity: { value: 0 },
        uTime: { value: 0 },
        uEncodeSRGB: { value: encodeInline },
      },
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.set(0, EMBLEM_HORIZON_Y - 0.1, -0.05);
    emblemGroup.add(floorMesh);
    disposables.push(floorGeo, floorMat);

    emblemGroup.position.y = computeEmblemOffsetY(width / Math.max(height, 1));
    scene.add(emblemGroup);

    // ==================================================================
    // 8. NEW SCENE 05 — COSMIC GOLDEN BRIDGE, RIBBONS, FILAMENTS & SILHOUETTES
    // ==================================================================

    // 8a. Cosmic cool starfield (appears smoothly across deep midnight navy sky!)
    const starRand = createSeededRandom(7777);
    const starPos = new Float32Array(quality.starCount * 3);
    const starSize = new Float32Array(quality.starCount);
    const starSeed = new Float32Array(quality.starCount);
    const starColor = new Float32Array(quality.starCount);
    for (let i = 0; i < quality.starCount; i++) {
      starPos[i * 3] = (starRand() - 0.5) * 24.0;
      starPos[i * 3 + 1] = (starRand() - 0.5) * 14.5;
      starPos[i * 3 + 2] = -6.0 - starRand() * 10.0;
      starSize[i] = 0.5 + Math.pow(starRand(), 2.2) * 1.6;
      starSeed[i] = starRand();
      starColor[i] = starRand() < 0.72 ? 0.1 : 0.9;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute("aSize", new THREE.BufferAttribute(starSize, 1));
    starGeo.setAttribute("aSeed", new THREE.BufferAttribute(starSeed, 1));
    starGeo.setAttribute("aColorMix", new THREE.BufferAttribute(starColor, 1));
    const starMat = new THREE.ShaderMaterial({
      vertexShader: COSMIC_STAR_VERTEX_SHADER,
      fragmentShader: COSMIC_STAR_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uOpacity: { value: 0 },
        uEncodeSRGB: { value: encodeInline },
      },
    });
    const starPoints = new THREE.Points(starGeo, starMat);
    starPoints.renderOrder = -4;
    scene.add(starPoints);
    disposables.push(starGeo, starMat);

    // 8b. 22 Multi-layered Flowing Golden Energy Ribbons (above/behind + cascading under bridge wings!)
    const bridgeRibbonGroup = new THREE.Group();
    const bridgeRibbonMeta: Array<{
      line: THREE.Line;
      mat: THREE.ShaderMaterial;
      index: number;
      under: boolean;
      baseOpacity: number;
    }> = [];
    const upperCount = Math.round(quality.bridgeRibbonCount * 0.64);
    const underCount = quality.bridgeRibbonCount - upperCount;

    for (let r = 0; r < upperCount + underCount; r++) {
      const under = r >= upperCount;
      const idx = under ? r - upperCount : r;
      const pts: Array<[number, number, number]> = [];
      const segs = 128;
      for (let i = 0; i <= segs; i++) {
        pts.push(sampleCosmicRibbon(idx, i / segs, 19.4, under));
      }
      const isHot = idx % 3 === 0;
      const mat = new THREE.ShaderMaterial({
        vertexShader: FILAMENT_VERTEX_SHADER,
        fragmentShader: FILAMENT_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uColor: {
            value: new THREE.Color(
              isHot ? COSMIC_BRIDGE.sunCore : idx % 2 === 0 ? COSMIC_BRIDGE.amberGold : COSMIC_BRIDGE.warmAmber,
            ),
          },
          uOpacity: { value: 0 },
          uReveal: { value: 0 },
          uTime: { value: 0 },
          uEncodeSRGB: { value: encodeInline },
        },
      });
      const line = buildFilamentLine(pts, mat);
      line.renderOrder = 1;
      bridgeRibbonGroup.add(line);
      bridgeRibbonMeta.push({
        line,
        mat,
        index: idx,
        under,
        baseOpacity: under ? 0.42 + (idx % 3) * 0.08 : isHot ? 0.72 : 0.48 + (idx % 3) * 0.08,
      });
      disposables.push(line.geometry, mat);
    }
    // Add 6 silky volumetric translucent golden energy ribbon curtains for lush cinematic fullness!
    const curtainMeta: Array<{
      mesh: THREE.Mesh;
      mat: THREE.ShaderMaterial;
      index: number;
      under: boolean;
      baseOpacity: number;
    }> = [];
    for (let c = 0; c < 6; c++) {
      const under = c >= 4;
      const pts: Array<[number, number, number]> = [];
      for (let i = 0; i <= 112; i++) {
        pts.push(sampleCosmicRibbon(c * 2 + 1, i / 112, 19.6, under));
      }
      const geo = buildRibbonCurtainGeometry(pts, under ? 0.24 : 0.32);
      const mat = new THREE.ShaderMaterial({
        vertexShader: HORIZON_BEAM_VERTEX_SHADER,
        fragmentShader: ENERGY_RIBBON_CURTAIN_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uColor: {
            value: new THREE.Color(c % 2 === 0 ? COSMIC_BRIDGE.amberGold : COSMIC_BRIDGE.warmAmber),
          },
          uOpacity: { value: 0 },
          uReveal: { value: 0 },
          uTime: { value: 0 },
          uPhase: { value: c * 0.31 },
          uEncodeSRGB: { value: encodeInline },
        },
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = 1;
      bridgeRibbonGroup.add(mesh);
      curtainMeta.push({
        mesh,
        mat,
        index: c,
        under,
        baseOpacity: under ? 0.46 : 0.56,
      });
      disposables.push(geo, mat);
    }
    scene.add(bridgeRibbonGroup);

    // 8c. Architectural 3-Segment Golden Perspective Bridge Deck
    const deckGeo = buildBridgeDeckGeometry(84, 19.6);
    const deckMat = new THREE.ShaderMaterial({
      vertexShader: HORIZON_BEAM_VERTEX_SHADER,
      fragmentShader: BRIDGE_DECK_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uOpacity: { value: 0 },
        uReveal: { value: 0 },
        uTime: { value: 0 },
        uEncodeSRGB: { value: encodeInline },
      },
    });
    const deckMesh = new THREE.Mesh(deckGeo, deckMat);
    deckMesh.renderOrder = 3;
    scene.add(deckMesh);
    disposables.push(deckGeo, deckMat);

    // 8d. Asymmetric Vertical Golden Suspension Light Filaments descending onto the bridge deck!
    const filamentGroup = new THREE.Group();
    const filamentMaterials: Array<{ mat: THREE.ShaderMaterial; weight: number }> = [];
    const fRand = createSeededRandom(5151);
    const sharedFilamentGeo = new THREE.PlaneGeometry(0.14, 1.0);
    sharedFilamentGeo.translate(0, 0.5, 0); // anchor bottom edge cleanly ON the bridge deck!
    disposables.push(sharedFilamentGeo);

    for (let i = 0; i < quality.bridgeFilamentCount; i++) {
      const norm = quality.bridgeFilamentCount > 1 ? i / (quality.bridgeFilamentCount - 1) - 0.5 : 0;
      const x = norm * 14.4 + (fRand() - 0.5) * 0.95;
      // Keep the central zone around the two facing silhouettes clear of vertical rods!
      if (Math.abs(x) < 1.15) continue;
      const deckY = sampleBridgeDeckY(x);
      const heightSpan = 3.1 + fRand() * 4.2;
      const mat = new THREE.ShaderMaterial({
        vertexShader: HORIZON_BEAM_VERTEX_SHADER,
        fragmentShader: SUSPENSION_FILAMENT_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uOpacity: { value: 0 },
          uReveal: { value: 0 },
          uPhase: { value: fRand() },
          uTime: { value: 0 },
          uEncodeSRGB: { value: encodeInline },
        },
      });
      const mesh = new THREE.Mesh(sharedFilamentGeo, mat);
      mesh.position.set(x, deckY, -0.02 + (fRand() - 0.5) * 0.08);
      mesh.scale.set(0.55 + fRand() * 0.75, heightSpan, 1);
      mesh.renderOrder = 2;
      filamentGroup.add(mesh);
      filamentMaterials.push({ mat, weight: 0.22 + fRand() * 0.34 });
      disposables.push(mat);
    }
    scene.add(filamentGroup);

    // 8e. Two Realistic Backlit Human Silhouettes planted flush on the bridge deck!
    const silHeight = 2.12;
    const silFootOffsetUv = 1 - 0.8652; // measured exact baseline from 1024x1024 PNG mask
    const silGeo = new THREE.PlaneGeometry(silHeight, silHeight);
    const silMat = new THREE.ShaderMaterial({
      vertexShader: HORIZON_BEAM_VERTEX_SHADER,
      fragmentShader: SILHOUETTE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uMask: { value: null },
        uOpacity: { value: 0 },
        uReveal: { value: 0 },
        uTime: { value: 0 },
        uEncodeSRGB: { value: encodeInline },
      },
    });
    const silMesh = new THREE.Mesh(silGeo, silMat);
    silMesh.position.set(0, BRIDGE_DECK_Y + silHeight * (0.5 - silFootOffsetUv) - 0.02, 0.08);
    silMesh.renderOrder = 4;
    scene.add(silMesh);
    disposables.push(silGeo, silMat);

    const textureLoader = new THREE.TextureLoader();
    const maskTexture = textureLoader.load("/images/intro/bridge-silhouettes-mask.png");
    maskTexture.minFilter = THREE.LinearFilter;
    maskTexture.magFilter = THREE.LinearFilter;
    maskTexture.generateMipmaps = false;
    silMat.uniforms.uMask.value = maskTexture;
    disposables.push(maskTexture);

    // 9. Foreground/Background Creamy Lens Bokeh Orbs (transitions plum -> warm amber gold!)
    const bokehRand = createSeededRandom(4242);
    const bokehPos = new Float32Array(quality.bokehCount * 3);
    const bokehSize = new Float32Array(quality.bokehCount);
    const bokehSeed = new Float32Array(quality.bokehCount);
    const bokehColor = new Float32Array(quality.bokehCount);
    for (let i = 0; i < quality.bokehCount; i++) {
      bokehPos[i * 3] = (bokehRand() - 0.5) * 16.5;
      bokehPos[i * 3 + 1] = (bokehRand() - 0.5) * 9.5;
      bokehPos[i * 3 + 2] = bokehRand() < 0.4 ? 1.8 + bokehRand() * 3.4 : -3.8 - bokehRand() * 4.5;
      bokehSize[i] = 0.65 + bokehRand() * 2.0;
      bokehSeed[i] = bokehRand();
      bokehColor[i] = bokehRand();
    }
    const bokehGeo = new THREE.BufferGeometry();
    bokehGeo.setAttribute("position", new THREE.BufferAttribute(bokehPos, 3));
    bokehGeo.setAttribute("aSize", new THREE.BufferAttribute(bokehSize, 1));
    bokehGeo.setAttribute("aSeed", new THREE.BufferAttribute(bokehSeed, 1));
    bokehGeo.setAttribute("aColorMix", new THREE.BufferAttribute(bokehColor, 1));
    const bokehMat = new THREE.ShaderMaterial({
      vertexShader: BOKEH_VERTEX_SHADER,
      fragmentShader: BOKEH_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uCosmic: { value: 0 },
        uEncodeSRGB: { value: encodeInline },
      },
    });
    const bokehPoints = new THREE.Points(bokehGeo, bokehMat);
    bokehPoints.renderOrder = 5;
    scene.add(bokehPoints);
    disposables.push(bokehGeo, bokehMat);

    // 10. Responsive Resize Handler
    let aspectZoom = computeAspectZoom(width / Math.max(height, 1));
    const handleResize = () => {
      const nextW = container.clientWidth || window.innerWidth;
      const nextH = container.clientHeight || window.innerHeight;
      const nextAspect = nextW / Math.max(nextH, 1);
      aspectZoom = computeAspectZoom(nextAspect);
      camera.aspect = nextAspect;
      camera.updateProjectionMatrix();
      renderer.setSize(nextW, nextH);
      composer?.setSize(nextW, nextH);
      backdropMat.uniforms.uAspect.value = nextAspect;
      const offsetY = computeEmblemOffsetY(nextAspect);
      particleMat.uniforms.uEmblemOffsetY.value = offsetY;
      emblemGroup.position.y = offsetY;
    };
    window.addEventListener("resize", handleResize);

    // 11. Efficient Render Loop
    let rafId = 0;
    let ambientTime = 0;
    let lastNow = performance.now();
    let isDisposed = false;

    const renderFrame = (now: number) => {
      if (isDisposed) return;
      rafId = window.requestAnimationFrame(renderFrame);

      const dt = Math.min((now - lastNow) / 1000, 0.05);
      lastNow = now;
      if (document.hidden) return;
      if (!isPausedRef.current) {
        ambientTime += dt;
      }

      const s = motionStateRef.current;
      const t = ambientTime;

      // Backdrop
      backdropMat.uniforms.uTime.value = t;
      backdropMat.uniforms.uPulse.value = Math.max(s.w2 * (1 - s.w3), s.bloomMoment * 0.7);
      backdropMat.uniforms.uBloomMoment.value = s.bloomMoment;
      backdropMat.uniforms.uEmblemFocus.value = s.emblemFocus;
      backdropMat.uniforms.uCosmic.value = s.cosmic;
      backdropMat.uniforms.uBridgeFlare.value = s.bridgeFlare;

      // Morphing particles
      particleMat.uniforms.uTime.value = t;
      particleMat.uniforms.uW1.value = s.w1;
      particleMat.uniforms.uW2.value = s.w2;
      particleMat.uniforms.uW3.value = s.w3;
      particleMat.uniforms.uW4.value = s.w4;
      particleMat.uniforms.uBeamProgress.value = s.beamProgress;
      particleMat.uniforms.uScene05Settle.value = s.scene05Settle;

      // Scenes 01–04 elements (preserved)
      beamMat.uniforms.uReveal.value = s.beamProgress;
      beamMat.uniforms.uOpacity.value = s.beamOpacity;

      waveMaterials.forEach((mat) => {
        mat.uniforms.uTime.value = t;
        mat.uniforms.uOpacity.value = s.waveFilamentOpacity * 0.5;
        mat.uniforms.uReveal.value = s.waveFilamentReveal;
      });
      waveGroup.position.y = Math.sin(t * 0.65) * 0.06;

      orbitGroup.rotation.y = t * 0.13;
      orbitMaterials.forEach((mat) => {
        mat.uniforms.uTime.value = t;
        mat.uniforms.uOpacity.value = s.orbitFilamentOpacity * 0.52;
        mat.uniforms.uReveal.value = s.orbitFilamentReveal;
      });

      rayMaterials.forEach((mat) => {
        // Keep Scene 03/04 clear of vertical oval pillars!
        mat.uniforms.uOpacity.value = s.rayOpacity * 0.006;
      });

      emblemMaterials.forEach((mat) => {
        mat.uniforms.uTime.value = t;
        mat.uniforms.uOpacity.value = s.emblemArcOpacity * (mat.userData.weight as number);
        mat.uniforms.uReveal.value = s.emblemArcReveal;
      });
      orbMaterials.forEach((mat) => {
        mat.uniforms.uOpacity.value = s.emblemArcOpacity * 0.82;
      });
      petalMat.uniforms.uOpacity.value = s.emblemArcOpacity * 0.88;

      floorMat.uniforms.uOpacity.value = s.mirrorOpacity * 0.85;
      floorMat.uniforms.uTime.value = t;

      // Keep the subtle cool cosmic starfield breathing across ALL scenes so film feels unified!
      starMat.uniforms.uTime.value = t;
      starMat.uniforms.uOpacity.value = Math.max(0.46, s.starOpacity);

      bridgeRibbonMeta.forEach((entry) => {
        entry.mat.uniforms.uTime.value = t;
        entry.mat.uniforms.uOpacity.value = s.bridgeRibbonOpacity * entry.baseOpacity;
        entry.mat.uniforms.uReveal.value = s.bridgeRibbonReveal;
        entry.line.position.y =
          Math.sin(t * (0.62 + (entry.index % 4) * 0.11) + entry.index * 0.9) *
          (entry.under ? 0.065 : 0.085);
      });
      curtainMeta.forEach((entry) => {
        entry.mat.uniforms.uTime.value = t;
        entry.mat.uniforms.uOpacity.value = s.bridgeRibbonOpacity * entry.baseOpacity;
        entry.mat.uniforms.uReveal.value = s.bridgeRibbonReveal;
        entry.mesh.position.y =
          Math.sin(t * (0.58 + entry.index * 0.09) + entry.index * 1.1) *
          (entry.under ? 0.06 : 0.09);
      });

      deckMat.uniforms.uOpacity.value = s.bridgeDeckOpacity;
      deckMat.uniforms.uReveal.value = s.bridgeDeckReveal;
      deckMat.uniforms.uTime.value = t;

      filamentMaterials.forEach((entry) => {
        entry.mat.uniforms.uOpacity.value = s.filamentOpacity * entry.weight;
        entry.mat.uniforms.uReveal.value = s.filamentReveal;
        entry.mat.uniforms.uTime.value = t;
      });

      silMat.uniforms.uOpacity.value = s.silhouetteOpacity;
      silMat.uniforms.uReveal.value = s.silhouetteReveal;
      silMat.uniforms.uTime.value = t;

      bokehMat.uniforms.uTime.value = t;
      bokehMat.uniforms.uCosmic.value = s.cosmic;

      if (bloomPass) {
        // Keep bloom silky & controlled in Scene 05 so cosmic navy sky & silhouettes stay razor sharp!
        bloomPass.strength = 0.36 + s.bloomMoment * 0.2 - s.cosmic * 0.12;
      }

      camera.position.set(
        s.camX + Math.sin(t * 0.28) * 0.07,
        s.camY + Math.cos(t * 0.24) * 0.04,
        s.camZ * aspectZoom,
      );
      camera.lookAt(0, s.lookY, 0);
      camera.rotation.z += s.camRoll;

      if (composer) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      isDisposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleResize);
      renderer.domElement.removeEventListener("webglcontextlost", handleContextLost);
      disposables.forEach((item) => item.dispose());
      composer?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [isPausedRef, motionStateRef, onWebGLUnavailable]);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-0 h-[100svh] w-full overflow-hidden bg-[var(--deep-void)]"
      aria-hidden="true"
    />
  );
}

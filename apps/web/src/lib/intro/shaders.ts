/**
 * Custom GLSL Shaders for the Setu Cinematic Intro
 *
 * Scenes 01–04 preserve the MIDNIGHT EMBRACE palette (`uCosmic = 0.0`, `uW4 = 0.0`).
 * Scene 05 smoothly morphs into the Cosmic Midnight Bridge (`uCosmic = 1.0`, `uW4 = 1.0`).
 *
 * All shaders compute strictly in TRUE LINEAR RGB (`srgbToLinear`).
 */

const GLSL_COLOR_UTILS = /* glsl */ `
  vec3 srgbToLinear(vec3 c) {
    return pow(max(c, vec3(0.0)), vec3(2.2));
  }
  vec3 linearToSrgb(vec3 c) {
    vec3 x = max(c, vec3(0.0));
    vec3 mapped = clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
    return pow(mapped, vec3(1.0 / 2.2));
  }
`;

export const BACKDROP_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.999, 1.0);
  }
`;

export const BACKDROP_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  ${GLSL_COLOR_UTILS}

  varying vec2 vUv;
  uniform float uTime;
  uniform float uPulse;
  uniform float uBloomMoment;
  uniform float uEmblemFocus;
  uniform float uCosmic;     // 0.0 = Midnight Plum (Scenes 01–04), 1.0 = Cosmic Midnight Navy (Scene 05)
  uniform float uBridgeFlare;// 0.0 -> 1.0 central golden sunrise flare between silhouettes
  uniform float uAspect;
  uniform float uEncodeSRGB;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.03 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = vUv - 0.5;
    vec2 aspectUv = vec2(uv.x * max(uAspect, 0.72), uv.y);

    // ---- 1. Scenes 01–04: UNIFIED MIDNIGHT NAVY & CHAMPAGNE GOLD (matches Scene 05!) ----
    vec3 deepAbyss     = srgbToLinear(vec3(0.014, 0.028, 0.055)); // #04070E
    vec3 midnightNavy  = srgbToLinear(vec3(0.031, 0.082, 0.133)); // #081522
    vec3 darkCosmicBlue= srgbToLinear(vec3(0.063, 0.141, 0.227)); // #10243A
    vec3 deepOceanBlue = srgbToLinear(vec3(0.110, 0.204, 0.294)); // #1C344B
    vec3 copperAmber   = srgbToLinear(vec3(0.784, 0.475, 0.345)); // #C87958
    vec3 champagneGold = srgbToLinear(vec3(0.839, 0.643, 0.373)); // #D6A45F

    float n1 = fbm(aspectUv * 1.9 + vec2(uTime * 0.04, -uTime * 0.022));
    float n2 = fbm(aspectUv * 3.1 - vec2(uTime * 0.026, uTime * 0.036) + n1 * 0.75);
    float mist = smoothstep(0.28, 0.88, n1 * 0.62 + n2 * 0.38);

    float centerY = mix(0.0, 0.09, uEmblemFocus);
    float dist = length(aspectUv - vec2(0.0, centerY));
    float coreGlow = exp(-dist * dist * (3.6 - uPulse * 0.6));

    float horizon = exp(-pow((uv.y + mix(0.0, 0.09, uEmblemFocus)) * 5.8, 2.0));
    float horizonSpread = exp(-pow(uv.x * 1.08, 2.0));

    vec3 plumCol = mix(deepAbyss, midnightNavy, smoothstep(1.2, 0.12, dist));
    plumCol += darkCosmicBlue * mist * 0.92 * smoothstep(1.3, 0.12, dist);
    plumCol += deepOceanBlue * horizon * horizonSpread * (0.48 + uEmblemFocus * 0.32);
    plumCol += copperAmber * coreGlow * (0.04 + uPulse * 0.032);
    plumCol += champagneGold * exp(-dist * dist * 7.2) * (0.028 + uBloomMoment * 0.085);

    float vig = 1.0 - smoothstep(0.42, 1.32, length(vec2(uv.x * 1.24, uv.y * 1.15)));
    plumCol *= 0.68 + 0.32 * vig;

    // ---- 2. Scene 05: DEEP COSMIC MIDNIGHT NAVY + CONTAINED GOLDEN BRIDGE FLARE ----
    vec3 cosmicAbyss = srgbToLinear(vec3(0.008, 0.014, 0.032)); // #020408 ultra-deep space navy
    vec3 cosmicNavy  = srgbToLinear(vec3(0.020, 0.042, 0.095)); // #050B18 rich midnight blue
    vec3 cosmicBlue  = srgbToLinear(vec3(0.055, 0.118, 0.235)); // #0E1E3C starry blue nebula
    vec3 nebulaDust  = srgbToLinear(vec3(0.220, 0.340, 0.520));
    vec3 amberGlow   = srgbToLinear(vec3(0.955, 0.655, 0.200)); // #F4A733
    vec3 deepOrange  = srgbToLinear(vec3(0.840, 0.390, 0.100)); // #D6631A
    vec3 sunWhite    = srgbToLinear(vec3(1.000, 0.925, 0.720)); // #FFECB8

    float cMist1 = fbm(aspectUv * 2.5 + vec2(-uTime * 0.016, uTime * 0.010));
    float cMist2 = fbm(aspectUv * 4.4 + vec2(uTime * 0.010, -uTime * 0.014) + cMist1 * 0.9);
    float cNebula = smoothstep(0.30, 0.86, cMist1 * 0.55 + cMist2 * 0.45);

    vec3 cosmicCol = mix(cosmicAbyss, cosmicNavy, smoothstep(1.15, 0.08, length(aspectUv * vec2(0.75, 0.95))));
    cosmicCol += cosmicBlue * cNebula * 0.82;
    cosmicCol += nebulaDust * pow(cNebula, 2.2) * 0.18 * smoothstep(0.08, 0.38, abs(uv.y + 0.04));

    // Strictly CONTAINED golden horizon flare behind the silhouettes & bridge ONLY — never floods sky!
    vec2 flarePos = vec2(0.0, -0.04);
    float dFlare = length((aspectUv - flarePos) * vec2(1.05, 1.85));
    float horizonBand = exp(-pow((uv.y + 0.05) * 16.5, 2.0)) * exp(-pow(uv.x * 1.45, 2.0));
    float ribbonBelt  = exp(-pow((uv.y + 0.02) * 9.0, 2.0)) * exp(-pow(uv.x * 1.1, 2.0));
    float sunCore = exp(-dFlare * dFlare * 92.0);
    float sunHalo = exp(-dFlare * dFlare * 20.0);

    cosmicCol += deepOrange * ribbonBelt * 0.16 * uBridgeFlare;
    cosmicCol += amberGlow * horizonBand * 0.24 * uBridgeFlare;
    cosmicCol += amberGlow * sunHalo * 0.22 * uBridgeFlare;
    cosmicCol += sunWhite * sunCore * 0.52 * uBridgeFlare;

    float cVig = 1.0 - smoothstep(0.45, 1.32, length(vec2(uv.x * 1.12, uv.y * 1.05)));
    cosmicCol *= 0.72 + 0.28 * cVig;

    vec3 col = mix(plumCol, cosmicCol, uCosmic);

    // Subtle anti-banding dither
    float dither = (hash(gl_FragCoord.xy + fract(uTime) * 19.0) - 0.5) * 0.0022;
    col = max(vec3(0.0), col + dither);

    if (uEncodeSRGB > 0.5) {
      col = linearToSrgb(col);
    }
    gl_FragColor = vec4(col, 1.0);
  }
`;

export const PARTICLE_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aUniverse;
  attribute vec3 aWave;
  attribute vec3 aConstellation;
  attribute vec3 aEmblem;
  attribute vec3 aBridge;
  attribute float aSize;
  attribute float aSeed;
  attribute float aColorMix;
  attribute float aRole;

  uniform float uTime;
  uniform float uW1;
  uniform float uW2;
  uniform float uW3;
  uniform float uW4; // 0 -> 1 (Scene 04 arch/orbs/lotus -> Scene 05 golden bridge & ribbons!)
  uniform float uBeamProgress;
  uniform float uScene05Settle;
  uniform float uPixelRatio;
  uniform float uSizeScale;
  uniform float uEmblemOffsetY;
  uniform float uDensityAlpha;

  varying float vAlpha;
  varying float vColorMix;
  varying float vHot;
  varying float vSoftness;
  varying float vCosmicTint;

  vec3 swirl(vec3 p, float amt, float phase) {
    float r = length(p.xy);
    float a = amt * (0.95 + aSeed * 1.4) * (1.0 / (1.0 + r * 0.22));
    float ca = cos(a);
    float sa = sin(a);
    vec2 rot = vec2(p.x * ca - p.y * sa, p.x * sa + p.y * ca);
    float driftZ = sin(phase + aSeed * 6.2831) * amt * 1.3;
    float liftY = cos(phase * 0.8 + aSeed * 9.1) * amt * 0.42;
    return vec3(rot.x, rot.y + liftY, p.z + driftZ);
  }

  void main() {
    float t = uTime;

    vec3 wavePos = aWave;
    wavePos.y += sin(wavePos.x * 0.42 - t * 1.0 + aSeed * 1.2) * 0.16;
    wavePos.z += cos(wavePos.x * 0.34 + t * 0.7) * 0.12;

    vec3 constPos = aConstellation;
    float orbitSpin = t * 0.13 * (aRole > 0.5 && aRole < 1.5 ? 0.3 : 1.0);
    float co = cos(orbitSpin);
    float so = sin(orbitSpin);
    constPos = vec3(
      constPos.x * co + constPos.z * so,
      constPos.y + sin(t * 0.7 + aSeed * 6.2831) * 0.04,
      -constPos.x * so + constPos.z * co
    );

    vec3 embPos = aEmblem;
    float breath = sin(t * 1.1) * 0.022;
    embPos.y += breath * (aRole < 2.5 ? 1.0 : -0.45) + uEmblemOffsetY;
    if (aRole > 0.5 && aRole < 1.5) {
      embPos.y += sin(t * 0.42 + aSeed * 12.0) * 0.16;
      embPos.x += cos(t * 0.3 + aSeed * 8.0) * 0.11;
    }

    // Scene 05: Organic flowing motion along the golden energy ribbons & embers
    vec3 brPos = aBridge;
    float flowWave = sin(brPos.x * 0.48 - t * 0.95 + aSeed * 3.1415) * 0.14 * uW4;
    float emberDrift = cos(t * 0.55 + aSeed * 14.0) * 0.16 * uW4;
    brPos.y += flowWave + (aRole > 0.5 && aRole < 1.5 ? emberDrift * 0.7 : 0.0);
    brPos.x += sin(t * 0.35 + aSeed * 10.0) * (aRole > 0.5 && aRole < 1.5 ? 0.18 : 0.04) * uW4;

    // Preserve exact Scenes 01–04 morphs
    vec3 p01 = mix(aUniverse, wavePos, uW1);
    p01 = swirl(p01, sin(uW1 * 3.14159265) * 0.52 * (aRole > 0.5 && aRole < 1.5 ? 0.35 : 0.72), t * 0.6);

    vec3 p012 = mix(p01, constPos, uW2);
    p012 = swirl(p012, sin(uW2 * 3.14159265) * 0.8, t * 0.88 + 1.2);

    vec3 p0123 = mix(p012, embPos, uW3);
    p0123 = swirl(p0123, sin(uW3 * 3.14159265) * 1.05 * (aRole > 0.5 && aRole < 1.5 ? 0.42 : 1.0), t * 1.05 + 2.6);

    // Step 2–4: Horizontal golden dissolution burst from Scene 04 emblem into Scene 05 bridge & ribbons!
    vec3 pos = mix(p0123, brPos, uW4);
    float burst = sin(uW4 * 3.14159265);
    pos.x += (aSeed - 0.5) * burst * 2.8;
    pos.y += sin(t * 1.4 + aSeed * 18.0) * burst * 0.95;
    pos.z += cos(t * 1.1 + aSeed * 12.0) * burst * 1.25;

    float normX = aUniverse.x / 7.8;
    float beamMask = smoothstep(normX - 0.14, normX + 0.02, uBeamProgress);
    float sparkBoost = exp(-pow((normX - uBeamProgress) * 9.0, 2.0)) * (1.0 - uW1);
    float ambientMask = mix(0.28 + 0.72 * smoothstep(0.0, 1.0, (uBeamProgress + 1.0) * 0.5), 1.0, uW1);

    float scene01Vis = (aRole > 0.5 && aRole < 1.5) ? ambientMask : mix(0.04, 1.0, beamMask);
    float vis = mix(scene01Vis, 1.0, uW1);

    float twinkle = 0.68 + 0.32 * sin(t * (1.6 + aSeed * 2.8) + aSeed * 19.3);

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float distToCam = max(2.2, -mvPos.z);
    float dofBlur = clamp(abs(distToCam - 9.2) * 0.14, 0.0, 0.9);
    float baseSize = aSize * uSizeScale * (1.0 + sparkBoost * 1.15 + uW4 * 0.18);
    baseSize *= (1.0 + dofBlur * 0.72);
    gl_PointSize = clamp((baseSize * 18.0 * uPixelRatio) / distToCam, 1.2, 28.0);

    float reflectionFade = aRole > 2.5 ? mix(0.36 * uW3, 0.85, uW4) : 1.0;
    float roleAlpha = aRole > 0.5 && aRole < 1.5 ? mix(0.46, 0.72, uW4) : (aRole > 1.5 && aRole < 2.5 ? 0.68 : 0.78);
    // Dim sparks gently inside the very bottom band where SETU wordmark rests
    float textClearMask = mix(1.0, smoothstep(-3.6, -1.65, pos.y) * 0.72 + 0.28, uW4);

    vAlpha = vis * twinkle * roleAlpha * reflectionFade * textClearMask * uDensityAlpha;
    vColorMix = clamp(aColorMix + sparkBoost * 0.55, 0.0, 1.0);
    vHot = clamp(sparkBoost * 0.75 + uScene05Settle * 0.18, 0.0, 1.0);
    vSoftness = 0.24 + dofBlur * 0.44;
    vCosmicTint = uW4;
  }
`;

export const PARTICLE_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  ${GLSL_COLOR_UTILS}

  varying float vAlpha;
  varying float vColorMix;
  varying float vHot;
  varying float vSoftness;
  varying float vCosmicTint;
  uniform float uEncodeSRGB;

  void main() {
    vec2 c = gl_PointCoord - vec2(0.5);
    float d = length(c);
    if (d > 0.5) discard;

    float core = exp(-d * d * mix(46.0, 16.0, vSoftness));
    float halo = smoothstep(0.5, 0.05, d);
    float mask = core * 0.92 + halo * 0.20;

    // Unified champagne-gold + copper-amber + luminous ivory across ALL scenes
    vec3 champagne = srgbToLinear(vec3(0.839, 0.643, 0.373)); // #D6A45F
    vec3 copper    = srgbToLinear(vec3(0.784, 0.475, 0.345)); // #C87958
    vec3 warmGold  = srgbToLinear(vec3(0.957, 0.839, 0.604)); // #F4D69A
    vec3 tintEarly = mix(champagne, copper, smoothstep(0.18, 0.55, vColorMix) * (1.0 - smoothstep(0.55, 0.92, vColorMix)));
    tintEarly = mix(tintEarly, warmGold, smoothstep(0.55, 1.0, vColorMix) * 0.65 + core * vHot * 0.32);

    // Scene 05 richer amber-gold cosmic palette (preserved!)
    vec3 deepAmber  = srgbToLinear(vec3(0.880, 0.515, 0.165)); // #E0832A
    vec3 brightGold = srgbToLinear(vec3(0.985, 0.765, 0.340)); // #FBC357
    vec3 sunIvory   = srgbToLinear(vec3(1.000, 0.955, 0.820)); // #FFF3D1
    vec3 tintCosmic = mix(deepAmber, brightGold, smoothstep(0.08, 0.65, vColorMix));
    tintCosmic = mix(tintCosmic, sunIvory, smoothstep(0.68, 1.0, vColorMix) * 0.7 + core * 0.28);

    vec3 col = mix(tintEarly, tintCosmic, vCosmicTint) * (0.9 + vHot * 0.45);
    if (uEncodeSRGB > 0.5) {
      col = linearToSrgb(col);
    }

    float alpha = mask * vAlpha;
    if (alpha < 0.008) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

export const FILAMENT_VERTEX_SHADER = /* glsl */ `
  attribute float aLineProgress;
  varying float vProgress;
  void main() {
    vProgress = aLineProgress;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const FILAMENT_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  ${GLSL_COLOR_UTILS}

  varying float vProgress;
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uReveal;
  uniform float uTime;
  uniform float uEncodeSRGB;

  void main() {
    float headMask = smoothstep(uReveal + 0.02, uReveal - 0.16, vProgress);
    float edgeFade = smoothstep(0.0, 0.06, vProgress) * smoothstep(1.0, 0.94, vProgress);
    float shimmer = 0.72 + 0.28 * sin(vProgress * 22.0 - uTime * 2.2);
    float alpha = headMask * edgeFade * uOpacity * shimmer;
    if (alpha < 0.005) discard;

    vec3 col = uColor * (0.95 + 0.45 * exp(-pow((vProgress - uReveal) * 10.0, 2.0)));
    if (uEncodeSRGB > 0.5) {
      col = linearToSrgb(col);
    }
    gl_FragColor = vec4(col, alpha);
  }
`;

export const HORIZON_BEAM_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const HORIZON_BEAM_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  ${GLSL_COLOR_UTILS}

  varying vec2 vUv;
  uniform float uReveal;
  uniform float uOpacity;
  uniform float uEncodeSRGB;

  void main() {
    float x = vUv.x * 2.0 - 1.0;
    float y = (vUv.y - 0.5) * 2.0;

    float taperX = smoothstep(1.0, 0.68, abs(x)) * smoothstep(uReveal + 0.06, uReveal - 0.12, x);
    float beamCore = exp(-y * y * 56.0);
    float beamHalo = exp(-y * y * 5.8);
    float headSpark = exp(-pow((x - uReveal) * 13.0, 2.0)) * exp(-y * y * 4.5);

    vec3 ivory  = srgbToLinear(vec3(0.953, 0.906, 0.831)); // #F3E7D4
    vec3 gold   = srgbToLinear(vec3(0.957, 0.839, 0.604)); // #F4D69A
    vec3 copper = srgbToLinear(vec3(0.784, 0.475, 0.345)); // #C87958

    vec3 col = gold * beamHalo * 0.58 + ivory * beamCore * 1.15 + mix(gold, copper, 0.32) * headSpark * 1.3;
    float alpha = (beamCore * 0.92 + beamHalo * 0.34) * taperX * uOpacity + headSpark * uOpacity * 0.75;
    if (alpha < 0.005) discard;

    if (uEncodeSRGB > 0.5) {
      col = linearToSrgb(col);
    }
    gl_FragColor = vec4(col, alpha);
  }
`;

export const MIRROR_FLOOR_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  ${GLSL_COLOR_UTILS}

  varying vec2 vUv;
  uniform float uOpacity;
  uniform float uTime;
  uniform float uEncodeSRGB;

  void main() {
    vec2 p = vUv - vec2(0.5, 0.5);
    float rx = length(vec2(p.x * 1.18, p.y * 5.2));
    float ripple = 0.84 + 0.16 * sin(p.x * 24.0 - uTime * 1.0) * cos(p.y * 36.0 + uTime * 0.75);
    float radial = exp(-rx * rx * 5.8);
    float lineCore = exp(-pow(p.y * 42.0, 2.0)) * exp(-pow(p.x * 2.1, 2.0));

    vec3 gold   = srgbToLinear(vec3(0.839, 0.643, 0.373)); // #D6A45F
    vec3 copper = srgbToLinear(vec3(0.784, 0.475, 0.345)); // #C87958
    vec3 col = mix(copper, gold, 0.68) * radial * 0.36 * ripple + gold * lineCore * 0.88;
    float alpha = (radial * 0.32 + lineCore * 0.52) * uOpacity;
    if (alpha < 0.005) discard;

    if (uEncodeSRGB > 0.5) {
      col = linearToSrgb(col);
    }
    gl_FragColor = vec4(col, alpha);
  }
`;

export const SOFT_RAY_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  ${GLSL_COLOR_UTILS}

  varying vec2 vUv;
  uniform float uOpacity;
  uniform float uEncodeSRGB;

  void main() {
    float x = (vUv.x - 0.5) * 2.0;
    float crossFalloff = exp(-x * x * 4.8);
    float vertFade = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.22, vUv.y);
    float alpha = crossFalloff * vertFade * uOpacity;
    if (alpha < 0.004) discard;

    vec3 col = srgbToLinear(vec3(0.906, 0.773, 0.541));
    if (uEncodeSRGB > 0.5) {
      col = linearToSrgb(col);
    }
    gl_FragColor = vec4(col, alpha);
  }
`;

export const ORB_GLOW_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  ${GLSL_COLOR_UTILS}

  varying vec2 vUv;
  uniform vec3 uCoreColor;
  uniform vec3 uRimColor;
  uniform float uOpacity;
  uniform float uEncodeSRGB;

  void main() {
    vec2 c = (vUv - 0.5) * 2.0;
    float d = length(c);
    if (d > 1.0) discard;

    float sphere = smoothstep(0.46, 0.22, d);
    float innerLight = exp(-pow(length(c - vec2(-0.08, 0.1)) * 2.9, 2.0));
    float corona = exp(-d * d * 4.5) * 0.48;

    vec3 col = mix(uRimColor, uCoreColor, clamp(innerLight * 0.52 + sphere * 0.22, 0.0, 0.78));
    float alpha = clamp(sphere * 0.84 + corona, 0.0, 0.96) * uOpacity;
    if (alpha < 0.006) discard;

    if (uEncodeSRGB > 0.5) {
      col = linearToSrgb(col);
    }
    gl_FragColor = vec4(col, alpha);
  }
`;

export const LOTUS_PETAL_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  ${GLSL_COLOR_UTILS}

  varying vec2 vUv;
  uniform float uOpacity;
  uniform float uEncodeSRGB;

  void main() {
    float x = (vUv.x - 0.5) * 2.0;
    float y = vUv.y;
    float width = sin(pow(y, 0.72) * 3.14159265) * 0.86;
    float inside = smoothstep(width + 0.06, max(width - 0.12, 0.0), abs(x));
    float rim = exp(-pow((abs(x) - width) * 9.5, 2.0)) * smoothstep(0.05, 0.25, y) * smoothstep(1.0, 0.72, y);

    vec3 copper = srgbToLinear(vec3(0.784, 0.475, 0.345)); // #C87958
    vec3 gold   = srgbToLinear(vec3(0.957, 0.839, 0.604)); // #F4D69A
    vec3 ivory  = srgbToLinear(vec3(0.953, 0.906, 0.831)); // #F3E7D4

    vec3 fill = mix(ivory, copper, smoothstep(0.0, 0.58, y));
    vec3 col = fill * (0.34 + (1.0 - y) * 0.24) + gold * rim * 0.78;
    float alpha = (inside * (0.34 + (1.0 - y) * 0.24) + rim * 0.62) * uOpacity;
    if (alpha < 0.006) discard;

    if (uEncodeSRGB > 0.5) {
      col = linearToSrgb(col);
    }
    gl_FragColor = vec4(col, alpha);
  }
`;

/**
 * Architectural Cosmic Golden Bridge Deck Shader (Scene 05)
 * Sleek obsidian-bronze architectural span with luminous champagne-gold top surface,
 * delicate bottom hairline rim, and warm center reflection — NO highway dashes!
 */
export const BRIDGE_DECK_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  ${GLSL_COLOR_UTILS}

  varying vec2 vUv;
  uniform float uOpacity;
  uniform float uReveal;
  uniform float uTime;
  uniform float uEncodeSRGB;

  void main() {
    float centerDist = abs(vUv.x - 0.5) * 2.0;
    float revealMask = smoothstep(uReveal + 0.08, uReveal - 0.08, centerDist);
    float edgeFade = smoothstep(1.0, 0.86, centerDist);
    if (revealMask * edgeFade < 0.004) discard;

    float v = vUv.y;
    vec3 bodyDark  = srgbToLinear(vec3(0.032, 0.020, 0.016));
    vec3 bodyWarm  = srgbToLinear(vec3(0.215, 0.108, 0.042));
    vec3 amberRail = srgbToLinear(vec3(0.960, 0.720, 0.280));
    vec3 sunWhite  = srgbToLinear(vec3(1.000, 0.945, 0.780));

    float topRail = exp(-pow((1.0 - v) * 10.5, 2.0));
    float botRail = exp(-pow(v * 18.0, 2.0));
    float deckSheen = smoothstep(0.0, 0.9, v) * exp(-pow(centerDist * 2.2, 2.0));
    float centerHeat = exp(-pow(centerDist * 2.4, 2.0));
    float shimmer = 0.92 + 0.08 * sin(uTime * 1.3 - centerDist * 7.0);

    vec3 col = mix(bodyDark, bodyWarm, centerHeat * 0.58 + deckSheen * 0.28);
    col += mix(amberRail, sunWhite, centerHeat * 0.68) * topRail * (0.95 + centerHeat * 0.45) * shimmer;
    col += amberRail * botRail * (0.34 + centerHeat * 0.28);

    float bodyAlpha = smoothstep(0.0, 0.14, v) * smoothstep(1.0, 0.88, v);
    float alpha = max(bodyAlpha * 0.94, max(topRail, botRail * 0.78)) * revealMask * edgeFade * uOpacity;

    if (uEncodeSRGB > 0.5) {
      col = linearToSrgb(col);
    }
    gl_FragColor = vec4(col, alpha);
  }
`;

/** Silky translucent volumetric golden energy ribbon curtain shader (Scene 05). */
export const ENERGY_RIBBON_CURTAIN_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  ${GLSL_COLOR_UTILS}

  varying vec2 vUv;
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uReveal;
  uniform float uTime;
  uniform float uPhase;
  uniform float uEncodeSRGB;

  void main() {
    float headMask = smoothstep(uReveal + 0.04, uReveal - 0.18, vUv.x);
    float edgeX = smoothstep(0.0, 0.10, vUv.x) * smoothstep(1.0, 0.90, vUv.x);
    float y = (vUv.y - 0.5) * 2.0;

    float core = exp(-y * y * 44.0);
    float silk = exp(-y * y * 4.8);
    float wavePulse = 0.78 + 0.22 * sin(vUv.x * 16.0 - uTime * 2.0 + uPhase * 6.2831);
    float strand = 0.85 + 0.15 * cos(y * 12.0 + vUv.x * 14.0 - uTime * 1.4);

    vec3 ivory = srgbToLinear(vec3(1.000, 0.945, 0.780));
    vec3 col = mix(uColor, ivory, core * 0.58) * (0.85 + wavePulse * 0.28) * strand;
    float alpha = (core * 0.78 + silk * 0.28) * headMask * edgeX * wavePulse * uOpacity;
    if (alpha < 0.004) discard;

    if (uEncodeSRGB > 0.5) {
      col = linearToSrgb(col);
    }
    gl_FragColor = vec4(col, alpha);
  }
`;

/**
 * Realistic Backlit Human Silhouettes Shader (Scene 05)
 * Samples our crisp 1024x1024 white-on-black alpha mask, renders dark warm backlit silhouettes,
 * and computes live directional golden rim lighting facing the central sun flare!
 */
export const SILHOUETTE_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  ${GLSL_COLOR_UTILS}

  varying vec2 vUv;
  uniform sampler2D uMask;
  uniform float uOpacity;
  uniform float uReveal; // 0 -> 1 rises softly from glowing golden bridge stardust
  uniform float uTime;
  uniform float uEncodeSRGB;

  void main() {
    float raw = texture2D(uMask, vUv).r;
    float alpha = smoothstep(0.28, 0.72, raw);

    // 8-tap directional edge normal & crisp molten-gold rim sample
    float px = 0.0042;
    float n  = texture2D(uMask, vUv + vec2(0.0, px)).r;
    float s  = texture2D(uMask, vUv - vec2(0.0, px)).r;
    float e  = texture2D(uMask, vUv + vec2(px, 0.0)).r;
    float w  = texture2D(uMask, vUv - vec2(px, 0.0)).r;
    float ne = texture2D(uMask, vUv + vec2(px, px)).r;
    float nw = texture2D(uMask, vUv + vec2(-px, px)).r;
    float se = texture2D(uMask, vUv + vec2(px, -px)).r;
    float sw = texture2D(uMask, vUv + vec2(-px, -px)).r;

    float minNeighbor = min(min(min(n, s), min(e, w)), min(min(ne, nw), min(se, sw)));
    float maxNeighbor = max(max(max(n, s), max(e, w)), max(max(ne, nw), max(se, sw)));
    float innerRim = clamp((alpha - minNeighbor) * 1.45, 0.0, 1.0);
    float outerHalo = clamp((maxNeighbor - raw) * 0.85, 0.0, 1.0);

    vec2 toSun = normalize(vec2(0.5, 0.30) - vUv);
    vec2 grad = vec2(w - e, s - n);
    float facingSun = clamp(dot(normalize(grad + vec2(1e-5)), toSun) * 0.5 + 0.5, 0.0, 1.0);
    float sunProximity = exp(-pow(length((vUv - vec2(0.5, 0.28)) * vec2(2.8, 2.0)), 2.0));

    float revealEdge = smoothstep(uReveal - 0.14, uReveal + 0.02, vUv.y);
    float revealMask = 1.0 - revealEdge;
    float dissolveBand = exp(-pow((vUv.y - uReveal) * 14.0, 2.0)) * (1.0 - smoothstep(0.86, 1.0, uReveal));

    vec3 darkBody = srgbToLinear(vec3(0.032, 0.018, 0.014));
    vec3 warmCore = srgbToLinear(vec3(0.180, 0.082, 0.030));
    vec3 goldRim  = srgbToLinear(vec3(1.000, 0.745, 0.280));
    vec3 sunTip   = srgbToLinear(vec3(1.000, 0.935, 0.760));

    float breathe = 0.94 + 0.06 * sin(uTime * 1.4);
    vec3 bodyCol = mix(darkBody, warmCore, sunProximity * 0.34);
    vec3 rimCol = mix(goldRim, sunTip, facingSun * 0.62) * (0.62 + facingSun * 0.88) * breathe;

    vec3 col = mix(bodyCol, rimCol, clamp(innerRim * 1.2 + dissolveBand * 0.95, 0.0, 1.0));
    col += goldRim * outerHalo * (0.28 + facingSun * 0.42) * revealMask;

    float finalAlpha = clamp(alpha * revealMask + outerHalo * 0.42 * revealMask, 0.0, 1.0) * uOpacity;
    if (finalAlpha < 0.008) discard;

    if (uEncodeSRGB > 0.5) {
      col = linearToSrgb(col);
    }
    gl_FragColor = vec4(col, finalAlpha);
  }
`;

/** Delicate vertical golden suspension filaments descending onto the bridge deck (Scene 05). */
export const SUSPENSION_FILAMENT_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  ${GLSL_COLOR_UTILS}

  varying vec2 vUv;
  uniform float uOpacity;
  uniform float uReveal; // drops smoothly downward from top (v = 1 -> 0)
  uniform float uPhase;
  uniform float uTime;
  uniform float uEncodeSRGB;

  void main() {
    float x = (vUv.x - 0.5) * 2.0;
    float coreLine = exp(-x * x * 280.0);
    float softHalo = exp(-x * x * 26.0);

    float dropMask = smoothstep(1.0 - uReveal - 0.14, 1.0 - uReveal + 0.08, vUv.y);
    float endSoft = smoothstep(0.0, 0.10, vUv.y) * smoothstep(1.0, 0.60, vUv.y);
    float pulse = 0.65 + 0.35 * sin(vUv.y * 10.0 + uTime * 1.3 + uPhase * 6.2831);
    float anchorSpark = exp(-pow(vUv.y * 16.0, 2.0)) * 0.62;

    vec3 gold = srgbToLinear(vec3(0.955, 0.725, 0.330));
    vec3 ivory = srgbToLinear(vec3(1.000, 0.935, 0.780));
    vec3 col = mix(gold, ivory, coreLine * 0.48 + anchorSpark * 0.42);
    float alpha = (coreLine * 0.66 + softHalo * 0.14 + anchorSpark * softHalo * 0.45) * dropMask * endSoft * pulse * uOpacity;
    if (alpha < 0.004) discard;

    if (uEncodeSRGB > 0.5) {
      col = linearToSrgb(col);
    }
    gl_FragColor = vec4(col, alpha);
  }
`;

/** Crisp pinpoint cool blue-white & ivory stars for the Scene 05 cosmic midnight-navy backdrop. */
export const COSMIC_STAR_VERTEX_SHADER = /* glsl */ `
  attribute float aSize;
  attribute float aSeed;
  attribute float aColorMix;

  uniform float uTime;
  uniform float uPixelRatio;

  varying float vAlpha;
  varying float vColorMix;

  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
    float twinkle = 0.55 + 0.45 * sin(uTime * (1.2 + aSeed * 2.4) + aSeed * 25.1);
    gl_PointSize = clamp(aSize * 3.2 * uPixelRatio, 1.4, 7.0);
    vAlpha = twinkle * (0.65 + aSeed * 0.35);
    vColorMix = aColorMix;
  }
`;

export const COSMIC_STAR_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  ${GLSL_COLOR_UTILS}

  varying float vAlpha;
  varying float vColorMix;
  uniform float uOpacity;
  uniform float uEncodeSRGB;

  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float glow = exp(-d * d * 24.0);

    vec3 coolStar = srgbToLinear(vec3(0.760, 0.855, 0.985));
    vec3 warmStar = srgbToLinear(vec3(1.000, 0.915, 0.740));
    vec3 col = mix(coolStar, warmStar, vColorMix);
    if (uEncodeSRGB > 0.5) {
      col = linearToSrgb(col);
    }
    gl_FragColor = vec4(col, glow * vAlpha * uOpacity);
  }
`;

export const BOKEH_VERTEX_SHADER = /* glsl */ `
  attribute float aSize;
  attribute float aSeed;
  attribute float aColorMix;

  uniform float uTime;
  uniform float uPixelRatio;

  varying float vColorMix;
  varying float vAlpha;

  void main() {
    vec3 p = position;
    p.x += sin(uTime * (0.14 + aSeed * 0.12) + aSeed * 6.2831) * 0.55;
    p.y += cos(uTime * (0.11 + aSeed * 0.1) + aSeed * 9.42) * 0.36;

    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float d = max(2.0, -mvPos.z);
    gl_PointSize = clamp((aSize * 50.0 * uPixelRatio) / d, 8.0, 96.0);
    vColorMix = aColorMix;
    vAlpha = 0.05 + 0.045 * sin(uTime * 0.5 + aSeed * 15.0);
  }
`;

export const BOKEH_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  ${GLSL_COLOR_UTILS}

  varying float vColorMix;
  varying float vAlpha;
  uniform float uCosmic;
  uniform float uEncodeSRGB;

  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    if (d > 0.5) discard;

    float disc = smoothstep(0.5, 0.35, d);
    float rim = exp(-pow((d - 0.38) * 14.0, 2.0)) * 0.34;

    vec3 gold      = srgbToLinear(vec3(0.839, 0.643, 0.373)); // #D6A45F
    vec3 copper    = srgbToLinear(vec3(0.784, 0.475, 0.345)); // #C87958
    vec3 oceanBlue = srgbToLinear(vec3(0.110, 0.204, 0.294)); // #1C344B
    vec3 amber     = srgbToLinear(vec3(0.950, 0.650, 0.250));
    vec3 deepGold  = srgbToLinear(vec3(0.850, 0.480, 0.160));

    vec3 plumCol = vColorMix < 0.42
      ? mix(gold, copper, vColorMix * 2.2)
      : mix(copper, oceanBlue, (vColorMix - 0.42) * 1.5);
    vec3 cosmicCol = mix(amber, deepGold, vColorMix);
    vec3 col = mix(plumCol, cosmicCol, uCosmic);

    if (uEncodeSRGB > 0.5) {
      col = linearToSrgb(col);
    }
    gl_FragColor = vec4(col, (disc * 0.58 + rim * (0.4 + uCosmic * 0.9)) * vAlpha * (1.0 + uCosmic * 0.75));
  }
`;

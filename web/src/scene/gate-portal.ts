/**
 * The portal wall: one plane in the gate's opening, drawn with a custom unlit
 * shader.
 *
 * The shader is **assembled from `gate-maths.ts`**, never written out with its
 * own numbers — the same rule the grid follows, and for the same reason: a
 * module plus a hand-typed GLSL string would be two copies of every constant,
 * and only the by-hand check could notice them drifting. The values the test
 * suite proves are interpolated into the source or arrive as uniforms from the
 * same exports, and `gate-portal.source.test.ts` holds that true.
 *
 * Everything else is from `docs/visual-spec/03-torii-gate.md`, whose "shader as
 * maths" section is normative — the appendix shader there is reference only.
 *
 * `#include <colorspace_fragment>` at the end is what makes the screen receive
 * the hex exactly, scaled by alpha. It was checked against the installed three
 * 0.187 rather than remembered: the chunk still exists, three still generates
 * `linearToOutputTexel` for a `ShaderMaterial` — and for no `RawShaderMaterial`
 * — and `gl_FragColor` is still macro-aliased to three's own output, so
 * declaring one here would collide with it.
 */

import {
  AddEquation,
  Color,
  CustomBlending,
  DoubleSide,
  Mesh,
  OneFactor,
  PlaneGeometry,
  ShaderMaterial,
  SrcAlphaFactor,
  Vector2,
} from 'three';

import {
  FOLD2_SPEED,
  FOLD2_SWAY_SHARE,
  FOLD2_WAVELENGTH,
  FOLD_POWER,
  FOLD_SPEED,
  FOLD_WAVELENGTH,
  FOLD2_POWER,
  FOLD2_WEIGHT,
  FOLD_WEIGHT,
  INTERIOR_FLOOR,
  PORTAL_CENTRE_UNITS,
  PORTAL_HEIGHT_UNITS,
  PORTAL_HEIGHT_VOXELS,
  PORTAL_OPACITY,
  PORTAL_RENDER_ORDER,
  PORTAL_WIDTH_UNITS,
  PORTAL_WIDTH_VOXELS,
  RAMP_FLOOR,
  RAMP_SPAN,
  RIM_FAR_FALLOFF,
  RIM_FAR_STRENGTH,
  RIM_NEAR_FALLOFF,
  RIM_NEAR_STRENGTH,
  STREAK_AMPLITUDE,
  STREAK_BASE,
  STREAK_CELL_HEIGHT,
  STREAK_CELL_WIDTH,
  STREAK_SPEED,
  SWAY_AMPLITUDE,
  SWAY_SPEED,
  SWAY_WAVELENGTH,
  portalColourHex,
  portalTime,
  type GateState,
} from './gate-maths';
// Imported rather than copied: one definition of "a number GLSL will accept"
// across both shaders in this layer.
import { glslFloat } from './grid-floor';
import { HASH_DOT_X, HASH_DOT_Y, HASH_SCALE } from './grid-maths';

/**
 * The plane's own uv, passed straight through.
 *
 * (0, 0) is the −x pillar on the floor and (1, 1) the +x pillar under the beam,
 * seen from +z — which is what makes the fragment stage's `p` a position in
 * voxels across the opening.
 */
export const PORTAL_VERTEX_SHADER = `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/**
 * The fragment shader, following the brief's "shader as maths" step by step.
 *
 * The hash is the same one the grid uses, taken from `grid-maths.ts` rather
 * than written again — the brief gives both shaders the same constants, and two
 * copies of 43758.5453 would be two things to keep in step.
 *
 * `precision highp float` for the same reason as the grid's: three emits that
 * line itself, but the sine hash breaks down at medium precision and the
 * streaks turn blotchy, so it is stated rather than assumed.
 */
export const PORTAL_FRAGMENT_SHADER = `
precision highp float;

uniform float uTime;
uniform vec3 uColor;
uniform float uOpacity;
uniform vec2 uSize;

varying vec2 vUv;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(${glslFloat(HASH_DOT_X)}, ${glslFloat(HASH_DOT_Y)}))) * ${glslFloat(HASH_SCALE)});
}

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

// The nearest of the two pillars and the beam. The floor edge is deliberately
// absent: it is what lets the wall fade into the grid instead of ending on a
// line.
float edgeGlow(vec2 p) {
  float d = min(min(p.x, uSize.x - p.x), uSize.y - p.y);
  return ${glslFloat(RIM_NEAR_STRENGTH)} * exp(-d / ${glslFloat(RIM_NEAR_FALLOFF)})
    + ${glslFloat(RIM_FAR_STRENGTH)} * exp(-d / ${glslFloat(RIM_FAR_FALLOFF)});
}

void main() {
  vec2 p = vUv * uSize;
  float t = uTime;

  float sway = ${glslFloat(SWAY_AMPLITUDE)} * sin(p.y / ${glslFloat(SWAY_WAVELENGTH)} + ${glslFloat(SWAY_SPEED)} * t);
  float folds = 0.5 + 0.5 * sin(p.x / ${glslFloat(FOLD_WAVELENGTH)} + ${glslFloat(FOLD_SPEED)} * t + sway);
  float folds2 = 0.5 + 0.5 * sin(p.x / ${glslFloat(FOLD2_WAVELENGTH)} - ${glslFloat(FOLD2_SPEED)} * t + ${glslFloat(FOLD2_SWAY_SHARE)} * sway);
  float streak = ${glslFloat(STREAK_BASE)} + ${glslFloat(STREAK_AMPLITUDE)} * noise(vec2(p.x / ${glslFloat(STREAK_CELL_WIDTH)}, p.y / ${glslFloat(STREAK_CELL_HEIGHT)} - ${glslFloat(STREAK_SPEED)} * t));
  float vmask = ${glslFloat(RAMP_FLOOR)} + ${glslFloat(RAMP_SPAN)} * p.y / uSize.y;

  float I = ${glslFloat(INTERIOR_FLOOR)}
    + (${glslFloat(FOLD_WEIGHT)} * pow(folds, ${glslFloat(FOLD_POWER)})
      + ${glslFloat(FOLD2_WEIGHT)} * pow(folds2, ${glslFloat(FOLD2_POWER)})) * streak * vmask;

  float lit = I + edgeGlow(p);

  // The colour arrives linear and leaves in the output colour space, scaled by
  // alpha — which is what makes the screen receive the hex exactly.
  gl_FragColor = vec4(uColor, clamp(lit * uOpacity, 0.0, 1.0));
  #include <colorspace_fragment>
}
`;

export interface GatePortal {
  /** The wall, ready to be added to a scene. */
  readonly mesh: Mesh;
  /** Switch the colour. Instant, by decision 4: no fade, no tween. */
  setState(state: GateState): void;
  /** Advance the flowing light. Takes seconds since the page opened. */
  setElapsedSeconds(seconds: number): void;
  dispose(): void;
}

export function createGatePortal(state: GateState = 'free'): GatePortal {
  // One flat plane, one segment each way: every variation is in the shader.
  const geometry = new PlaneGeometry(PORTAL_WIDTH_UNITS, PORTAL_HEIGHT_UNITS, 1, 1);

  const colour = new Color(portalColourHex(state));

  const material = new ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      // Converted to linear on construction, because colour management is on
      // — which is the value `linearToOutputTexel` expects to be handed.
      uColor: { value: colour },
      uOpacity: { value: PORTAL_OPACITY },
      // In voxels, so the shader's wavelengths are the brief's own numbers.
      uSize: { value: new Vector2(PORTAL_WIDTH_VOXELS, PORTAL_HEIGHT_VOXELS) },
    },
    vertexShader: PORTAL_VERTEX_SHADER,
    fragmentShader: PORTAL_FRAGMENT_SHADER,
    transparent: true,
    // The brief names factors, so the factors are written out. This time they
    // coincide with three's `AdditiveBlending` on the colour channels — the
    // preset resolves to (SRC_ALPHA, ONE) on a non-premultiplied context — and
    // differ on alpha, where the preset hardcodes (ONE, ONE). Nobody can see
    // that difference on an opaque backbuffer, and spelling it out keeps it
    // visible to whoever next changes what the shader writes to alpha.
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: SrcAlphaFactor,
    blendDst: OneFactor,
    blendEquationAlpha: AddEquation,
    blendSrcAlpha: SrcAlphaFactor,
    blendDstAlpha: OneFactor,
    // Tested, so the gate's own boxes hide the part of the wall behind them.
    depthTest: true,
    // Not written, so the wall never hides the floor or the far pillar.
    depthWrite: false,
    side: DoubleSide,
    // The shader has no tone-mapping step; its colour is already in the output
    // colour space when it leaves.
    toneMapped: false,
    fog: false,
  });
  // Named rather than left at the default: a `ShaderMaterial` takes no light
  // uniforms unless asked, and the wall is unlit by the brief.
  material.lights = false;

  const mesh = new Mesh(geometry, material);
  // PlaneGeometry is built in the XY plane facing +z, which is the way the
  // brief wants it — so there is no rotation at all.
  mesh.position.set(PORTAL_CENTRE_UNITS.x, PORTAL_CENTRE_UNITS.y, PORTAL_CENTRE_UNITS.z);
  mesh.renderOrder = PORTAL_RENDER_ORDER;

  return {
    mesh,

    setState(next: GateState): void {
      // `setHex` decodes sRGB to linear, which is the same conversion the
      // construction above makes.
      colour.setHex(portalColourHex(next));
    },

    setElapsedSeconds(seconds: number): void {
      const uniform = material.uniforms['uTime'];
      if (uniform !== undefined) {
        uniform.value = portalTime(seconds);
      }
    },

    dispose(): void {
      geometry.dispose();
      material.dispose();
    },
  };
}

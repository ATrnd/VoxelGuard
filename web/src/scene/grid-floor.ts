/**
 * The grid floor: one flat plane drawn with a custom unlit shader.
 *
 * The shader is **assembled from `grid-maths.ts`**, never written out with its
 * own numbers. Decision 7 asks for the maths in a three-free module so tests
 * can pin it; a module plus a hand-typed GLSL string would be two copies of
 * every constant, which is the drift the decision exists to prevent. So the
 * values a test proves are interpolated into the shader source or passed as
 * uniforms from the same exports, and `grid-floor.source.test.ts` holds that
 * true.
 *
 * Everything else is from `docs/visual-spec/02-grid.md`, whose "shader as
 * maths" section is normative — the appendix shader there is reference only.
 */

import {
  AddEquation,
  Color,
  CustomBlending,
  FrontSide,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  ShaderMaterial,
} from 'three';

import { VOXEL_SIZE } from './camera-limits';
import {
  AA_PIXELS,
  BRIGHTNESS,
  CELL_VOXELS,
  EDGE_RADIUS_VOXELS,
  EDGE_SOFTNESS_VOXELS,
  EDGE_WOBBLE,
  GRID_RENDER_ORDER,
  HALO_STRENGTH,
  HALO_WIDTH_MULTIPLE,
  HASH_DOT_X,
  HASH_DOT_Y,
  HASH_SCALE,
  LINE_COLOUR,
  LINE_WIDTH_VOXELS,
  NOISE_CIRCLE_RADIUS,
  NOISE_OFFSET_X,
  NOISE_OFFSET_Y,
  PLANE_LIFT_UNITS,
  PLANE_SIDE_UNITS,
  POOL_FLOOR,
  POOL_VOXELS,
} from './grid-maths';

/**
 * A number as GLSL will accept it. GLSL ES has no implicit int-to-float
 * conversion, so `5` has to reach the shader as `5.0`.
 */
export function glslFloat(value: number): string {
  return Number.isInteger(value) ? value.toFixed(1) : String(value);
}

/**
 * The floor position in voxels, handed to the fragment stage as a varying.
 *
 * three declares `modelMatrix` in the vertex stage only, so the world position
 * is computed here and passed across rather than recomputed below.
 */
export const GRID_VERTEX_SHADER = `
uniform float uVoxel;
varying vec2 vP;

void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vP = w.xz / uVoxel;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

/**
 * The fragment shader, following the brief's "shader as maths" step by step.
 *
 * `gl_FragColor` is correct rather than legacy: three macro-aliases it to its
 * own `layout(location = 0) out highp vec4 pc_fragColor` whenever
 * `glslVersion` is left at its default, so declaring an output here would
 * collide with it. `linearToOutputTexel` is generated and prepended by three
 * for every `ShaderMaterial` — and for no `RawShaderMaterial` — which is what
 * puts the line colour into the output colour space before it is scaled.
 *
 * `precision highp float` is decision 8. three already emits exactly that line
 * for every fragment shader, so this is belt and braces: the sine hash breaks
 * down at medium precision and the wavy edge turns blotchy, and the brief
 * would rather say so than rely on a default.
 */
export const GRID_FRAGMENT_SHADER = `
precision highp float;

uniform vec3 uColor;
uniform float uSpacing;
uniform float uThickness;
uniform float uBrightness;
uniform float uHalo;
uniform float uRadius;
uniform float uSoft;
uniform float uPool;

varying vec2 vP;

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

vec2 cellsPerPixel(vec2 uv) {
  vec4 d = vec4(dFdx(uv), dFdy(uv));
  return vec2(length(d.xz), length(d.yw));
}

float gridLines(vec2 uv, float w) {
  vec2 deriv = cellsPerPixel(uv);
  vec2 drawW = clamp(vec2(w), deriv, vec2(0.5));
  vec2 aa = deriv * ${glslFloat(AA_PIXELS)};
  vec2 g = 1.0 - abs(fract(uv) * 2.0 - 1.0);
  // Written this way round on purpose: GLSL leaves smoothstep undefined when
  // the first edge is the larger one.
  vec2 l = 1.0 - smoothstep(drawW - aa, drawW + aa, g);
  l *= clamp(vec2(w) / drawW, 0.0, 1.0);
  l = mix(l, vec2(w), clamp(deriv * 2.0 - 1.0, 0.0, 1.0));
  return l.x + l.y - l.x * l.y;
}

float gridHalo(vec2 uv, float w) {
  vec2 deriv = cellsPerPixel(uv);
  vec2 g = 1.0 - abs(fract(uv) * 2.0 - 1.0);
  vec2 dw = max(vec2(w), deriv * 2.0);
  vec2 f = clamp(1.0 - g / dw, 0.0, 1.0);
  vec2 h = f * f * (vec2(w) / dw);
  h = mix(h, vec2(w / 3.0), clamp(deriv * 2.0 - 1.0, 0.0, 1.0));
  return h.x + h.y - h.x * h.y;
}

void main() {
  float d = length(vP);
  vec2 dir = d > 0.0 ? vP / d : vec2(1.0, 0.0);

  float n = noise(dir * ${glslFloat(NOISE_CIRCLE_RADIUS)} + vec2(${glslFloat(NOISE_OFFSET_X)}, ${glslFloat(NOISE_OFFSET_Y)}));
  float R = uRadius * (1.0 + ${glslFloat(EDGE_WOBBLE)} * (n - 0.5));

  float f = clamp((R - d) / uSoft, 0.0, 1.0);
  float fade = f * f * (3.0 - 2.0 * f);
  if (fade <= 0.0) discard;

  vec2 uv = vP / uSpacing;
  float w = uThickness / uSpacing;
  float lines = gridLines(uv, w);
  float halo = gridHalo(uv, w * ${glslFloat(HALO_WIDTH_MULTIPLE)});
  float glow = mix(${glslFloat(POOL_FLOOR)}, 1.0, exp(-pow(d / uPool, 2.0)));

  float I = (lines + uHalo * halo) * uBrightness * glow * fade;

  // Into the output colour space before it is scaled, so the screen receives
  // the hex value exactly. Alpha is always 0, which is what makes the blend
  // below purely additive.
  vec3 lineC = linearToOutputTexel(vec4(uColor, 1.0)).rgb;
  gl_FragColor = vec4(lineC * I, 0.0);
}
`;

export interface GridFloor {
  /** The floor, ready to be added to a scene. */
  readonly mesh: Mesh;
  dispose(): void;
}

export function createGridFloor(): GridFloor {
  const geometry = new PlaneGeometry(PLANE_SIDE_UNITS, PLANE_SIDE_UNITS, 1, 1);

  const material = new ShaderMaterial({
    uniforms: {
      uVoxel: { value: VOXEL_SIZE },
      // Converted to linear on construction, because colour management is on
      // — which is the value `linearToOutputTexel` expects to be handed.
      uColor: { value: new Color(LINE_COLOUR) },
      uSpacing: { value: CELL_VOXELS },
      uThickness: { value: LINE_WIDTH_VOXELS },
      uBrightness: { value: BRIGHTNESS },
      uHalo: { value: HALO_STRENGTH },
      uRadius: { value: EDGE_RADIUS_VOXELS },
      uSoft: { value: EDGE_SOFTNESS_VOXELS },
      uPool: { value: POOL_VOXELS },
    },
    vertexShader: GRID_VERTEX_SHADER,
    fragmentShader: GRID_FRAGMENT_SHADER,
    transparent: true,
    // Written out rather than using three's AdditiveBlending preset, which is
    // ONE + ONE. These are the same thing only because the shader always
    // writes alpha 0 — so the dependency stays visible to anyone who later
    // makes it write something else.
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    depthTest: true,
    // Off, so anything standing on the floor hides the lines behind it while
    // the floor never hides anything itself.
    depthWrite: false,
    side: FrontSide,
    // The shader has no tone-mapping step; its colour is already in the
    // output colour space when it leaves.
    toneMapped: false,
  });

  const mesh = new Mesh(geometry, material);
  // PlaneGeometry is built in the XY plane facing +Z, so it is laid flat and
  // turned face up.
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, PLANE_LIFT_UNITS, 0);
  mesh.renderOrder = GRID_RENDER_ORDER;
  // The plane is larger than any view of it, and it is always under the
  // camera, so testing it against the frustum only costs.
  mesh.frustumCulled = false;

  return {
    mesh,

    dispose(): void {
      geometry.dispose();
      material.dispose();
    },
  };
}

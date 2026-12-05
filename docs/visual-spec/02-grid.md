# 02 · Grid floor — build brief

Status: approved 2026-12-05. This brief is the source for the grid change, which adds requirements to the existing capability `game-scene` (built from `01-scene-camera-lighting.md`, whose renderer, camera and lights apply here). Values were measured from (three 0.169, React Three Fiber). This codebase is plain three, so every setting is written out. Reference screenshots: `docs/visual-spec/img/02-grid-*.png` (1440 × 900).

Units: the grid works in **voxels**. 1 voxel = 0.16 scene units. The origin is the centre of the gate, on the floor. To convert a voxel value to scene units, divide by 6.25.

## Scope of this change

In: the grid floor (one flat plane with a custom unlit shader): lines, halo, glow pool, wavy edge fade, material and blending. Not in this change: the gate, the portal wall, robots. Until the gate exists, line placement against the pillars is checked by numbers (see "How to check").

## Decisions (final)

1. Brightness **0.25** (the grid stays dim so the gate and agents stand out).
2. The grid is **static**: no edge drift, no reaction to the hover light, a round starting, agents or selection. It stays green during a round; only the floor seen through the amber portal looks tinted, and that is the portal.
3. The glow pool is fixed at the gate centre.
4. Wavy edge type **B** only. Circle (A), ragged (C), minor lines, the dark surface and the sky gradient are not built.
5. The noise hash stays the sine hash below. The exact wobble shape may differ slightly between GPUs; that is accepted, it is not checked pixel for pixel.
6. Write the reversed smoothstep as `1 − smoothstep(b, a, x)` (GLSL leaves a > b undefined).
7. **The maths is mirrored in a small three-free TypeScript module** (like the camera limits), so tests can pin the numbers without a browser: the intensity at a line centre, the fade start and end in a given direction, the glow pool's falloff, and the cell size putting lines through ± 142 voxels. The shader uses the same constants, taken from that module, so the tests and the screen agree.
8. The fragment shader declares **high float precision** (`precision highp float`): the sine hash breaks down at medium precision and the wavy edge turns blotchy.
9. The grid draws **straight to the screen**. Its brightness depends on additive blending on the sRGB-encoded framebuffer. If a render target, bloom or any post-processing is ever added, the grid will come out brighter and must be re-tuned; none is planned.

## Values

### Geometry

| Item            | Value                                                                                                                                   |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Shape           | one flat square plane, 1 × 1 segments                                                                                                   |
| Size            | 2 × 880 × 1.35 voxels = 2376 voxels = **380.16** units per side (± 190.08). Keep this tied to the fade radius: size = 2 × radius × 1.35 |
| Position        | (0, 0.01, 0): lifted 0.01 units against z-fighting                                                                                      |
| Orientation     | rotated −90° about X: flat on the floor, front face up                                                                                  |
| Render order    | −10 (drawn first; the portal wall, later, is +10)                                                                                       |
| Frustum culling | off                                                                                                                                     |

### Lines and halo

| Item           | Value                                                                                                                                                                                                            |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cell size      | **47⅓ voxels** (47.3333; 7.573 units). A third of the pillar-centre offset (142 voxels), so lines run through both pillar centres at x = ± 142 voxels (± 22.72 units)                                            |
| Families       | one along X, one along Z                                                                                                                                                                                         |
| Line width     | **1.55 voxels** (0.248 units) in **world units**: lines grow on screen as the camera nears. Never narrower than 1 screen pixel, never wider than half a cell                                                     |
| Anti-aliasing  | analytic, screen space: an edge band of 1.5 pixels from screen derivatives, per axis. Sub-pixel lines fade by coverage; where a cell is under about a pixel the grid blends to its average brightness (no moiré) |
| Halo           | soft glow beside each line: 5 × line width (7.75 voxels), at least 2 pixels, quadratic falloff, strength **0.35**                                                                                                |
| Colour         | **#3ee07a**, fixed                                                                                                                                                                                               |
| Brightness     | **0.25**, multiplying the whole light of lines + halo after the colour is in screen space                                                                                                                        |
| Peak on screen | at a line centre near the gate: 0.25 × (1 + 0.35) = 0.3375 × #3ee07a added to the background, ≈ **#296348** on #14171f                                                                                           |

### Glow pool

| Item    | Value                                                                 |
| ------- | --------------------------------------------------------------------- |
| Shape   | round Gaussian centred on the origin                                  |
| Width   | **420 voxels** (67.2 units, the gate's height)                        |
| Falloff | `glow = 0.3 + 0.7 × exp(−(d / 420)²)`: 1.0 at the centre, 0.3 far out |
| Colour  | none of its own: it scales line brightness only                       |

### Edge fade

| Item            | Value                                                                                                                                       |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Radius          | **880 voxels** (140.8 units) before the wobble                                                                                              |
| Softness        | **501 voxels** (80.2 units): the width of the fade band inside the radius                                                                   |
| Wobble          | `R = 880 × (1 + 0.45 × (n − 0.5))`, i.e. 682–1078 voxels                                                                                    |
| Noise           | one octave of 2D value noise, sampled on a circle of radius 1.7 around (3.1, 7.7) in noise space: no seam, about 10 bumps around the circle |
| Curve           | smoothstep from full (d ≤ R − 501) to zero (d ≥ R)                                                                                          |
| Beyond the edge | the pixel is discarded                                                                                                                      |
| Animation       | none                                                                                                                                        |

### Material

| Item               | Value                                                                                                                                                                                                                                                               |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Type               | ShaderMaterial, unlit; lights and fog off                                                                                                                                                                                                                           |
| Transparent        | yes                                                                                                                                                                                                                                                                 |
| Blend              | custom: source × ONE + destination × (1 − source alpha), add. Alpha is always 0, so the grid is **purely additive** in screen space                                                                                                                                 |
| Depth test / write | on / **off**: objects standing on the floor hide the lines behind them                                                                                                                                                                                              |
| Side               | front only                                                                                                                                                                                                                                                          |
| Tone mapping       | **off** (set toneMapped false explicitly; the shader has no tone-mapping step)                                                                                                                                                                                      |
| Colour             | the line colour is converted to the output colour space **before** scaling by the intensity, so the screen gets the hex value exactly, scaled. Additive blending happens on the sRGB-encoded framebuffer. Additive in linear space would look brighter and is wrong |
| Precision          | uses screen-space derivatives (dFdx, dFdy), built into WebGL2                                                                                                                                                                                                       |

## The shader as maths

Notation: `smoothstep(e0, e1, x)`: t = clamp((x − e0)/(e1 − e0), 0, 1), result t²(3 − 2t). `mix(a, b, t) = a + (b − a)·t`. `fract(x) = x − floor(x)`. Vectors are per component.

**Vertex.** World position `w = modelMatrix × position`. Output `vP = (w.x, w.z) / 0.16`, the floor position in voxels. Clip position = projection × view × w.

**Helpers.**

- `hash(p) = fract(sin(127.1·p.x + 311.7·p.y) × 43758.5453)`
- `noise(p)`: i = floor(p), f = fract(p), u = f²(3 − 2f); `mix(mix(hash(i), hash(i+(1,0)), u.x), mix(hash(i+(0,1)), hash(i+(1,1)), u.x), u.y)`
- `D(uv)`, cells per pixel per axis: D.x = length(dFdx(uv).x, dFdy(uv).x), D.y = length(dFdx(uv).y, dFdy(uv).y)
- `gridLines(uv, w)`, per axis: drawW = clamp(w, D, 0.5); aa = 1.5·D; g = 1 − |2·fract(uv) − 1| (0 on a line); l = 1 − smoothstep(drawW − aa, drawW + aa, g); l ×= clamp(w / drawW, 0, 1); l = mix(l, w, clamp(2·D − 1, 0, 1)). Combine: `lines = l.x + l.y − l.x·l.y`
- `gridHalo(uv, wh)`, per axis: dw = max(wh, 2·D); f = clamp(1 − g/dw, 0, 1); h = f²·(wh/dw); h = mix(h, wh/3, clamp(2·D − 1, 0, 1)). Combine: `halo = h.x + h.y − h.x·h.y`

**Fragment.**

1. d = |vP| (voxels); dir = vP / d, or (1, 0) when d = 0.
2. n = noise(1.7·dir + (3.1, 7.7)); R = 880 × (1 + 0.45 × (n − 0.5)).
3. f = clamp((R − d) / 501, 0, 1); fade = f²(3 − 2f). Discard if fade ≤ 0.
4. uv = vP / 47.3333; w = 1.55 / 47.3333 = 0.032746.
5. lines = gridLines(uv, w); halo = gridHalo(uv, 5·w).
6. glow = 0.3 + 0.7 × exp(−(d / 420)²).
7. I = (lines + 0.35 × halo) × 0.25 × glow × fade.
8. lineC = #3ee07a in the output colour space; for an sRGB canvas that is (0.24314, 0.87843, 0.47843).
9. Output RGBA = (lineC × I, 0). With the blend above, the framebuffer becomes dst + lineC × I.

## Requirements (ADDED to capability game-scene)

### Requirement: Grid floor

The stage floor SHALL be a flat square grid of thin, softly glowing #3ee07a lines on the dark background, centred on the gate, with lines through both pillar centres and the cell size, line width, halo and brightness in this brief.

#### Scenario: Start pose

- WHEN the game page opens at the start pose
- THEN the floor shows evenly spaced green lines in two directions, dim enough that objects on it stand out, as in 02-grid-start.png
- AND lines near the centre are brighter than those further out, because of the glow pool

#### Scenario: Lines at a distance

- WHEN lines are far from the camera or seen at a grazing angle
- THEN they stay at least one pixel wide with soft edges, and where cells become smaller than a pixel the grid turns into an even faint haze, with no flicker or moiré

#### Scenario: Close up

- WHEN the camera is close to the floor
- THEN each line has a fixed width on the floor, so it grows on screen as the camera approaches, with a soft glow on both sides, as in 02-grid-closeup.png

### Requirement: Soft wavy fade into the background

The grid SHALL fade out smoothly into the background along a slightly wavy edge around the centre, with no horizon line, sky or hard border.

#### Scenario: Seen from far away

- WHEN the camera is far enough to see the whole floor
- THEN the grid is a dim disc with a gently uneven rim fading to nothing, as in 02-grid-far.png and 02-grid-top-down.png, and the flat background continues past it

#### Scenario: Looking toward the distance

- WHEN the camera looks across the floor at a low angle
- THEN the lines fade out before the floor area ends, and no horizon line or band is visible

### Requirement: Exact grid colour under any lighting

The grid's colour SHALL be exactly #3ee07a scaled by its intensity, unaffected by scene lights, the hover light, tone mapping or the portal's colour.

#### Scenario: Hover light

- WHEN the hover light fades in
- THEN the grid lines do not change

#### Scenario: Round running

- WHEN a round starts
- THEN the grid stays green everywhere, except where it is seen through the portal wall

### Requirement: Grid is static and stays behind the stage

The grid SHALL NOT animate or react to game events, and SHALL never draw over objects standing on the floor.

#### Scenario: Nothing moves

- WHEN time passes, agents arrive or leave, or an agent is selected
- THEN the grid, its glow pool and its wavy edge stay exactly the same

#### Scenario: Objects on the floor

- WHEN an object stands on the floor
- THEN it hides the grid lines behind it, and the grid never draws over it

## How to check the rebuild

First, the automated half: the three-free module's tests (decision 7) must pass, including an intensity of 0.3375 × the line colour at a line centre at the origin.

Then by hand, at a 1440 × 900 window, start pose, fov 40, pointer off the canvas. Compare with `img/02-grid-start.png`.

**That screenshot was captured at the original start pose, (34, 22, 86) → (0, 13, 14), which spec 01's decision 1 replaced on 2026-12-05 with a front view.** It is still the evidence for the grid's spacing, brightness, glow pool and fade — none of which depend on where the camera is — and it is no longer a picture of the opening frame.

**Pixel ratio.** The screenshots were taken at pixel ratio 1. A Retina screen renders at the 1.5 cap, where distant lines look about a third thinner and crisper. Provide a dev-only way to force pixel ratio 1 for this comparison (for example a query flag that only exists in development), or compare at 1.5 and expect thinner distant lines.

1. **Line placement.** Lines run through x = ± 22.72 units (the future pillar centres) and through the origin. Before the gate exists, count the cells from the centre line to the bottom edge of the window against the screenshot.
2. **Colour and width.** A line pixel near the centre reads about #296348 on #14171f, with a soft halo of a few pixels each side. Lines at the bottom of the screen are visibly wider than those in the middle.
3. **Falloff and fade.** Lines are brightest around the centre and dim outward. At the far zoom limit the disc's rim is wavy and fades with no hard edge (compare `02-grid-far.png`, taken from slightly further out).
4. **No moiré.** Toward the distance the lines merge into a smooth faint haze, with no flicker while orbiting slowly.
5. **No reaction.** Nothing about the grid changes over time or when the hover light turns on.

Screenshots are from software rendering, so edges and the exact wobble shape may differ slightly.

## Appendix · Reference shader (reference only)

The prototype's shader, so the maths above can be checked against it. Do not paste it in as is: it relies on three's built-in attributes, matrices and `linearToOutputTexel`. Check that the installed three still provides `linearToOutputTexel` to ShaderMaterial; if not, convert the colour to sRGB explicitly.

```glsl
// vertex
uniform float uVoxel;
varying vec2 vP;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vP = w.xz / uVoxel;
  gl_Position = projectionMatrix * viewMatrix * w;
}
```

```glsl
// fragment (only the parts the game uses; uShape = 1, uGlow = 1, uMinor = 0, uSurface = 0, uTime = 0)
precision highp float;   // added for the rebuild (decision 8); not in the prototype
uniform vec3 uColor;
uniform float uSpacing, uThickness, uBrightness, uHalo, uRadius, uSoft, uPool;
varying vec2 vP;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
vec2 cellsPerPixel(vec2 uv) {
  vec4 d = vec4(dFdx(uv), dFdy(uv));
  return vec2(length(d.xz), length(d.yw));
}
float gridLines(vec2 uv, float w) {
  vec2 deriv = cellsPerPixel(uv);
  vec2 drawW = clamp(vec2(w), deriv, vec2(0.5));
  vec2 aa = deriv * 1.5;
  vec2 g = 1.0 - abs(fract(uv) * 2.0 - 1.0);
  vec2 l = smoothstep(drawW + aa, drawW - aa, g);   // rewrite as 1.0 - smoothstep(drawW - aa, drawW + aa, g)
  l *= clamp(w / drawW, 0.0, 1.0);
  l = mix(l, vec2(w), clamp(deriv * 2.0 - 1.0, 0.0, 1.0));
  return mix(l.x, 1.0, l.y);
}
float gridHalo(vec2 uv, float w) {
  vec2 deriv = cellsPerPixel(uv);
  vec2 g = 1.0 - abs(fract(uv) * 2.0 - 1.0);
  vec2 dw = max(vec2(w), deriv * 2.0);
  vec2 f = clamp(1.0 - g / dw, 0.0, 1.0);
  vec2 h = f * f * (w / dw);
  h = mix(h, vec2(w / 3.0), clamp(deriv * 2.0 - 1.0, 0.0, 1.0));
  return h.x + h.y - h.x * h.y;
}
void main() {
  float d = length(vP);
  vec2 dir = d > 0.0 ? vP / d : vec2(1.0, 0.0);
  float n = noise(dir * 1.7 + vec2(3.1, 7.7));
  float R = uRadius * (1.0 + 0.45 * (n - 0.5));
  float f = clamp((R - d) / max(uSoft, 1.0), 0.0, 1.0);
  float fade = f * f * (3.0 - 2.0 * f);
  if (fade <= 0.0) discard;
  vec2 uv = vP / uSpacing;
  float w = uThickness / uSpacing;
  float lines = gridLines(uv, w);
  float halo = gridHalo(uv, w * 5.0);
  float glow = mix(0.3, 1.0, exp(-pow(d / max(uPool, 1.0), 2.0)));
  float I = (lines + uHalo * halo) * uBrightness * glow * fade;
  vec3 lineC = linearToOutputTexel(vec4(uColor, 1.0)).rgb;
  gl_FragColor = vec4(lineC * I, 0.0);
}
```

Uniform values: uVoxel 0.16 · uColor #3ee07a (linear ≈ 0.048, 0.745, 0.195) · uSpacing 47.3333 · uThickness 1.55 · uBrightness 0.25 · uHalo 0.35 · uRadius 880 · uSoft 501 · uPool 420. Set once; nothing changes per frame.

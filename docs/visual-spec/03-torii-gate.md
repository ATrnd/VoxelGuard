# 03 · Torii gate and portal wall — build brief

Status: approved 2026-12-05. Source for the change that adds the gate and its portal to the capability `game-scene`
(renderer, camera and lights from `01-scene-camera-lighting.md`, floor from `02-grid.md`). Values were measured from (three 0.169, React Three Fiber); this codebase is plain three, so every setting is written out.

Files that come with this brief:

- `docs/visual-spec/data/03-torii-boxes.json`: the gate's **233 boxes**, the source of truth for its shape.
- `docs/visual-spec/img/03-gate-start.png`, `03-gate-front.png`, `03-gate-side.png`, `03-gate-foot-closeup.png`,
  `03-gate-hover.png`, `03-gate-round.png` (1440 × 900, pixel ratio 1).

Units: **voxels**, 1 voxel = 0.16 scene units. Origin at the gate centre on the floor, y up, x across the gate (pillar
to pillar), +z toward the camera side, where agents walk out.

## Scope of this change

In: the gate (from the data file), its two materials, the portal wall with its flowing light and its two state colours,
the hover (cursor and hover light) and the click. Not in this change: the service window (spec 03b), the round flow,
agents, any interface text.

## Decisions (final)

1. **The gate is built from the data file**, not from a generator. The game can't import from `docs/` (lint layers),
   so the build keeps its own copy of `03-torii-boxes.json` in the assets layer, imported at build time. A test asserts
   that copy is byte-for-byte identical to `docs/visual-spec/data/03-torii-boxes.json`, which stays the source.
2. **Two instanced meshes on one unit cube:** 225 lit boxes, 8 light boxes. Per-instance colour. Two draw calls.
3. **Hover and click area = the whole gate**, not only the opening (bigger target for newcomers). Use a non-rendered
   collider (a box test), not an invisible mesh.
4. **Portal colour switches instantly** between free (#3ee07a) and round running (#f5b041). No tween.
5. **The cursor and hover light follow the rule, not the prototype's quirk:** pointer cursor and hover light only while
   the gate is free; re-check when the state changes, so a round starting under the pointer turns both off.
6. **The click emits "gate clicked"** through the scene handle as a plain event. Until the service window exists, the
   page only logs it. No placeholder interface.
7. **Free / round running reaches the scene as a plain value** through the handle (no three types cross it). Until the
   round flow exists, the gate always shows free; the amber colour is proven by tests, not by hand.
8. **Portal time wraps every 3600 s** (one invisible jump an hour) so float precision never degrades.
9. **Not used:** portal colour per agent verdict (stretch goal 05b), scanline draw-in, the dormant reveal and fade
   animations, other portal effects, other gate variants.
10. Hover light strength stays **2500**.

## Values: the gate

### Data file

Each entry: `position` = box centre (x, y, z), `size` = (w, h, d), both in voxels; `material` = body hex or `"light"`;
`role` = palette key. 51 plaque boxes carry `tiltX`: after placing, rotate by `angleRad` (−0.105, i.e. −6°) about the
x axis around `pivot` (0, 352, 36). **Direction:** the plaque is hinged at its top-back edge and tips **forward**:
its bottom edge moves toward +z (toward the camera), its top stays at the pivot. If a rotation sign convention moves
the bottom toward −z instead, the sign is wrong. Header: bounding box **min (−252, 0, −94), max (252, 552, 48)**, 12 materials,
box count per material.

### Shape (for checks)

| Item                               | Voxels                                                                                                          | Units         |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------- |
| Height to the beam's upturned tips | 420                                                                                                             | 67.2          |
| Highest point (antenna on +x)      | 552                                                                                                             | 88.32         |
| Top beam span                      | 504 (x ± 252)                                                                                                   | 80.64         |
| Pillar section                     | 60 × 60 (x 112–172, z ± 30)                                                                                     | 9.6           |
| Pillar centre lines                | x ± 142, exactly on grid lines (3 × 47⅓)                                                                        | ± 22.72       |
| Opening                            | 224 wide × 244 clear                                                                                            | 35.84 × 39.04 |
| Pillar lights                      | 8 boxes, 4 × 8 × 8, at x ± 106, z 0, y centres 120, 156, 192, 228 (on the inner faces)                          | —             |
| Plaque                             | 7 × 7 amber dots at 8-voxel pitch, tilted −6°                                                                   | —             |
| Symmetry                           | every box off the centre line has a mirror twin across x = 0, except 13 (2 antennas, 11 machinery back details) | —             |

### Materials

| Material        | Value                                                                                                                                                                                                                                                                                                                                                        |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Lit boxes       | MeshStandardMaterial, roughness 0.75, metalness 0, flat shading, per-instance colour from the hex (decoded sRGB → linear by colour management), tone mapped (ACES, from the renderer). No emissive. No shadows. The material's own colour stays **pure white (1, 1, 1)**: the per-instance colour is multiplied by it, so anything else tints the whole gate |
| Light boxes     | MeshBasicMaterial, #3ee07a, **toneMapped false**: the screen gets #3ee07a exactly. They do not emit light                                                                                                                                                                                                                                                    |
| Frustum culling | off on both meshes                                                                                                                                                                                                                                                                                                                                           |

Body colours (role: hex, box count): primary #f0f0f0 (3) · secondary #c6c9ce (30) · tertiary #c4581c (26) ·
trim #26346a (9) · metal #8b8e94 (16) · metalDark #3c3d42 (46) · dark #7a2418 (6) · visor #1c2633 (13) ·
glyph #e8a33c (49) · accent #e3c13c (16) · glowEdge #2f86f5 (11, lit, not a light) · light #3ee07a (8).

## Values: the portal wall

| Item               | Value                                                                                                                                             |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Geometry           | one flat plane, 1 × 1 segments, **224 × 244 voxels** (35.84 × 39.04 units)                                                                        |
| Position           | centre (0, 122, 0) voxels = (0, 19.52, 0) units, facing +z, no rotation                                                                           |
| Side               | both                                                                                                                                              |
| Render order       | **10** (drawn last; the grid is −10)                                                                                                              |
| Material           | ShaderMaterial, unlit, transparent, fog and lights off                                                                                            |
| Blending           | **additive**: source factor SRC_ALPHA, destination ONE. It never darkens what is behind it                                                        |
| Depth test / write | on / **off**                                                                                                                                      |
| Tone mapping       | off (no tone-mapping step in the shader; set toneMapped false)                                                                                    |
| Colour             | uniform holds the linear colour; the shader re-encodes to the output colour space at the end, so the screen gets the hex exactly, scaled by alpha |
| Colours            | free **#3ee07a** (linear 0.04817, 0.74540, 0.19462) · round running **#f5b041** (linear 0.91310, 0.43415, 0.05286)                                |
| Opacity            | **0.75**, scaling the light amount into alpha                                                                                                     |
| Speed              | **1.2**: shader time = seconds × 1.2, wrapped every 3600 s                                                                                        |
| Power              | always on from the first frame                                                                                                                    |
| Draw calls         | 1                                                                                                                                                 |

Flowing light (at speed 1.2): sway with vertical wavelength 377 voxels, period 14.96 s · broad folds 163.4 voxels
across, drifting toward −x, period 13.09 s · fine folds 69.1 voxels across, drifting toward +x, period 8.73 s ·
streaks in noise cells 6 wide × 90 tall, scrolling up · brightness ramp 0.45 at the floor to 1.0 at the beam ·
rim glow on both pillars and the beam (not the floor).

### The portal shader as maths

Notation: `smoothstep(e0, e1, x)`: t = clamp((x − e0)/(e1 − e0), 0, 1), t²(3 − 2t). `mix(a, b, t) = a + (b − a)·t`.
`fract(x) = x − floor(x)`.

Vertex: pass the plane's uv ((0, 0) at the −x pillar on the floor, (1, 1) at the +x pillar under the beam, seen from
+z); clip position = projection × model-view × position.

Helpers: `hash(a, b) = fract(sin(127.1·a + 311.7·b) × 43758.5453)`; `noise(q)`: one-octave value noise,
i = floor(q), f = fract(q), u = f²(3 − 2f), `mix(mix(hash(i), hash(i+(1,0)), u.x), mix(hash(i+(0,1)), hash(i+(1,1)), u.x), u.y)`.

Fragment:

1. p = uv × (224, 244) (voxels); t = time.
2. sway = 1.8 × sin(p.y/60 + 0.35·t)
3. folds = 0.5 + 0.5 × sin(p.x/26 + 0.4·t + sway)
4. folds2 = 0.5 + 0.5 × sin(p.x/11 − 0.6·t + 0.6·sway)
5. streak = 0.6 + 0.4 × noise(p.x/6, p.y/90 − 0.3·t)
6. vmask = 0.45 + 0.55 × p.y/244
7. I = 0.05 + (0.5·folds⁴ + 0.22·folds2⁶) × streak × vmask
8. d = min(p.x, 224 − p.x, 244 − p.y); edgeGlow = 0.9·exp(−d/7) + 0.25·exp(−d/28)
9. lit = I + edgeGlow
10. output RGBA = (colour, clamp(0.75 × lit, 0, 1)), then re-encode rgb to the output colour space.
    Alpha ≈ 0.0375 in the darkest interior, up to ≈ 0.58 in bright folds, 1 at the rim.

The reveal terms of the prototype are constant at full power (on = 1, front = 0) and are left out.

## Values: hover and click

| Item                 | Value                                                                                                                                                                                                |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hit area             | box 504 × 420 voxels (80.64 × 67.2 units) × 14 units deep (z ± 7), centre (0, 33.6, 0): the whole gate                                                                                               |
| Agents in front      | a nearer agent takes the hover and click (later changes)                                                                                                                                             |
| Cursor               | pointer while over the hit area **and** the gate is free; default otherwise                                                                                                                          |
| Hover light          | on while over the hit area and the gate is free: target 2500, else 0; `I += (target − I) × min(1, dt × 8)` (time constant 125 ms, ≈ 95 % after ≈ 375 ms)                                             |
| Click                | pointer released within **6 CSS pixels** of where it went down (CSS pixels, not device pixels, so a high-density screen doesn't make clicks fussier); otherwise it was a drag that orbits the camera |
| Click, gate free     | emit "gate clicked" (opens the service window in a later change)                                                                                                                                     |
| Click, round running | nothing opens; the "gate is busy" message belongs to a later change                                                                                                                                  |

## Requirements (ADDED to capability game-scene)

### Requirement: Torii gate

The stage SHALL show one voxel torii gate centred on the floor, built from the 233 boxes, sizes and colours in the
data file, flat shaded with no shadows.

#### Scenario: Start pose

- WHEN the game page opens at the start pose
- THEN both pillars fill most of the window height, the top beam is cut by the top edge, the feet stand on the grid
  with a grid line through each pillar's centre, and the green portal fills the opening, as in 03-gate-start.png

#### Scenario: Seen from the front and side

- WHEN the camera looks at the gate from the front or the side
- THEN the silhouette, parts and colours match 03-gate-front.png and 03-gate-side.png, including the taller antenna
  on the +x side and the machinery block at the back

### Requirement: Glowing parts keep their exact colour

The pillar lights and the portal wall SHALL show their specified colours exactly, unaffected by scene lights, the hover
light or tone mapping.

#### Scenario: Pillar lights under any light

- WHEN the hover light is on, or the gate is seen from any angle
- THEN every pillar light pixel is exactly #3ee07a, while the white pillar around it brightens or darkens

### Requirement: Portal colour per state

The portal wall SHALL glow #3ee07a while the gate is free and #f5b041 while a round is running, switching instantly.

#### Scenario: Round starts and ends

- WHEN the gate's state changes from free to round running, or back
- THEN the portal colour changes on the next frame, with no fade

### Requirement: Flowing portal light

The portal SHALL show slow vertical folds of light drifting sideways in two layers, faint upward streaks and a bright
rim along both pillars and the beam, brighter toward the top, always moving and never pulsing or flashing.

#### Scenario: Watching the portal

- WHEN the player watches the free gate for 15 seconds
- THEN the folds drift smoothly and continuously, the rim stays steady, and the floor and the back of the gate stay
  visible through the wall

### Requirement: Gate hover

While the gate is free, pointing at any part of it SHALL show a pointer cursor and fade in the hover light; leaving
it, or the gate becoming busy, SHALL fade the light out and restore the default cursor.

#### Scenario: Hover on a free gate

- WHEN the pointer moves onto a pillar, beam or the opening while the gate is free
- THEN the cursor becomes a pointer and the gate's faces brighten within about 0.4 seconds, as in
  03-gate-hover.png, while the pillar lights, portal and grid keep their colours

#### Scenario: Hover off

- WHEN the pointer leaves the gate
- THEN the cursor returns to the default and the light fades out within about 0.4 seconds

#### Scenario: Gate becomes busy under the pointer

- WHEN the gate changes to round running while the pointer rests on it
- THEN the hover light fades out and the cursor returns to the default without the pointer moving

### Requirement: Gate click

A click on the free gate SHALL be reported as "gate clicked"; a drag SHALL orbit the camera instead.

#### Scenario: Click on a free gate

- WHEN the player presses and releases on the gate moving less than 6 CSS pixels while it is free
- THEN "gate clicked" is reported once

#### Scenario: Drag across the gate

- WHEN the player drags across the gate
- THEN the camera orbits and no click is reported

#### Scenario: Click during a round

- WHEN the player clicks the gate while a round is running
- THEN no "gate clicked" is reported

## Tests without a browser

Pin these in a three-free module (as with the grid and camera limits):

- 233 boxes, 225 lit + 8 lights, 12 materials, the per-material counts from the JSON header.
- Bounding box (−252, 0, −94)–(252, 552, 48); the beam tips at y 420; the antenna top at y 552.
- Pillar centres at x ± 142 = ± 3 × 47⅓, on the grid's lines (shared constant with the grid module).
- Pillar lights: 8 boxes at the positions above, colour #3ee07a.
- Plaque: 49 glyph dots in 7 × 7 at 8-voxel pitch; 51 boxes tilted −0.105 rad around (0, 352, 36); after the tilt,
  the plaque's lowest box sits further toward +z than before it (tips forward, toward the camera).
- The assets copy of the box data is byte-for-byte identical to the docs copy.
- The lit material's own colour is white (1, 1, 1).
- Symmetry: every off-centre box has a mirror twin except 13.
- Portal plane centre and size; colour by state (free / round running); time wraps at 3600 s.
- Hover target 2500 only while hovered and free; easing factor min(1, dt × 8); click threshold 6 CSS pixels; no click while
  busy; busy under the pointer turns hover off.

## How to check the rebuild (by hand)

At 1440 × 900, pixel ratio 1, start pose, fov 40. This round also covers the checks deferred from specs 01 and 02.

**The six screenshots this brief ships were captured at the original start pose, (34, 22, 86) → (0, 13, 14),
which spec 01's decision 1 replaced on 2026-12-05 with a front view: camera (0, 17.5, 123) looking at
(0, 32, 8.5).** They remain the evidence for the gate's silhouette, parts, colours, hover state and portal — the
front, side, foot close-up, hover and round views are all orbit views and unaffected — but `03-gate-start.png` is
no longer a picture of the opening frame. The checks below were made at the original pose, which is why this
change came before the pose moved.

1. **Framing.** Compare with `03-gate-start.png` and `01-first-load.png`: the top beam is cut by the top edge in the
   same place; the navy beam ends show at the top corners; the slabs sit at the same height on screen.
2. **Light direction.** Front faces brightest, −x faces darker, undersides darkest, no shadows anywhere.
3. **Glow colours.** A pillar light pixel reads exactly #3ee07a. The portal rim beside a pillar is bright green; the
   floor and grid show through the portal. A grid line pixel near a slab reads about #296348. No bloom halo.
4. **Hover.** Pointer into the middle of the opening: within half a second the gate brightens as in
   `03-gate-hover.png`, the cursor is a pointer, the lights, portal and grid don't change. Pointer off: back to
   `03-gate-start.png`. Click without dragging: the console shows "gate clicked" once. Drag: the camera orbits.
5. **Front and side.** Orbit to roughly the front and side views and compare with `03-gate-front.png` and
   `03-gate-side.png`.
6. **Deferred from 01 and 02.** The look-up limit (115°) with the gate in view, as in `06-limit-look-up.png`;
   resize the window (fills it, no stretch); one more pan at the limits (the logged pose never exceeds a limit); the
   grid's rim from straight above at distance 400 (four broad lobes, no hard edge).

The amber portal (`03-gate-round.png`) can't be shown by hand until the round flow exists; tests prove it now.

## Appendix · Reference portal shader (reference only)

The prototype's Curtain effect at full power, so the maths can be checked. Do not paste it in as is: it relies on
three's built-in attributes, matrices and `colorspace_fragment`. Check that the installed three still provides
`colorspace_fragment` to ShaderMaterial; if not, convert the colour to sRGB explicitly.

```glsl
// vertex
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
```

```glsl
// fragment (Curtain, full power: reveal terms dropped, uEdge = 1)
precision highp float;   // added for the rebuild; not in the prototype
uniform float uTime;     // seconds × 1.2, wrapped every 3600 s
uniform vec3 uColor;     // linear
uniform float uOpacity;  // 0.75
uniform vec2 uSize;      // (224, 244)
varying vec2 vUv;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float edgeGlow(vec2 p) {
  float d = min(min(p.x, uSize.x - p.x), uSize.y - p.y);
  return exp(-d / 7.0) * 0.9 + exp(-d / 28.0) * 0.25;
}
void main() {
  vec2 p = vUv * uSize;
  float t = uTime;
  float sway = sin(p.y / 60.0 + t * 0.35) * 1.8;
  float folds = 0.5 + 0.5 * sin(p.x / 26.0 + t * 0.4 + sway);
  float folds2 = 0.5 + 0.5 * sin(p.x / 11.0 - t * 0.6 + sway * 0.6);
  float streak = 0.6 + 0.4 * noise(vec2(p.x / 6.0, p.y / 90.0 - t * 0.3));
  float I = 0.05 + (0.5 * pow(folds, 4.0) + 0.22 * pow(folds2, 6.0)) * streak * (0.45 + 0.55 * p.y / uSize.y);
  float lit = I + edgeGlow(p);
  gl_FragColor = vec4(uColor, clamp(lit * uOpacity, 0.0, 1.0));
  #include <colorspace_fragment>
}
```

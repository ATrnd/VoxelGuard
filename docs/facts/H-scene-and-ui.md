# H — the 3D scene, the UI, and what ships to the browser

Analyser H, read-only. Every row carries its source: `file:line`, a brief name,
or `docs/handoff/<file>`. Counts marked **counted** were counted from the data
file by script, not read off a header. Working material, not a deliverable.

## 0. Index

| #   | Subject                                             | Built?                                                           |
| --- | --------------------------------------------------- | ---------------------------------------------------------------- |
| 1   | Grid floor                                          | real, one shader plane                                           |
| 2   | Torii gate + portal wall                            | real, 233 boxes, one variant                                     |
| 3   | Robots, marker, ring, flame                         | real, 2,212 of 7,224 voxels drawn                                |
| 4   | Light rig, background, tone map                     | real, 4 lights, ACES, named exemptions                           |
| 5   | Service window                                      | real, 4 tiles, 1 available                                       |
| 6   | Agent card                                          | real, 11 phases                                                  |
| 7   | Delivery panel                                      | real, 4 states                                                   |
| 8   | Age lock + connected badge                          | real, 6 states, badge in the window header                       |
| 9   | Roadmap bar, order tracker, guide hand, walkthrough | **none** — unbriefed and unbuilt                                 |
| 10  | Third-party art assets                              | **none.** Fonts and three only; all geometry generated from data |

---

## 1. The grid floor

One `PlaneGeometry`, 1 × 1 segments, custom unlit `ShaderMaterial`; the GLSL is
**interpolated from `grid-maths.ts`'s exports**, never retyped
(`web/src/scene/grid-floor.ts:1-14`, `:93-174`, held by
`grid-floor.source.test.ts`).

| Item         | Value                                                                                                                                          | Source                                         |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Voxel size   | 0.16 scene units                                                                                                                               | `web/src/scene/camera-limits.ts:17`            |
| Cell spacing | 47⅓ voxels = 7.573 units, **derived** as `PILLAR_OFFSET_VOXELS / 3` so a line runs through each pillar centre                                  | `grid-maths.ts:25,32,81`                       |
| Plane extent | 380.16 units a side (`2 × 880 × 1.35 × 0.16`)                                                                                                  | `grid-maths.ts:70,85`                          |
| Line colour  | `0x3ee07a`; linear ≈ (0.048, 0.745, 0.195)                                                                                                     | `grid-maths.ts:47`, `:299-311`                 |
| Line width   | 1.55 voxels, **world units not screen pixels**; 0.032746 of a cell                                                                             | `grid-maths.ts:35,88`                          |
| AA band      | 1.5 screen px from `dFdx/dFdy`                                                                                                                 | `grid-maths.ts:38`, `grid-floor.ts:121-124`    |
| Halo         | 5 × line width at strength 0.35                                                                                                                | `grid-maths.ts:41-42`                          |
| Brightness   | 0.25; peak intensity 0.3375                                                                                                                    | `grid-maths.ts:45,272`                         |
| Glow pool    | Gaussian, 420 voxels wide, floor 0.3 (never to nothing)                                                                                        | `grid-maths.ts:50-52,189-191`                  |
| Blending     | `CustomBlending`, `ONE` + `ONE_MINUS_SRC_ALPHA`, written out rather than three's `AdditiveBlending`; equivalent only because alpha is always 0 | `grid-floor.ts:202-218`                        |
| Depth        | test on, **write off**; `renderOrder = -10`; `frustumCulled = false`; lifted 0.01 units                                                        | `grid-maths.ts:72-74`, `grid-floor.ts:210-228` |
| Tone mapping | **off** (`toneMapped: false`) — the shader re-encodes with three's own `linearToOutputTexel`                                                   | `grid-floor.ts:171,217`                        |

### The wavy rim — brief's prose vs the formula

Formula: `R(dir) = 880 × (1 + 0.45 × (noise(dir × 1.7 + (3.1, 7.7)) − 0.5))`,
one octave of value noise sampled **on a circle in noise space** so the rim
closes with no seam (`grid-maths.ts:55-67,220-227`). Radius range 682–1078
voxels (`grid-maths.ts:230-231`); fade band 501 voxels, `smoothstep`, `discard`
past the edge (`grid-maths.ts:56,234-242`).

**Disagreement, both cited.** `docs/visual-spec/02-grid.md:65` says the noise
gives "**about 10 bumps** around the circle". The formula gives **4**, stable at
every sampling density from 360 to 7200 samples, and that is what is built:
`web/src/scene/grid-maths.test.ts:210-231` counts local maxima and asserts
`toBe(4)`, with the disagreement written into the test's own comment
(`:211-215`). Confirmed independently here: 4 maxima / 4 minima at 4,000
samples, peaks at ≈ 62°, 131°, 196°, 335°, measured range 760.5–1071.2 voxels.
The brief's own by-hand check also says "**four broad lobes**"
(`docs/visual-spec/03-torii-gate.md:270`), so the prose at `02-grid.md:65` is
the one stale line.

---

## 2. The torii gate and the portal wall

### Box data — counted

`web/src/assets/torii-boxes.json`, byte-for-byte identical to
`docs/visual-spec/data/03-torii-boxes.json` (`diff` clean; held by
`web/src/assets/torii-boxes.test.ts`, decision 1 of the brief at
`03-torii-gate.md:23-25`). The file is validated **against its own header** and
its bounding box is recomputed from the boxes rather than trusted
(`web/src/assets/torii.ts:214-275`).

| Item         | Header                                         | Counted | Source                                                                          |
| ------------ | ---------------------------------------------- | ------- | ------------------------------------------------------------------------------- |
| Boxes        | 233                                            | **233** | `torii-boxes.json:10`                                                           |
| Light boxes  | 8                                              | **8**   | `torii-boxes.json:11`                                                           |
| Lit boxes    | 225                                            | **225** | `torii-gate.ts:108-109`, brief decision 2                                       |
| Materials    | 12                                             | **12**  | `torii-boxes.json:24`                                                           |
| Tilted boxes | —                                              | **51**  | the plaque, −0.105 rad (−6°) about pivot (0, 352, 36); `03-torii-gate.md:46-47` |
| Bounding box | min (−252, 0, −94) → max (252, 552, 48) voxels | matches | `torii-boxes.json:13-23`                                                        |

Counted per role (hex, count): `glyph` #e8a33c 49 · `metalDark` #3c3d42 46 ·
`secondary` #c6c9ce 30 · `tertiary` #c4581c 26 · `metal` #8b8e94 16 ·
`accent` #e3c13c 16 · `visor` #1c2633 13 · `glowEdge` #2f86f5 11 (lit, **not** a
light) · `trim` #26346a 9 · `light` #3ee07a 8 · `dark` #7a2418 6 ·
`primary` #f0f0f0 3. Matches the brief's table at `03-torii-gate.md:74-76`.

### Parts, in voxels

| Part                     | Figure                                                                                        | Source                  |
| ------------------------ | --------------------------------------------------------------------------------------------- | ----------------------- |
| Height to the beam tips  | 420 voxels (67.2 units)                                                                       | `03-torii-gate.md:56`   |
| Highest point            | 552 voxels (88.32) — the **antenna on +x**                                                    | `03-torii-gate.md:57`   |
| Top beam span            | 504 (x ± 252), 80.64 units                                                                    | `03-torii-gate.md:58`   |
| Pillar section / centres | 60 × 60 voxels; centres x ± 142 = exactly 3 grid cells                                        | `gate-maths.ts:80-92`   |
| Opening                  | 224 wide × 244 clear                                                                          | `gate-maths.ts:179-181` |
| Pillar lights            | 8 boxes, 4 × 8 × 8, x ± 106, z 0, y centres 120/156/192/228, on the inner faces               | `03-torii-gate.md:62`   |
| Plaque                   | 7 × 7 amber dots at 8-voxel pitch (49 `glyph` boxes), tilted −6°                              | `03-torii-gate.md:63`   |
| Machinery / antennas     | every off-centre box has a mirror twin **except 13** — 2 antennas + 11 machinery back details | `03-torii-gate.md:64`   |

### Gate variants

**One.** The data file's own description names its provenance — "game variant:
size 10, `TORII_DEFAULT_VARIANTS`" (`torii-boxes.json:2`) — but that generator
is not in this repo and nothing reads a variant: `grep` finds `TORII_DEFAULT_VARIANTS`
in that one string only. "Other gate variants" are explicitly out of scope
(`03-torii-gate.md:38`, decision 9).

### Materials and lights

- Lit: `MeshStandardMaterial`, roughness 0.75, metalness 0, `flatShading`,
  emissive black at intensity 0, `toneMapped: true`, `fog: false`. Its own
  colour is **pure white**, because three multiplies the per-instance colour by
  it (`web/src/scene/torii-gate.ts:36-39,116-131`).
- Lights: `MeshBasicMaterial`, colour taken from the data's own `lightColor`
  (#3ee07a, `torii-boxes.json:9`), **`toneMapped: false`**, and **no
  per-instance colour** — a second copy would be multiplied and come out darker
  (`torii-gate.ts:133-149`). They **emit no light**.
- Two draw calls, two `InstancedMesh`es on one unit cube each; `frustumCulled`
  off on both (`torii-gate.ts:107-149`, `:104`).

### The portal wall

| Item          | Value                                                                                                                                                          | Source                                          |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Geometry      | one plane, 224 × 244 voxels = 35.84 × 39.04 units, centre (0, 122, 0) voxels                                                                                   | `gate-maths.ts:179-190`                         |
| Render order  | **+10** (the grid is −10)                                                                                                                                      | `gate-maths.ts:193`                             |
| Opacity       | 0.75, scaling light into alpha                                                                                                                                 | `gate-maths.ts:196,362-364`                     |
| Colours       | free `#3ee07a`; round running `#f5b041`; **instant switch, no tween**                                                                                          | `gate-maths.ts:198-199`, brief decision 4       |
| State algebra | `free \| round-running \| service-window-open`; the window open keeps the portal **green** — amber belongs to the round, not to being busy                     | `gate-maths.ts:56,245-271`                      |
| Unknown state | **throws** rather than defaulting, so a round can never show as free                                                                                           | `gate-maths.ts:265-270`                         |
| Clock         | elapsed seconds wrapped at 3600, **then** × 1.2, so the shader's time runs to 4320 within the hour                                                             | `gate-maths.ts:204-224`                         |
| Flowing light | sway 1.8 / λ 60 / 0.35·t · folds λ 26 / 0.4·t · folds2 λ 11 / −0.6·t · streaks 6 × 90 noise cells / −0.3·t · ramp 0.45→1.0 · rim 0.9·e^(−d/7) + 0.25·e^(−d/28) | `gate-maths.ts:277-333`                         |
| Rim           | along both pillars **and the beam, never the floor** — so the wall fades into the grid instead of ending on a line                                             | `gate-maths.ts:315-324`                         |
| Alpha         | ≈ 0.0375 darkest interior, ≈ 0.58 bright fold, 1 at the rim                                                                                                    | `gate-maths.ts:335-343`, `03-torii-gate.md:125` |

### Hover and click

Collider is a **box test, not a mesh** — nothing is added to the scene that
could be drawn or picked: 504 × 420 voxels × 14 units deep, centre (0, 33.6, 0)
(`gate-maths.ts:376-396`). Hover light target 2500 candela, decay 2, and
`state === 'free'` is the condition rather than a list of busy states
(`gate-maths.ts:398-410`, `camera-limits.ts:64`). Click = release within **6
CSS pixels** of the press — CSS not device pixels, so a dense screen does not
make clicks fussier (`gate-maths.ts:427-439`).

---

## 3. The robots

### Model data — counted

`web/src/assets/robot.json`, byte-identical to
`docs/visual-spec/data/05-robot.json` (`diff` clean; brief decision 10,
`docs/visual-spec/05-robots.md:50-52`).

| Item            | Header                                          | Counted                                        | Source                                         |
| --------------- | ----------------------------------------------- | ---------------------------------------------- | ---------------------------------------------- |
| Voxels, total   | 7,224                                           | **7,224**                                      | `robot.json:11`                                |
| Visible (drawn) | 2,212                                           | **2,212**                                      | `robot.json:12`                                |
| Light voxels    | 18                                              | **18**                                         | `robot.json:13`                                |
| Flame cubes     | 57                                              | **57**, all `kind: "jet"`, levels 21/21/9/5/1  | `robot.json` `flame`, `agent-maths.ts:244-245` |
| Marker cubes    | 5                                               | **5**                                          | `quest-marker.json:18`                         |
| Palette roles   | 11                                              | **11**                                         | `robot.json` `voxelsPerRole`                   |
| Themes          | 4 (`player`, `verified`, `stranger`, `villain`) | **4** — `player` is **never used** by the game | `robot.json` `themes`, `agent-maths.ts:43-52`  |

**Only the 2,212 visible voxels are drawn** (brief decision 8,
`05-robots.md:47-52`; `web/src/scene/agent-robots.ts:211-218`). The prototype
drew all 7,224 with no culling (`robot.json:6`, the `visible` note).

Parts, counted (total / visible): head 2,010 / 363 · torso 2,557 / 574 · waist
and pod 999 / 353 · back pack 990 / 402 · visor 162 / 162 · claw A left 100 / 72
· claw A right 100 / 72 · shoulder pad left 95 / 59 · shoulder pad right 95 / 59
· ear disc left 42 / 32 · ear disc right 42 / 32 · antennas 23 / 23 · smile 9 / 9.
The 18 light voxels sit 8 on each claw and 2 on the back pack.

Bounding boxes: body x −10.5…10.5, y 9…51, z −12.5…7.5; with flame y 0…51 — the
body **floats 9 voxels above the ground on its flame** (`robot.json` `boundingBox`,
`05-robots.md:72-73`).

### The visor plate — a bug the data shape caused

The data bakes the _smile_ in: its nine `glyph` voxels stand where nine visor
voxels would be, so the visor's front is only complete while the robot smiles.
Swapping overlays left holes — two beside the neutral mouth, four behind the X
eyes. So the **whole front face is drawn every frame as a complete plate** in
the visor colour and a face only recolours the cells it occupies; the plate is
derived from the data and asserted to be the rectangle it spans
(`agent-robots.ts:16-23`, `:132-202`). Found by hand, invisible to any test
that only counted cells (`:154-156`).

### The three verdict looks, from code

Mapping lives in the game layer, not the scene
(`web/src/game/cast.ts:209-249`); the scene receives `look` and `marker` as
plain values with **no role** on them (`agent-robots.ts:100-115`).

| Claim           | Verdict       | Look                               | Marker                                                         | Source                                      |
| --------------- | ------------- | ---------------------------------- | -------------------------------------------------------------- | ------------------------------------------- |
| any             | `none`        | `unverified`                       | silver                                                         | `cast.ts:247-248`                           |
| any             | `unavailable` | `unverified`                       | silver — **unchanged**, because unavailable is never a verdict | `cast.ts:221-227,247-248`; brief decision 3 |
| claimed         | `passed`      | `verified`                         | **gold**                                                       | `cast.ts:234-236`                           |
| claimed         | `failed`      | `villain`                          | **red**                                                        | `cast.ts:238-245`                           |
| claimed nothing | `failed`      | `unverified` (no disguise to drop) | **red**                                                        | `cast.ts:240-241`                           |

Confirmed against the handoff's prose — "the villain a red X with a red marker,
the legit agent blue, the stranger grey" (`docs/handoff/next.md:300-301`,
`docs/handoff/status.md:311`): **agrees with the code.** Exact hexes, read from
`robot.json`'s themes and mapped by `agent-maths.ts:48-112`:

| Role              | Unverified (`stranger`)              | Legit (`verified`)    | Villain                                                                                            |
| ----------------- | ------------------------------------ | --------------------- | -------------------------------------------------------------------------------------------------- |
| primary (body)    | `#b9bcc0` grey                       | `#2667ff` blue        | `#46464f` charcoal                                                                                 |
| trim              | `#6f7a88`                            | `#f2f2f2`             | `#b3202a` red                                                                                      |
| visor             | `#3a414b`                            | `#080331`             | `#1e1a24`                                                                                          |
| glyph (face)      | `#c9cdd2`                            | `#ffffff`             | `#b8434a`                                                                                          |
| flame core / edge | `#9fb4c4` / `#5f7387`                | `#0090ff` / `#0d36a1` | `#ff6a3d` / `#8e1b1b`                                                                              |
| 18 light voxels   | `#9a9ea4` secondary, **not glowing** | `#3ee07a`, glowing    | `#ff3b3b`, glowing                                                                                 |
| face overlay      | `neutral` (9 cells)                  | `smile` (9)           | **`x` (13 cells)** — ten `signalBad` #ff3b3b X-eye cells, always glowing, plus a 3-cell flat mouth |

The X eyes are the one face role in `faceLights`, so they skip tone mapping and
glow under any light (`robot.json` `faceLights`, `agent-maths.ts:114-117`,
`agent-robots.ts:566-589`). An **unverified** robot's lights are the secondary
grey and **do not glow** — deliberately, so a waiting robot hints at nothing
(`agent-maths.ts:80-101`).

### Slots, arrival, leaving, idle

| Item               | Value                                                                                                                                    | Source                                              |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Slots              | 3, at (−40, 0, 96), (0, 0, 96), (40, 0, 96) voxels in the gate frame; **shuffled every round** so a slot never hints at a role           | `agent-maths.ts:134-148`, `05-robots.md:38-43`      |
| Spawn              | (0, 0, 0) — the portal centre on the floor                                                                                               | `agent-maths.ts:137`                                |
| Walk in            | 900 / 1,350 / 1,800 ms by slot order, **all starting together**, ease-out cubic `1 − (1 − p)³`                                           | `agent-maths.ts:166-179`                            |
| Leaving            | same line back, 800 ms; a robot still walking in turns back **from where it is**                                                         | `agent-maths.ts:182`, `agent-robots.ts:440-461`     |
| Hidden             | eased progress ≤ 0.02 draws nothing — **hidden, then not; no fade** — and catches no pointer                                             | `agent-maths.ts:184-193`, `agent-robots.ts:678-707` |
| Leaving is one-way | a robot that turned keeps the moment and place; `departed` set stops a still-listed id being rebuilt mid-exit (a by-hand round saw this) | `agent-robots.ts:316-325,734-785`                   |
| Idle bob           | `y = 0.12 × sin(2t + x_slot)` units, phase from the slot's x **in voxels**, so the three are out of step with nothing random             | `agent-maths.ts:213-224`                            |
| Facing             | robots **never turn**; always +z toward the player                                                                                       | `05-robots.md:44`                                   |
| Flame seed         | fixed per agent from slot index, spread over [0, 10), so screenshots repeat exactly                                                      | `agent-maths.ts:265-275`                            |
| One clock          | walking, bobbing, flame, marker and reveal all from `update(seconds)`                                                                    | `agent-robots.ts:800-857`                           |

### Marker, ring, hit box, card anchor

| Item           | Value                                                                                                                                   | Source                                              |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Marker         | "!" of 5 cubes at 3.875 voxels (0.62 units), unlit, not tone mapped, one colour                                                         | `quest-marker.json:18`, `agent-maths.ts:397`        |
| Marker motion  | rests 60 voxels (9.6 units) up; `y += 0.25 × sin(2.2t)` units on top of the robot's bob; `rotation.y = 0.9t` (≈ 7 s a turn)             | `agent-maths.ts:399-429`                            |
| Marker colours | gold `#f2c94c` · silver `#c0c7d0` · red `#ff5a5a`                                                                                       | `quest-marker.json` `marker.colors`                 |
| Marker hidden  | while `paying`, `settled`, `dismissed`                                                                                                  | `quest-marker.json` `hiddenWhen`, `cast.ts:232`     |
| Selection ring | flat ring on the floor, inner 13.75 / outer 16.25 voxels, y 0.1875, **40 segments**, `#3ee07a` at opacity 0.85, unlit, not tone mapped  | `quest-marker.json:85-90`, `agent-maths.ts:457-463` |
| Ring rule      | follows the robot's x and z but **not its bob**, so it never dips under the grid                                                        | `agent-robots.ts:664-676`, brief decision 7         |
| Hit box        | `Box3` per agent from the with-flame bounds plus the marker's top when shown; nearest wins                                              | `agent-robots.ts:678-707,859-876`                   |
| Card anchor    | 22 voxels above the marker = 82 voxels (13.12 units); derived from the marker's own height, and **bob-free** so the card does not float | `agent-maths.ts:403-415`, `agent-robots.ts:896-908` |

Four meshes plus the ring: `body` (`MeshStandardMaterial`, tone mapped), `unlit`
(lights + glowing face cells), `flame`, `markers`, `ring` — all
`MeshBasicMaterial` with `toneMapped: false` except `body`
(`agent-robots.ts:333-382`). A light the look does not glow is an ordinary body
voxel; one it does glow is drawn by the unlit mesh instead, and the other copy
is scaled to nothing — cheaper than swapping a material, which cannot vary per
instance (`agent-robots.ts:24-30,492-497`).

---

## 4. The rest of the stage

| Item                                 | Value                                                                                                                                                                                                                                                             | Source                                                                                                  |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Background                           | `0x14171f`, set on the scene **and** as the canvas's and the page's CSS background, so the first paint is already right                                                                                                                                           | `web/src/scene/game-scene.ts:64,306,310`, `web/index.html:20-32`                                        |
| No fog / sky / env                   | `scene.fog = null`, `scene.environment = null`, named so adding one is a deliberate edit                                                                                                                                                                          | `game-scene.ts:311-313`                                                                                 |
| Renderer                             | `antialias: true`, `alpha: true`, `powerPreference: 'high-performance'`, `outputColorSpace = SRGBColorSpace`, `ColorManagement.enabled = true`, shadow map **off**                                                                                                | `game-scene.ts:282-296`                                                                                 |
| Tone mapping                         | `ACESFilmicToneMapping`, exposure **1**                                                                                                                                                                                                                           | `game-scene.ts:292-293`                                                                                 |
| **Skips tone mapping, deliberately** | the grid shader · the gate's 8 pillar lights · the robots' glowing lights and X eyes · the flame · the marker · the ring · the portal wall                                                                                                                        | `grid-floor.ts:217`, `torii-gate.ts:138`, `agent-robots.ts:346-372`, `gate-maths.ts` portal colour note |
| Camera                               | perspective, fov **40°**, near 0.1, far 1000 (pushed to `distance × 1.5` when further)                                                                                                                                                                            | `camera-limits.ts:35-40`                                                                                |
| Start pose                           | (0, 17.5, 123) → (0, 32, 8.5); distance ≈ 115.41, polar ≈ 97.22°, azimuth 0. Replaced the brief's three-quarter `(34, 22, 86)` → `(0, 13, 14)` on 2026-12-05                                                                                                      | `camera-limits.ts:20-32`, `docs/handoff/next.md:324-329`                                                |
| Limits                               | distance 20–400 · polar 0–115° · camera never below y 1 (recomputed per frame, because a constant cannot express it) · pan inside a 60-unit circle, scaled as a vector so a diagonal cannot reach 84 · target y 0–67.2 · pixel ratio clamped 1–1.5 · damping 0.05 | `camera-limits.ts:42-61,79-120`                                                                         |
| Controls                             | `OrbitControls` from `three/examples/jsm`, damping on, `screenSpacePanning`, unlimited azimuth                                                                                                                                                                    | `game-scene.ts:34,323-340`                                                                              |

### The light rig — four lights, no shadows, nothing on the camera

| Light              | Colour                             | Intensity                    | Position / aim                       |
| ------------------ | ---------------------------------- | ---------------------------- | ------------------------------------ |
| Hemisphere fill    | sky `0xffffff` / ground `0x20222a` | 0.7                          | up = +y, set rather than assumed     |
| Key (directional)  | `0xffffff`                         | 1                            | (8, 16, 10), aimed at origin         |
| Rim (directional)  | `0xffffff`                         | 0.35                         | (−10, 6, −6), aimed at origin        |
| Gate hover (point) | `0xc8ffe0`                         | 0 at rest → **2500** candela | (0, 30.2, 10), distance 140, decay 2 |

`web/src/scene/light-rig.ts:23-84`. Both directional targets are deliberately
**left out of the scene graph** — a target never added keeps the identity
matrix, which is the origin (`:62-65`). `castShadow = false` is **set** on all
four so turning one on later is a visible edit (`:77-81`). Intensity is in
candela with decay 2 — three's own behaviour since r165, so the brief's 0.169
and the installed 0.187 light this rig identically (`:10-13`). Hover ease
`I += (target − I) × min(1, dt × 8)`, ≈ 125 ms time constant
(`camera-limits.ts:65-69`, `light-rig.ts:92-96`).

Scene assembly order: lights → floor → gate (lit + lights) → portal → robots
(body, unlit, flame, markers, ring) (`game-scene.ts:358-383`).

---

## 5. The UI that exists, with its states

Five elements, all plain DOM over the canvas. Every one splits into a
**three-free view-model / maths module** (testable) and a thin DOM module, and
each has a `*.source.test.ts` that reads the DOM file as text to hold that the
numbers were not retyped there.

### 5.1 Service window

| Item          | Detail                                                                                                                                                                                                                                                                                                               |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| States        | closed · open · open-narrow (one column under **760 px**) · per tile: default, hover, focus, **coming-soon** (disabled)                                                                                                                                                                                              |
| Controls      | 4 service tiles as `<button>`s · a close button ("Close without choosing") · Esc · backdrop click · Tab ring                                                                                                                                                                                                         |
| Close reasons | `close-button \| backdrop \| escape \| chosen` (`web/src/ui/service-window.ts:43`)                                                                                                                                                                                                                                   |
| Catalogue     | 4 services; **exactly one available** — `market-data` "Market data report" at `250000` atomic EUDemo. `product-order`, `age-restricted-shop`, `travel-booking` are `available: false`; the prototype marked Product order available and that is the one thing not copied from it (`web/src/game/services.ts:86-136`) |
| Texts         | title "Choose a service", subline, "Coming soon" pill, `from 0.25 EUDemo`, `3 agents available` / `1 agent available` (`service-window-maths.ts:92-96,152-164`)                                                                                                                                                      |
| Figures       | max width 860 px capped at 92 vw, 16 px edge padding, **140 px kept clear at the bottom** for the unbuilt roadmap and caption bars, backdrop dim 0.6 + 2 px blur, 220 ms entrance from scale 0.96 and 8 px lift, reduced-motion 1 ms (`service-window-maths.ts:24-67`)                                               |
| Price         | trailing zeros trimmed but **never past two decimals** — `0.25`, `1.00` — deliberately unlike the agent's `wholeTokens`; throws on a non-digit amount rather than rendering `NaN` (`service-window-maths.ts:115-150`)                                                                                                |
| A11y          | `role=dialog`, `aria-modal`, `aria-labelledby`/`describedby`, `aria-disabled` on unavailable tiles, per-card `aria-label` (`service-window.ts:189-199,389-406`)                                                                                                                                                      |
| Tests         | `service-window.test.ts`, `service-window-maths.test.ts`, `service-window.source.test.ts`, `service-window-age-lock.test.ts`                                                                                                                                                                                         |

### 5.2 Agent card

| Item       | Detail                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Phases     | **11**: `arrived`, `checking`, `answered`, `refused`, `paying`, `payment-pending`, `payment-unsure`, `payment-failed`, `paid-delivering`, `paid-delivered`, `paid-delivery-failed`. The three `paid-*` are three states, not one `paid` with a field, because each says a different line and offers a different button (`agent-card-view.ts:40-56`)                                                                                                                   |
| Buttons    | `verify \| pay \| retry \| try-again \| check-again \| paying \| open-report \| send-away`; a disabled Pay carries note "payment blocked" + tooltip "Payment needs a passed verification" (`agent-card-view.ts:91-92,165-176`)                                                                                                                                                                                                                                        |
| Reveal     | `unrevealed \| passed \| impostor \| unknown`; check rows `passed \| failed \| not-checked \| checking` (`agent-card-verdict.ts:28,117`)                                                                                                                                                                                                                                                                                                                              |
| Titles     | "Agent" / named / "Impostor" / "Unknown agent"; sub lines "Listed in the Agent Registry", "not in the Agent Registry", `Claims to be #1484`. The struck-through claimed id in the title was removed on 2026-12-06 — the claim moved to the sub line **as words rather than styling** (`agent-card-view.ts:68-86,143-158`)                                                                                                                                             |
| Chip       | `silver \| gold \| red`, matching the robot's marker (`agent-card-view.ts:59`)                                                                                                                                                                                                                                                                                                                                                                                        |
| Pill tone  | `amber \| green \| red \| muted` (`agent-card-view.ts:58`)                                                                                                                                                                                                                                                                                                                                                                                                            |
| Honest gap | a paying card shows **one** line, `Paying 0.25 EUDemo · waiting for the chain…`. The brief's three step texts ("requesting the invoice…", "signing…", "confirming on chain…") were **removed from the brief rather than implemented**: `POST /pay` is a single call with no progress to report, and animating three texts on a timer would have been a lie about what the software knows (`agent-card-view.ts:111-128`, `docs/visual-spec/07b-payment.md` decision 1) |
| `unsure`   | its own sentence ending "Check again before paying again" rather than "You can try again" — paying again when the first may have gone through is how somebody pays twice (`agent-card-view.ts:130-141`)                                                                                                                                                                                                                                                               |
| Link       | only ever the payment's transaction, and `null` when the outcome carries nothing a hash-shaped check accepts (`agent-card-view.ts:178-207`, `explorer-link.ts`)                                                                                                                                                                                                                                                                                                       |
| Geometry   | 300 px wide, 16 px margin, 14 px gap, snaps within 120 px, tail inset 12 px, follow retains 0.75 per 16.67 ms frame, entrance 180 ms, checking floor **1200 ms**, refused after 1200 ms, row appear 300 ms / 6 px, blink 800 ms (`agent-card-maths.ts:24-95`)                                                                                                                                                                                                         |
| Hide       | `close-button \| escape` (`agent-card.ts:38`)                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Tests      | `agent-card.test.ts`, `-view`, `-maths`, `-flow`, `-payment`, `-verdict`, `-verdict.source`, `-open-report`, `agent-card.source.test.ts`, `web/src/agent-card-round.test.ts`                                                                                                                                                                                                                                                                                          |

### 5.3 Delivery panel

| Item     | Detail                                                                                                                                                                                                                                                                                   |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| States   | **4**: `loading` · `showing` · `could-not-load` · `downloaded` (`delivery-panel-view.ts:230`)                                                                                                                                                                                            |
| Bodies   | `waiting` (line + blinking dot) · `report` · `problem` (`delivery-panel-view.ts:241-245`)                                                                                                                                                                                                |
| Buttons  | Download and **Finish round are on every row**, including while loading — the file is the server's and the player may always end their round; only `could-not-load` offers Try again; `downloaded` differs from `showing` in the Download label alone (`delivery-panel-view.ts:262-296`) |
| Opening  | the panel **never pops over the scene**: the report arriving puts "Open report" on the card and the player decides (`agent-card-view.ts:103-109`, brief decision 1)                                                                                                                      |
| Close    | `close-button \| escape \| finished \| disposed` (`delivery-panel.ts:69`)                                                                                                                                                                                                                |
| Figures  | 440 px wide, 24 px from top and right, 140 px bottom reserve, narrow under **900 px**, 20 px padding, entrance 220 ms / 24 px slide, exit 150 ms, "Downloaded" held 1500 ms, transaction shortened 6 + `…` + 4 (`delivery-panel-maths.ts:16-61`)                                         |
| Markdown | its own renderer, `delivery-panel-markdown.ts` — no third-party markdown library                                                                                                                                                                                                         |
| Tests    | `delivery-panel.test.ts`, `-view`, `-maths`, `-markdown`, `-report`, `delivery-panel.source.test.ts`, `web/src/delivery-panel-finish.test.ts`                                                                                                                                            |

### 5.4 Age lock / age-check area

Lives **inside the service window**, on the age-restricted-shop card
(`web/src/ui/service-window-age-lock.test.ts`, `age-lock.ts`).

| Item     | Detail                                                                                                                                                                                                                                                                                                                                                                                      |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| States   | **6**: `locked` · `explaining` · `connecting` · `proving` · `unlocked` · `message` (`age-lock-view.ts:55-56`)                                                                                                                                                                                                                                                                               |
| Controls | **4 and no more**: `prove` ("Prove I'm 18+") · `connect` ("Connect wallet") · `try-again` · `not-now`; at most one primary per state (`age-lock-view.ts:26-34,92-102`)                                                                                                                                                                                                                      |
| Pill     | amber `18+` while locked → green `UNLOCKED · 18+ VERIFIED` (`age-lock-maths.ts` `TEXTS`, `age-lock-view.ts:36-40,89-90`)                                                                                                                                                                                                                                                                    |
| Record   | a link to the **request** anchor, shortened for reading and whole in the `href`; nothing calls it an audit anchor, because the audit anchor never reaches a browser (`age-lock-view.ts:42-53`)                                                                                                                                                                                              |
| Messages | **7**: `absent`, `tooOld`, `promptOpen`, `notConnected`, `noProof`, `failed`, `unavailable`. Six came with the brief; `failed` was added 2026-12-07 for a proof that _was_ shared and did not hold. **None is a wallet's or a server's own words** — the far side's sentence is carried on the step's `detail` and only the harness shows it (`age-lock-maths.ts` `MESSAGES` + its comment) |
| Install  | one link, to `https://www.concordium.com/wallet` — first-party, and it disambiguates the extension from the mobile wallets this project ruled out (`age-lock-maths.ts:134-137`)                                                                                                                                                                                                             |
| Snapshot | `expanded`, `connected`, `answer`, `gateUnlocked: boolean \| null` — a boolean rather than a shared union, because `ui` may not import `@voxel-guard/shared-types` (`age-lock-view.ts:73-87`)                                                                                                                                                                                               |
| Tests    | `age-lock.test.ts`, `-view`, `-maths`, `age-lock.source.test.ts`, `web/src/age-lock-round.test.ts`, `web/src/dev/age-panel.test.ts`                                                                                                                                                                                                                                                         |

### 5.5 Connected-wallet badge

| Item     | Detail                                                                                                                                                                                                                                                                                   |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| States   | two: hidden (default) and showing a shortened account                                                                                                                                                                                                                                    |
| Where    | the **service window's header**, between the heading and the close button — in the header rather than on a card, because the connection belongs to the page session and not to the age check that asked for it (`web/src/ui/service-window.css:311-330`, decision 1 of `11-age-lock.md`) |
| Format   | 4 + `…` + 4 characters of the account (`age-lock-maths.ts:45-46,60-70`)                                                                                                                                                                                                                  |
| A11y     | `aria-label` "Wallet connected" (`service-window.ts:415-418`, `age-lock-maths.ts` `TEXTS.connectedBadgeLabel`)                                                                                                                                                                           |
| Source   | `getMostRecentlySelectedAccount()`, which shows no prompt; `null` until connected (`web/src/game-page.ts:578,595,604-606`)                                                                                                                                                               |
| Controls | none — it is not a button                                                                                                                                                                                                                                                                |

### 5.6 Stylesheets, and the colour-variable question

Four stylesheets, all in `web/src/ui/`: `service-window.css` (8,645 B),
`delivery-panel.css` (9,030), `agent-card.css` (7,607), `age-lock.css` (3,181).
Plus the only other styling in `web`: the ~10 lines inline in
`web/index.html:20-32`, there rather than in a stylesheet **because the
background has to be right before the first paint** — a background applied from
a module flashes white first (`web/index.html:8-19`). `web/dev.html` carries
none, by its own spec.

**Confirmed: no `--vg-*` colour variable exists.** 34 `--vg-*` custom properties
are declared, every one a length, a duration or a timing curve, and all set from
TypeScript rather than in CSS: `--vg-ac-*` (7, `agent-card-maths.ts`),
`--vg-al-*` (4, `age-lock-maths.ts:50-53`), `--vg-dp-*` (10,
`delivery-panel-maths.ts:90-98`), `--vg-sw-*` (13,
`service-window-maths.ts:75-89`), plus `--vg-ac-tail-x` set per card at runtime.
`grep -oE '^\s*--[a-z0-9-]+:'` over the four stylesheets returns **nothing** —
no custom property is declared in CSS at all. Every colour is a literal:
hex counts 45 (agent-card) / 23 (delivery-panel) / 23 (service-window) / 14
(age-lock), plus `rgba()` 6 / 5 / 24 / 6. Example: the red chip is
`background: #ff5a5a; box-shadow: 0 0 8px #ff5a5a` written out twice
(`agent-card.css:155-157`). Two source tests police the property sets
(`delivery-panel.source.test.ts:197-204`, `agent-card-maths.test.ts:55`).

---

## 6. Specified or noted but NOT built

Nothing below has code. `grep` over `web/src` finds no module, class or test for
any of them. `openspec/config.yaml`'s never-guess rule applies: **never invent
their layout.**

| Element               | Brief?                                                      | Noted where                                                                                                                                                                                                                                                                                                                                                           |
| --------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Roadmap bar (04)      | **none.** Numbered and reserved only                        | `docs/handoff/next.md:319-322`; `docs/visual-spec/11-age-lock.md:20` calls it "(04)"; `07-agent-card.md:18` lists it as out of scope; `openspec/specs/round-steps/spec.md:41-43` gives it step numbers 1–6 to label; `10-delivery-panel.md:50` reserves 140 px for it; the questions it still needs are listed unanswered at `docs/handoff/game-page-plan.md:186-187` |
| Caption bar (06)      | **none**                                                    | `11-age-lock.md:20`, `07-agent-card.md:18`, `03b-service-window.md` decision 10 (the window's `MESSAGES` already hold its wording, `service-window-maths.ts:98-110`)                                                                                                                                                                                                  |
| Order tracker         | **none**                                                    | `next.md:319-321`, `game-page-plan.md:88-98,188-189,211-212`, `openspec/specs/dev-round-page/spec.md:274`                                                                                                                                                                                                                                                             |
| Guide hand            | **none**                                                    | `next.md:319-322`, `game-page-plan.md:107-122,203` ("how it points, its idle loop, and its timings" all open)                                                                                                                                                                                                                                                         |
| First-run walkthrough | **none**                                                    | `next.md:319-322`, `game-page-plan.md:110-123,189,204,211-212`                                                                                                                                                                                                                                                                                                        |
| Activity log          | **none**; the page only logs the texts to the console today | `service-window-maths.ts:98-104`                                                                                                                                                                                                                                                                                                                                      |

Also absent by decision, not by omission: gate scanline draw-in, the dormant
reveal/fade, portal colour per verdict, other gate variants
(`03-torii-gate.md:37-38`); other claws and flames, the `question` face (its
9 cells **are** in the data but nothing selects it), the player's own robot (the
`player` theme is in the data and unused), any leaving effect, a hover highlight
(`05-robots.md:57-59`). The brief's `03b-icons.svg` sprite does not exist —
four separate drawings were delivered and the sprite phrasing is stale
(`web/src/assets/service-icons.ts:1-8`).

Note: `next.md:319-321` is **stale in part** — it lists the Agent Card and the
delivery panel as "still unbriefed, and so unbuilt". Both are now briefed
(`07-agent-card.md`, `10-delivery-panel.md`) and built (§5.2, §5.3); the same
file says so above, at `:305-310`.

---

## 7. Third-party code and assets, with licences

Read from installed `package.json` `license` fields and `LICENSE` files in
`node_modules`, not recalled.

| Shipped to the browser                    | Version   | Licence            | Read from                                                                                                                                              |
| ----------------------------------------- | --------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `three`                                   | `0.187.0` | **MIT**            | `node_modules/three/package.json` `license`; `node_modules/three/LICENSE:1-3` "The MIT License · Copyright © 2010-2026 three.js authors"               |
| `three/examples/jsm/.../OrbitControls.js` | same      | MIT (same package) | `web/src/scene/game-scene.ts:34`                                                                                                                       |
| `@concordium/web-sdk`                     | `12.1.0`  | **Apache-2.0**     | `node_modules/@concordium/web-sdk/package.json` `license` (**no `LICENSE` file is shipped in the package** — the field is the only statement)          |
| `@concordium/browser-wallet-api-helpers`  | `3.3.0`   | **Apache-2.0**     | that package's `package.json` `license`                                                                                                                |
| `@fontsource/inter`                       | `5.3.0`   | **OFL-1.1**        | `package.json` `license`; `node_modules/@fontsource/inter/LICENSE:1-5` "Copyright 2016 The Inter Project Authors … SIL Open Font License, Version 1.1" |
| `@fontsource/jetbrains-mono`              | `5.3.0`   | **OFL-1.1**        | `package.json` `license`; `node_modules/@fontsource/jetbrains-mono/LICENSE:1-5` "Copyright 2020 The JetBrains Mono Project Authors … SIL OFL 1.1"      |

Build-time only, never shipped: `vite@8.3.8`, `vitest@5.1.1`,
`happy-dom@21.0.4`, `tsx@4.23.15`, `@types/three@0.187.0`
(`web/package.json` `devDependencies`).

### Fonts — bundled, not a system stack

Both. Four `@fontsource` CSS files are imported by the one UI module that needs
them, so the fonts are **self-hosted and shipped**:
`@fontsource/inter/400.css`, `/600.css`, `@fontsource/jetbrains-mono/400.css`,
`/700.css` (`web/src/ui/service-window.ts:18-21`, held by
`service-window.source.test.ts:122-127`, decision 11). The built
`web/dist/assets/` carries **46 font files** — 28 Inter and 18 JetBrains Mono,
`.woff` + `.woff2` per subset (latin, latin-ext, cyrillic, cyrillic-ext, greek,
greek-ext, vietnamese) — out of 50 files total; the other four are the CSS
bundle, the JS bundle, a modulepreload polyfill and the WASM loader chunk.
The CSS then names the family with a **system fallback after it**:
`'Inter', system-ui, sans-serif` and `'JetBrains Mono', ui-monospace, monospace`
(`delivery-panel.css:41,114`, `service-window.css:86,98-99`,
`agent-card.css:30`). `age-lock.css` declares no family — it inherits the
window's.

`web/index.html` loads **no font, no stylesheet and no script but its own
module**; no CDN, no Google Fonts (`web/index.html:1-38`).

### Icons

Five SVGs, all hand-written markup in this repo, none third-party:

- `web/src/assets/service-{age,data,product,travel}.svg` — four 24 × 24
  `currentColor` line drawings delivered with `03b-service-window.md`, imported
  with `?raw` so the module and the file on disk cannot disagree
  (`web/src/assets/service-icons.ts:1-23`). Identical copies live at
  `docs/visual-spec/data/service-*.svg`.
- `web/public/favicon.svg` — **generated, not drawn**:
  `web/src/assets/favicon-icon.ts` projects the gate's own 233-box list onto a
  16-cell square and emits one `rect` per run of cells; `npm run favicon -w web`
  writes the file and a test holds the committed copy byte-identical to the
  generator's output (`favicon-icon.ts:1-30`, `favicon-icon.test.ts`,
  `docs/handoff/next.md:347-353`).
- One more icon is inline SVG markup in TypeScript: the window's close X
  (`web/src/ui/service-window.ts:135-143`).

### No third-party art assets — stated plainly

**Nothing visual in this project is a third-party model, texture, image,
sprite, audio file or icon set. Every pixel of the 3D scene is generated at
runtime from code and from data files in this repo.** The evidence:

1. The only non-`.ts`/`.css`/`.md`/`.json` files under `web/src` and
   `web/public` are the five SVGs above (`find`, §Icons).
2. No loader is imported anywhere in `web/src` — `grep` for `TextureLoader`,
   `GLTFLoader`, `OBJLoader`, `FBXLoader`, `loadAsync`, `three/addons`, `.glb`,
   `.gltf`, `.hdr` returns **nothing**; the one `three/examples` import is
   `OrbitControls` (`game-scene.ts:34`).
3. `scene.environment = null` and `scene.fog = null` are **set**, so there is no
   environment map or IBL (`game-scene.ts:311-313`).
4. Geometry is five primitives only: `PlaneGeometry` (grid, portal),
   `BoxGeometry(1,1,1)` (gate ×2, robot body, unlit, flame, marker),
   `RingGeometry` (selection ring) — `grid-floor.ts:183`,
   `torii-gate.ts:113-114`, `agent-robots.ts:327-331`, `gate-portal.ts`.
5. The shapes themselves come from three data files in this repo, each held
   byte-identical to its `docs/visual-spec/data/` source by a test:
   `web/src/assets/torii-boxes.json` (233 boxes), `robot.json` (7,224 voxels,
   4 palettes, 5 face overlays, 57 flame cubes), `quest-marker.json` (5 cubes +
   the ring). Verified identical here by `diff`.
6. Every colour is a literal in code, data or CSS — see §5.6.

The one thing shipped that someone else drew is the two **typefaces**, both
OFL-1.1.

### Other packages in the browser bundle

`@voxel-guard/shared-types` (workspace, no licence field of its own — it is
this repo). The Concordium WASM is loaded lazily, only when an age check starts,
so it is a separate chunk (`web/src/services/age-check.ts:211-218`, held by
`age-check.source.test.ts`; the `wasm-*.js` chunk is visible in
`web/dist/assets/`). Server- and agent-side dependencies (`@x402/*`,
`@grpc/grpc-js`, `@anthropic-ai/sdk`) **never reach the browser** — see
`docs/facts/A-concordium-features.md` §9 and `docs/facts/C-architecture.md`.

---

## 8. Screenshots

**39 PNGs** in `docs/visual-spec/img`, all 1440 × 900 at pixel ratio 1, dated
2026-12-05 to 2026-12-06. Every one is referenced by exactly one brief's file
list or check steps. Grouped by what the brief that cites it says it shows:

| File                             | What the brief says it shows                                                                      | Cited at                                                  |
| -------------------------------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `01-first-load.png`              | the opening frame **at the old pose**; the beam cut by the top edge                               | `01-scene-camera-lighting.md:210`, `03-torii-gate.md:258` |
| `02-limit-closest.png`           | the nearest zoom stop (distance 20)                                                               | `01-...:212,218`                                          |
| `03-limit-farthest.png`          | the farthest zoom stop (400)                                                                      | `01-...:218`                                              |
| `04-limit-lowest.png`            | the camera floor (y 1)                                                                            | `01-...:218`                                              |
| `05-limit-top-down.png`          | polar 0°, straight down                                                                           | `01-...:218`                                              |
| `06-limit-look-up.png`           | the 115° look-up limit with the gate in view                                                      | `01-...:218`, `03-...:268`                                |
| `07-limit-pan-edge.png`          | the 60-unit pan circle's edge                                                                     | `01-...:213,218`                                          |
| `02-grid-start.png`              | the grid at the start pose                                                                        | `02-grid.md:118`                                          |
| `02-grid-closeup.png`            | line width, halo and AA up close                                                                  | `02-grid.md:129`                                          |
| `02-grid-far.png`                | the rim fading with no hard edge, from slightly further out                                       | `02-grid.md:138,185`                                      |
| `02-grid-top-down.png`           | the rim from straight above — **"a few broad lobes rather than ten ripples"**, the evidence for 4 | `02-grid.md:138`, `grid-maths.test.ts:213`                |
| `03-gate-start.png`              | start pose: pillars filling the height, beam cut, portal in the opening                           | `03-...:9,153`                                            |
| `03-gate-front.png`              | front silhouette, parts, colours                                                                  | `03-...:9,157`                                            |
| `03-gate-side.png`               | side silhouette; the taller +x antenna and the back machinery block                               | `03-...:9,157`                                            |
| `03-gate-foot-closeup.png`       | the feet on the grid, a line through each pillar centre                                           | `03-...:9`                                                |
| `03-gate-hover.png`              | the hover light on, lights/portal/grid unchanged                                                  | `03-...:10,199`                                           |
| `03-gate-round.png`              | the **amber** portal — provable by test only, never by hand yet                                   | `03-...:10,272`                                           |
| `03b-window-open.png`            | the service window open over the scene                                                            | `03b-service-window.md:10`                                |
| `03b-window-narrow.png`          | the one-column layout under 760 px                                                                | `03b-...:11`                                              |
| `03b-tile-hover.png`             | a tile hovered                                                                                    | `03b-...:10`                                              |
| `03b-tile-focus.png`             | a tile focused (keyboard ring)                                                                    | `03b-...:10`                                              |
| `03b-tile-coming-soon.png`       | a disabled tile with its "Coming soon" pill                                                       | `03b-...:11`                                              |
| `05-robots-stepping-out.png`     | **the three robots walking out of the portal**                                                    | `05-robots.md:14,161`                                     |
| `05-robots-standing.png`         | all three standing in their slots, all unverified                                                 | `05-...:14,227`                                           |
| `05-robot-front.png`             | one robot, front                                                                                  | `05-...:14,315`                                           |
| `05-robot-side.png`              | one robot, side                                                                                   | `05-...:14,315`                                           |
| `05-robot-selected.png`          | the selection ring on the floor under a robot                                                     | `05-...:14,247`                                           |
| `05-before-verdict-stranger.png` | **"the leak to remove"** — the brief's own label: a pre-verdict frame that gave the role away     | `05-...:14`                                               |
| `05-verdict-villain-caught.png`  | the villain look: charcoal + red, glowing red X eyes, red marker                                  | `05-...:15,195`                                           |
| `05-verdict-stranger-failed.png` | the stranger failing: unverified look kept, marker turns red                                      | `05-...:15,200`                                           |
| `05-front-pose.png`              | the cast in the current front start pose                                                          | `05-...:15`                                               |
| `07-card-opened.png`             | a card opened beside its robot                                                                    | `07-agent-card.md:8`                                      |
| `07-card-verifying.png`          | the checking phase with its blinking dot                                                          | `07-...:8`                                                |
| `07-card-passed.png`             | a passed card                                                                                     | `07-...:9`                                                |
| `07-card-villain-caught.png`     | an impostor card, red border                                                                      | `07-...:9`                                                |
| `07-card-paying.png`             | the paying line                                                                                   | `07-...:9`                                                |
| `07-card-paid.png`               | paid · report delivered                                                                           | `07-...:9`                                                |
| `07-card-edge.png`               | the card's edge placement / snap behaviour                                                        | `07-...:9`                                                |
| `07-game-front-pose.png`         | the whole page in the front pose with a card open                                                 | `07-...:10`                                               |

**Which could illustrate the final docs.** Strongest, because they show the
current pose and real states: `07-game-front-pose`, `05-front-pose`,
`05-robots-stepping-out`, `05-verdict-villain-caught`,
`05-verdict-stranger-failed`, `05-robot-selected`, `03b-window-open`,
`03b-tile-coming-soon`, `07-card-passed`, `07-card-villain-caught`,
`07-card-paid`. Good as detail plates, pose-independent:
`02-grid-closeup`, `02-grid-top-down` (the four lobes),
`03-gate-front`, `03-gate-side`, `03-gate-foot-closeup`, `03-gate-hover`,
`05-robot-front`, `05-robot-side`. Do **not** use: `05-before-verdict-stranger`
(the brief labels it the leak that was removed) and the seven `0N-limit-*`
frames (they document limits, not the product).

### The old-pose caveat — recorded in three places

**Three briefs' start-pose screenshots were captured at the OLD camera pose,
`(34, 22, 86)` → `(0, 13, 14)`, which spec 01's decision 1 replaced on
2026-12-05 with the front view `(0, 17.5, 123)` → `(0, 32, 8.5)`. They are
labelled rather than re-shot, because nobody can re-capture them from this
repo.** Cited:

- `docs/visual-spec/01-scene-camera-lighting.md:203-206` — "**Every** screenshot
  here was captured at the original start pose"; still evidence for the
  background, the limits, the light direction and the glow colours, and "**not**
  a picture of the opening frame any more". Also flagged up front at `:23`.
- `docs/visual-spec/02-grid.md:179` — `02-grid-start.png`, same wording; still
  evidence for spacing, brightness, glow pool and fade, "none of which depend on
  where the camera is".
- `docs/visual-spec/03-torii-gate.md:251-256` — the brief's six gate shots;
  the front, side, foot close-up, hover and round views "are all orbit views and
  unaffected", but `03-gate-start.png` "is no longer a picture of the opening
  frame".
- `docs/handoff/next.md:339-341` — "Three briefs' start-pose screenshots are
  still labelled as captured at the old pose rather than re-shot, so a future
  round re-reading them needs that label first."

### The four loops — what still needs capturing

The four loops named for the submission are **portal arrival, verdict looks,
pay to report, age unlock**. No motion capture of any kind exists in this repo:
`docs/visual-spec/img` holds 39 PNGs and **zero** GIFs, MP4s or WebMs (`find`),
and no capture script exists. So on the strict reading all four are owed. By
how much still-image evidence exists today:

| Loop           | Still frames that exist                                                                                                                                                                                        | Status                                           |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Portal arrival | `05-robots-stepping-out.png`, `05-robots-standing.png`, `05-front-pose.png`                                                                                                                                    | **motion owed**; the still mid-walk frame exists |
| Verdict looks  | `05-verdict-villain-caught.png`, `05-verdict-stranger-failed.png`; the verified/blue look has **no still of its own** (only `07-card-passed.png`, which is the card)                                           | **owed**, and the legit/blue robot is the gap    |
| Pay to report  | `07-card-paying.png`, `07-card-paid.png`. **`10-delivery-panel.md` and `07b-payment.md` ship no screenshots at all** (checked: neither brief references any `.png`) — so the panel has never been photographed | **owed in full**                                 |
| Age unlock     | **none.** `11-age-lock.md` references no screenshot either                                                                                                                                                     | **owed in full**                                 |

Consistent with `docs/handoff/obligations.md`, which carries by-hand checks
"owed at the video run" for the gate (3, `:313-321`), the service window
(4, `:332`), the payment (5, `:438`), the delivery panel (4, `:469-488`) and the
agent card (3, `:510`), and the five age-lock states at `:479-488` /
`docs/facts/A-concordium-features.md` §10. One hardware caveat worth carrying
into any screenshot work: the capture display is Display P3, **so a raw
screenshot sample of a pillar light does not read as `#3ee07a`**
(`obligations.md:289`).

---

## 9. Disagreements found between the code and the briefs

1. **The wavy rim's lobe count.** `docs/visual-spec/02-grid.md:65` says "about
   10 bumps"; the formula it ships makes **4**, and 4 is what is built and
   pinned (`grid-maths.test.ts:210-231`). The brief's own by-hand step agrees
   with the code ("four broad lobes", `03-torii-gate.md:270`), as does
   `02-grid-top-down.png`. One stale line of prose, not a design question.
2. **`03b-icons.svg` does not exist.** The service-window brief's Values section
   names a combined sprite; four separate drawings were delivered and the
   brief's own file list names them. The four are the authority
   (`web/src/assets/service-icons.ts:4-7`).
3. **The agent card's three payment step texts were removed rather than
   built.** The brief promised "requesting the invoice…", "signing…",
   "confirming on chain…"; `POST /pay` has no steps to report, so one honest
   line replaced them and the brief was edited
   (`agent-card-view.ts:111-128`, `07b-payment.md` decision 1).
4. **`docs/handoff/next.md:319-321` is partly stale**: it lists the Agent Card
   and the delivery panel among the unbuilt, and both are built — the same file
   says so at `:305-310`.
5. **The `TORII_DEFAULT_VARIANTS` provenance string** in
   `torii-boxes.json:2` names a generator and a variant set that are not in this
   repo. Harmless, but it would be wrong to present the gate as one of several
   variants: only one exists, and others are explicitly out of scope
   (`03-torii-gate.md:38`).
6. **`@concordium/web-sdk` ships no `LICENSE` file**, only the Apache-2.0
   `license` field in its `package.json` (`ls` of the installed package). If the
   submission needs a licence text for it, it has to come from Concordium's
   repository rather than from `node_modules` — **unconfirmed** from this repo.

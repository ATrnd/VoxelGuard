# 05 · Agent robots and the quest marker — build brief

Status: approved 2026-12-06 (decisions 1–4 confirmed by the owner before building). Source for the change that adds the
new capability `agents`: the robots that step out of the gate after a service is chosen, how they look before and
after verification, how they move, the quest marker above them, and selecting them. Values were measured from
(three 0.169, React Three Fiber); this codebase is plain three, so everything is written out.

Files that come with this brief:

- `docs/visual-spec/data/05-robot.json`: the robot as **7,224 voxels** (2,212 visible, 18 lights), with roles, the four
  theme palettes, the face overlays and the 57 flame cubes in its header. The source of truth for the model.
- `docs/visual-spec/data/05-quest-marker.json`: the marker's 5 cubes, colours and animation, and the selection ring.
- `docs/visual-spec/img/05-*.png` (1440 × 900, pixel ratio 1): `05-robot-front`, `05-robot-side`,
  `05-robots-stepping-out`, `05-robots-standing`, `05-robot-selected`, `05-before-verdict-stranger` (the leak to
  remove), `05-verdict-villain-caught`, `05-verdict-stranger-failed`, `05-front-pose`.

Units: voxels, 1 voxel = 0.16 units. Robot frame: y up, origin on the ground under the robot's centre, +z = the robot's
front (toward the player), +x = the robot's left. A voxel in cell (x, y, z) is a unit cube centred at (x, y + 0.5, z).
Slots are in the gate's frame (origin at the gate centre on the floor, +z toward the camera).

## Scope of this change

In: the robot model and its four looks, the flame, the quest marker, the selection ring, stepping out, idle motion,
the verdict reveal, leaving, hover and selection, and pointer priority over the gate. Agents appear when a service is
chosen, using the game's existing round runtime for the cast and its arrival. Not in this change: the agent card
(spec 07, which must also remove the card's role clues), wiring verification and payment to the player's actions,
the caption bar.

## Decisions (final)

1. **Every agent arrives in the same "unverified" look**: the stranger palette (grey body, slate trim), the neutral
   face, lights grey and not glowing, the pale flame, and a **silver** marker. Nothing about the model, face, lights,
   flame, marker, slot or timing may depend on the agent's true role before its verification finishes.
2. **Verification is the reveal.** A pass turns the robot into the **verified** look (blue body, smile, green glowing
   lights, blue flame) with a **gold** marker. A failed disguised agent turns into the **villain** look (charcoal and
   red, glowing red X eyes, red lights, red-orange flame) with a **red** marker. A failed agent that claimed nothing
   (the stranger) keeps the unverified look and its marker turns **red**. The change is **instant**: the robot and its
   marker switch to the new look on the next frame, with no flicker or other effect.
3. **Unavailable is never a verdict**: if the check can't be completed, the robot and its silver marker don't change.
4. **Three agents per round, one of each kind**, so every round shows every outcome: an **unverified stranger** that
   claims nothing, a **legit agent** (agent 1309, which passes) and a **villain** disguised as legit (which fails).
   This matches the service window's "3 agents available". They stand at **(−40, 0, 96)**,
   **(0, 0, 96)** and **(40, 0, 96)** voxels, the first row in front of the portal. **Which agent takes which slot is
   shuffled every round**, so position never hints at the role. its other slots stay
   unused.)
5. **Robots never turn**: they always face +z, toward the player.
6. **Hover**: pointer cursor only, and only while the robot can be selected. The cursor is reset when a hovered robot
   disappears. No highlight on the robot itself.
7. **The selection ring stays on the floor**: it follows the robot across the floor but not its bob, so it never dips
   under the grid.
8. **Drawing**: build the model from `05-robot.json`, draw only the **2,212 visible** voxels (one instanced or merged
   mesh with flat faces, plus one small unlit mesh for the light voxels and glowing face cells). Looks are recoloured
   per instance on one geometry, not by keeping a second robot. The marker's 5 cubes are one instanced mesh. Hidden
   things never catch the pointer.
9. **One clock** drives walking, bobbing, the flame, the marker and the reveal. The flame's seed is **fixed per agent**
   (from its slot index), so screenshots and tests repeat exactly.
10. **The data files are copied** into the assets layer and imported at build time; tests assert both copies are
    byte-for-byte identical to the ones in `docs/visual-spec/data/`, which stay the source (same as the gate).
11. Not built: other claws and flames, the question face, the player's own robot, any leaving effect, a hover
    highlight.

## Values: the model

### Totals (from the JSON header; pin by tests)

| Item              | Value                                                                                  |
| ----------------- | -------------------------------------------------------------------------------------- |
| Voxels            | 7,224 (2,212 visible, 18 light voxels)                                                 |
| Body bounding box | x −10.5…10.5, y 9…51, z −12.5…7.5 (21 × 42 × 20 voxels = 3.36 × 6.72 × 3.2 units)      |
| With the flame    | y 0…51 (8.16 units tall): the body floats 9 voxels above the ground on its flame       |
| Face overlays     | neutral 9 cells, smile 9, X eyes 13 (glyph cells at z 7 on the visor, x −5…5, y 34…40) |

### Looks (hex per palette role)

| Role                  | **Unverified** (all, before the verdict) | **Verified** (passed) | **Villain** (disguised agent failed)              |
| --------------------- | ---------------------------------------- | --------------------- | ------------------------------------------------- |
| primary               | #b9bcc0                                  | #2667ff               | #46464f                                           |
| secondary             | #9a9ea4                                  | #dceaff               | #57575f                                           |
| tertiary              | #7b726b                                  | #1143a7               | #6e1a1f                                           |
| trim                  | #6f7a88                                  | #f2f2f2               | #b3202a                                           |
| metal                 | #7d8086                                  | #697586               | #6a6b72                                           |
| metalDark             | #3d3f43                                  | #1b2735               | #202024                                           |
| dark                  | #2c2f36                                  | #252e3c               | #120d14                                           |
| visor                 | #3a414b                                  | #080331               | #1e1a24                                           |
| glyph (face)          | #c9cdd2                                  | #ffffff               | #b8434a                                           |
| accent                | #9a9a8a                                  | #63a1ff               | #e0443a                                           |
| glow (flame core)     | #9fb4c4                                  | #0090ff               | #ff6a3d                                           |
| glowEdge (flame edge) | #5f7387                                  | #0d36a1               | #8e1b1b                                           |
| **Light voxels**      | #9a9ea4 (secondary), **not glowing**     | **#3ee07a, glowing**  | **#ff3b3b, glowing**                              |
| **Face**              | **neutral**                              | **smile**             | **X eyes** (#ff3b3b, always glowing) + flat mouth |

(The JSON header names these themes stranger, verified and villain; "unverified" here is the stranger theme.)

### Materials

| Item                                                          | Value                                                                                                                                     |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Body                                                          | MeshStandardMaterial, roughness 0.75, metalness 0, flat shading, per-instance colour, material colour pure white; tone mapped; no shadows |
| Glowing voxels (lights when the look makes them glow, X eyes) | MeshBasicMaterial, **toneMapped false**, exact hex                                                                                        |
| Flame                                                         | MeshBasicMaterial, toneMapped false, per-instance colour, 57 cubes                                                                        |
| Marker, ring                                                  | MeshBasicMaterial, toneMapped false                                                                                                       |

## Values: the flame

No shader: 57 unlit cubes updated per frame.

**Cells** (flame frame, push order i): level 0 at y −1, a 5 × 5 square without corners (21, i 0–20); level 1 at y −2,
the same (21, i 21–41); level 2 at y −3, 3 × 3 (9, i 42–50); level 3 at y −4, a plus (0,0), (−1,0), (1,0), (0,−1),
(0,1) (i 51–55); level 4 at y −5, one tip (i 56). Squares loop x outer, z inner, over `j − (n − 1)/2`.

**Mount:** one flame cell = 1.8 voxels; a flame-frame point (x, y, z) is robot voxel (1.8x, 9.9 + 1.8y, 1.8z).

**Per frame** (t = seconds on the shared clock, seed fixed per agent in [0, 10)):

1. `n = 0.5 + 0.5 × sin(5t + 1.9i + seed) × sin(5.1t + 0.7i + seed)`
2. `out = level / 4`; `heat = min(1, out + 0.35 × (1 − n))`
3. levels 0–2: `k = w = 1`; levels 3–4: `k = (1 − 0.35·out) × (0.85 + 0.24·n)`, `w = (1 − 0.3·out) × (0.9 + 0.1·n)`
4. cube centre (flame frame) `(x, y + 0.5 − k/2, z)`, size `(w, k, w)`: the top stays at the nozzle side
5. colour: `mid` = halfway between core and edge (linear); `heat < 0.5`: mix(core, mid, 2·heat), else
   mix(mid, edge, 2·heat − 1); core = the look's glow, edge = its glowEdge

## Values: motion

Ease-out cubic everywhere: `e(p) = 1 − (1 − p)³`.

| Item                 | Value                                                                                                                                                         |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Spawn                | the portal centre on the floor, (0, 0, 0)                                                                                                                     |
| Step out             | straight line spawn → slot, `pos = spawn + (slot − spawn) × e(p)`; robot i (0-based, in shuffled order) takes **900 + 450 × i ms**; all start together        |
| Hidden at the portal | while p ≤ 0.02 (nothing visible behind or inside the portal); no fade                                                                                         |
| Idle bob             | `y = 0.12 × sin(2t + x_slot)` units, x_slot in voxels; always on, also while walking                                                                          |
| Leaving              | the same line back to the spawn, ease-out cubic over **800 ms**; a robot still walking in turns back from where it is; it disappears at the portal (p ≤ 0.02) |
| Verdict change       | instant, on the next frame (decision 2)                                                                                                                       |

## Values: quest marker and selection

| Item             | Value                                                                                                                                                                                                |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Marker shape     | a "!" of 5 cubes, 0.62 units each: a 4-cube stem and a dot below, one empty cell between; cube centres at 0, 1.339, 2.009, 2.678, 3.348 units above the marker's base (pitch 0.6696)                 |
| Marker place     | base 9.6 units above the robot's origin, centred on it                                                                                                                                               |
| Marker motion    | `y = 9.6 + 0.25 × sin(2.2t)`; spin `0.9t` rad (≈ 7 s a turn); on top of the robot's bob                                                                                                              |
| Marker colours   | **silver #c0c7d0** before the verdict and when unavailable · **gold #f2c94c** after a pass · **red #ff5a5a** after a fail                                                                            |
| Marker hidden    | while paying, after payment and when dismissed; shown again (red) after a refusal and again if a payment fails                                                                                       |
| Hit area         | the robot's visible voxels, its flame and its marker                                                                                                                                                 |
| Click            | pointer moved < 6 CSS pixels: "agent selected" with the agent's id; the robot wins over the gate behind it                                                                                           |
| Selectable while | the round is active and the agent is in it                                                                                                                                                           |
| Ring             | flat ring, inner 2.2, outer 2.6 units, 40 segments, 0.03 units above the floor, #3ee07a at opacity 0.85; follows the robot's x and z, not its bob (decision 7); shown while selected and not leaving |
| Another robot    | selection moves to it; clicking empty space does nothing                                                                                                                                             |

## Requirements (new capability agents)

### Requirement: Stepping out of the gate

When a service is chosen and agents are found, three robots SHALL appear at the centre of the portal and glide in
straight lines to the three slots in front of the gate, easing out, each one taking a little longer than the last.

#### Scenario: Three agents found

- WHEN the round for the chosen service finds its three agents
- THEN three robots appear at the portal's centre at the same moment and glide out, arriving after about 0.9, 1.35 and
  1.8 seconds, as in 05-robots-stepping-out.png (which shows two)
- AND nothing is visible behind or inside the portal before they appear

### Requirement: Identical until verified

Every agent SHALL look exactly the same until its verification has finished: same model, colours, face, lights,
flame and marker colour, and nothing about its slot or timing SHALL depend on its true role.

#### Scenario: Merchant, villain and stranger side by side

- WHEN the three agents have stepped out and none has been verified
- THEN their robots, faces, lights, flames and silver markers cannot be told apart, apart from the bob phase
- AND none shows the verified look, a smile, glowing lights or a gold marker before its check

#### Scenario: Positions are shuffled

- WHEN many rounds are played
- THEN each role appears in each of the three slots, so the slot never hints at the role

### Requirement: Verification reveals the look

After verification an agent's robot SHALL change at once to the look of its verdict, and an agent whose
check could not be completed SHALL not change at all.

#### Scenario: Agent passes

- WHEN an agent's verification passes
- THEN its robot switches at once to the blue verified look with a smile and glowing green lights, and its marker
  turns gold

#### Scenario: Disguise drops

- WHEN a disguised agent's verification fails
- THEN its robot switches at once to the charcoal-and-red villain look with glowing red X eyes and red lights,
  and its marker turns red, as in 05-verdict-villain-caught.png

#### Scenario: Agent that claimed nothing fails

- WHEN an agent that claimed no identity fails its check
- THEN its robot keeps the unverified look and its marker turns red, as in 05-verdict-stranger-failed.png

#### Scenario: Check unavailable

- WHEN an agent's check cannot be completed
- THEN its robot and its silver marker stay exactly as they were

### Requirement: Idle motion

While standing, every robot SHALL float gently up and down on its flame without turning, and its flame SHALL shimmer
continuously from its core colour at the nozzle to its edge colour at the tip.

#### Scenario: Waiting robots

- WHEN robots stand in their slots
- THEN each bobs by less than one voxel about every three seconds, out of step with its neighbours, always facing the
  player, its flame flickering

### Requirement: Quest marker

Every agent waiting for the player SHALL carry a floating, slowly spinning "!" above its head in the colour of its
state, hidden while paying and after payment.

#### Scenario: Marker visible

- WHEN robots stand in their slots before payment
- THEN a blocky "!" floats above each head, bobbing and turning slowly, in its exact colour regardless of lighting,
  as in 05-robots-standing.png

#### Scenario: Marker after payment

- WHEN the player pays an agent
- THEN that agent's marker disappears, and comes back if the payment fails

#### Scenario: Click the marker

- WHEN the player clicks a marker
- THEN it selects its agent exactly as clicking the robot does

### Requirement: Selection

Clicking a robot or its marker SHALL select that agent and show a green ring on the floor under it; clicking another
robot SHALL move the selection.

#### Scenario: Select an agent

- WHEN the player clicks a robot without dragging during a round
- THEN a thin green ring appears on the floor around it, as in 05-robot-selected.png, and "agent selected" is reported
  with its id

#### Scenario: Hover an agent

- WHEN the pointer moves over a robot or its marker while it can be selected
- THEN the cursor becomes a pointer and the robot itself does not change

#### Scenario: Robot leaves under the pointer

- WHEN a hovered robot leaves or disappears
- THEN the cursor returns to the default

#### Scenario: Select another agent

- WHEN an agent is selected and the player clicks another robot
- THEN the ring moves to the other robot

### Requirement: Leaving

When the round ends, or an agent is sent away, its robot SHALL glide back along the same line into the portal over
0.8 seconds, easing out, and vanish there.

#### Scenario: Round over

- WHEN the round resets
- THEN all robots glide back into the portal centre and disappear

#### Scenario: One agent sent away

- WHEN the player sends one agent away
- THEN only that robot glides back and disappears, and its marker is hidden

### Requirement: Robots take the pointer over the gate

A robot standing in front of the gate SHALL receive the pointer before the gate behind it.

#### Scenario: Robot in front of the gate

- WHEN the player clicks a robot drawn over the gate
- THEN the robot is selected and the service window does not open

## Tests without a browser

- Model: 7,224 voxels, 2,212 visible, 18 lights; bounding box; role counts; face cell counts 9 / 9 / 13; both data
  copies byte-identical to the docs copies.
- Looks: every hex per role for unverified, verified and villain; face and light rule per look.
- **Cast:** every round has exactly one stranger, one legit agent and one villain.
- **Sameness:** for any two true roles, the pre-verdict look, face, lights, flame colours, marker colour and walk
  timing are equal; slot assignment is a shuffle independent of role, and over many seeded rounds every role lands in
  every slot.
- Verdicts: pass → verified + gold; disguised fail → villain + red; claimed-nothing fail → unverified + red;
  unavailable → unchanged + silver. The change lands on the next frame, with no intermediate look.
- Flame: 57 cells, 5 levels, mount 1.8 and 9.9 + 1.8y; k, w and heat at a fixed t and seed.
- Marker: 5 cubes of 0.62, pitch 0.6696, base 9.6; colour per state; hidden in paying / settled / dismissed.
- Ring: radii 2.2 / 2.6, 40 segments, #3ee07a 0.85, height 0.03 with no bob.
- Motion: ease 1 − (1 − p)³; walk-in 900 + 450i ms; leave 800 ms; bob 0.12 × sin(2t + x); hidden at p ≤ 0.02.
- Click threshold 6 CSS pixels; selection only while selectable; cursor reset on disappearance.

## How to check the rebuild (by hand)

At 1440 × 900, pixel ratio 1, front start pose (0, 17.5, 123) → (0, 32, 8.5), fov 40. Click the gate, choose the Market
data report.

1. **Stepping out.** Three robots appear at the portal centre and glide out to left, centre and right in front of the
   portal, the later ones taking longer. Compare the motion with `05-robots-stepping-out.png`.
2. **Sameness.** All three are the same grey unverified robot with neutral faces, unlit lights, pale flames and silver
   markers, bobbing slightly out of step. Play two or three rounds: nothing about any robot tells you its role.
   Compare the robot model with `05-robot-front.png` and `05-robot-side.png` (those show the verified colours; compare
   the shape, not the colours).
3. **Marker.** A blocky "!" floats above each head, turning about once every 7 s, in exact silver with no shading.
4. **Select.** Click a robot: a thin green ring on the floor around it that does not bob, as in
   `05-robot-selected.png`; the console logs "agent selected". Click another: the ring moves. Hover a robot in front
   of the gate: pointer cursor, and clicking it never opens the service window.
5. **Leave.** When the round ends, all robots glide back into the portal centre within 0.8 s and vanish, and the
   cursor is back to normal.

The verdict looks (verified, villain, red markers) are proven by tests until verification is wired to the player's
actions; compare them by eye then with `05-verdict-villain-caught.png` and `05-verdict-stranger-failed.png`.

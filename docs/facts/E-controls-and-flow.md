# E — Controls, the round as played, and device requirements

Analyser E, read-only. Every row carries its source: `file:line`, a brief
(`docs/visual-spec/<n>`) or a spec (`openspec/specs/<cap>/spec.md`). Paths are
relative to the repo root; `web/src` is implied for `scene/`, `ui/`, `game/`,
`services/`. Quoted strings are **byte-for-byte from the code**. No setting
value is printed.

**Nothing on screen explains the game.** There is no caption bar, no HUD, no
activity log, no instructions. The four narration texts exist but are written to
`console.info` only (`game-page.ts:658`, `:671`, `:675`, `:740` over
`ui/service-window-maths.ts:105-110`). A player's only cues are the cursor, the
gate's hover light, the portal's colour and the panels themselves. Brief 03b
decision 10 says this is deliberate "until the caption bar exists"
(`ui/service-window.ts:13-15`).

---

## 0. Index

| #   | Section                     | Shortest summary                                                        |
| --- | --------------------------- | ----------------------------------------------------------------------- |
| 1   | Camera: gestures and limits | OrbitControls, 9 hard limits, clamp **after** `update()`                |
| 2   | Clicking                    | two box tests, nearest wins, 6 CSS-px click/drag threshold              |
| 3   | Keyboard                    | Escape everywhere; Tab overridden in 2 of 4 panels, document order in 2 |
| 4   | Touch                       | camera only; one and two fingers; no tap-to-select tested               |
| 5   | A round, step by step       | 13 steps, every on-screen text quoted                                   |
| 6   | The age lock                | 6 states, 7 messages, 5 named waits                                     |
| 7   | Browser and device          | Chrome + wallet extension, WebGL2, 2 breakpoints, no min size stated    |

---

## 1. The camera: every gesture, every limit

### Gestures (all through three 0.187 `OrbitControls`)

| Gesture                            | Does                                              | Source                                                                                                                                                   |
| ---------------------------------- | ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Left mouse drag                    | orbit (rotate)                                    | `scene/game-scene.ts:336` (`MOUSE.ROTATE`)                                                                                                               |
| Middle mouse drag                  | zoom (dolly)                                      | `game-scene.ts:336` (`MOUSE.DOLLY`)                                                                                                                      |
| Right mouse drag                   | pan                                               | `game-scene.ts:336` (`MOUSE.PAN`)                                                                                                                        |
| Wheel / trackpad two-finger scroll | zoom                                              | `controls.enableZoom = true`, `game-scene.ts:333`; `zoomSpeed = 1`, `:331`. The wheel handler is OrbitControls' own — **no wheel listener in this repo** |
| One finger (touch)                 | orbit                                             | `game-scene.ts:337` (`TOUCH.ROTATE`)                                                                                                                     |
| Two fingers (touch)                | zoom **and** pan                                  | `game-scene.ts:337` (`TOUCH.DOLLY_PAN`)                                                                                                                  |
| Keyboard arrows / WASD             | **nothing**                                       | keys off by never calling `listenToKeyEvents` — `game-scene.ts:347-348`                                                                                  |
| Right-click context menu           | suppressed by OrbitControls' own `preventDefault` | noted `scene/gate-pointer.ts:16-19`                                                                                                                      |

Damping on, factor **0.05** (`camera-limits.ts:61`, set at `game-scene.ts:327-328`).
Rotate/zoom/pan speed all **1** (`game-scene.ts:329-331`). `screenSpacePanning`
on (`:335`), `autoRotate` off, `zoomToCursor` off (`:338-339`).
**The camera never moves on its own** — brief 01 decision 2; nothing in
`game-scene.ts` writes the pose outside the frame loop and the one `slide`
clamp.

### Limits, with their numbers

| Limit                    | Value                                                                                                                                                   | Source                                     |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Min zoom distance        | **20** units                                                                                                                                            | `camera-limits.ts:42`, applied `:343`      |
| Max zoom distance        | **400** units                                                                                                                                           | `camera-limits.ts:43`, applied `:344`      |
| Min polar angle          | **0°** (straight down)                                                                                                                                  | `camera-limits.ts:46`                      |
| Max polar angle          | **115°** (looking up), as radians                                                                                                                       | `camera-limits.ts:47`                      |
| Azimuth                  | **unlimited** (±Infinity, full 360°)                                                                                                                    | `game-scene.ts:341-342`                    |
| Camera height floor      | camera **y ≥ 1**                                                                                                                                        | `camera-limits.ts:50`                      |
| Pan radius (focus point) | **60** units from the gate centre, as a circle — the whole x/z vector is scaled, not clamped per axis, because per-axis would reach 84.85 on a diagonal | `camera-limits.ts:53`, `:112-124`          |
| Focus-point height       | **0** to **67.2** (the gate's height)                                                                                                                   | `camera-limits.ts:54-55`, `:127-129`       |
| Near / far plane         | 0.1 / `max(1000, distance × 1.5)`                                                                                                                       | `camera-limits.ts:37-40`, `:135-137`       |
| Field of view            | **40°** vertical, kept on resize                                                                                                                        | `camera-limits.ts:35`, `game-scene.ts:409` |

**The height floor is not a constant and cannot be.** The allowed max polar
angle is recomputed every frame as `acos(clamp((floorY − targetY) / distance,
−1, 1))`, then clamped into 0°–115° (`camera-limits.ts:90-104`). Brief 01 is
explicit that a plain min/max will not do (`docs/visual-spec/01-scene-camera-lighting.md:95`).

### Where the clamp runs relative to `controls.update()`

`runCameraFrame` (`scene/game-scene.ts:241-255`) does, in this order:

1. read the frame, **set `maxPolarAngle` before `update()`** — the controls clamp
   the polar angle inside their own step and read the limit fresh;
2. `controls.update()` — this is where the player's input lands;
3. read again, then **pull the focus point back after `update()`**, by `slide`,
   which moves target and camera by the same delta so hitting the pan edge
   slides to a stop rather than swinging round (`game-scene.ts:496-503`);
4. set the far plane.

The file records that clamping first was the first version and that a by-hand
pan then reached target height 67.5 against a limit of 67.2 and pan radius 60.1
against 60 (`game-scene.ts:236-240`). Called from the frame loop at
`game-scene.ts:529`, before `renderer.render`.

### Start pose

| Item             | Value                         | Source                                                                       |
| ---------------- | ----------------------------- | ---------------------------------------------------------------------------- |
| Camera position  | **(0, 17.5, 123)**            | `camera-limits.ts:31`                                                        |
| Target           | **(0, 32, 8.5)**              | `camera-limits.ts:32`                                                        |
| Vertical fov     | **40°**                       | `camera-limits.ts:35`                                                        |
| Derived distance | ≈ **115.41**                  | `camera-limits.ts:26` (comment); computable by `distanceBetween`, `:171-176` |
| Derived polar    | ≈ **97.22°**                  | `camera-limits.ts:26`                                                        |
| Azimuth          | **0** (square on to the gate) | `camera-limits.ts:26`                                                        |
| Up / zoom        | (0, 1, 0) / 1                 | `game-scene.ts:317-318`                                                      |

**Brief-vs-code, resolved in the code's favour and recorded:** brief 01's
original pose was the three-quarter `(34, 22, 86) → (0, 13, 14)`; it was changed
front-on on 2026-12-05 and _every screenshot the brief ships is still at the old
pose_ (`camera-limits.ts:20-29`, `docs/visual-spec/01-scene-camera-lighting.md:21-23`).

The pose is written to the console on every settle and once at load
(`game-page.ts:80-90`, `:748`) — that is how a by-hand check reads a limit off
the screen.

---

## 2. Clicking: what is hit-tested

Two **box tests**, no invisible meshes, nothing added to the scene
(`scene/gate-pointer.ts:1-11`, `scene/agent-robots.ts:678-707`).

| Target                       | Hit volume                                                                                                                                     | Source                                                       |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| The gate                     | one `Box3`, **504 × 420 voxels × 14 units deep**, centred (0, 33.6, 0) — the whole gate, not just the opening, "a bigger target for newcomers" | `scene/gate-maths.ts:379-396`, built `gate-pointer.ts:44-49` |
| A robot                      | one `Box3` per drawn robot: the body **and the flame** bounding box, extended up to the marker's top when the marker is shown                  | `agent-robots.ts:688-705`                                    |
| The quest marker             | **not its own target** — it only raises the robot's box ceiling (`markerTop`)                                                                  | `agent-robots.ts:693`                                        |
| The selection ring           | never hit-tested                                                                                                                               | absent from `hitBoxes`, `agent-robots.ts:678-707`            |
| A robot hidden at the portal | catches nothing                                                                                                                                | `agent-robots.ts:686`                                        |

**Arbitration.** One decision, made once, so hover and click cannot disagree:
the foreground is offered the pointer first and **the nearer of the two wins**
by distance, not by mere hit (`gate-pointer.ts:191-209`). A robot takes the
click whatever the gate's state is; a busy gate (`'round-running'` or
`'service-window-open'`) reports nothing at all (`gate-pointer.ts:292-305`).
Anything that is not `'free'` is busy (`gate-maths.ts:48-56`).

### The click-travel threshold

**6 CSS pixels**, Euclidean (`Math.hypot`), measured press → release:
`CLICK_THRESHOLD_CSS_PIXELS = 6` in `scene/gate-maths.ts:434`, used by
`isClickRelease` at `:437-439` and called at `gate-pointer.ts:283`. CSS pixels
and not device pixels on purpose — "a dense screen would otherwise make clicks
fussier for no reason the player could see" (`gate-maths.ts:427-433`). **It
suppresses the click, never the orbit** (`gate-pointer.ts:281-285`).

Listeners: `pointermove`, `pointerdown`, `pointerup`, `pointerleave`,
`pointercancel`, all on the canvas beside OrbitControls
(`gate-pointer.ts:314-320`). A cancelled pointer is a release that is not a
click (`:318-319`). Cursor becomes `'pointer'` over gate-when-free or over a
robot, decided in one place so neither undoes the other
(`gate-pointer.ts:220-222`); it survives only because nothing sets
`controls.cursorStyle` (`gate-pointer.ts:20-25`, guarded by
`scene/game-scene.source.test.ts`).

**No hover highlight on a robot** — cursor only, decision 6
(`gate-pointer.ts:233`).

**Selecting a robot that is still walking does nothing.** `flow.select` returns
early unless `scene.hasArrived(id)` (`ui/agent-card-flow.ts:338-340`,
`game-page.ts:360`, `agent-robots.ts:882-889`).

Backdrop click on the service window needs **both ends outside** — a drag from
dim to window leaves it open, the same press-and-release reasoning
(`ui/service-window.ts:322-338`).

---

## 3. Keyboard

### Escape

| Panel          | Escape                                                                                                   | Source                                |
| -------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| Service window | closes, reason `'escape'`, `preventDefault()` called                                                     | `ui/service-window.ts:306-314`        |
| Agent card     | hides the card; **the agent stays**                                                                      | `ui/agent-card.ts:234-239`, `:37-38`  |
| Delivery panel | closes; round, robots and paid card all stay                                                             | `ui/delivery-panel.ts:432-436`, `:65` |
| Age-lock area  | no Escape of its own — it lives inside the service window, so the window's Escape closes the whole thing | no `keydown` in `ui/age-lock.ts`      |

All three install `keydown`; the window and the panel use **capture on
`document`** so Escape is answered wherever focus is
(`service-window.ts:483`, `delivery-panel.ts:570`), the card a plain document
listener (`agent-card.ts:419`).

### Tab, per panel

| Panel              | Trapped?                      | Order                                                                                                                                                                                           | Document order or overridden?                                                                                               | Source                                                                  |
| ------------------ | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| **Service window** | yes                           | the four cards in reading order, **the age-lock area's live controls spliced in right after the shop card**, then the × last; wraps                                                             | **overridden** — the × sits in the header and so comes _earlier_ in the document, which would make the first Tab land on it | `ui/service-window.ts:227-280`, `:291-304`, `:316-320`                  |
| **Age-lock area**  | — (part of the window's ring) | its buttons in document order, rebuilt whenever they change (`onControlsChanged` → `rebuildRing`)                                                                                               | document order within the area                                                                                              | `ui/age-lock.ts:56-59`, `:225-233`; `service-window.ts:267-280`         |
| **Delivery panel** | yes                           | everything focusable in **document order** = proof-block links and Copy, then footer buttons (Try again / Download / Finish round), then the × ; wraps                                          | **document order kept** — the brief names none, and the × is _last in the document_ and placed top-right by CSS             | `ui/delivery-panel.ts:157-163`, `:439-464`, `:555-559`                  |
| **Agent card**     | **no trap at all**            | nothing is intercepted, so the browser's own order applies. The card's DOM is `tail, head(heading, pill, chip, **close**), body, actions` — so **× is reached before Verify / Pay / Send away** | document order, un-overridden                                                                                               | `ui/agent-card.ts:221`, and `onKeyDown` handles only Escape, `:234-239` |

Focus on open: the window focuses the dialog itself with `tabIndex = -1` and no
ring, "because the window was opened with the mouse — a ring on a mouse open
reads as a selection" (`service-window.ts:392-394`, `:490`); the delivery panel
focuses its heading, also `tabIndex = -1` and out of the ring
(`delivery-panel.ts:528-530`, `:575`); the agent card **deliberately does not
move focus into itself** (`agent-card.ts:420`). All three restore focus to
whatever had it on close (`service-window.ts:361-365`,
`delivery-panel.ts:492-497`).

A re-render that removes the focused control re-finds the same `data-kind` or
falls back to the card root — never the page body (`agent-card.ts:246-252`,
`:345-354`).

### The `×` close buttons

| Panel          | Accessible name                                                                                                            | Icon                         | Source                                                               |
| -------------- | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | -------------------------------------------------------------------- |
| Service window | `"Close without choosing"`                                                                                                 | 18 px, stroke 1.8, two paths | `ui/service-window-maths.ts:95`, `service-window.ts:134-143`, `:406` |
| Agent card     | `"Close"`                                                                                                                  | 16-unit box, stroke 1.8      | `ui/agent-card.ts:77`, `:118`, `:209`                                |
| Delivery panel | `"Close the report"` — the brief gave the × no name, and "a control with no name is unusable by anybody not looking at it" | 18 px, stroke 1.8            | `ui/delivery-panel-view.ts:29-41`, `delivery-panel.ts:532-536`       |
| Age-lock area  | none — it closes with **Not now**, a labelled button                                                                       | —                            | `ui/age-lock-maths.ts:94`                                            |

Coming-soon cards are **not `disabled`**: they keep focus and clickability so
they can answer, because "a disabled button says nothing and cannot be reached
by the keyboard at all" (`service-window.ts:191-197`).

---

## 4. Touch

| Supported                                                                                                                                                                                                           | Source                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| One finger → orbit; two fingers → zoom and pan                                                                                                                                                                      | `game-scene.ts:337`               |
| A tap is a `pointerup` within 6 CSS px of the `pointerdown`, so **tap-to-click on the gate and on a robot works by the same code path as the mouse** — pointer events, not mouse events (`gate-pointer.ts:314-320`) | `gate-pointer.ts:271-306`         |
| `touchmove` over any panel is stopped from travelling (never `preventDefault`, so the panel still scrolls)                                                                                                          | `ui/scroll-guard.ts:27`, `:42-46` |
| `pointercancel` (a gesture the browser takes over) is treated as a non-click and clears the hover                                                                                                                   | `gate-pointer.ts:318-320`         |

**Not supported / unconfirmed:** no pinch beyond OrbitControls' own
`DOLLY_PAN`; no long-press, double-tap, swipe or gesture of this project's own —
nothing in `web/src` registers a `touchstart`/`gesturestart` listener (grep:
only `touchmove` in `scroll-guard.ts`). **Unconfirmed:** whether the whole flow
is usable on a touch device at all — no brief, spec or handoff entry claims a
by-hand touch round, and `docs/visual-spec/*` check procedures are all
mouse-at-1440×900.

---

## 5. A round as the player experiences it

Fixed order, six steps plus a finished state: _request, choose a service, pick
an agent, verify, pay, receive_ (`openspec/specs/round-steps/spec.md:11-14`,
`:27-29`). The runtime refuses anything out of order
(`game-page.ts:693-705`).

### 1 — First load

Full-window canvas on `#14171f`, the grid floor, the torii gate, the green
portal wall. No text, no panel, no scrollbars
(`web/index.html` inline style; `game-scene.ts:303-313`;
`openspec/specs/game-scene/spec.md` "First load"). Portal **green** `#3ee07a`
while free (`gate-maths.ts:198`, `:256-262`). The pose line goes to the console
(`game-page.ts:748`).

Pointer over the gate: cursor `pointer` and the hover light eases to **2500 cd**
over ≈125 ms (`camera-limits.ts:64`, `:162-168`; `gate-maths.ts:408-410`).

### 2 — Click the gate → the service window opens

The scene reports the click and forms no opinion; the page opens the window and
sets the gate to `'service-window-open'`, which turns the light and the cursor
off **without the pointer moving** (`game-page.ts:189-192`, `:656-662`;
`game-scene.ts:549-557`). The portal **stays green** — amber means a round is
running, and a window standing open is a question, not a round
(`gate-maths.ts:239-243`).

### 3 — The service window

| Element      | Exact text                                                                          | Source                          |
| ------------ | ----------------------------------------------------------------------------------- | ------------------------------- |
| Title (`h2`) | `"Choose a service"`                                                                | `ui/service-window-maths.ts:92` |
| Subline      | `"Agents step out of the gate to offer it. Your agent checks them before you pay."` | `:93-94`                        |
| × label      | `"Close without choosing"`                                                          | `:95`                           |
| Pill         | `"Coming soon"`                                                                     | `:96`                           |

Four cards, row-major (`game/services.ts:102-137`):

| Card                    | Description                                               | Facts row                                                               | State                                                        |
| ----------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------ |
| `"Market data report"`  | `"A JSON report of today's prices, delivered instantly."` | `"from"` + `"0.25 EUDemo"` · `"Instant"` · `"3"` + `"agents available"` | available                                                    |
| `"Product order"`       | `"A physical item, shipped to you."`                      | `"Coming soon"` · `"Ships in 3 days"`                                   | coming soon                                                  |
| `"Age-restricted shop"` | `"Buy age-restricted goods, 18+ verified privately."`     | `"18+"` · `"Prove I'm 18+"`                                             | **locked**, not coming soon (`ui/age-lock.ts:93-96`, `:185`) |
| `"Travel booking"`      | `"An agent books your train or hotel."`                   | `"Coming soon"` · `"Bookings open later"`                               | coming soon                                                  |

Price formatting: `formatAtomicAmount('250000', 6)` → `"0.25"`; never trimmed
past two decimals, so `1000000` → `"1.00"`; no thousands separators; throws on a
non-digit string (`ui/service-window-maths.ts:132-155`).
Count: `"3 agents available"` / `"1 agent available"` (`:158-164`).
A card's screen-reader name repeats the whole thing in prose:
e.g. `"<name>. <description> From 0.25 EUDemo, Instant, 3 agents available."`
(`:212-231`).

**Hide / close routes.** × (`'close-button'`), a full click on the backdrop
(`'backdrop'`), Escape (`'escape'`), or choosing (`'chosen'`)
(`ui/service-window.ts:43`). The first three hand the gate back to `'free'` and
log `"Closed without choosing a service."`; a choice does not, because the
choice turns the gate amber (`game-page.ts:666-673`).
Pressing a coming-soon card: the window **stays open** and the page logs
`"<name>: Not available yet."` — the player is told nothing on screen
(`service-window.ts:459-465`, `service-window-maths.ts:109`,
`game-page.ts:739-741`).

### 4 — Pick the Market data report

Logged `"You asked for: Market data report. Looking for agents…"`
(`service-window-maths.ts:108`, `game-page.ts:675`). The window closes first,
then: the cast plan is built (one legit, one villain, one stranger, in a
shuffled slot order, sized from the service's own `agentCount` — it **throws**
rather than send the wrong number), `requestRound()`, `chooseService(id)`, three
`agentArrives`, and the gate goes **`'round-running'`** → portal **amber
`#f5b041`** (`game-page.ts:674-737`; `gate-maths.ts:199`).

### 5 — Three robots arrive

They step out of the portal on the scene's one clock: walk-in
**900 ms + 450 ms per slot** (`scene/agent-maths.ts:174-177`), bob amplitude
0.12 units at rate 2 (`:214-215`), a quest marker above, hidden at the portal
below eased progress 0.02 (`:189-191`). Leaving takes **800 ms** (`:182`). No
card may open while a robot is still arriving (`agent-card-flow.ts:338`).

### 6 — Select one → the agent card

Clicking a robot lights its ring in the scene itself ("a selection has to show
whether or not anybody is listening here") and then tells the page
(`game-scene.ts:461-466`). The card opens beside the robot, follows it every
frame, and **hides rather than parking** when the robot has no anchor
(`game-page.ts:289-306`, `agent-card.ts:443-453`).

Card, state `arrived` — identical for every agent **but its position word and
its price** (`ui/agent-card-view.ts:366-421`):

| Slot      | Pill                   | Title     | Sub line                          | Body                                                                                                             | Buttons                             |
| --------- | ---------------------- | --------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| 0 / 1 / 2 | `"UNVERIFIED"` (amber) | `"Agent"` | `"left"` / `"centre"` / `"right"` | label `"Offers"`; `Service` = `"Market data report"`, `Price` = `"0.25 EUDemo"`; hint `"Verify before you pay."` | `"Verify"` (primary), `"Send away"` |

Accessible name before a verdict: `"Agent, left"` etc. (`:385-386`).

### 7 — Verify

State `checking`: pill `"CHECKING"` (amber), label `"Checking on chain"`, one
row `"Checking the agent's record…"`, and **no buttons at all** — nothing may be
done to an agent mid-check (`agent-card-view.ts:423-434`).
Held for **at least 1200 ms** from the press, because an agent that claimed
nothing is decided without the registry being asked and would otherwise answer
measurably faster (`ui/agent-card-maths.ts:74`, `agent-card-flow.ts:16-20`).

### 8 — The verdicts

Four rows, always these labels, mapped from the registry's seven booleans
(`ui/agent-card-verdict.ts:104-115`):

1. `"Listed in the Agent Registry"`
2. `"Owner's identity verified"`
3. `"Agent Card matches the chain"`
4. `"Agent is active"`

Row words for a screen reader: `"passed"`, `"failed"`, `"not checked"`,
`"checking"` (`:125-130`). Tally line `"7 of 7 checks passed"`, shown **only**
when the answer carries more than four checks (`:207-212`).

| Outcome                   | Pill                          | Title                | Sub line                            | Reason line                                                               | Buttons                                                                                                                    |
| ------------------------- | ----------------------------- | -------------------- | ----------------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| passed                    | `"VERIFIED"` (green)          | `"Agent #<tokenId>"` | `"Listed in the Agent Registry"`    | —                                                                         | `"Pay 0.25 EUDemo"` (primary), `"Send away"`                                                                               |
| failed, had claimed an id | `"FAILED"` (red)              | `"Impostor"`         | `"Claims to be #<tokenId>"` or none | `"Its Agent Card doesn't match its record on the chain."`                 | `"Pay 0.25 EUDemo"` **disabled**, note `"payment blocked"`, tooltip `"Payment needs a passed verification"`; `"Send away"` |
| failed, claimed nothing   | `"FAILED"` (red)              | `"Unknown agent"`    | `"not in the Agent Registry"`       | `"This agent isn't in the Agent Registry, so nobody vouches for it."`     | same as above                                                                                                              |
| could not be run          | `"CHECK UNAVAILABLE"` (muted) | `"Agent"`            | the position word                   | `"We couldn't reach the chain to check this agent. Nothing was decided."` | `"Try again"`, `"Send away"`                                                                                               |
| refused (phase `refused`) | `"REFUSED"` (red)             | as the reveal        | as the reveal                       | as the reveal                                                             | blocked Pay, `"Send away"`                                                                                                 |

Sources: `agent-card-view.ts:68-101`, `:438-477`, `:621-635`;
`agent-card-verdict.ts:67-71`. A failed card also turns its own border red
(`agent-card-view.ts:474`). The reveal is decided from **claimed + pass/fail**
and never from the answer's role field (`agent-card-verdict.ts:30-59`).

### 9 — Pay → the payment states

The amount paid is the **agent's own offer**, read from `offers`, and the server
checks it against its own price so an undercutting villain never settles
(`game-page.ts:445-462`).

| Phase                  | Pill                                                            | Line shown                                                                  | Buttons                                                                              | Source                                   |
| ---------------------- | --------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------- |
| `paying`               | `"PAYING"` (amber) + blinking dot                               | `"Paying 0.25 EUDemo · waiting for the chain…"`                             | `"Paying…"` disabled only — **no Send away while money is in flight**                | `agent-card-view.ts:126-128`, `:489-508` |
| `payment-pending`      | `"PAYMENT PENDING"` (amber)                                     | `"Payment sent, waiting for the chain to confirm it."` + `"View payment ↗"` | `"Check again"`                                                                      | `:93`, `:510-522`                        |
| `payment-unsure`       | `"PAYMENT PENDING"` (amber)                                     | `"<reason>. Check again before paying again."`                              | `"Check again"` — **never a Retry**, because paying again is how somebody pays twice | `:138-141`, `:524-535`                   |
| `payment-failed`       | `"VERIFIED"` (green) — the check held, only the payment did not | `"Payment failed: <reason>. You can try again."`                            | `"Retry · 0.25 EUDemo"` (primary), `"Send away"`                                     | `:247-250`, `:537-559`                   |
| `paid-delivering`      | `"PAID"` (green) + dot                                          | `"Paid · getting your report…"`                                             | `"Send away"`                                                                        | `:95`, `:575-581`                        |
| `paid-delivery-failed` | `"PAID"` (green)                                                | `"Paid · the report hasn't arrived yet."`                                   | `"Try again"`, `"Send away"`                                                         | `:96`, `:584-600`                        |
| `paid-delivered`       | `"PAID"` (green)                                                | `"Paid · report delivered"` + `"View payment ↗"`                            | `"Open report"` (primary), `"Send away"`                                             | `:94`, `:109`, `:604-618`                |

The explorer link is `null` unless the transaction is 64 hex characters, "because
a link the explorer cannot resolve sends the player looking and never tells them
we have nothing to show" (`agent-card-view.ts:200-207`, `:280-283`;
`ui/explorer-link.ts`). Opened `target="_blank"` with
`rel="noopener noreferrer"` (`agent-card.ts:321-331`).

### 10 — Open report → the delivery panel

Nothing pops open by itself — "delivery never pops a panel over the scene"; the
report arriving puts `"Open report"` on the card and the player decides
(`agent-card-view.ts:103-109`, `ui/delivery-panel.ts:1-8`). The panel is handed
a **snapshot** and owns it, so finishing the round cannot blank what is being
read (`delivery-panel.ts:16-22`, `game-page.ts:506-519`).

| Element        | Exact text                                                                                                                | Source                                                           |
| -------------- | ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Heading        | the service's own name, `"Market data report"`                                                                            | `delivery-panel-view.ts:218-221`, `delivery-panel.ts:525`        |
| Pill           | `"DELIVERED"`                                                                                                             | `delivery-panel-view.ts:20`                                      |
| Proof labels   | `"Paid"`, `"Transaction"`, `"Delivered by"`, `"Order"`                                                                    | `:44-49`                                                         |
| Proof values   | `"0.25 EUDemo"` · shortened hash `6…4` with `"View payment ↗"` · `"Agent #<tokenId>"` · the order reference with `"Copy"` | `:91-165`; shortening `ui/delivery-panel-maths.ts:57-61`         |
| Loading        | `"Loading your report…"` + blinking dot                                                                                   | `:21`, `:275-281`                                                |
| Could not load | `"We couldn't load the report. Your payment is safe."`                                                                    | `:22`, `:283-289`                                                |
| Buttons        | `"Download report (.json)"`, `"Finish round"` (primary), `"Close the report"`; `"Try again"` added only on could-not-load | `:23-27`, `:270-296`                                             |
| After download | the label becomes `"Downloaded ✓"` for **1500 ms**, then back                                                             | `:24`, `delivery-panel.ts:347-369`, `delivery-panel-maths.ts:48` |
| After copy     | `"Copied ✓"` for the same 1500 ms                                                                                         | `:41`, `delivery-panel.ts:238-252`                               |

A proof line whose value is missing is **left out entirely** — "a proof that
invents a value is worse than a shorter proof" (`delivery-panel-view.ts:167-181`).
Download is an `<a href>` with **no `download` attribute**, because that is
ignored cross-origin; the server's `content-disposition` names the file
(`delivery-panel.ts:288-301`). Download and Finish round are on **every** row,
loading included (`delivery-panel-view.ts:262-269`). The report is untrusted
text from the selling agent and is rendered into nodes by
`delivery-panel-markdown.ts` — never `innerHTML` (`delivery-panel.ts:23-26`).
Copy falls back to selecting the reference when `navigator.clipboard` is absent
or refused, and the label changes only on a real success
(`delivery-panel.ts:214-263`).

### 11 — Finish round

The **only** thing on the game page that ends a round
(`game-page.ts:24-27`, `:506-519`). Order: ask the runtime **first**; on a
refusal the reason appears in the panel's refusal line and **nothing closes**,
because ending is all-or-none; on acceptance the panel closes
(`delivery-panel.ts:402-425`, `:56-57`). Finishing then clears the card
(`flow.reset()`) and sends the whole cast home — they stay in the list while
they glide back over 800 ms rather than vanishing
(`game-page.ts:228-236`, `:259-280`).

### 12 — Send away

Removes the agent from the cast rather than flagging it; its robot "leaves
because it is gone rather than because it holds a state saying so". Keeping it
flagged is what had an agent resurrected and replaying its exit
(`game-page.ts:384-402`, `game/cast.ts` quoted there). Not offered in
`checking`, `paying`, `payment-pending` or `payment-unsure`
(`agent-card-view.ts:432`, `:497`, `:520`, `:534`).

### 13 — Hide / close the card

× (`'close-button'`) or Escape (`'escape'`). **The agent stays; only the card
goes**, and with it the selection ring (`agent-card.ts:37-38`, `:52-53`,
`agent-card-flow.ts:345-355`). Logged
`"card hidden for <id> by <reason>"` (`game-page.ts:337-340`).

---

## 6. The age lock, step by step

Six states, one per row of brief 11's table, all from one pure function over one
snapshot (`ui/age-lock-view.ts:216-269`). The area expands **inside** the
service window, in the shop card's own grid cell, as a _sibling_ of the card —
because the card is a `<button>` and a button may not contain buttons, which
would break the Tab order (`ui/age-lock.ts:11-17`).

### The locked card and its pill

| Element         | Exact text                                                                           | Source                            |
| --------------- | ------------------------------------------------------------------------------------ | --------------------------------- |
| Name            | `"Age-restricted shop"`                                                              | `ui/age-lock-maths.ts:75`         |
| Body            | `"Prove you're over 18 to open it."`                                                 | `:76`                             |
| Pill            | `"18+"` (amber)                                                                      | `:77`, tone `age-lock-view.ts:89` |
| Facts note      | `"Prove I'm 18+"` — on the locked state only, because the card itself is the control | `age-lock.ts:183-185`             |
| `aria-label`    | `"Age-restricted shop. Prove you're over 18 to open it. Prove I'm 18+"`              | `age-lock.ts:186-191`             |
| `aria-expanded` | `"false"` locked, `"true"` otherwise                                                 | `age-lock.ts:192`                 |

**The first press expands and nothing else** — `ageFlow.open()` starts the proof
library downloading, calls no route, mints no session and spends nothing
(`game-page.ts:629-640`, `services/age-flow.ts:314-329`).

### Explaining (expanded, idle)

Body, byte-for-byte (`age-lock-maths.ts:80-81`):

> `"This shop is for adults. Your Concordium wallet can prove you're over 18 without sharing your birthdate or any other detail: only a yes, checked by a zero-knowledge proof and recorded on chain."`

Buttons: `"Connect wallet"` (primary) + `"Not now"` when not connected;
`"Prove I'm 18+"` (primary) + `"Not now"` once connected
(`age-lock-view.ts:222-234`, labels `age-lock-maths.ts:91-94`).

### Connect wallet

State `connecting`, body `"Approve the connection in your wallet…"`, blinking
dot, **no buttons** (`age-lock-maths.ts:83`, `age-lock-view.ts:235-247`).
Order: ability → `connected()` → `connect()`, and **nothing is asked of the
server**, so a declined connection costs nothing
(`age-flow.ts:331-369`, `:226-232`).

### The five named waits

In order, each its own line, none blank (`ui/age-lock-maths.ts:147-154`):

| Step         | Line                                                            |
| ------------ | --------------------------------------------------------------- |
| `preparing`  | `"Getting ready…"`                                              |
| `connecting` | `"Approve the connection in your wallet…"`                      |
| `recording`  | `"Recording the request on chain… this takes several seconds."` |
| `wallet`     | `"Approve the request in your wallet…"`                         |
| `checking`   | `"Checking your proof…"`                                        |

The sequence is `preparing → connecting → recording → wallet → checking`
(`age-flow.ts:371-476`); `preparing` is shown even when the library is already
cached, "so the sequence a player sees is the same every time"
(`age-flow.ts:376-378`). Connecting is deliberately **before** `recording`,
because a check begun against an unconnected wallet pays for an anchor and then
waits for a prompt that never opens — found by hand on 2026-12-04 at the cost of
an anchor (`age-flow.ts:402-405`, `services/wallet.ts:58-76`). Cancel is offered
up to and including `wallet` and not after (`age-flow.ts:107-112`) — but **the
player-facing card offers no Cancel; only the dev harness does**
(`age-lock-view.ts:155-161`).

### Every outcome line

All seven messages (`ui/age-lock-maths.ts:114-123`), with which cause produces
each and whether `"Try again"` is offered (`age-lock-view.ts:155-187`):

| Line                                                                                                                        | From                                                                                                                                                    | Try again                                                                                      |
| --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `"Install Concordium Wallet for Web, then try again."`                                                                      | `wallet-absent`                                                                                                                                         | yes, **plus** a link `"Get Concordium Wallet for Web ↗"` → `https://www.concordium.com/wallet` |
| `"Update Concordium Wallet for Web, then try again."`                                                                       | `wallet-too-old`                                                                                                                                        | yes                                                                                            |
| `"Close the open wallet window, then try again."`                                                                           | `prompt-open`                                                                                                                                           | yes                                                                                            |
| `"The wallet didn't connect. Nothing was shared."`                                                                          | `connect-declined`, `connect-no-answer`                                                                                                                 | yes                                                                                            |
| `"Your wallet didn't share a proof, so the shop stays locked. Nothing was shared."`                                         | `proof-declined` (**no** Try again — it was a choice) and `proof-no-answer` (**yes** — a fault)                                                         | split                                                                                          |
| `"The proof your wallet shared didn't pass the 18+ check, so the shop stays locked. It held no birthdate or other detail."` | the server's **`failed`** outcome                                                                                                                       | **no**                                                                                         |
| `"We couldn't complete the check. Nothing was decided."`                                                                    | `unavailable`, `library`, `begin-refused`, `begin-unreachable`, `judge-unreadable`, `judge-unreachable`, **and a pass the gate then reports as locked** | yes                                                                                            |

The `failed` row was added on 2026-12-07 because the brief's six did not cover
the server judging a proof that _was_ shared and finding it did not hold
(`age-lock-maths.ts:100-112`). `cancelled` collapses to the locked card rather
than inventing a sentence for a control that is not there
(`age-lock-view.ts:156-161`). **None of these is a wallet's or a server's own
words** — the far side's sentence rides on `detail` and is shown only by the
harness (`age-lock-maths.ts:110-112`, `age-flow.ts:31-38`).

### The shortened account in the header

`4JPY…CsG` shape: **first four + `…` + last four**, placed between the heading
and the ×, hidden until there is one, `aria-label` `"Wallet connected"`
(`ui/age-lock-maths.ts:45-46`, `:62-70`, `:97`;
`ui/service-window.ts:411-421`, `:282-289`). It is read by
`getMostRecentlySelectedAccount`, which shows no prompt
(`services/wallet.ts:234-246`). The whole account is never rendered
(`age-lock-maths.ts:56-61`).

### The unlocked card

| Element | Exact text                                 | Source                        |
| ------- | ------------------------------------------ | ----------------------------- |
| Pill    | `"UNLOCKED · 18+ VERIFIED"` (green)        | `age-lock-maths.ts:86`        |
| Body    | `"Age proven · request recorded on chain"` | `:87`                         |
| Link    | `"<shortened hash> View record ↗"`         | `:88`, `age-lock.ts:204-209`  |
| Then    | `"Coming soon"`                            | `:89`, `age-lock-view.ts:206` |
| Buttons | none                                       | `age-lock-view.ts:198`        |

The transaction is the **request** anchor and is never called the audit anchor
(`age-lock-maths.ts:85`, `openspec/specs/age-lock/spec.md:98-105`). A pass whose
transaction is not 64 hex characters **unlocks with no link** rather than linking
to nothing (`age-lock-view.ts:199-205`). A pass that the gate then reports
`locked` shows the unavailable message instead — the server stays the authority
(`age-lock-view.ts:248-257`).

### Relock on reload

| Fact                                                                                                                                                                                                                                         | Source                                                                                             |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Unlocked lasts for the page session; **reload locks again**                                                                                                                                                                                  | `docs/visual-spec/11-age-lock.md:54`, `:179`; `openspec/specs/age-lock/spec.md:98-105`, `:129-131` |
| Mechanically: `ageExpanded = false` and `ageAccount = null` are plain module state, the flow starts `{ step: 'ready' }`, and **nothing in `web/src` or `server/src` writes `localStorage`, `sessionStorage` or a cookie** (verified by grep) | `game-page.ts:576-579`, `age-flow.ts:249`                                                          |
| No connection is requested on load — the flow is idle until a control is pressed                                                                                                                                                             | `game-page.ts:561-566`, `openspec/specs/age-lock/spec.md:129-131`                                  |

---

## 7. Browser and device requirements

| Requirement                             | Detail                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Source                                                                                                                                                                          |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Browser for the age lock                | **Chrome** with Concordium Wallet for Web, the extension connected to **testnet** in its Network Settings                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `docs/visual-spec/11-age-lock.md:153`, `docs/handoff/concordium.md:295`, `docs/handoff/next.md:215`                                                                             |
| The exact API the wallet must provide   | **`requestVerifiablePresentationV1`** must be a function on the injected provider. Checked by _looking_, never by calling, so a player is not shown a prompt to answer a question about their own software. Confirmed present by hand 2026-12-03                                                                                                                                                                                                                                                                                                           | `services/wallet.ts:206-219`, `:284-288`                                                                                                                                        |
| Also used from the provider             | `requestAccounts()` (connect) and `getMostRecentlySelectedAccount()` (account, no prompt)                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `wallet.ts:261`, `:242`                                                                                                                                                         |
| Provider discovery                      | `detectConcordiumProvider` from `@concordium/browser-wallet-api-helpers` 3.3.0, waiting on `concordium#initialized`, **2000 ms**; a rejection is read as "no wallet"                                                                                                                                                                                                                                                                                                                                                                                       | `wallet.ts:124-132`, `:196-204`                                                                                                                                                 |
| Prompt patience                         | **180 000 ms** (a person is reading)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `wallet.ts:135`                                                                                                                                                                 |
| Missing extension                       | answer `absent` → `"Install Concordium Wallet for Web, then try again."` + install link. Never an age verdict                                                                                                                                                                                                                                                                                                                                                                                                                                              | `wallet.ts:226-232`, `age-lock-view.ts:165`                                                                                                                                     |
| 3D requirement                          | `WebGLRenderer` from **three 0.187.0** (`web/package.json:20`); the grid's shader uses screen-space derivatives `dFdx`/`dFdy`, "built into WebGL2" → **WebGL2**                                                                                                                                                                                                                                                                                                                                                                                            | `scene/game-scene.ts:286-290`, `docs/visual-spec/02-grid.md:81`                                                                                                                 |
| **If WebGL is missing**                 | **Nothing graceful happens, and this is a gap.** `createGameScene` is called at `game-page.ts:185` with no `try`/`catch`; a renderer that cannot get a context throws, the module stops there, and the service window, the card, the panel and the age lock are never built. The player gets a bare `#14171f` page (the colour is in `index.html`'s inline style, so it is already painted). No feature-detection, no message, no `noscript`, no fallback exists anywhere in `web/src` (grep: no `isWebGLAvailable`, no `webglcontextlost`, no `noscript`) | `game-page.ts:132-136`, `:185`; `web/index.html`                                                                                                                                |
| Minimum screen size                     | **none is stated anywhere** — a gap. No brief, spec or handoff file names one; `docs/visual-spec/*` all check at **1440 × 900, pixel ratio 1** (e.g. `01-scene-camera-lighting.md:6`, `03b-service-window.md:11`)                                                                                                                                                                                                                                                                                                                                          |
| Breakpoint 1 — **760 px**               | at `max-width: 760px` the service window's 2 × 2 grid becomes **one column**. A `@media` query cannot read `var()`, so this is the one figure typed in the stylesheet, pinned to the module by a source test                                                                                                                                                                                                                                                                                                                                               | `ui/service-window-maths.ts:61-67`, `ui/service-window.css:346-352`, `ui/service-window.source.test.ts:69-76`                                                                   |
| Breakpoint 2 — **900 px**               | under `width < 900px` the delivery panel stops being 440 px wide and becomes full width less a **16 px** gap each side                                                                                                                                                                                                                                                                                                                                                                                                                                     | `ui/delivery-panel-maths.ts:16`, `:25`, `:35`; `ui/delivery-panel.css:69-76`; `docs/visual-spec/10-delivery-panel.md:51`                                                        |
| Between 760 and 900                     | at 900 px wide the window is ≈ 799 px and **still 2 × 2**; the facts row may cut its last item with an ellipsis (`text-overflow: ellipsis`)                                                                                                                                                                                                                                                                                                                                                                                                                | `service-window-maths.ts:63-66`, `docs/visual-spec/03b-service-window.md:82`, `service-window.css:219-220`, `:263-264`                                                          |
| Short viewports                         | the window is capped at `100dvh − 156 px` (16 top/sides + 140 kept free at the bottom) and scrolls inside itself                                                                                                                                                                                                                                                                                                                                                                                                                                           | `ui/service-window-maths.ts:27-38`, `service-window.css:41-42`                                                                                                                  |
| Delivery panel on a short viewport      | the footer is its own non-shrinking block and only the report scrolls — added because a player reported Download and Finish round off the bottom of the screen                                                                                                                                                                                                                                                                                                                                                                                             | `delivery-panel.ts:547-552`, `delivery-panel.css:196-215`                                                                                                                       |
| What becomes unusable on a small screen | **Unconfirmed, and nothing guards it.** The agent card is a fixed **300 px** wide and is kept 16 px off every edge by `placeCard`, so on a very narrow viewport it covers most of the scene; no rule drops or restyles it. The 3D view itself has no minimum                                                                                                                                                                                                                                                                                               | `ui/agent-card-maths.ts:24`, `:27`; `ui/agent-card.css` has no width media query (grep: only `prefers-reduced-motion`)                                                          |
| devicePixelRatio                        | clamped to **1 – 1.5**; anything non-finite falls back to **1**, never to a guess. Reapplied on every resize. Reason: "a dense screen renders four times the pixels for a difference few would see, and a continuous frame loop pays for it every frame"                                                                                                                                                                                                                                                                                                   | `scene/camera-limits.ts:57-58`, `:139-152`; applied `game-scene.ts:404`; spec `openspec/specs/game-scene/spec.md:138-144`                                                       |
| Resize                                  | taken on the **next frame**, not per event, so a burst does not rebuild the drawing buffer once per event; vertical fov kept, only the aspect changes, so a wider window shows more at the sides                                                                                                                                                                                                                                                                                                                                                           | `game-scene.ts:400-411`, `:509-512`, `:543-547`; listener `game-page.ts:744-746`                                                                                                |
| `prefers-reduced-motion: reduce`        | every animation drops to **1 ms** — 1 and not 0, so a `transitionend` still fires and nothing waiting on one can hang. Honoured by the window, the card and the age lock                                                                                                                                                                                                                                                                                                                                                                                   | `service-window-maths.ts:50-56`, `service-window.css:354`, `agent-card.css:307`, `:406`, `age-lock.css:143`; the card also reads `matchMedia` directly, `agent-card.ts:189-192` |
| Fonts                                   | Inter 400/600 and JetBrains Mono 400/700, **bundled** via `@fontsource`, not fetched from a CDN                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `ui/service-window.ts:18-21`, `ui/agent-card.ts:20-21`                                                                                                                          |
| Favicon                                 | one SVG at `/favicon.svg`, named by **both** pages so neither 404s                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `web/index.html`, `web/dev.html`, `openspec/specs/page-chrome/spec.md`                                                                                                          |

### Addresses, and the one-port consequence

| Fact                                                                                                                                                                                                                                                                                                                                                                                                                           | Source                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| The game is at **`/`** (`index.html` → `src/game-page.ts`); `game.html`, `main.ts` and their placeholder are gone                                                                                                                                                                                                                                                                                                              | `web/index.html`, `docs/HANDOFF.md:30-32`                                                                        |
| The dev harness is at **`/dev.html?dev-round`**. `dev.html` is a deliberately empty document, so "the page stays empty without the marker" is true by the document rather than by code. The marker string is `'dev-round'`                                                                                                                                                                                                     | `web/dev.html`, `web/src/dev/round-page.ts:66`, `docs/HANDOFF.md:32-35`, `openspec/specs/dev-round-page/spec.md` |
| `?dev-round` on the root does nothing — nothing on the game page reads it                                                                                                                                                                                                                                                                                                                                                      | `docs/HANDOFF.md:34-35`                                                                                          |
| **`vite preview` and the dev server share one pinned port and therefore cannot run at once.** Both are `port: 5173, strictPort: true` — the server allows exactly one origin (`WEB_ORIGIN`), and Vite's defaults (next free port for `dev`, 4173 for `preview`) would each be a second origin the server refuses, failing as CORS with a port number as the only clue. `strictPort` makes it a loud failure at startup instead | `web/vite.config.ts:24-44` (the comment at `:36-42` states the consequence verbatim), `docs/HANDOFF.md:35-37`    |
| The production build ships **both** pages, but `dev.html` ships empty: `dev-page.ts` imports the harness behind `import.meta.env.DEV`, which a production build replaces with `false`                                                                                                                                                                                                                                          | `web/vite.config.ts:10-21`, `web/src/dev-page.ts:1-11`                                                           |

---

## 8. Contradictions and gaps found

1. **Brief 01's start pose vs the code.** The brief's decision 1 names
   `(0, 17.5, 123) → (0, 32, 8.5)` _and_ says every screenshot it ships was
   captured at the superseded three-quarter pose `(34, 22, 86) → (0, 13, 14)`
   (`docs/visual-spec/01-scene-camera-lighting.md:21-23`). The code is the new
   pose (`camera-limits.ts:31-32`). So the reference images do not match the
   first frame — recorded in the brief, not a live disagreement.
2. **Brief 01 was measured on three 0.169; the code runs 0.187.** The brief
   itself asks for 0.169 "or report the installed one"
   (`docs/visual-spec/01-scene-camera-lighting.md:38`); `web/package.json:20`
   pins 0.187.0, and `game-scene.ts` sets every value explicitly rather than
   inheriting a default for exactly this reason (`game-scene.ts:5-8`).
3. **Brief 07's three payment step texts do not exist.** "requesting the
   invoice… / signing… / confirming on chain…" were **removed from the brief**
   rather than implemented, because `POST /pay` answers once and reports no
   progress; animating three texts on a timer "would have been a lie about what
   this software knows" (`ui/agent-card-view.ts:111-125`,
   `docs/visual-spec/07b-payment.md` decision 1).
4. **The four narration texts have nowhere to appear.** `MESSAGES.opened`,
   `closedWithoutChoosing`, `chose`, `notAvailable` exist and are tested, but go
   only to the console until a caption bar exists
   (`ui/service-window-maths.ts:98-110`, `game-page.ts:658-741`). A player who
   presses a coming-soon card is told nothing on screen
   (`ui/service-window.ts:461-464`).
5. **No WebGL fallback at all** — see §7. This is the largest gap: an
   unsupported browser gets a silent blank page, and nothing in the specs
   requires otherwise.
6. **No minimum screen size is stated anywhere**, and the agent card's fixed
   300 px is the component most likely to break first. Unconfirmed by any
   by-hand check.
7. **Tab order inside the agent card is not controlled.** The window and the
   panel both reason explicitly about their rings; the card has no trap and no
   order, so its × is reached before `"Verify"` / `"Pay"` by document order
   (`ui/agent-card.ts:221`, `:234-239`). No brief names a Tab order for the
   card, so this is a gap rather than a violation.
8. **Touch is wired but unverified.** The gestures are set
   (`game-scene.ts:337`) and taps go through the same pointer path, but no
   brief, spec or handoff entry records a by-hand round on a touch device.

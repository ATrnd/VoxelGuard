# The real game page — outline and visual-spec checklist

What players see, replacing the dev harness. **Outline only: nothing here is
built, no OpenSpec change is proposed, and nothing has been spent.**

The harness is not redressed into this. `openspec/specs/dev-round-page/spec.md`
requires it to stay plain controls and plain text and to never imply a
player-facing screen, so the real page is new work beside it, driving the same
runtime the same way in.

**Every visual decision below is marked "from the visual spec" and none of it is
guessed.** The visual spec is being written on Machine B and lands at
`docs/visual-spec/`, which does not exist yet; nothing in this repo references
it. No change below can start its visual sections until it does.

## What has to be settled first

- **Three open decisions in `openspec/config.yaml` block parts of this page**:
  the agents' starting look (Change 2's models), whether paid agents leave by
  themselves after delivery (Change 3's animation), and the delivered service's
  exact content (Change 3's panel). The visual spec settles the first; the other
  two are game decisions and need an answer, not a drawing.
- **The composition root.** `eslint.config.mjs:25-31` lets `scene` and `ui`
  import `game`, `assets` and `shared` — but **not `services`** — and
  `eslint.config.mjs:65-79` lets only `scene` and `assets` import `three`. So
  nothing may currently see both the runtime and the view except `dev` and
  `web/src/main.ts`. Change 1 settles where the real page is composed; this is a
  layer decision, not a visual one.
- **`E1` is not a tracked decision.** No `E1` exists in `openspec/config.yaml`
  or anywhere in the repo — its open decisions are four unnumbered bullets.
  The roadmap bar's `E1`, its 24 px and its locked state are carried here as
  given and must all be defined by the visual spec.
- **Starting point is barer than it looks.** `three@0.187.0` is installed but
  **never imported**; `web/src/scene/` and `web/src/ui/` are stubs (a README and
  an `index.ts` returning a string), there is no `<canvas>`, no model or texture
  asset, and **no stylesheet anywhere in `web` on purpose**. The six steps exist
  as logic (`web/src/game/round.ts:13-20`).

## Change 1 — the world and where you are in it (Sat)

**Delivers** a player-facing page, separate from the harness, with the 3D scene
rendering and the roadmap bar reading the round's step from the runtime.

**A player sees** the grid, the tower and the lit scene from a fixed camera,
with a bar showing which of the six steps they are on and which are still
locked. Nothing is clickable yet.

~20 tasks over 5 sections: the composition root and the page's way in · the
canvas, renderer and resize · the scene's models, layout, camera and lighting
(**all from the visual spec**) · the roadmap bar, its six entries and their
states (**from the visual spec**: `E1`, 24 px, locked) · by hand in a browser.

**Spends nothing. By-hand browser step only** — a scene is a thing only a
browser can judge.

## Change 2 — connecting, and agents arriving to be verified (Sun am)

**Delivers** wallet connect as its own visible step, then the first half of the
round from the real page: an agent arrives, is picked, and is verified.

**A player sees** a connect step that says which of the five refusals happened,
an agent arrive into the scene, and an agent card that reports a verdict the
server reached — never one the browser decided.

~20 tasks over 5 sections: the connect step and its five answers, mapped onto
the names `web/src/services/wallet.ts:76-114` already uses (`declined`,
`no-answer`, `absent`, `too-old`, `prompt-open`) · agents arriving and their
models (**from the visual spec**, and blocked on the agents'-starting-look
decision) · the agent card's layout and its states (**from the visual
spec**) · picking and verifying through the runtime · by hand in a browser.

**Spends nothing on chain** — verification reads the registry. **Needs a real
wallet by hand** for the connect step, and a by-hand browser round to verify.

## Change 3 — paying, and the report arriving (Sun pm / Mon am)

**Delivers** the paying half: an order that survives a reload, payment from the
real page, the delivery panel and the order tracker.

**A player sees** a payment go out, a tracker that still knows their order after
a reload, and the report they bought, viewable and downloadable.

~20 tasks over 6 sections: **orders surviving a page reload** — the one item
`docs/handoff/obligations.md` owes before this page, taken here rather than
earlier because Change 3 is the first point a player can lose a paid order ·
paying through the runtime · the delivery panel (**from the visual spec**,
blocked on the delivered-service-content decision) · the order tracker
(**from the visual spec**) · agents leaving after delivery (**from the visual
spec**, blocked on that open decision) · by hand against the real chain.

**This one spends.** A by-hand paying round costs **0.25 EUDemo plus CCD fees**
from the facilitator account (19896.854871 CCD as of 2026-12-05). Order
persistence must be proven **before** that round, so a reload cannot cost a
second payment. Gated behind `VG_ALLOW_LIVE_PAYMENT=yes`.

## Change 4 — the locked service, the guide hand and the first run (Mon)

**Delivers** the age-gated service as a visibly locked thing that an unlock
opens, the guide hand, and the first-time walkthrough.

**A player sees** a service they cannot buy yet, a check that unlocks it, a hand
pointing at what to do next, and a walkthrough on a first visit.

~20 tasks over 5 sections: the locked service and its unlock, reusing
`web/src/services/age-check.ts` and showing **no date of birth and no attribute
value**, with an unreached judgement shown as "not checked", never "failed" ·
the guide hand, what it points at and when (**from the visual spec**) · the
first-time walkthrough, its steps and how it is dismissed (**from the visual
spec**) · the locked and unlocked states of every panel (**from the visual
spec**) · by hand against the real chain.

**This one spends.** A real age check costs **~8.85 CCD** (two anchors at ~4.43;
a refusal is ~4.43). It is also the cheapest chance to clear an owed item:
**nobody has yet seen the labelled audit-anchor line beside a real anchor.**

---

# What I need from the visual spec

A checklist. **Concrete numbers and screenshots, not code** — no snippets, no
config objects, no CSS. Name the file each item lives in. Where a number is
deliberately free, say "renderer's choice" rather than leaving it blank, because
a blank stops the task.

## Per model — one block each for robots, tower, grid, and any props

- [ ] What it is, and **how many variants** (how many robot kinds? villain
      included, or separate?)
- [ ] **Source file** and format, and where it should sit under `web/src/assets`
- [ ] **Dimensions in world units**, and voxel resolution if voxels
- [ ] **Origin / pivot point** — which point of the model is at its position
- [ ] **Every colour as a hex value**, per material or per part
- [ ] **Which parts move**, named, and what each is for
- [ ] **Screenshots**: front, side, top, and one of it in the scene at the size
      a player sees
- [ ] Triangle or file-size budget, if there is one

## Scene layout

- [ ] **World extent**, grid cell size, and how many cells
- [ ] The **tower's position** as x, y, z
- [ ] **Where agents arrive from**, the path they take, and the **coordinates of
      each standing slot** — plus how many slots there are
- [ ] Where the player is, if the player is anywhere
- [ ] Any props and their positions
- [ ] **A screenshot of the whole scene**, empty and with agents present

## Camera

- [ ] Perspective or orthographic; **FOV**, near and far planes
- [ ] **Position and target** in world units
- [ ] Whether the player may move it — and if so, the **limits** on each axis
- [ ] What happens on resize and at narrow widths
- [ ] **Screenshots at the exact framing wanted**

## Lighting

- [ ] **Each light**: type, hex colour, intensity, position or direction
- [ ] **Shadows** — on or off, map resolution, softness
- [ ] Ambient or environment light, and the **background** colour or skybox
- [ ] Tone mapping and exposure, if either is deliberate

## Colours

- [ ] **The full palette as hex values, each one named**
- [ ] **State colours**: locked, available, current, done, failed, pending
- [ ] Text, panel background, border and shadow colours
- [ ] Which pairs are meant to be read as text, so contrast can be checked

## Sizes and positions — UI

- [ ] **Roadmap bar**: what `E1` names, its 24 px, total width, screen anchor,
      per-entry size, gaps, font size, and how a locked entry differs
- [ ] **Per panel** (wallet connect, agent card, delivery, order tracker,
      walkthrough): width, height, screen anchor, margins, padding, corner
      radius, border, z-order
- [ ] **Font family, sizes, weights, line heights**
- [ ] **A screenshot or annotated mock of every panel**
- [ ] What happens at a narrow window

## Animations and timings

- [ ] **Per animation**: what triggers it, **duration in ms**, easing, and what
      moves from where to where
- [ ] Agent **arriving**, and **leaving** after delivery
- [ ] Verifying, paying, and the report arriving
- [ ] The **roadmap advancing** a step
- [ ] **The guide hand**: how it points, its idle loop, and its timings
- [ ] Walkthrough step transitions
- [ ] **What plays while waiting** — a wallet prompt open, a payment in
      flight,
      an age check being judged — and what a player sees if it never answers

## UI panel layout and states

For **each** of: roadmap bar, wallet connect, agent card, delivery panel, order
tracker, guide hand, first-time walkthrough, the age-gated service.

- [ ] **Every state it can be in, and a picture of each**
- [ ] Its **empty / first-run** state
- [ ] Its **error and refusal states** — the wallet's five refusals by name, a
      failed verification, a pending payment, and an age check that reached no
      judgement ("not checked", never "failed")
- [ ] Its **locked** state, where it has one
- [ ] What is clickable in each state, and **what a disabled control looks
      like**
- [ ] **Whether the wording is the visual spec's or ours** — if the spec sets
      the
      text, give it verbatim

## One thing that is not a drawing

- [ ] **The agents' starting look** — neutral or player theme. Still open in
      `openspec/config.yaml`, and Change 2 cannot start its models without it.

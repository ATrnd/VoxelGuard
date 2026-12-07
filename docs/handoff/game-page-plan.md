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

- **The three open decisions that blocked this page are answered** as of
  2026-12-05; the reasoning is in `handoff/decisions.md`. A **paid agent stays
  until the player presses "Send away"** — the order continues in the background
  either way and the report lands in the delivery panel regardless, so sending
  an agent away is never a step in the round. **What is sold is the market data
  report already built, from agent 1309.** **The agents' starting look is
  delegated to the visual spec**, so Change 2's models are still blocked on
  `docs/visual-spec/` — the source is decided, the look is not.
- **The age-gated service is a separate locked tile, and the lock is the
  server's.** It stays locked until the age check passes and then reads
  "coming soon", saying plainly that the service is not live yet. **The market
  data report stays open to everyone, so the full round works with no age
  check** — which keeps the gate off the path every other proof runs on. The
  server enforces the lock, not the page.
- **The composition root.** `eslint.config.mjs:25-31` lets `scene` and `ui`
  import `game`, `assets` and `shared` — but **not `services`** — and
  `eslint.config.mjs:65-79` lets only `scene` and `assets` import `three`. So
  nothing may currently see both the runtime and the view except `dev` and the
  entry files at the top of `web/src`. Change 1 settles where the real page is
  composed; this is a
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
`docs/handoff/obligations.md` owes before this page, **accepted here** rather
than earlier because Change 3 is the first point a player can lose a paid
order · paying through the runtime · the delivery panel carrying the market
data report from agent 1309, its layout **from the visual spec** · the order
tracker (**from the visual spec**) · the "Send away" control, with the order
continuing in the background either way (its look **from the visual spec**) ·
by hand against the real chain.

**This one spends.** A by-hand paying round costs **0.25 EUDemo plus CCD fees**
from the facilitator account (19896.854871 CCD as of 2026-12-05). Order
persistence must be proven **before** that round, so a reload cannot cost a
second payment. Gated behind `VG_ALLOW_LIVE_PAYMENT=yes`.

## Change 4 — the locked service, the guide hand and the first run (Mon)

**Delivers** the age-gated service as its own locked tile that an unlock opens
onto "coming soon", the guide hand, and the first-time walkthrough.

**A player sees** a second service tile they cannot buy, a check that unlocks it
to reveal it is not live yet, a hand pointing at what to do next, and a
walkthrough on a first visit. **The market data report stays open to everyone**,
so nothing here is on the way to a complete round.

~20 tasks over 6 sections: the locked tile and its **server-enforced** lock,
which a page cannot talk its way past · the unlock, reusing
`web/src/services/age-check.ts` and showing **no date of birth and no attribute
value**, with an unreached judgement shown as "not checked", never "failed" ·
the unlocked tile's "coming soon", saying plainly the service is not live ·
the guide hand, what it points at and when (**from the visual spec**) · the
first-time walkthrough, its steps and how it is dismissed (**from the visual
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
- [ ] Agent **arriving**, and **leaving** when the player presses "Send
      away" — never by itself on delivery
- [ ] Verifying, paying, and the report arriving
- [ ] The **roadmap advancing** a step
- [ ] **The guide hand**: how it points, its idle loop, and its timings
- [ ] Walkthrough step transitions
- [ ] **What plays while waiting** — a wallet prompt open, a payment in
      flight, an age check being judged — and what a player sees if it never
      answers

## UI panel layout and states

For **each** of: roadmap bar, wallet connect, agent card, delivery panel, order
tracker, guide hand, first-time walkthrough, the **two service tiles** (market
data, open to everyone; the age-gated one, locked), and the **"Send away"**
control.

- [ ] **Every state it can be in, and a picture of each**
- [ ] Its **empty / first-run** state
- [ ] Its **error and refusal states** — the wallet's five refusals by name, a
      failed verification, a pending payment, and an age check that reached no
      judgement ("not checked", never "failed")
- [ ] Its **locked** state, where it has one — and for the age-gated tile,
      all three: locked, unlocked-and-"coming soon", and the unlock in flight
- [ ] What is clickable in each state, and **what a disabled control looks
      like**
- [ ] **Whether the wording is the visual spec's or ours** — if the spec sets
      the text, give it verbatim

## The one item a decision has just handed you

- [ ] **The agents' starting look** — neutral or player theme. This was open in
      `openspec/config.yaml` and is now **delegated to the visual spec** rather
      than decided in this repo, so the spec is the only thing that can answer
      it. Change 2's models stay blocked until it does.

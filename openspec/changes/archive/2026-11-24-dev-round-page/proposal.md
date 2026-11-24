# Proposal

## Why

Ten capabilities, 88 requirements and 186 tests describe a game nobody has ever
played. The runtime drives a round correctly under `vitest` and has never once
run in a browser: no human has clicked Verify and watched a villain be caught,
and `main.ts` still builds no runtime at all because the only port
implementations that exist live in `dev`.

A development-only page closes that gap the cheapest way available — by hand,
against the stand-in services, before any real UI or Concordium code exists. It
also rehearses the wiring the real UI will need, which is currently proven at
the type level only.

## What Changes

- **A development-only page** that plays a whole round by hand: it builds the
  real runtime with the stand-in services and drives it through its own
  controls.
- **Plain controls and plain readouts.** Buttons, a list and preformatted text.
  Nothing more.
- **A configurable cast per round** — which agents arrive and what each turns
  out to be (legit, villain, stranger, outage), plus a payment failure and a
  delivery failure — assembled from what the stand-ins already accept.
- **A control for every action the runtime exposes**: request a round, choose a
  service, an agent arrives, pick, verify, pay, send away, end the round,
  collect, retry a failed delivery.
- **A control that releases held answers**, so an asynchronous step can be
  watched in progress rather than being over before it is seen. This needs a
  gate that closes again after releasing — the one the stand-ins have opens
  permanently, so it can be watched exactly once.
- **Readouts fed only by subscription**: the current step with its number and
  label, every agent's status, the order book with each order's status, what is
  in flight, and a running log of accepted events, rejections and refusals with
  their reasons.
- **A Reset control** that throws the runtime away and builds a fresh one, so
  experiments run back to back without a reload.
- **A smoke test** that mounts the page and plays one round through its controls
  from request to a collected delivery, so the harness cannot rot silently as
  the core changes.
- **A README in `dev`** saying how to open the page and what it is for.

Out of scope: the real services, Concordium, the hash-chained log, persistence,
and any styling beyond being readable.

### What this page is explicitly not

It is a developer harness, not the game. It is **not** the roadmap bar, the
Agent Card, the service window or the order tracker, and it SHALL NOT suggest
their layout or visuals — those get specified together, one change at a time,
per the standing rule that UI is never invented. The page is a list of buttons
beside a text dump. If it starts to look like a design, that is a signal to stop
and specify the real screen instead.

### The "no demo-only code paths" rule, head on

The project's core rules forbid demo-only screens and code paths, so this change
has to answer for itself. It is admissible because the page adds **no code path
to the game**: every button calls the same `RoundRuntime` interface the real UI
will call, through the same implementation in `services`, and the page lives in
`dev` — a layer lint forbids every other layer to import and the production
build has already been proven to exclude. A demo-only path is one that ships
beside the real one and lies about it. This one cannot ship at all.

## Capabilities

### New Capabilities

- `dev-round-page`: the developer harness for playing a round by hand — where it
  may live and when it may load, that it reaches the game only through the
  runtime interface, the cast it can assemble, the actions it offers, the
  readouts it derives from subscriptions alone, and the limits on what it is
  allowed to look like.

### Modified Capabilities

- `fake-services`: the requirement that waiting can be simulated without really
  waiting gains a second way to hold answers — a gate that releases everyone
  waiting now and then holds again, so a sequence of asynchronous steps can be
  watched one at a time rather than only the first.
- `round-runtime`: the requirement that what is in flight is visible gains the
  obligation to **announce a wait when it starts**, not only when it ends. Found
  by building the harness: the runtime sent `verification-started` before adding
  the agent to its in-flight set, and started a payment with no notice at all,
  so a watcher told "something changed" always read the previous answer. A
  spinner would have appeared only once it was no longer needed. See design.md
  — Found while building.

## Impact

- **Code**: new modules in `web/src/dev/` (the page, the session that builds its
  runtime, and its tests), one added export in `web/src/dev/fake-services.ts`, a
  rewrite of `web/src/dev/README.md`, and the mount decision in
  `web/src/dev/index.ts`. `web/src/main.ts` keeps its single
  `import.meta.env.DEV` import of `dev` and gains nothing else. **No file in
  `game`, `ui`, `scene`, `assets` or `shared` changes.**
- **One change in `services`**, agreed during implementation rather than
  planned: `round-runtime.ts` routes every change to what it is waiting on
  through one place that then tells watchers. Six call sites, no new state, no
  rule touched. The alternative — having the page re-render after each press —
  would have hidden the gap from the harness while leaving it in place for the
  real interface.
- **Lint**: one rule added to `eslint.config.mjs`, restricting what the page
  module itself may import. The layer boundaries cannot help here — the page and
  the stand-ins are both in `dev`, so lint permits the import — and "the page
  reaches the game only through the runtime interface" is the whole point of the
  change. A rule makes it enforced rather than merely intended, which is how
  this project treats anything that matters. The existing boundaries rules are
  untouched.
- **Dependencies**: **one added** — a DOM for the smoke test. `web` has none
  today; `vitest` runs in Node, so a test that mounts the page has no
  `document`. `happy-dom` is added to `web` as a dev dependency, pinned exactly
  like every other, and requested by a docblock on the one test file that needs
  it rather than by switching the whole workspace's test environment.
- **Later changes**: the first half of the unwired-`main.ts` obligation is
  discharged, in the dev direction only — the entry file will construct a real
  runtime for the first time, though still from stand-ins. The real services
  implement the same ports with no change to the page; the real UI replaces the
  page's controls with the same calls.

### Recorded assumptions

None touches an open decision.

- **The page opens behind a marker in the URL**, not on every dev load, so the
  normal development page keeps showing the app and the harness never sits on
  top of a real UI once one exists. The README names the URL.
- **It mounts into its own element**, appended to the document rather than into
  the app's existing container, so it neither replaces nor decorates whatever
  the app renders.
- **One place constructs the runtime; everything else goes through the
  interface.** The page imports `createRoundRuntime` and `createFakeServices`
  exactly once, in the module that builds a session, and the controls and
  readouts see only `RoundRuntime`. A control that reached past it — into the
  stand-ins, a port, or the deciders — would stop rehearsing the real UI's
  wiring, which is half the point of the page.
- **Readouts are rebuilt from the runtime on notice, never tracked alongside
  it.** A readout that accumulated its own copy of the round could disagree with
  the runtime, and a disagreement in the harness would read as a bug in the
  game.
- **The cast's agents are named for what they are** — `agent-legit`,
  `agent-villain`, `agent-stranger`, `agent-outage` — exactly as the existing
  end-to-end tests name them. A stranger claims no on-chain token; the others
  claim token 1309. This is identity, not appearance: the agents' starting look
  stays undecided and the page shows no agent as anything but text.
- **How many agents arrive and in what order stays undecided.** The page does
  not answer it; it lets whoever is running it choose, which is what a harness is
  for.
- **Reset discards the order book too.** Orders outlive a round by design, so
  the only honest way to start clean is a new runtime — which is also the
  closest thing available to the page reload that would otherwise be needed.

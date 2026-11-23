# Design

## Context

See proposal.md — Why. What shapes the approach is the layer rules and two
awkward facts about the code as it stands.

- **Only `main.ts` may import `dev`**, and no layer may import it at all —
  including test files, which the lint boundaries govern too. So the page, its
  session builder and its test all live in `web/src/dev/`, and the entry file
  reaches them through the existing `import.meta.env.DEV` dynamic import.
- **The runtime's reads are part of its interface.** `RoundRuntime` exposes
  `round()`, `orders()` and `inFlight()` alongside `subscribe()`. "No state read
  around the runtime" therefore means the page keeps no copy of its own — not
  that it avoids those readers; they *are* the way through the interface.
- **The gate the stand-ins accept is one-shot.** `createGate()` sets `open =
  true` on release, so every later `wait()` resolves immediately. Watching a
  second asynchronous step needs a gate that holds again.
- **`web` has no DOM in tests.** `vitest` runs in Node with no `document`, so a
  test that mounts the page needs one supplied.

## Goals / Non-Goals

**Goals:**

- Rehearse the real interface's wiring exactly: build the runtime once, then
  speak only `RoundRuntime`.
- Make an asynchronous step observable by a human, one step at a time.
- Keep the harness unable to disagree with the runtime, by construction rather
  than by discipline.
- Keep the design pressure off: nothing in the page should be reusable as a
  layout.

**Non-Goals:**

- No CSS at all, not even for readability. Default browser rendering of
  `<button>`, `<ul>` and `<pre>` is the whole visual language. This is a stronger
  line than the proposal's "beyond basic readability", drawn deliberately: the
  moment there is a stylesheet there is a design to argue about.
- No general-purpose debug framework. One page, for one job.
- No change to any module outside `web/src/dev/` and `web/package.json`.

## Decisions

### The session is the one place that knows about stand-ins

A small module — the *session* — is the only thing in the harness that imports
`createFakeServices` and `createRoundRuntime`. It takes a cast and hands back:

```
{ runtime: RoundRuntime, release: () => void }
```

The page module receives that object and can do nothing else: `runtime` is the
game-layer interface, and `release` is an opaque function. No control or readout
can reach a port, a stand-in or a decider, because nothing in scope exposes one.

*Alternative considered:* having the page build the fakes inline. Rejected —
then "talks only through the interface" would be a convention a future edit
could break silently, instead of a fact about what is in scope.

**Enforced, not intended.** The layer boundaries cannot police this: the page
and the stand-ins are both `dev`, so lint happily permits the import. So the
page module gets a `no-restricted-imports` rule of its own in
`eslint.config.mjs`, forbidding it the stand-ins and the `services` layer, and
the rule is probed in the failing direction like every other guard in this
project. The session module is the one file exempt — it is the exemption.

### The harness names roles in its own vocabulary

The page's cast controls offer `legit`, `villain`, `stranger` and `outage`; the
session translates `outage` to the stand-ins' `unreachable`. The page never
names a stand-in's type. This is the same translation the real interface will
need one day (the player sees "could not be checked", not a port's enum), so it
belongs at the same seam.

### A gate that holds again lives beside the one that does not

`createHoldingGate()` is added next to `createGate()` in the stand-ins: release
resolves whoever is waiting at that moment and leaves the gate closed. Same
`Gate` type, so the stand-ins need no change.

It goes in `fake-services` rather than in the page because gates are that
capability's business, it is reusable by any future dev test that wants to watch
two steps, and the alternative — a private gate inside the page — would put the
reusable implementation in the least reachable place.

Worth being explicit about one consequence: with answers held, a `wait()` that
starts *after* a release is still held. That is the feature, and it is also why
the harness defaults to answering instantly, with holding as a toggle.

### Readouts are rebuilt whole, from the runtime, on every notice

One listener, one render function. On any notice the render function reads
`round()`, `orders()` and `inFlight()` and rewrites the readout elements from
scratch using `textContent`. No diffing, no element reuse, no accumulated state.

A full rewrite of a few hundred characters costs nothing here, and it makes the
"cannot disagree with the runtime" requirement structural: there is nowhere for a
stale value to live.

The **activity list is the single exception** and deliberately not a copy of
state: it appends one line per notice — accepted event, rejection, refusal — each
with its reason. A log of what happened cannot contradict the current state
because it does not claim to describe it.

### Controls are addressed by what they mean, not by their label

Every control carries a `data-action` attribute (`request-round`, `verify`,
`pay`, `collect`, …). The smoke test presses `[data-action="pay"]`, so renaming
a button's visible text never breaks the test, and the test reads as the round it
plays.

Per-agent and per-order controls carry the id they act on alongside the action,
which is also how the test picks the right one when a cast has several agents.

### Nothing is disabled, ever

No control is greyed out or hidden based on the round's state. The harness must
be able to press Pay on an unverified agent and *see the refusal* — that is one
of the things it exists to show. Any disabling logic would be the harness
re-deriving the rules, which is exactly what the runtime spec forbids of itself.

### The marker in the address, and where it mounts

`web/src/dev/index.ts` keeps its sentinel log and gains one check: if
`new URLSearchParams(location.search).has('dev-round')`, it appends a fresh
element to `document.body` and mounts the page into it. Otherwise it does
nothing new.

A query parameter rather than a hash, because a hash is for in-page navigation
and will be wanted for something else later. The app's own `#app` container is
left strictly alone.

### happy-dom, asked for by one docblock

`happy-dom` is added to `web`'s dev dependencies, pinned exactly like the rest,
and requested by `/** @vitest-environment happy-dom */` at the top of the single
test that mounts the page.

*Alternatives:* `jsdom` — more faithful, heavier, and the page uses nothing
exotic. Switching the whole workspace to a DOM environment in `vite.config.ts` —
rejected, because the 186 existing tests are pure logic and should keep running
in Node with no DOM in sight.

*Why a DOM at all:* the thing most likely to break is a button wired to the
wrong action. A test of a DOM-free controller would not catch it, and that is
the failure the smoke test is for.

### Two different kinds of "start again"

Both exist and they are not the same, so the page labels them plainly:

- **New round** calls `requestRound()`. The order book survives, which is how an
  order outliving its round gets watched.
- **Reset** throws the session away and builds another. Everything goes,
  including the orders — the closest thing to a reload, which is the point.

## Found while building

Two things the plan had wrong, both found by pressing the page's own buttons.
Recorded here rather than quietly fixed.

### The runtime announced a wait too late, so it fixed the runtime

The in-flight readout showed `paying: no` while a payment was running. The cause
was ordering, in three places: `verifyAgent` dispatched `verification-started`
— which tells watchers — *before* adding the agent to `verifying`; `payAgent`
set `paying = true` with no notice at all; and `askForDelivery` added to
`delivering` after the event that had already been announced. A watcher told
"something changed" therefore always read the previous answer, and a payment
starting was never announced at all.

That is a defect against what `round-runtime` already intended — "in-flight
calls are reported in state changes, which is what a spinner needs" — so the
fix belongs in the runtime, not in the page: every start and finish of a wait
now goes through one `waiting(change)` helper that mutates and then tells. Six
call sites, no new state, no rule touched, and a `round-runtime` spec delta
records the obligation.

The rejected alternative was re-rendering the page after each press. It would
have made the harness look right while leaving the real interface with a
spinner that appears only once it is no longer needed.

### A spec scenario was wrong about the rules

The first draft had "ending a round with an agent still present is refused". It
is not: `endRound` is all-or-nothing and dismisses everyone present first, so it
is accepted — the page's own `ends the round` test proves it. The scenario now
uses the refusal the rules actually give, `not-reached-picking`, which a round
earns by trying to finish before it has reached picking an agent.

Worth noting what caught it: a scenario stated as given/when/then, turned
straight into a test, failed. Prose would not have.

## Risks / Trade-offs

- **The harness drifts into looking like a design** → the spec forbids it, the
  no-CSS rule removes the means, and a task explicitly checks for a stylesheet,
  a layout container or an agent rendered as anything but text before the change
  is done.
- **It becomes the de-facto UI and the real screens are never specified** → it
  loads only behind a marker, the README says what it is not, and it mounts
  beside the app rather than over it.
- **happy-dom behaves unlike a browser** → the page uses only `createElement`,
  `append`, `textContent` and `click`; and the change is not done until the page
  has been opened by hand in a real browser and a round played in it.
- **Holding answers can leave something waiting forever** → instant answers are
  the default, holding is a toggle, and the release control is always present
  and never disabled. The smoke test plays its round with answers instant, so it
  can never hang; the hold-and-release path is asserted separately.
- **One more dependency in a project that has added none** → a dev dependency in
  `web` only, reachable from one test file, absent from every build. The
  alternative was a weaker test of the thing most likely to break.
- **The page outlives its usefulness once the real UI exists** → it is one
  directory in `dev` with nothing depending on it; deleting it is a complete
  rollback.

## Migration Plan

None. Nothing persists, nothing ships, and no existing module changes behaviour.
Rollback is deleting the new files in `web/src/dev/`, reverting the one added
export in the stand-ins, and dropping the dependency.

## Open Questions

- Whether the harness should later grow a readout for the hash-chained log, once
  that exists. It subscribes the same way, so this changes nothing here.

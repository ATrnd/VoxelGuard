# Tasks

Every task ends with the command named in it passing. Per the standing rule,
**commit or stash before any probe that reverts files** — never `git checkout`
over uncommitted work.

## 1. A DOM for the tests

- [x] 1.1 Add `happy-dom` to `web`'s dev dependencies, pinned to an exact
      version like every other dependency; verify `npm install` succeeds and
      `npm run check` still exits 0 with no test behaviour changed
- [x] 1.2 Confirm the workspace's test environment is untouched: verify
      `web/vite.config.ts` names no test environment and the existing 185 web
      tests still run in Node

## 2. A gate that holds again

- [x] 2.1 Add `createHoldingGate()` to `web/src/dev/fake-services.ts` — release
      resolves whoever is waiting at that moment and leaves the gate closed —
      exposed as the same `Gate` type the stand-ins already accept, with no
      change to `createGate`; verify `npm run typecheck` passes
- [x] 2.2 Verify `npm run test` passes with cases that a held answer is in
      progress until released, that an answer asked for after a release is held
      again, and that releasing with nothing waiting does nothing — the three
      scenarios the `fake-services` delta adds
- [x] 2.3 Verify `npm run test` passes with a case that `createGate` still opens
      for good, so the two gates are visibly different and the existing
      behaviour is unchanged
- [x] 2.4 Confirm neither gate reads a clock or uses randomness: grep
      `fake-services.ts` for `Date`, `now`, `Math.random`, `setTimeout` and
      `setInterval`, and verify there are no matches

## 3. The session: the one place that builds a runtime

- [x] 3.1 Add `web/src/dev/round-session.ts` exporting a cast type in the
      harness's own vocabulary (`legit`, `villain`, `stranger`, `outage`) and
      `createRoundSession(cast)` returning `{ runtime: RoundRuntime, release }`,
      translating `outage` to the stand-ins' `unreachable`; verify
      `npm run typecheck` passes
- [x] 3.2 Have the session build the agents the cast names — `agent-legit`,
      `agent-villain`, `agent-stranger`, `agent-outage`, a stranger claiming no
      on-chain token and the rest claiming token 1309 — and expose them as
      game-layer `Agent` values for the arrival control to feed in; verify
      `npm run typecheck` passes
- [x] 3.3 Verify `npm run test` passes with cases that a session's runtime
      accepts a requested round, that each cast role verifies as exactly what it
      was chosen to be, and that a configured payment or delivery failure
      reaches the order
- [x] 3.4 Add a `no-restricted-imports` rule in `eslint.config.mjs` scoped to the
      page module only, forbidding it the stand-ins and the `services` layer,
      with the session module exempt and the existing boundaries rules
      untouched; verify `npm run lint` passes
- [x] 3.5 Prove the rule bites: temporarily import `createFakeServices` into the
      page module, confirm `npm run lint` refuses it, record the error text in
      the change, then delete the temporary import and verify `npm run lint`
      passes — **commit or stash before this probe**

## 4. The controls

- [x] 4.1 Add `web/src/dev/round-page.ts` with `mountDevRoundPage(host)` that
      takes a host element, builds a session from the cast chosen on the page,
      and renders the cast controls — which agents are in the round and what
      each turns out to be, plus payment-fails and delivery-fails switches;
      verify `npm run typecheck` passes
- [x] 4.2 Add a control for each action the runtime offers — request a round,
      choose the service, an agent arrives, pick, verify, pay, send away, end
      the round, collect, retry — each carrying a `data-action` attribute, and
      the per-agent and per-order ones carrying the id they act on; verify
      `npm run typecheck` passes
- [x] 4.3 Verify `npm run test` passes with a case per control that pressing it
      reaches the runtime, found by its `data-action` rather than by its label
- [x] 4.4 Confirm nothing is disabled or hidden: verify `npm run test` passes
      with cases that pay is pressable on an unverified agent and the refusal is
      shown with its reason, and that end-round is pressable with an agent still
      present and reports the rules' own reason
- [x] 4.5 Grep the page module for `disabled`, `hidden` and any comparison
      against an agent status, a round phase or an order status, and verify there
      is none — the harness re-derives no rule

## 5. The readouts

- [x] 5.1 Render the round readout from the runtime on every notice — the step
      with its number and label, each agent with its status, every order with
      its status, and what is in flight — rewritten whole as plain text with no
      value kept beside the runtime; verify `npm run typecheck` passes
- [x] 5.2 Add the activity list: one line per notice — accepted event, rejected
      event, refused action — each naming the reason it carries; verify
      `npm run typecheck` passes
- [x] 5.3 Verify `npm run test` passes with cases that a round at verifying
      reads as step 4 with its label and the picked agent as verifying, and that
      a finished round still lists an order whose delivery is in flight
- [x] 5.4 Verify `npm run test` passes with a case that a delivery arriving by
      itself, with no control pressed, updates the readouts — proving they
      follow the subscription and not the controls
- [x] 5.5 Verify `npm run test` passes with a case that a caught villain's
      activity list shows the verification starting and then failing, revealing
      villain, and that every refusal entry names its reason
- [x] 5.6 Grep the page module for any state held outside the render — no
      variable tracking the round, the orders or what is in flight, the activity
      list excepted — and verify there is none

## 6. Starting again, both ways

- [x] 6.1 Add the new-round control (`requestRound`, order book kept) and the
      reset control (session discarded, old listener unsubscribed, a fresh
      session built from the cast as currently chosen, activity list cleared),
      labelled so the difference is plain; verify `npm run typecheck` passes
- [x] 6.2 Verify `npm run test` passes with a case that after a collected
      delivery, reset leaves a fresh first round, no orders, an empty activity
      list and nothing in flight
- [x] 6.3 Verify `npm run test` passes with a case that new-round keeps an
      earlier order listed while starting a second round — the behaviour reset
      deliberately does not have

## 7. Watching an answer that has not arrived

- [x] 7.1 Add the hold switch (answers instant by default, `createHoldingGate`
      when held) and a release control that is always present and never
      disabled; verify `npm run typecheck` passes
- [x] 7.2 Verify `npm run test` passes with a case that with answers held, a
      verification shows as in flight with no outcome recorded, and releasing
      produces the outcome
- [x] 7.3 Verify `npm run test` passes with a case that a payment asked for after
      an earlier release is held in its turn rather than answering immediately

## 7a. The runtime announces a wait when it starts

Added during implementation, not planned: the harness showed `paying: no` while
a payment was running. Agreed with the user before doing it, and recorded as a
`round-runtime` spec delta. See design.md — Found while building.

- [x] 7a.1 Route every change to what the runtime is waiting on through one
      place in `web/src/services/round-runtime.ts` that mutates and then tells
      watchers — the three starts and the three finishes — with no new state and
      no rule touched; verify `npm run typecheck` passes
- [x] 7a.2 Verify `npm run test` passes with cases that a watcher told about a
      starting payment reads a payment in progress, that the delivery a payment
      starts by itself is announced the same way, and that the existing
      end-to-end tests are unaffected
- [x] 7a.3 Confirm the runtime still decides no rule and records nothing new:
      grep the module for a new event kind or status comparison, and verify the
      in-flight view is still absent from the round, the orders and the events

## 8. Opening it, and saying how

- [x] 8.1 Add a pure `shouldMountRoundPage(search)` predicate reading the
      `dev-round` marker, and verify `npm run test` passes with cases for the
      marker present, absent, and alongside other parameters
- [x] 8.2 Have `web/src/dev/index.ts` mount the page into a fresh element
      appended to `document.body` when the predicate says so, leaving its
      sentinel log and the app's own container untouched; verify
      `npm run typecheck` passes
- [x] 8.3 Confirm `web/src/main.ts` is unchanged — still one
      `import.meta.env.DEV` import of `dev` and nothing more; verify
      `git diff web/src/main.ts` is empty
- [x] 8.4 Rewrite `web/src/dev/README.md` to name the address that opens the
      harness, what it is for, and what it is explicitly not (not the roadmap,
      the Agent Card, the service window or the order tracker); verify a reader
      following it can open the page from the README alone
- [x] 8.5 Open the harness by hand in a real browser — `npm run dev:web`, the
      documented address — and play a round from request to a collected
      delivery; verify it behaves as the readouts in the tests say, and record
      anything that differed from happy-dom

## 9. One scripted round, end to end

- [x] 9.1 Add `web/src/dev/round-page.test.ts` with
      `/** @vitest-environment happy-dom */`, mounting the page into a host
      element and playing one round through its controls alone — request, choose
      the service, arrive, pick, verify, pay, collect — with answers instant so
      it can never hang; verify `npm run test` passes and the final readout shows
      the order collected with its delivery reference
- [x] 9.2 Confirm the smoke test drives nothing but the page: grep it for any use
      of the runtime, the session or a stand-in directly, and verify every action
      goes through a control it pressed
- [x] 9.3 Confirm the smoke test fails when the harness breaks: temporarily point
      one control at the wrong action, confirm `npm run test` fails, record the
      failure text in the change, then restore it and verify `npm run test`
      passes — **commit or stash before this probe**

## 10. Integration checks

- [x] 10.1 Prove the harness is absent from what players receive: give the page
      module its own sentinel string, run the web build, and grep `web/dist` for
      that sentinel, the dev sentinel and the fakes' sentinel, confirming zero
      matches each while the production code is still present
- [x] 10.2 Prove the harness cannot be reached from production code: temporarily
      import the page from `web/src/ui/`, confirm `npm run lint` refuses it on
      the boundaries rule, record the error text in the change, then delete the
      temporary import and verify `npm run lint` passes — **commit or stash
      before this probe**
- [x] 10.3 Confirm no design crept in: verify there is no stylesheet, no `style`
      attribute, no CSS import and no layout container in the new modules, and
      that no agent is rendered as anything but text
- [x] 10.4 Confirm nothing out of scope crept in: grep the new modules for
      persistence, storage, Concordium, a hash-chained log, and generated
      arrivals, and verify there are no matches
- [x] 10.5 Confirm the layer rules still hold: verify `npm run lint` passes with
      the boundaries rules unchanged, and that nothing outside `main.ts` imports
      `dev`
- [x] 10.6 Run `npm run check` and verify it exits 0 across both workspaces

## Verification evidence

Task 3.5 — the page reaching for a stand-in and for the services layer. This is
the claim the whole session seam rests on, now proven rather than asserted:

```
41:1  error  './fake-services' import is restricted from being used by a pattern.
             The round page talks to the game only through RoundRuntime. Build the
             runtime in round-session.ts                      no-restricted-imports
42:1  error  '../services/round-runtime' import is restricted from being used by a
             pattern. …                                       no-restricted-imports
```

Task 9.3 — the pay control pointed at `sendAgentAway` instead. **Ten** of the
page's twenty-one tests fail, including the scripted round:

```
FAIL  every action has a control … > verifies, pays and collects
  expected [ 'accepted: round-requested', …(6) ] to include 'accepted: payment-made'
FAIL  nothing is hidden … > lets a payment be pressed for an agent never verified
  expected [ 'accepted: round-requested', …(3) ] to include 'refused: not-verified'
```

Task 10.1 — the harness is absent from what players receive:

```
VG_DEV_ROUND_PAGE_ONLY_3c7d04    0 files
VG_DEV_ONLY_SENTINEL_4f1c9a      0 files
VG_FAKE_SERVICES_ONLY_7b2e51     0 files
mountDevRoundPage                0 files
production code present          1 file
```

The page's sentinel is **logged** by `mountDevRoundPage`, not merely exported.
Found while running this task: an exported-but-unreferenced constant would be
tree-shaken on its own, so its absence from `dist` would have proven nothing.

Task 10.2 — the real interface reaching for the harness:

```
error  There is no policy allowing dependencies from elements of type "ui"
       to elements of type "dev"                        boundaries/dependencies
```

Task 10.3 — the elements the page creates, in full: `div`, `p`, `span`, `label`,
`input`, `ul`, `li`, `pre`, `h1`, `button`. No stylesheet, no `style`, no class
attribute, no flex or grid. Every agent is text.

Task 10.4 — no match for storage, persistence, Concordium, x402, a hash-chained
log, `fetch`, a timer or randomness in any new module.

Per the standing rule, the work was committed before every probe, so reverting
could not discard anything.

### Deviations worth noting

- **Task 7a did not exist when the change was approved.** The harness showed
  `paying: no` while a payment ran; the cause was in the runtime, not the page.
  Agreed with the user before changing `services`, and recorded as a
  `round-runtime` spec delta. See design.md — Found while building.
- **A spec scenario was wrong and was corrected**: ending a round with an agent
  still present is *accepted* — `endRound` dismisses everyone first. The
  scenario now uses `not-reached-picking`, the refusal the rules actually give.
- **Task 4.5 found two status reads in the page, both legitimate.**
  `describeStep` compares the phase against the finished state because
  `roundStepPosition` accepts only one of the six steps — the compiler forces
  that narrowing — and `describeOrderStatus` switches on an order's status kind
  to put it into words. Neither gates a control: no comparison decides whether
  an action may be taken, which is what the task is really asking.
- **Task 8.5 was done by the user**, since it needs a person at a browser.
  Confirmed by hand on the dev server: the happy path; a villain caught and the
  payment then refused; an order collected after its round had ended; and
  **hold answers** stepping through verify, pay and delivery one at a time.
  Nothing behaved differently from happy-dom.

## Workflow follow-up

- Commit and push the change once `npm run check` passes.
- Archive the change after the project's review requirements are satisfied.
- Note in the handoff that the first half of the unwired-`main.ts` obligation is
  discharged in the dev direction only: the entry file now builds a real runtime,
  still from stand-ins.

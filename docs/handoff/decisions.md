# Design decisions, and why

The requirements these produced are in `openspec/specs/`; the reasoning for a
single change is in its `design.md` under `openspec/changes/archive/`. What
follows is only the _why_ that no spec states, and that would be guessed wrong.

- **Never a money string for EUDemo — explicit atomic units only.** Measured:
  `'$1.00'` does **not** throw, it silently resolves to USDR. The explicit
  `{amount, asset}` form short-circuits before the default asset table is
  consulted, so EUDemo needs no registration; a money string needs EUDemo to be
  a known asset and there is no loud failure to catch a typo. The price type has
  no shape a string can occupy — that type is the whole defence. See
  `server/src/price.ts`.

- **`spendControls` must list EUDemo, with a cap.** By default a payer accepts
  only assets `findDefaultAsset` knows — USDR alone on Concordium — so an
  unlisted EUDemo demand is filtered out before anything is signed.
  `spendControls: false` is never used: it disables asset checking _and_ every
  cap at once.

- **The payee comes from the registry, never a request or an owner account.**
  CIS-8004 keeps a payment-routing wallet separate from the NFT's owner, and
  `check_badge` returns the owner but not the wallet — so it is a second
  question keyed by the token id that answer carried. For agent 1309 the two
  addresses are _identical_, so an owner-reading bug passes every test against
  the cast; the fixture proving the source must have wallet ≠ owner.

- **A payment that may have moved value is never a failure.** `pending` at every
  layer, kept against its order as runtime state, resolved by asking the chain.
  A failure means no value moved: nothing submitted, or a chain-recorded
  rejection. The shape carries it — `pending` has a transaction, `failed` has
  none.

- **An outage is never a verdict, at every layer.** Chain client, badge check
  and browser ports answer with a value rather than throwing; an unreachable
  card is `unavailable`, never villain.

- **Anything that matters is a compile or lint error — but you have to arrange
  it.** Branded ids, `LegitAgent` so an unverified agent cannot reach the
  payment port, `shared-types` shipping no JavaScript. Yet widening
  `PaymentResult` to three cases produced **zero** errors: producers may return
  a subset of a union, and the one consumer was an `if`/`else` that compiled
  because both branches had a `reason`. The `switch` with a `never` default had
  to be added, and proved by trying to break it.

- **Layers are enforced, not documented** — `eslint.config.mjs` is
  authoritative. A workspace package is not external to `boundaries`, so
  `shared-types` is named as an _element_; the dev page speaks only
  `RoundRuntime`; `three` is confined to `scene` and `assets`.

- **A stand-in and the real thing can disagree about what decides an answer, and
  only a browser finds it.** The harness's villain once verified as _legit_
  because every cast member carried the legit agent's token, and the dev page
  sent the stand-in's decimal amount to a real endpoint that wanted atomic
  units. Hence the by-hand browser step on every change.

- **A record is written by whoever witnessed the thing, never relayed.** The
  log's first plan had the browser subscribe to the runtime and post every
  accepted event. A hash chain protects a record from being edited afterwards;
  it says nothing about whether the record was true when written — so chaining
  the browser's account of a verification the _server_ performed would have
  protected a claim rather than an observation. The server writes its own
  entries at the moment it does the work, and `source` is inside the hashed
  bytes so provenance cannot be edited without breaking a link.

- **A record is worth strictly less than the work it describes.** Recording
  happens after the answer has gone out and can never block, delay, change or
  fail it, which is why `note` returns `void` rather than a promise — a caller
  that _could_ await it is a caller that might. `createKeepReport` runs after
  real money has moved, and that is the case the rule exists for. Proven by
  weakening `/pay` to await the record: a log that never answers hung the
  request for 15 seconds. The price is a gap nothing can see, because positions
  are assigned at append and stay contiguous — recorded in `obligations.md`
  rather than left to be found.

- **The checks behind a verdict are recorded; the role never is.** The deferred
  question, decided in `hash-chain-log`. A logged `passed` with nothing behind
  it cannot be told from an invented one, and withholding the checks protects
  nothing — `/verify` already hands every one to the browser. The role stays out
  because it is a conclusion and the checks are the evidence, and a record
  holding both invites the two to disagree. No event changed shape: the server
  records in its own terms, so **the fifteen stayed fifteen**.

- **Chaining is not comprehension.** The server assigns an entry's position,
  previous hash, source and hash, and validates only that a payload is JSON of
  a kind it knows within a size bound. It does not re-derive the game's fifteen
  event types, and it does not need to. The runtime list of payload kinds lives
  in the server because `shared-types` ships no JavaScript.

- **Appends are serialised, because concurrency forks a chain.** Four code paths
  append where the first plan had one, and two that interleave between reading
  the last entry and writing would both claim the same position and previous
  hash — a break at an entry nobody touched. Proven by removing the queue:
  exactly the two concurrency tests failed.

- **A distinction that cannot be made is not claimed.** Verification reports a
  removal and a reordering as the same problem. Because the position is hashed,
  at the first break they are identical evidence — an entry whose own hash is
  sound sitting in a place that is not its own — and separating them means
  reading past the first break. The spec scenario that claimed otherwise was
  corrected rather than the implementation bent to satisfy it. A line that is
  not an entry at all _is_ distinguishable, so it has its own problem.

- **An append-only record never holds a value that might become a secret.** A
  delivery entry names the order and the form, never the delivery's own
  reference — which is required to become unguessable, and which an append-only
  file could never take back.

- **An identifier that outlives a session is minted uniquely, and the generator
  is injected.** Order references were a per-session counter, so every session
  reused `order-1` and the ledger — rightly — refused the first paid press of
  every live round; the waste grew by one press per round. They are now
  `ord-<UTC stamp>-<ten random base32 characters>`: the stamp for legibility
  beside a ledger line, the ten characters for the uniqueness. **`byte & 31` is
  exactly unbiased because 256 is 8 × 32** — the usual version of that code
  reduces modulo an alphabet that does not divide 256 and quietly favours the
  early symbols, so the distribution is asserted rather than assumed. When the
  cryptographic source throws, the generator throws: a weaker reference would
  look identical to a good one.

  The generator is **given** to the runtime, never reached for, which is what
  kept the change to one new test instead of forty rewrites — production gets
  the unique one, a test may pass a counter and go on naming its orders. One
  test uses the real generator so the page cannot come to depend on a reference
  being short or numbered, and that guard was proven by making the page truncate
  a reference and watching only that test fail. The stand-ins stopped minting
  references entirely, because a unique one needs a clock and randomness and
  `fake-services` exists to be deterministic.

- **A mitigation is recorded as a mitigation, not as a fix.** Unique references
  make the delivery reference impractical to guess, and `obligations.md` says
  exactly that and no more: the reference is still the order reference, so one
  value both names an order and unlocks its report, and the strength is the
  **fifty bits** in the random half rather than the thirty characters' length.
  The owed fix — minting a reference when the report is kept — is unchanged.

- **Every guard is probed in the failing direction**, and specs are written as
  given/when/then so they become tests. Twice over where it matters: the probe
  itself is checked by breaking the thing it guards and confirming that exactly
  the expected tests fail. That caught one of this project's own tests
  comparing a flag against itself and proving nothing.

- **A paid agent stays until the player sends it away, and the order does not
  wait for it.** Decided 2026-12-05 with the real game page, answering the open
  decision. The order continues in the background either way and the report
  lands in the delivery panel whichever the player does, so sending an agent
  away is a gesture and never a step in the round. The alternative — an agent
  that leaves by itself on delivery — makes a cosmetic exit load-bearing and
  invites the report's arrival to be read as _caused_ by it; an order already
  outlives its round by design, and that is the shape this preserves.

- **What is sold is the market data report already built, from agent 1309.**
  Decided 2026-12-05, answering the delivered-service-content decision. It
  exists as a capability with both forms and the AI summary, it has been bought
  over a real EUDemo payment, and it has been viewed and downloaded by hand. A
  second kind of content would be a new thing to sell added underneath the first
  page able to sell anything — the page is the unproven half here, not the
  goods.

- **The agents' starting look is delegated to the visual spec, not decided
  here.** Decided 2026-12-05: of the four open decisions this is the only one
  that is a drawing rather than a rule, so it is answered by whoever draws it.
  Neither neutral nor player theme is chosen in this repo, and the models in the
  game page's second change stay blocked until `docs/visual-spec/` lands. Naming
  the source is the decision; guessing the look would still be guessing.

- **The game opens on a front view of the gate, not the brief's three-quarter
  one.** Decided 2026-12-05 while checking `game-torii` by hand, which is the
  first time anybody had seen the gate at the brief's own start pose. The new
  pose is camera **(0, 17.5, 123)** looking at **(0, 32, 8.5)**, field of view
  unchanged at 40° — distance ≈ 115.4, polar ≈ 97.2°, azimuth 0. It replaces
  `(34, 22, 86)` → `(0, 13, 14)`.

  The reasoning is about what the first frame is for. Square on and further
  back, the gate reads as a gate and the opening reads as a way through, which
  is what a player has to understand before anything else on the page means
  anything. The old pose is a better photograph of the model — it shows depth,
  the machinery block and the taller antenna — and a worse first frame, because
  it puts the gate at an angle a newcomer has to interpret.

  **It is deliberately not part of `game-torii`.** That change's by-hand round
  compares the screen against six reference screenshots taken at the old pose,
  so moving the camera mid-round would mean nothing matched and nothing could be
  concluded. It lands afterwards as its own small change, `start-pose`, which
  **modifies** `game-scene`'s start-pose requirement and the tests that assert
  the old numbers — the first requirement this project rewrites for a reason
  that is neither a bug nor a new capability.

  Checked against the limits already built, because a start pose outside one of
  them would be snapped back on the first frame and the brief's numbers would
  silently not be the brief's: distance 115.4 sits inside 20–400, polar 97.2° is
  under both the hard 115° and the floor-derived limit at this distance
  (≈ 105.6°), the camera's y of 17.5 clears the height floor of 1, and the focus
  point is 8.5 units from the origin against a pan radius of 60. Nothing clamps.

  **The framing gets one more look when the robots arrive.** A front view is
  judged on where the agents stand and walk, and there are none yet — so this is
  the right pose for a gate standing alone, and it is not yet the right pose for
  a round being played. Expect to revisit it, and do not treat this entry as
  settling it for good.

- **The age gate stands on a service that is not live, and the lock is the
  server's.** Decided 2026-12-05. The age-gated service is its own tile, locked
  until the check passes and reading "coming soon" once it does, while the
  market data report stays open to everyone — so a full round plays end to end
  with no age check at all. That keeps the gate off the path every other proof
  runs on, and keeps a by-hand paying round free of the ~8.85 CCD an age check
  costs. The tile says plainly the service is not yet live, because a lock that
  implies a product behind it is a promise the game cannot keep. The server
  enforces it rather than the page because a page-only lock is not a gate:
  `age-gate` already requires an unlock earned rather than claimed, and a
  browser is the one party that must never be believed about it.

- **The price on an agent's card is a tell, not a leak.** Decided 2026-12-06
  with `agent-card`, as its decision 14, and it **overrides decision 1 of that
  brief** — which had every arrived card showing the catalogue price and
  differing in nothing. The legit agent quotes the chosen service's own price,
  the villain asks 0.10 EUDemo and the stranger 0.25, so the cheap one is
  visible before anybody verifies anything.

  The reasoning is about what the game is for. Telling a legitimate agent from
  a convincing fake is the whole exercise, and an undercut is the oldest lure
  there is — a player who learns to distrust a bargain has learned something
  the game meant to teach. A price that is identical on all three cards teaches
  nothing and is one more thing to render.

  **It is still not a role check**, which is the part that matters for the
  code. The offer is attached to an agent when the cast is formed — the one
  place a kind is known, and where it is already dropped afterwards — and read
  off the agent from then on, exactly as its claimed token is. The legit
  agent's offer is the catalogue's own object rather than a copy, so there is
  no second figure to go stale; the stranger's 0.25 is deliberately **not**
  that object, so its quote does not follow a change to the real price.

- **A verdict names an agent by a number, because the registry has no name.**
  Decided 2026-12-06. `check_badge` answers with `badge_valid`, `checks`,
  `issues`, `token_id`, `token_address`, `agent_uri`, `card_sha256` and an
  `on_chain` block, and the Agent Card document's body is never fetched — only
  its SHA-256 is compared. So a passed card reads "Agent #1309".

  Three sources were considered and none taken: the **owner account** is real
  but `server/src/payee.ts` deliberately does not parse it, and reopening that
  boundary for a display string is the wrong trade; **fetching the Agent Card**
  means a new external read inside verification, a parser, and a decision about
  what a card that 404s means, for one line of text; and **inventing a name**
  is forbidden. The id is the registry's own answer, and it stopped being
  dropped rather than being newly asked for, so nothing more is spent.

- **A step the runtime enforces is obeyed, not relaxed.** Found the expensive
  way on 2026-12-06: the agent card's Verify was refused `out-of-order` on
  every agent, because a round's six steps are fixed and picking an agent is
  the third, and the page went straight from the arrivals to verifying.

  The fix was to pick first. The alternative — letting a verification stand in
  for the pick it skipped — would have made the round's own step order
  advisory, and `round-runtime` is explicit that the runtime never takes a
  player's action on a caller's behalf. The pick is _attempted_ rather than
  required: the round will not re-pick an agent it has already judged, nor one
  whose check could not be completed, and for both of those the verification's
  own answer is the one that decides. Picking unconditionally and trusting the
  pick would have broken Try again after an outage, whose status is verifiable
  but not pickable.

- **The favicon is a voxel torii gate, generated from the gate's own box list.**
  Grid green #3ee07a on scene background #14171f, an SVG that reads at 16 px.
  Decided 2026-12-07, and asked rather than invented: nothing in the visual spec
  said what the icon should be, which is why it sat in `next.md` as a decision
  through five changes rather than being quietly drawn.

  The part worth keeping is **how** it is made. `web/src/assets/favicon-icon.ts`
  projects the front elevation of `torii-boxes.json` — the same 233 boxes the
  scene builds the gate from — onto a 16-cell square, and a test holds the
  committed `web/public/favicon.svg` byte-identical to what that produces. So
  the icon cannot drift from the gate on screen, and a hand-drawn gate, which
  would have been about twenty lines either way, would have had nothing stopping
  it. Drawing it freehand was the alternative, and it is the one CLAUDE.md
  forbids.

  It keeps only what forms the pillars and the beam. The gate is the game
  variant: it carries a head, a visor and a 49-box glyph between its pillars,
  and at 16 px those fill the opening until the gate stops reading as a gate at
  all — the whole frame goes to a solid band over two legs. Dropping them keeps
  the beam's upturned tips, which `docs/visual-spec/03-torii-gate.md:56` names,
  and keeps the opening an opening. That selection is one line,
  `isGateStructure`, exported so it can be argued with.

  One thing was got wrong on the way and is worth the warning: the change's own
  spec first asked the icon to show "both crossbeams" with "the gap between the
  crossbeams" visible. The gate has neither — it has **one** top beam with
  upturned tips and an antenna above it. The requirement was written from an
  idea of a torii rather than from this one, and it was unsatisfiable until it
  was corrected against the brief. A spec can invent a visual just as code can.

- **The licence is MIT.** Decided 2026-12-08, with the judge-facing document
  set. It is the licence the stack already is — three is MIT, and the fonts are
  OFL-1.1, which MIT does not conflict with — and a hackathon entry that asks a
  judge to read it should not also ask them to reason about a copyleft
  obligation. `LICENSE` is placed with the set.

- **"Anchor" is Concordium's word, and the docs keep it that way.** The chain
  has two things this project calls anchors and both are Concordium's own
  terms: the **request anchor** (`CCDVRA`) written before a wallet sees an age
  request, and the **audit anchor** (`CCDVAA`) written after a check passes.
  The trust log's own `register-data` transactions are **checkpoints** in the
  judge-facing documents, not anchors.

  The reason is that a reader meeting "anchor" three times in two paragraphs
  cannot tell which of three unrelated things is meant, and the two age ones
  are already hard enough to keep apart. The code is **not** renamed —
  `log-anchor`, `.anchors.jsonl` and `preflight:anchor` keep their names, and
  `openspec/specs/` is authoritative for requirements — so this is a
  vocabulary decision about the documents only, and the one place it has to be
  stated or somebody will "fix" the inconsistency in the wrong direction.

- **The judge-facing documents list the known issues, with the planned fix for
  each, and promise no commits after the deadline.** Decided 2026-12-08.
  `docs/known-issues.md` is written from `docs/facts/F-known-issues.md`, which
  separates what is **held by test because a working testnet will not produce
  the state** from what is a **real limitation a reviewer could hit** — and
  both groups are shipped rather than only the flattering one.

  Two reasons. A reviewer who finds an undisclosed limitation discounts
  everything else in the document; a reviewer handed the list reads the rest as
  measured. And this repo's own record is full of gaps recorded deliberately
  rather than hidden, so a submission that concealed them would misrepresent
  how the work was actually done. **The no-commits-after-the-deadline promise
  is in the documents** so that what a judge clones is what was submitted, and
  the git history proves it either way.

  **Which issues are rows of their own is the operator's call, and two were
  taken out again on 2026-12-08.** Placement added the **Agent Card's keyboard
  order** and, folded into the "No mobile support" row, the **absence of a
  stated minimum window size**; review removed both. The window size is covered
  by "No mobile support" as that row was first written, and the card's Tab order
  did not earn a row. Both remain true of the code and both are still owed at
  the video run via `handoff/obligations.md` — **this is a decision about what
  the judge-facing list says, not a claim that either was fixed.** They are not
  to be re-added by a later pass that re-derives the list from the code.

- **The Agent Cards' public sources are the two gists**, recorded here because
  the repo never held them. Agent **1309**'s card is gist `8767e8b7…` and
  impostor **1484**'s is gist `3138383e…`, supplied by the operator on
  2026-12-08; the full URLs go into `docs/chain-setup.md`.

  This closes a gap the lookup of 2026-12-08 found and could not close from the
  repo: the card URL appears in **no tracked file and has no setting**, because
  the **registry** fetches the card and compares its SHA-256 to the on-chain
  `metadata_hash` — this server never fetches it, which was a deliberate
  decision recorded above. So the URL was knowable only to a human, and 1484's
  broken badge — a card edited after its hash was pinned — could not be
  demonstrated to a judge without it. **Nothing in the code gains a dependency
  on these URLs**; they are documentation of how the two tokens were set up
  outside this repo.

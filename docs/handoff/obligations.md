# Open obligations, gaps and deferred questions

## Owed work, not yet scheduled

- **`server/src/paying.ts`'s comment overclaims what the client side checks.**
  Found by the document verification on 2026-12-08, and it is about the code
  rather than a document. `paying.ts:213`'s `buy` adapter takes only `order`
  and discards the `payee` and `price` the server established, while the
  comment at `:214-219` says both "are checked against what the agent demands,
  and a disagreement is refused loudly". The only client-side check that runs
  is `spendControls.allowedAssets` — network, asset and `maxAmountPerPayment`
  (`server/src/payer.ts:143-156`); the demand's `payTo` is never compared with
  the registry's `get_agent_wallet` answer. **Nothing is unsafe and no document
  is wrong**: the payee guard that matters is server-side and does run
  (`server/src/payment.ts:292-299`), which is also how the judge-facing
  documents describe it. What is owed is to **make the comment true or correct
  it** — a comment claiming a guard that is not there is how a later change
  comes to rely on it.

- **`.claude/commands/setup.md:19` quotes about 25+ CCD "for an age check".**
  The measured figures are **~9–11 CCD for a passing check** and ~4.4–5.6 for a
  refusal, and 25 appears nowhere else in the repo. It is defensible as
  headroom — a reviewer wants to run several checks and a checkpoint — but it
  reads as the cost of one. **Left as written on purpose**: changing it is a
  wording decision and the figure is not wrong as advice. Decide whether it
  should say "headroom for several checks" or carry the measured cost.

- **`.claude/commands/setup.md:19`'s step 7 will say "NOT ready" on a fresh
  clone, whatever the balances are.** `preflight:anchor` fails when the record
  is empty — `.log.jsonl` is git-ignored, so there is nothing an anchor could
  pin yet — and also when the merchant agent is not answering. The step
  presents it as a balance check, so a reviewer following it on a clean
  checkout meets a red answer that is not about their funding. Found
  2026-12-08.

- **Finish round does not reset the game — a reload is needed.** Found while
  checking the documents on 2026-12-08. Pressing **Finish round** in the
  delivery panel ends the round, which is what it promises and what
  `delivery-panel`'s by-hand round confirmed, and the gate is free again. What
  it does not do is return the page to the state a player started from, so a
  player who wants a clean second round reloads. **Who it affects: a reviewer
  playing twice**, which is exactly what the owed "second paid round in one
  session" check does — and a reload is the one thing that **loses every paid
  order**, per the item below, so the two gaps compound. The planned fix is the
  order-persistence work already owed before the real game page; until then it
  is a known issue in the judge-facing documents rather than a bug being
  chased.

- **There is no WebGL fallback: an unsupported browser gets a blank page with
  no message.** `createGameScene` is called un-caught at
  `web/src/game-page.ts:185`, so a missing context throws, the module stops and
  nothing else on the page is ever built — the player sees a bare #14171f
  document. There is no feature detection and no `noscript` anywhere in
  `web/src`. **Who it affects: anyone opening the game without WebGL** — an old
  browser, a locked-down machine, a VM with no GPU passthrough, or a judge on
  hardware nobody tested. The fix is small and not yet built: detect the
  context before building the scene and render a plain message naming the
  requirement, which is also the natural place to say what the game needs.
  Found by `docs/facts/E-controls-and-flow.md` on 2026-12-08.

- **There is no mobile support, and no minimum screen size is stated
  anywhere.** Only two breakpoints exist — 760 px takes the service window to
  one column and 900 px takes the delivery panel to full width less 16 px — and
  the agent card is a fixed 300 px with no width query. Touch is wired for
  orbit and dolly/pan (`TOUCH.ROTATE`, `TOUCH.DOLLY_PAN`) but **no by-hand
  touch round has ever been taken**, so whether the game is playable by touch
  is unconfirmed rather than claimed either way. The wallet settles it anyway:
  the age lock needs the Concordium Wallet for Web, a desktop Chrome extension,
  so **a phone cannot complete an age check at all**. **Who it affects: a judge
  who opens the link on a phone.** The planned fix is to say so plainly in the
  judge-facing documents rather than to build a mobile layout, which no brief
  specifies and which must never be invented.

- **Settled: `age-lock`'s by-hand round passed on 2026-12-07, and five of its
  checks are owed at the video run.** What passed: the locked card with its
  amber 18+ pill and the other two tiles still coming soon; Connect wallet, with
  the account shortened 4 + 4 in the window's header; the real waiting steps;
  **UNLOCKED · 18+ VERIFIED** with **View record ↗** opening the request anchor;
  the card locked again after a reload with **no connection requested on load**;
  and a declined proof showing its own message, offering no Try again, and
  leaving **no audit anchor** after its request anchor. **It found no bugs.**

  **It settled the check this file had carried since `age-anchor-visibility`.**
  The server's `[voxel-guard/server] age audit anchor registered: …` line was
  seen beside **two real audit anchors** — `105055b4…3b5` and `b1179716…678`,
  from two passed checks in one session. That line was proven by test only
  before today, because an age check that anchors costs CCD and
  `age-anchor-visibility` spent nothing. `handoff/concordium.md` has the
  transactions, and says plainly that the round's three **request** anchors were
  not recorded, so its ~22 CCD is an estimate rather than a reading.

  **Five checks stay owed at the video run**, each because a working machine
  will not produce the state on request:

  1. **No extension** — needs the extension disabled or removed, which also
     ends the session's connection.
  2. **An extension too old to answer** — needs a build without
     `requestVerifiablePresentationV1`.
  3. **Another wallet window already open** — needs a second prompt racing the
     first; reachable by leaving a window open and pressing Prove, but it is a
     timing exercise rather than a step.
  4. **An outage** — needs the server, the node or an anchor to fail mid-check.
  5. **The keyboard pass** — Tab through the open window with the area showing
     controls: the four cards in reading order, the area's controls immediately
     after the shop card, then close. Every step is held by test; what no test
     gives is whether the ring is visible against the card.

  **And the server's `failed` outcome stays owed as a gap rather than as a
  check.** It is **not reachable by hand at all**: the wallet pre-filters a
  request its holder cannot meet, so no proof is ever produced to be refused.
  See "The server's `failed` verdict on an age proof has never met a real proof"
  below, which `age-lock` does not close and does not pretend to — what it adds
  is the sentence a player would read if it ever happened, held by test.

- **The audit anchor's transaction is now deliberately never sent to a
  browser.** Decided 2026-12-07 with `age-lock`, and it closes a question rather
  than leaving one: the brief asked for the audit anchor behind the card's link,
  and the only transaction a browser is ever given is
  `AgeOutcome.anchorTransaction` — the **request** anchor. Widening the outcome
  was already rejected by `age-anchor-visibility` for the reason recorded below,
  so the card links the request anchor and says "Age proven · request recorded
  on chain", with a scenario asserting the words audit anchor appear nowhere on
  it. **The discovery gap below is unchanged**: an operator still reads an audit
  anchor with `npm run preflight:anchor -w @voxel-guard/server`, and a back-link in the anchor is still
  the remedy.

- **Settled by deletion: `main.ts` is gone.** It was half wired — the dev
  direction only — and `root-and-favicon` removed it on 2026-12-07 along with
  `game.html` and the placeholder it rendered. A `find` over the repo returns
  nothing. Corrected on 2026-12-08, after `docs/facts/F-known-issues.md` found
  this entry still claiming otherwise.
- **A stuck pending has no way to become failed.** Since `agent-delivery` §1,
  every answer after the payment signature has been sent is `pending` rather
  than `refused`, which is what stops an order being paid for twice. The cost
  is that a pending with no transaction can never be resolved, so the order is
  stuck for good — most visibly when a signature is declined and answered with
  a second `402`, which provably settles nothing. The fix is not to read intent
  out of a status code: **compute the transaction hash from the signed payload
  before sending it**, so there is always a hash to ask the chain about, and
  once the payload's expiry has passed with no such transaction on chain,
  resolve it as `failed` — at that point it can never settle, so saying so
  claims nothing about money that is not already true. Not built; recorded here
  deliberately.
- **An answer the server could not record leaves a gap nothing can see.**
  Recording never blocks or fails the work, which is the right trade and is
  deliberate — but the chain cannot show the hole, because positions are
  assigned at append and stay contiguous. A verification that answered and was
  not written down leaves no trace in the record at all. The failure is
  reported in the server's own output, and that is the only signal. Closing it
  properly needs a position reserved before the work rather than assigned
  after, which is a different and more fragile design; recorded here
  deliberately.
- **Resolving a pending payment is not recorded.** `/payment-status` answers
  from the ledger without submitting anything and may be asked as often as
  somebody presses a control, so recording every ask would assert work that did
  not happen. Telling a poll that merely _read_ the ledger from one that
  actually _settled_ a payment against the chain needs `PaymentService` to say
  which it did. Small, and inside the payment path, so it wants its own change.
  The same reasoning keeps `POST /delivery` out of the record: it asks where a
  delivery is and hands nothing over.
- **The record grows without bound, and verifying re-reads all of it.** One
  line per verification, payment and delivery, forever; the readout verifies the
  whole file on every read. Years from mattering for one local player, and every
  remedy — rotation, pruning, compaction, incremental verification — is in
  tension with an append-only chain or with a verdict that must never be stale.
  **The anchor has now settled the shape of that problem**: anything which
  shortens or rewrites the record makes every anchor over the removed part read
  `contradicted`, so a remedy has to say what it does to the anchors as well as
  to the file. That is a constraint the question did not have before.
- **A node that fails only _during_ a proof check can turn a good proof into
  `failed`.** Judging asks the node whether it is answering before the check and
  again after any rejection, and only calls a rejection `failed` when the node
  answered both times — so an unreachable or slow node becomes `unavailable`
  rather than an accusation. The residual case is the narrow one in the middle:
  a node that answers before, fails inside `createChecked` in a way the library
  catches as a rejection, and answers again afterwards. That reads as a bad
  proof, and a player who is old enough is told their proof did not hold.

  **The remedy is a new attempt**, which works: a session is judged once, so the
  player begins a fresh check with a fresh session and a fresh anchor. The cost
  is a retry and another request anchor's fee. **Deliberately not chased**:
  closing it properly means either the library distinguishing its own network
  failures from proof failures, or us reimplementing its checks to find out —
  and the window is one node failing inside a call that begins and ends with it
  answering. Found while building `age-proof-unlock` §4 and recorded rather than
  left to be discovered from a confused player.

- **The age cutoff is computed in local time, inside the SDK.**
  `addMinimumAge` calls `getPastDate`, which reads `new Date()` and takes the
  local year, month and day. So the day a holder becomes old enough follows the
  server's timezone, and two servers either side of midnight UTC can disagree
  about somebody whose birthday is today. Found while building
  `age-proof-unlock` §2 and left alone deliberately: the arithmetic is inside
  the library the wallet also uses, and replacing it with our own would mean
  keeping two implementations of an age boundary in agreement forever. One day
  of skew at one boundary for one local player is the better bargain. **What
  would change the calculation** is the server facing players in more than one
  timezone, at which point the cutoff wants to be computed once, in UTC, and
  passed as an explicit range instead of asked for by age.

- **The cap on age checks in flight is not a defence against a determined
  caller.** The server refuses to begin a check while a configured number of
  its own are unjudged, which falls back to a finite eight when nothing says
  otherwise — so an absent setting never means no limit, and a stuck browser
  costs a few CCD rather than the fee balance. A caller that _judges_ each
  check before beginning the next still spends, one request anchor at a time,
  and nothing here stops it. Bounding that properly needs a caller identity
  this server does not have and does not need for one local player. Sessions
  also expire after fifteen minutes by default, which keeps the gate's
  in-memory map from growing and frees the cap after an abandoned check — but
  that is hygiene, not a rate limit. Recorded while building
  `age-proof-unlock` §7.

- **An audit anchor cannot be found again.** A passed age check writes a
  `CCDVAA` transaction carrying the hash of its audit record, and **that
  transaction is named only in the server's own output**. The log entry holds
  the request anchor's transaction and the record's hash — the shapes have no
  field for a second transaction, and the compile-time proofs that keep
  personal data out are the same ones that fix the field list. So somebody
  holding the entry can find the _request_ anchor, confirm a check was begun,
  and compare the record hash against a `CCDVAA` **only if they are handed its
  transaction**; there is no way to search for it.

  This is the age check's version of the gap already recorded below for the
  record's own anchors: the bytes are readable by anyone, the format is
  documented, and what is missing is discovery. The record's anchors solved it
  with a back-link chaining each anchor to the one before; the obvious remedy
  here is the same, and the open question in `age-proof-unlock`'s `design.md`
  about optional public info in the anchor is the other half of it.

  **This happened, on 2026-12-04, exactly as written above.** §4.2's audit
  anchor went out correctly — `79843c2e…66db`, 14 s after the request anchor,
  its hash equal to entry 19's record hash — and the operator could not find it.
  It took reading the facilitator's account history off the chain. So this is no
  longer a theoretical gap: it cost a by-hand round its evidence, and the
  recommendation below is now owed rather than optional.

  **Narrowed, not closed, by `age-anchor-visibility` on 2026-12-05.** An anchor
  the server writes from now on is in its own index and findable there, and any
  anchor at all can be resolved by handing `preflight:anchor` its transaction.
  **The back-link is still missing**, so this stays open: an index that is
  deleted cannot be rebuilt from the chain, and somebody outside this repo
  holding only an account address still cannot enumerate these anchors — the
  installed SDK cannot list an account's transactions at all, which is why the
  index records what the server writes rather than discovering it later. The
  remedy is unchanged: a back-link in the anchor, chaining each to the one
  before, as the record's anchors already do.

- **The audit anchor's transaction is not reported where anybody is looking** —
  scheduled as `age-anchor-visibility` in `handoff/next.md`, deferred out of
  `age-proof-browser` rather than built inside it. Separate from the discovery
  gap above: this one is about the moment it is written, not about finding it
  later. Three things combine, and none is wrong alone —

  1. `age-anchoring.ts:81` reports through a sink wired to `console.error`
     (`index.ts:117`): one unprefixed line on **stderr**, which at a glance
     reads as an error.
  2. It is printed when the submission **returns**, 14 s after the player was
     told `passed` and the operator stopped watching.
  3. Nothing else names it, per the obligation above.

  **Four options, and a recommendation.** Nothing is built; this needs a
  decision first.

  - **Prefix and label the line** so it is findable in scrollback and does not
    read as a failure — `[voxel-guard] age check anchored (audit): <tx>`, and a
    matching line for each failure the sink already reports. **Cheapest, and it
    fixes the "looks like an error" half only.**
  - **Print it on stdout rather than stderr**, keeping failures on stderr. Small,
    and arguably more correct: a successful notarisation is not a diagnostic.
  - **Add it to the pre-flight.** `preflight:anchor` already prints chain and
    file state and spends nothing; it could list the recent `CCDVAA`
    transactions with the record hash each one carries. **This is the one that
    makes an anchor findable after the fact rather than only at the moment it is
    written**, which is the half the two above do not touch.
  - **Put it in the trust log or the outcome.** Rejected unless the shape
    question is reopened deliberately: the entry and `AgeOutcome` field lists are
    fixed by the same compile-time proofs that keep personal data out, and
    widening them for an operator's convenience is how those proofs stop meaning
    anything. The obligation above is the place that decision belongs.

  **Recommended: the first and third together** — label the line so a watching
  operator sees it, and teach the pre-flight to list recent audit anchors so one
  can be found later without a block explorer. Both are additive, neither
  touches a shape, and together they cover the moment _and_ the afterwards.

  **Done on 2026-12-05 as `age-anchor-visibility`, and it spent nothing.** The
  line is now `[voxel-guard/server] age audit anchor registered: transaction
<tx> carries audit record <hash>`, carrying the record hash so the line alone
  answers what the anchor covers. The server keeps its own index of the audit
  anchors it submits, `server/.age-anchors.jsonl`, and `preflight:anchor` lists
  the recent ones and reads each back off the chain to say whether the bytes
  there carry the hash it was recorded under. Given a transaction it resolves
  that one anchor whether or not the index knows it, which is the only way back
  for the two written before the index existed — and the way §4.2's
  `79843c2e…66db` was confirmed again, by the tool this time rather than by eye.

  **The second option was deliberately not taken.** Success still goes out on
  stderr beside the failures, because splitting the sink widens
  `createAgeAnchoring`'s parts for no findability the label does not already
  give. Worth revisiting only if a real operator still misses the labelled line.

  **Settled on 2026-12-07: the line has now been seen beside two real audit
  anchors.** `age-lock`'s by-hand round put two passed age checks through the
  game page and the operator watched it arrive for each —
  `105055b4…3b5` and `b1179716…678`. It was proven by test only until then,
  because an age check that actually anchors costs ~8.85 CCD and
  `age-anchor-visibility` spent nothing. What it was for held up: the line is
  findable in scrollback, it names the record its anchor covers, and it arrives
  after the page has already said passed. `handoff/concordium.md` has the
  figures.

- **Four of the scene's five deferred by-hand checks are now cleared; one is
  not.** `game-scene` was checked by hand on 2026-12-05 and passed: flat
  #14171f with no scroll bars, the start pose exact — **at the then-current pose
  of `(34, 22, 86)` → `(0, 13, 14)`, distance 80.1, polar 83.6°, which
  `start-pose` has since replaced** — zoom stopping at 20 and 400 with no
  bounce, the camera's height floor holding at 1.0, straight down at 0.0°, the
  focus point stopping at 60 units, and both the harness and the ordinary page
  unchanged. Five checks could not be judged then, because nothing was in frame
  to judge them by. `game-torii`'s round took two and `start-pose`'s took two
  more, both on 2026-12-05:

  1. **Framing** against `01-first-load.png` — **CLEARED**, at the old pose:
     the top beam cut by the top edge, the navy beam ends in the top corners,
     the slabs at the right height, a grid line through each pillar's centre,
     the portal filling the opening down to the floor, pose
     `(34, 22, 86)` → `(0, 13, 14)`, distance 80.1, polar 83.6°. **Checked
     again at the new pose** by `start-pose`: head-on, the whole beam and the
     navy tips in frame, pose exact at distance 115.4 and polar 97.2°. What was
     **not** compared either time is the front and side framing against
     `03-gate-front.png` and `03-gate-side.png` — see the video-run list below.
  2. **Light direction** — **CLEARED**, confirmed by hand on 2026-12-05 after
     the fact: front faces brightest, −x faces distinctly darker, undersides
     darkest but **not** black (the hemisphere's ground tone lifts them), no
     shadows anywhere and the grid unbroken under the feet, each face one flat
     tone — and from behind the gate the near faces are the dark ones, which is
     what proves the rig is fixed to the **world** and not to the camera.
  3. **Glow colours** — **CLEARED**, and they were the first real proof that an
     unlit colour skips tone mapping: a pillar light sampled **exactly
     #3ee07a**, the rim bright along both pillars and the beam's underside and
     absent along the floor, the grid and the far side of the gate visible
     through the portal, nothing behind it darkened, no bloom halo and hard
     voxel edges.
  4. **The look-up limit at 115°** — **CLEARED** during `start-pose`'s by-hand
     round: dragged down, the camera stops dead with the gate overhead, no
     bounce.
  5. **Resize** — **CLEARED** in the same round: the view fills the window at
     every width, nothing stretches, the gate's proportions hold, no scroll
     bars.

  **Settled: all five are now done.** The three the brief deferred itself —
  framing, light direction and glow colours — plus the two the floor made
  possible, resize and the look-up limit. Nothing in `game-scene`'s by-hand
  backlog is outstanding.

  **One more pan at the limits is also CLEARED**, and with it the last owed
  confirmation of the clamp-order fix below: at the edge of the pan circle the
  logged pose never went past a limit.

  **How to sample a colour on this machine, learned the expensive way.** The
  display is Display P3, so a raw screenshot sample of the pillar light reads
  **#48de7e** — that is the display profile, not the render. Converted to sRGB
  it is exactly #3ee07a. Any future pixel reading has to be converted before it
  means anything, or the check cannot be judged at all.

- **Three of the grid's own by-hand checks were not separately reported, and
  still are not.** `game-grid` passed by hand on 2026-12-05 at pixel ratio 1 —
  green lines in two directions, brightest near the centre, wider toward the
  camera, fading with no horizon line or band, matching `02-grid-start.png`.
  Not separately reported, and so not claimed: the **pixel reading of about
  #296348** on #14171f, which is the one measurement that would prove an unlit
  colour reaches the screen unchanged; the **close-up**, where a line should
  grow on screen while keeping its width on the floor; and the **rim at the far
  zoom limit**. `game-torii`'s round reached none of them.

  The rim matters most, because of what the change found. **The brief's prose
  says the wavy edge makes "about 10 bumps around the circle"; the brief's own
  formula makes four**, stable at every sampling density from 360 to 7200, and
  `02-grid-top-down.png` shows a few broad lobes rather than ten ripples. The
  formula was built and the screenshot agrees with it, so the prose is a
  mis-description — but **nobody has yet looked at the rim in this build** and
  confirmed it there. Cheap to settle: zoom to the far limit and orbit to
  straight down.

- **Three by-hand checks are owed at the video run.** Seven were owed after
  `game-torii`; `start-pose`'s round took three of them — resize, the 115°
  look-up limit and one more pan at the limits — at the pose the game now
  actually opens on, and light direction was confirmed after the fact. What is
  left:

  1. **Front and side views** against `03-gate-front.png` and
     `03-gate-side.png`, including the taller antenna on the +x side and the
     machinery block at the back. Those two screenshots are orbit views, so the
     new start pose does not affect them.
  2. **The grid's rim from straight above at distance 400** — four broad lobes,
     no hard edge.
  3. **A grid line pixel reading about #296348**, converted out of Display P3
     first.

  None of the three depends on the start pose, so none of them is waiting on
  anything. All three are `game-grid`'s or the gate's own silhouette — nothing
  from `game-scene` is left. They need one sitting with the app open.

- **Four of the service window's checks are owed at the video run.** Its
  by-hand round on 2026-12-06 passed on everything that is about what the
  window _is_: centred over the dimmed scene, the 2 × 2 cards with their icons,
  the Market data report reading **"from 0.25 EUDemo · Instant · 3 agents
  available"** — the price and the count arriving from the catalogue and not
  from the window — three amber coming-soon cards, no focus ring on open
  (decision 6), and nothing in the bottom 140 px. What was **not** taken is
  everything that needs a second interaction:

  1. **Hover** — the available card's green edge and glow against
     `03b-tile-hover.png`, and a coming-soon card keeping its amber with no
     green glow (decision 8).
  2. **Tab order** — the ring cards → close → first card, with the ring landing
     where `03b-tile-focus.png` shows it. This is the one most worth seeing: the
     close button sits earlier in the document than every card, so the browser's
     own order is wrong here and the trap overrides it.
  3. **The three ways of closing**, and that the camera does not move behind the
     dim — Esc, a full click outside, a press outside released inside leaving it
     open, and the × — each leaving the gate free and hoverable again.
  4. **Narrow** — about 799 px wide and still 2 × 2 at 900 × 900
     (`03b-window-narrow.png`), stacking below 760 px.

  **All four are held by test**, which is why the round stopped where it did
  rather than being blocked: 113 new tests cover the focus ring in both
  directions, every close route, the press/release pair and the breakpoint. What
  no test can give is the look of them, and a stand-in and the real thing can
  disagree about what decides an answer. They need one sitting with the app
  open, and the video run is already that sitting.

- **Settled: the round flow now sends as many agents as the window promises.**
  The catalogue says **3** available agents for the market data report — the
  legit agent, a villain and a stranger — and the player reads that before any
  agent exists. `agents` discharged this on 2026-12-06: `game/cast.ts` reads the
  size off the service it is handed and refuses to form a plan when the count
  and the kinds disagree, so a window promising three and a round sending two
  throws rather than reaching the floor. The guard is a **source** test —
  `cast.source.test.ts` reads the module as text and fails on a bare `3`
  anywhere in it — because an equality assertion would stay true right up to the
  day someone typed the number beside the constant. Kept here rather than
  deleted: the reasoning is in `service-window`'s `design.md`, decision 9, and
  the obligation's own note at `web/src/game/services.ts:41-52` is what the test
  answers.

- **Settled: the robots' leaving and verdict looks have been seen, and the
  looks were confirmed properly on 2026-12-07.** `agents` left both owed
  because nothing on the page could finish a round or reach a verdict.
  `agent-card`'s by-hand round on 2026-12-06 took them: all three verdict looks
  landed with their cards, and an agent sent away glided back into the portal.
  `delivery-panel`'s round named what they actually look like — **the villain a
  red X with a red marker, the legit agent blue, the stranger grey** — which is
  the detail the first sighting did not record. Kept here rather than deleted because the round reached them
  only after two bugs, and those are worth carrying:

  1. **Verify was refused `out-of-order` on every agent.** The round's six steps
     are fixed and picking an agent is the third; the page went straight from
     the arrivals to verifying, so step four was always a step early. Fixed by
     obeying the rule rather than relaxing it — the card picks, then verifies.
     The dev harness never showed it, because its operator presses a pick
     button by hand.
  2. **An agent sent away came back and replayed its exit** whenever another
     was sent away. The cast is diffed by id, and a robot dropped after its
     exit left no trace — so an id still being listed looked new and was built
     again, mid-exit. Fixed on both sides: the page drops a sent-away agent
     from the cast, which is the model `game/cast.ts` already stated, and the
     scene now remembers what has walked home.

- **Settled: the payment's by-hand round passed, and it spent 0.25 EUDemo once.**
  On 2026-12-06, order `ord-20261206-203405-wsczeocerh`, transaction
  `236f50b6…01ce` — the **first time a press on the player-facing page moved
  money**. PAYING on the paid agent's card and on neither of the others, PAID
  then "Paid · report delivered", **View payment ↗** opening the real
  transaction, the player's EUDemo down by exactly 0.25, and Pay blocked on the
  villain and the stranger. Read back off the chain afterwards for nothing:
  finalized, one `TokenTransfer` of 250000 EUDemo to agent 1309's wallet, fee
  sponsored by the facilitator. `handoff/concordium.md` has the figures.

  **It found no bugs, which is the first time a by-hand round here has not.**
  Kept rather than deleted because that is a claim worth qualifying: the two
  bugs it would have caught were designed out rather than found, by writing the
  payment-row decision into a pure module instead of into the page. The round
  proved the wiring; it did not prove that a round without findings means the
  next one will be clean.

- **Nothing here reads a payment back off the chain, the way `preflight:anchor`
  reads an anchor.** Found on 2026-12-06 while confirming the round's payment,
  and it cost more than it should have. `preflight:anchor` resolves the
  transaction and answers "not a registration of data at all" — which is
  **correct and sounds like a failure**: that branch in
  `server/src/anchor-node.ts:109-129` is reachable only after the status is
  `Finalized`, so the unhelpful answer is itself proof the chain has it. But it
  reports no asset, amount or parties, and the explorer's API gave nothing
  either (ccdexplorer v1 `Not Found`, v2 `Unauthorized`), so those had to come
  from a throwaway `getBlockItemStatus` script.

  The remedy is small and obviously worth it before the video: teach the
  pre-flight to resolve a **payment** as well as an anchor — the transfer's
  asset, amount, sender, receiver and finalisation — so confirming a payment is
  one command and not a script somebody writes twice. It spends nothing, since
  reading the chain is free.

  One thing that lookup established for the first time and is worth keeping:
  **the player pays no chain fee.** The transfer's fee was sponsored by the
  facilitator at a cost of `8337649`, with the sender's own cost `0`. That is
  what the design intends, and until now it was inferred from two balances
  rather than read off the transaction.

- **Five of the payment's checks are owed at the video run, and each is owed
  for a reason, not an oversight.** A testnet will not produce any of these
  states on request:

  1. **Payment pending, and Check again** — needs a payment that submits and
     does not confirm. A testnet confirms or rejects.
  2. **Payment unsure, and no Retry** — the hardest of the five. **`/pay` never
     answers `unknown`**: it arrives only from `/payment-status`, and only for
     an order whose record the server can no longer read. Reaching it by hand
     means damaging the ledger deliberately, which is a different exercise.
  3. **Payment failed, and Retry** — needs the chain to reject a well-formed
     payment.
  4. **Delivery failed, and Try again** — needs the agent to refuse a report it
     has already been paid for.
  5. **A second paid round in one session** — cheap, and skipped only because
     the round was budgeted for one payment. It is the check that proves the
     ledger does not block a _fresh_ round, as against the same order.
     **Now held by test as well**, since `delivery-panel`: the real runtime
     finishes a round through the panel and is then driven through a whole
     second one, ending with two orders under two different references
     (`web/src/agent-card-round.test.ts`). What a test cannot settle is whether
     the real server's ledger agrees, so the by-hand half stands.

  **All five are held by test**, which is why the round stopped at them rather
  than being blocked: `web/src/agent-card-round.test.ts` drives every one of
  them through the real round runtime and the real card flow, and
  `web/src/ui/agent-card-view.test.ts` pins each row's own view model. What no
  test gives is the look of them, and the video run is already a sitting with
  the app open.

- **Settled: the delivery panel's by-hand round passed on 2026-12-07, and four
  of its checks are owed at the video run.** What passed: Open report on the
  delivered card with no panel opening by itself, the panel's look and its
  scrolling report body, the proof block against the real payment with **View
  payment ↗** opening the real transaction, the report reading cleanly with its
  "In short (AI-written)" label, Download saving the server's own JSON, × and
  Escape closing the panel while the round and the paid card stay, and **Finish
  round** ending the round and freeing the gate.

  **It found one bug**, and where it hid is the part worth carrying: the report
  body overflowed the panel instead of scrolling, so Download and Finish round
  could not be reached. `.vg-dp__body` had **no CSS rule at all**, so the
  scrolling `.vg-dp__report` inside it sized itself against a box with no height
  of its own; and a flex item's `min-height` defaults to `auto`, which means
  "never shrink below your content", so `overflow-y: auto` had nothing to do.
  **No test could have caught it**: every assertion was over the view model and
  the nodes, and both were correct — what was wrong was the layout, which only a
  browser computes. The guards added after it read the stylesheet's own rules as
  text, which is the honest thing a test can hold here.

  **Four checks stay owed at the video run**, each for a reason:

  1. **A second paid round in the same session after Finish round** — the gate
     is free and a new round starts, but nobody has paid twice in one session
     through the panel. Held by test over the real runtime (two orders, two
     references); what a test cannot settle is whether the real ledger agrees.
  2. **The couldn't-load state and its Try again** — needs the report view to
     fail while the payment succeeded, which a working server will not do on
     request.
  3. **The narrow layout under 900 px** — the panel stops being a fixed 440 px
     and keeps 16 px each side. Needs a deliberate resize.
  4. **The Tab order** — the ring inside the panel with the × last, and focus
     returning to Open report on close. Every step is held by test; what no test
     gives is whether the ring is visible against the panel.

  **One thing to know before taking them. `WEB_ORIGIN` must be the origin the
  browser actually uses**: reading the report is a cross-origin `GET` and the
  server grants CORS to one exact string, so `http://localhost:5173` and
  `http://127.0.0.1:5173` are not interchangeable — and the couldn't-load state
  is the honest reading of a mismatch, so a wrong `WEB_ORIGIN` looks like a
  failed report rather than a configuration error.

- **Three of the agent card's checks are owed at the video run.** Its by-hand
  round on 2026-12-06 passed on sameness, placement beside a robot, verifying
  all three against the live registry, the verdict reaching each robot with its
  card, Pay reporting a request, hiding and sending away. What was **not**
  taken:

  1. **The card at the screen edge** — orbit until a robot leaves the view and
     compare the parked card against `07-card-edge.png`: 16 px inside the edge
     and **no tail**, because a tail there would point at nothing. The six
     placement cases are pinned by test, including that one, so what is missing
     is the look of it rather than the arithmetic.
  2. **The keyboard pass** — Tab through a passed card (× then Pay then Send
     away, each with a 2 px #3ee07a ring, a disabled Pay skipped), and Escape
     to hide. Every step is held by test; what no test gives is whether the
     ring is visible against the panel.
  3. **The fee balance before and after verifying.** Verification is proved to
     spend nothing by construction — it reads the registry over MCP, and the
     server's only chain writer is `/anchor` — and a route test runs it against
     anchor parts that throw if they are reached. **Nobody has watched the
     balance across a real check**, which is the one reading that would settle
     it from outside. Free to take: read the facilitator's CCD before the round
     and after the three checks, and expect no change.

- **Settled, and worth keeping: nothing on the game page could end a round,
  and now one thing can.** `handoff/next.md` §0a recorded the hazard precisely
  — a finish calls `flow.reset()`, which clears every card phase and closes the
  open card on the same tick, so a player who had just paid would lose "Paid ·
  report delivered" before reading it.

  `delivery-panel` answered it on 2026-12-07 **without weakening the reset**,
  and the three parts are worth carrying because each was a choice: the finish
  is reachable only from inside the panel, which opens only after the report
  arrived and only because the player asked; the panel **owns its content**, a
  snapshot taken at open, so it reads nothing that a reset can clear; and the
  page ends the round **before** the panel closes, so a refusal leaves
  everything exactly as it was. `web/src/delivery-panel-finish.test.ts` drives
  the real card flow and the real panel together and asserts both halves, and
  `game-page.source.test.ts` holds that `runtime.endRound` appears in exactly
  one place.

  **A premise of the plan was wrong and is recorded rather than quietly
  dropped**: a pending payment does **not** refuse a finish —
  `round-runtime` says a payment awaiting an answer is not a payment in flight.

- **The game page's own flow is only proved by reading its source.**
  `web/src/game-page.ts` is the composition root: it builds a real renderer, so
  it cannot be instantiated in a test, and `game-page.source.test.ts` reads it
  as text. **Both of `agent-card`'s by-hand bugs lived in exactly that gap** —
  a missing `pickAgent` call and a sent-away agent kept in the cast. Neither is
  a rule a source test would think to assert until after it has gone wrong.

  Narrowed again by `agent-card-payment` on 2026-12-06, and still not closed.
  `web/src/agent-card-round.test.ts` drives the **real** round runtime and the
  **real** card flow through the whole journey — Verify → Pay → confirmed →
  delivered, plus pending, unsure, a retried failure and a failed delivery —
  with only the four network ports stood in, and it now renders a real card
  under `happy-dom` and reads the text and the explorer link off it. The
  reasoning that would otherwise have sat in the page was moved out as it was
  written: `web/src/ui/agent-card-payment.ts` decides the payment row as a pure
  function over three parts of the runtime's readable state, and is tested
  directly.

  **What is still only read as text** is the wiring itself: the ports in the
  test are written by the test, so nothing proves the page passes the same ones.
  `game-page.source.test.ts` asserts the shape of it — that the page calls
  `runtime.payAgent`, reads `runtime.inFlight()`, names no card phase of its
  own, and mentions `payment-failed` exactly once and only as an event type.
  That is a stronger guard than before and is not the same as running it.

  The remaining fix is unchanged: lift the page's port wiring into something a
  test can construct, so the page is left with nothing but
  `document.querySelector` and a renderer. **Deferred until after the
  submission on 2026-12-07, for time, and not dropped** — it moved from
  `handoff/next.md` §0b to §5, and the delivery panel took that slot because it
  is the payoff the video is for.

- **Settled: what is in flight now says whose payment is running.**
  `InFlight.paying` was one boolean for the round, so the brief's per-agent
  marker could be proved by test but not driven from the runtime, and the page
  would have had to _infer_ the payer from the one-payment-per-round cap — an
  inference, not a reported fact, and a cap some later change could relax
  without knowing a spinner depended on it. `agent-card-payment` made it the
  paying agent's id or none on 2026-12-06 and re-worded `round-runtime`'s "What
  is in flight is visible without being part of the game" to match.

  Kept here rather than deleted for the one thing worth carrying: **naming the
  agent licensed nothing.** A second payment is still refused
  `payment-already-running` whichever agent it names, and a test asserts that
  for the same agent and for a different one, because "one at a time" and "which
  one" are separate claims and the change could easily have merged them.

- **Settled: the clamp was a frame late, and the fix has now been watched.**
  Found during `game-scene`'s by-hand check: the logged focus point reached y
  67.5 against a limit of 67.2, y −0.1 against 0, and a pan radius of 60.1
  against 60. The cause was order, not reporting — `controls.update()` is what
  applies the player's pan, and the clamp ran before it, so each frame rendered
  and reported from outside the limit and was pulled back on the next one. The
  frame is now a named function over a small port, with the angle limit set
  before the step (the controls clamp the polar angle inside it) and the focus
  point pulled back after it, and the order is asserted along with the three
  observed overshoots. **Confirmed by hand on 2026-12-05 during `start-pose`'s
  round**: at the edge of the pan circle the logged pose never went past a
  limit, and the look-up limit stopped the camera dead with no bounce. Kept
  here rather than deleted because the overshoot numbers are the only record of
  what the bug looked like from outside.

- **No colour variable exists to reuse, which is worth knowing before the next
  stylesheet.** `delivery-panel` was asked to reuse the card's and the window's
  CSS variables and introduce no new colour. Neither `agent-card.css` nor
  `service-window.css` declares a single `--vg-*` **colour**: the custom
  properties are lengths, durations and curves written from a DOM-free module,
  and every colour is a literal. So "no new colours" was implemented as a
  source test that pulls every literal out of the new stylesheet and fails on
  one the other two do not have — probed with a planted `#ff00ff`. Any future
  panel should expect the same, and a shared colour module is a decision
  nobody has made.

  **`age-lock` hit it on 2026-12-07 and found the sharper edge of it.** The
  comparison is byte-exact on the normalised string, so
  `rgba(62, 224, 122, 0.35)` and `rgb(62 224 122 / 0.35)` are different colours
  to the test even though they are the same colour on screen — and the two
  existing sheets use different syntaxes. So each literal has to be copied from
  **the sheet it came from**, not retyped. The guard also read the new
  stylesheet's own doc comment, which names both syntaxes as an example, and
  reported one of them as invented; it strips block comments now.

- **The EUDemo price lives in four places** — `agent/src/price.ts`, which states
  it, `server/src/price.ts`, the harness's `payAmountFor`, and now
  `web/src/game/services.ts`, which shows it to the player. The browser can
  import none of the others, and `shared-types` ships no JavaScript, so it
  cannot hold the value either.

  **One of the four is now held by a test.** `service-window` added
  `web/src/game/services.price.test.ts`, which reads `agent/src/price.ts` as
  **text** — reading a file is not importing it, so the boundary that keeps the
  merchant a separate party is untouched — and fails if the catalogue's amount,
  asset or decimals differ from the agent's. The other two copies are still safe
  only because `/pay` refuses a mismatch loudly. That test is the cheap pattern
  for closing the rest; the expensive one is moving the price into
  `shared-types` or behind a route.

## Owed before the real game page

The player-facing interface is unwritten, and this comes before it.

1. **Orders do not survive a page reload — and it has now cost real money.**
   A player who reloads loses every order they have paid for, which is not a
   thing the real page may do. **Deferred until after the submission**, decided
   2026-12-07.

   **It stopped being theoretical that day.** `delivery-panel`'s by-hand round
   paid once, found the scroll bug, and then had to pay again on every resume,
   because applying the fix meant reloading: **four settled payments instead of
   one, 1.00 EUDemo where 0.25 would have done.** The four transactions are in
   `handoff/concordium.md`. So the cost of this gap is now measured rather than
   estimated, and anybody taking another by-hand round before it is closed
   should expect to pay once per reload.

   **Its precondition is now met.** This was recorded as worth doing together
   with unique order references, because persisting an order implies a
   reference stable and unique enough to persist under. `unique-order-refs`
   settled that on 2026-12-02: a reference is now
   `ord-<UTC stamp>-<ten random base32>`, unique across sessions, so there is
   something safe to persist under and nothing left to decide first. What
   remains is the storage question — where an order is kept, when it is read
   back, and what happens to one whose payment the ledger has since resolved
   differently.

**Settled:** order references must be unique across sessions. Done in
`unique-order-refs`; the waste it caused — one press, then two, then four — is
gone, and the first paid press of a round is now the one that pays.

## Owed before production

Choices that are sound for one local player and must change before the server
faces anybody else.

- **A delivery's reference is guessable — now only in principle, and the fix
  still stands.** It is the order reference, so anyone who can name an order can
  fetch the report bought for it from `/delivery/view` and
  `/delivery/download`.

  **`unique-order-refs` partly addresses this**, and the boundary is worth
  stating exactly. What improved: a reference is now
  `ord-20261202-143055-a7k3m9x2qp` rather than `order-4`, so guessing one is no
  longer something anybody does by hand or by script. What did **not** change:
  the reference is still the order reference, so one value both names an order
  and unlocks its report, and it is still handed to the browser as an ordinary
  identifier rather than kept as a secret. What is weaker than it looks: the
  stamp is neither secret nor random, so the strength is the **fifty bits** in
  the ten random characters and not the thirty characters' length — that is the
  number to check, not the string.

  So this is downgraded from "trivially enumerable" to "needs a proper
  capability token before the server faces anyone but one local player", and
  **the owed fix is unchanged**: mint a reference when the report is kept and
  hold it beside the report, which also removes the need for the order to be the
  identity. Decided and reasoned in `agent-delivery`'s `design.md`, "The
  delivery's reference is the order, not the transaction".

- **Anchors share a signing account with payments, and should not.**
  `log-anchor` signs its `register-data` transactions with the facilitator
  account, which also settles payments — so two transactions could be built
  against the same next nonce and one would be rejected. That is handled by one
  queue over everything that account signs, held for build, sign and submit and
  released before any wait on the chain, which is correct and is also a thing
  that has to keep being true: every future signer added to that account has to
  find the queue and use it.

  **The owed fix is a dedicated anchor account**, chosen by an optional setting
  that falls back to the facilitator, so the sharing stops rather than being
  managed. "Nothing else signs from this account" is a far simpler invariant to
  hold than a queue every caller has to remember, it ends the chance of a
  payment ever losing a nonce race to a notarisation, and it gives the anchors
  an address whose every transaction is an anchor — which is the one thing that
  would make them findable without the back-chain. Optional rather than
  required because a second funded account is a second thing to top up before a
  demo, and the anchored bytes do not change either way.

## Known gap in what has been proven

- **Closed, for the prefix an anchor covers.** An intact chain still proves
  only internal consistency — anybody who can edit one entry can rehash every
  entry after it — but `log-anchor` put the latest hash where its holder cannot
  rewrite it, and that pairing is now reported. Proved by hand on 2026-12-03: a
  record of 18 entries, rewritten at entry 1 and rehashed throughout, read
  `intact` and `CONTRADICTED at entry 18` at the same time. The harness drops
  its "not proof it is the record that was written" caveat only when an anchor
  confirms the record.

  **What is still not covered, and is worth being exact about:**

  - **The tail.** An anchor is evidence about the entries up to its position and
    nothing after it. The standing counts those entries out loud rather than
    letting a reader assume otherwise, and pressing the control pins them — but
    between an entry being written and the next anchor, that entry rests on the
    file alone. Anchoring on a timer or at shutdown would narrow the window and
    is a deferred question in the change's `design.md`.
  - **A reader outside this repo.** Verifying a chain is still a function in
    `server/src`. What an outsider now has is enough to check by hand — a
    transaction hash, bytes readable from any node or explorer, and a documented
    format — and not a verifier they can run. Still deferred; see below.
  - **A record with no anchor at all** is exactly where it was. The limit is
    kept as a passing test in `server/src/log-chain.test.ts`, because it is
    still the truth about a file on its own.

- **A payment that _genuinely timed out_ has never been resolved against the
  real chain.** A testnet cannot be made to time out on request, so the timeout
  alone is still stood in; everything either side of it ran for real. If a real
  one occurs the ledger holds it as `pending-unknown` and `/payment-status`
  finishes it. See `openspec/changes/archive/2026-11-28-resolve-pending-payment`.

- **The server's `failed` verdict on an age proof has never met a real proof.**
  A real wallet's proof has now been judged and **passed**, twice — so
  `createChecked`'s five checks, the audit anchor, the log entry and the unlock
  all ran for real in the passing direction. The refusing direction did not.

  `age-proof-browser` §4.3 set `AGE_MINIMUM_YEARS` to 120 precisely to force a
  genuine refusal, and **the wallet refused first**: the extension showed
  `120 years or older` in red, said the attributes did not meet the verifier's
  requirements, and offered Reject only. No presentation was ever produced, so
  nothing was submitted and nothing was judged. That is correct wallet
  behaviour and it is also what makes the test impossible the way it was
  designed — **any age a holder cannot meet is an age the wallet can see they
  cannot meet**, so no setting and no second identity would have produced a
  judged failure.

  What is still only stood in: `failed` for a proof that **verifies as
  well-formed and is wrong**. Reaching it for real needs a presentation the
  wallet will produce but the server must reject — a proof answering a
  _different_ request, a tampered one, or one whose credential has been revoked
  since. The first is the cheapest and is the honest next step: begin two checks
  and submit the first's proof against the second's session, which the gate's
  context check should refuse. Deliberately **not** chased inside
  `age-proof-browser`, whose §4 budget was for the happy path; it is a round of
  its own and it spends anchors.

  Until then, read the age gate as **proven to let the right people in, and
  proven only against stand-ins to keep the wrong ones out.** The stand-in
  coverage is real — `age-judging.test.ts` probes every refusing branch — but a
  stand-in and a wallet have already disagreed twice in this change about what
  decides an answer.

## Deferred questions

- **Whether what the server keeps after a passed age check should gate a real
  shop.** The brief's decision 7 asked for this to be reported rather than
  built, and the answer is in the shape of what is kept: an in-memory
  `Map` from a session reference to `{phase: 'judged', outcome, expiresAt}`
  (`server/src/age-gate.ts:88-122`), swept on every read, expiring 15 minutes
  after the check **began** rather than after it passed, judged once, and gone
  on restart. It keeps no presentation, no date of birth, no attribute, no
  address and no caller identity.

  So it can gate a shop **within one server lifetime and nothing longer**, and a
  player's unlock does not survive a restart or fifteen idle minutes. That is
  right for the demo and is exactly what `age-gate`'s "An unlock does not
  outlive the server" says. A shop that must still be unlocked tomorrow needs a
  decision nobody has taken — what is persisted, under what identity, and what
  happens to a stored unlock whose credential has since been revoked. **Not
  built, and not guessed**: the page shows "Coming soon" behind the lock, so
  there is nothing yet for the question to be wrong about.

- **Whether rejections and refusals are recorded**, and whether that is the
  same chain or another. Both are announced by the runtime and both are useful
  for a different purpose — showing a player why something was turned down, or
  showing that the rules were applied rather than merely claimed. Out of
  `hash-chain-log`'s brief, and adding it would widen the chain's vocabulary
  before the anchor has pinned the first half down.
- **What ties the server's half of the record to the browser's.** A
  server-observed verification carries the claimed token, because `/verify` is
  never told the round or the agent; a browser-reported pick will carry the
  round and the agent. Nothing yet says which pick preceded which verification,
  so the record is a faithful account of the server's work and **not yet a
  narrative of a round**. `browser-reported-log` has to answer it.
- **What a reader outside this repo needs in order to verify a chain.** The
  verification is a function in `server/src`, which is right for today and
  wrong for a third party. `log-anchor` has made the question real rather than
  answered it: there are now four anchors on testnet, so there is somebody to
  verify _for_, and what they have is a transaction hash, bytes readable from
  any node, a documented format and the back-link to walk — enough to check by
  hand, which `web/src/dev/README.md` sets out step by step. What they do not
  have is a verifier they can run, or any way to find an anchor without being
  given one transaction hash to start from.

**Settled:** whether the checks go in the hash-chained log. They do — in the
server's own verification entry, with no event changed. See
`handoff/decisions.md`.

## Open decisions — never guessed in code or specs

The list is in `openspec/config.yaml` under "Open decisions" and that file is
authoritative. **None is open.** Both of the two that were open closed on
2026-12-06, with `agents`:

- **The agents' starting look** was delegated to `docs/visual-spec/` rather than
  decided in this repo, so naming the source was the only part settled.
  `05-robots.md` landed on 2026-12-06 and its decision 1 answers it: every agent
  arrives in the same unverified look — the stranger palette, the neutral face,
  lights grey and not glowing, the pale flame and a silver marker — and nothing
  about the model, face, lights, flame, marker, slot or timing may depend on its
  true role before its verification finishes.
- **How the villain's credentials are broken** was answered by building it. The
  villain claims token 1484, whose card no longer hashes to the chain, so the
  badge check fails however convincing the disguise — a real testnet token
  verified against the live registry, so the chain decides and not a flag in the
  browser. This was already the choice the moment 1484 was picked for the dev
  harness; it became the game's answer when the identity moved to
  `web/src/game/cast-identities.ts`, where a player-facing page can reach it.
  **Asked before it was done**, because promoting it is what makes the decision
  rather than merely using it.

**The favicon was settled on 2026-12-07** and was never on that list. Nothing
in the visual spec said what the icon should be, so it was a decision rather
than a task; it was asked rather than invented, and the answer — a voxel torii
gate derived from the gate's own box list — is in `handoff/decisions.md` and
under "Decided" in `config.yaml`.

**Three were decided on 2026-12-05** and are no longer open — reasoning in
`handoff/decisions.md`, and they now sit under "Decided" in `config.yaml`:
paid agents do not leave by themselves but stay until the player presses "Send
away"; the delivered service's content is the market data report already
built, from agent 1309; and the age-gated service is its own locked tile that
opens onto "coming soon", with the lock enforced by the server and the market
data report open to everyone, so a full round plays with no age check.

**Five UI specs exist; the rest do not.** `docs/visual-spec/` now covers the
scene, camera and lighting (`01`), the grid floor (`02`), the torii gate
(`03`), the service window (`03b`) and the agent robots (`05`), and
`game-scene`, `service-window` and `agents` are built from them. The roadmap
bar, the Agent Card (spec 07, which must also remove the card's role clues),
delivery and the rest are still unwritten. Never invent layout or visuals; they
get specified one brief at a time, and a change stops where its brief stops.

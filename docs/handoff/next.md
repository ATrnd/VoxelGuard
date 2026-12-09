# The next changes, in order

## Phase 2 — the submission documents — **closed, and its working material deleted**

**The analyser files did their job and are gone.** Batch 1 (A–D) on 2026-12-07,
**batch 2 (E–H) and `I-transactions.md` on 2026-12-08** — nine files in
`docs/facts/`, written read-only against the code, the handoff files and the
chain, each fact carrying its source and anything uncertain marked unconfirmed.
**They were deleted on 2026-12-08** as the last step of Phase 3, having been
working material from the start; they remain in git history, and what survives
of them is in the placed documents and in the corrections to
`handoff/concordium.md`. The table is kept as the record of what each held:

| file                       | what it holds                                                                     |
| -------------------------- | --------------------------------------------------------------------------------- |
| `A-concordium-features.md` | every Concordium feature used, the staged cast, SDK versions, stand-ins           |
| `B-proof-on-chain.md`      | all 45 real testnet transactions, one best example per type                       |
| `C-architecture.md`        | processes, ports, every route, keys by setting name, two data flows               |
| `D-setup.md`               | prerequisites, funding, all 27 settings, scripts, capability matrix               |
| `E-controls-and-flow.md`   | every input and its limits, the round and the age lock step by step, requirements |
| `F-known-issues.md`        | everything owed and deferred as plain issues, test-held vs real limits            |
| `G-build-facts.md`         | tests, specs, commits, dependencies, lint layers, how the work was done           |
| `H-scene-and-ui.md`        | the scene's counted numbers, the UI's states, licences, screenshots               |
| `I-transactions.md`        | all 45 transactions by category with full hashes, every one confirmed on chain    |

Nothing in Phase 2 touched code or spent anything.

**What batch 2 turned up is in `handoff/status.md`**, under "Phase 2 — the
analyser files". The three worth knowing: there is **no WebGL fallback**, so an
unsupported browser gets a blank page with no message — **a row of its own** in
`docs/known-issues.md`; **no minimum screen size is stated anywhere**, and only
two breakpoints exist, which review decided the "No mobile support" row already
covers; and **two of the four planned loops — pay-to-report and age-unlock —
have no screenshot or video evidence at all**, against 39 stills and no video in
the repo. That last one is still true and is work for the capture sitting.

**The contradictions they found were real, and the chain ones are now fixed.**
Batch 1 found four: the handoff files **under-counted what is on chain**, and
`docs/handoff/concordium.md` was the file that needed correcting — **it was
corrected on 2026-12-08**, see its "What is on chain, counted" section. Batch 2
found six more between the handoff files themselves, plus three wrong figures
about the build in `handoff/status.md`. **Three were corrected in place on
2026-12-08**, because they are facts about code rather than records of by-hand
evidence: `main.ts` is gone, the video run owes **24** checks and not fourteen,
and the Agent Card and the delivery panel are no longer unbuilt. The rest are
recorded rather than corrected, because correcting a record of by-hand evidence
is its own change.

## Phase 3 — placing the judge-facing document set — **done 2026-12-08**

**The set is placed, verified, and `docs/facts/` is gone.** All five steps are
complete:

1. **Placed**: `README.md` (rewritten for a judge, replacing the developer one),
   `LICENSE` (MIT), `docs/setup.md`, `docs/chain-setup.md`,
   `docs/how-to-play.md`, `docs/known-issues.md`, `docs/showcase.md`,
   `docs/planned-ui.md`, `docs/vision.md`, `docs/concordium/` with
   `transactions/` inside it, and `.claude/commands/setup.md`.
2. **The old README's developer content is `docs/development.md`** — the three
   processes, the by-hand harness, the `test:network` gates, the `npm run check`
   details and the layer boundaries, all carried over rather than deleted, and
   linked from the new README's Documents list.
3. **Verified.** What the sweep found and fixed is below.
4. **`docs/handoff/concordium.md` is corrected** — a new "What is on chain,
   counted" section at the top, twelve `CCDVRA` rather than eleven, the measured
   fee totals, the four record anchors in full with the two wrong characters
   fixed, and the age-lock round's cost measured rather than estimated.
5. **`docs/facts/` is deleted**, in the same commit. It stays in history.

**What the verification sweep found.** Seven real mismatches on the first pass
and **one more on the second — eight in all**, every one fixed in the doc and
never in the code. The first seven: `07-proof-on-chain.md` said 250000
**EUDemo** where it meant 250000 atomic units, claimed `preflight:anchor` reads
back trust-log checkpoints when it decodes only the two age-anchor kinds, and
stated the 45 as a closed count without saying the twelve `CCDVRA` are a floor;
`transactions/payments.md` said payments 1 and 2 have no report at all, where
payment 2's transaction is carried by two later ones;
`09-how-it-was-built.md` said 8 lint-enforced layers in `web/src` (seven are,
the eighth element is `packages/shared-types`) and 17 source **tests** where 17
is the count of **files**; and `01-agent-registry.md` stated the "N of M checks
passed" line unconditionally when it shows only above four checks.
`known-issues.md` also gained two rows at placement — the Agent Card's keyboard
order, and the absence of a stated minimum window size folded into "No mobile
support" — and **review removed both again on 2026-12-08**: the window size is
covered by the "No mobile support" row as it was first written, and neither is a
row of its own. **They are not to be re-added.** **Mechanically clean**: all 45
transaction hashes present and full, 70 explorer URLs each a full 64 hex
characters, 52 relative links and 3 anchors resolving, every setting name in
`.env.example`, every `npm run` script real, every cited path present.

**Re-swept 2026-12-09, and two of those findings have moved on.** The count is
**55** rather than 45, and **the floor caveat is closed** — the testnet wallet
proxy enumerates an account's whole history, so the request-anchor count is a
count. The sweep itself was re-run over the whole repo: **94 explorer URLs,
every one of the 55 transactions linked and nothing else**, 84 shortened hashes
each matching its full form, every relative link and anchor in 278 markdown
files resolving, every setting name still in `.env.example`, every `npm run`
script still real. `handoff/concordium.md` has the new transactions.

**One lesson worth carrying.** A verifier given both `B-proof-on-chain.md` and
`I-transactions.md` reported four mismatches that were not mismatches, because
it took B as authority where I supersedes it — the measured payment fees, the
age-anchor range, the twelfth `CCDVRA` and the checkpoint mean. Each was checked
against the placed tables by hand before being rejected. **A superseded source
left in reach will be used.**

**The verification is now complete.** The first pass ran out of budget with
seven files carrying only mechanical checks; **a second pass on 2026-12-08
finished them line by line** against the code, the specs and the deleted
analysers read back from `3c9f999`: `README.md`, `docs/vision.md`,
`planned-ui.md`, `chain-setup.md`, `how-to-play.md`, `showcase.md` and
`.claude/commands/setup.md`, plus the two claims left open in
`docs/concordium/02-payment-x402.md`.

**It found one factual error in seven files.** `docs/vision.md:27` listed "a
zero-knowledge 18+ proof that unlocks an age-restricted **service**" under
"Now — built", while the same document's Next table promises "a real service
behind the age lock" and the card behind the unlock reads "Coming soon"
(`web/src/game/services.ts:121-127`, `web/src/ui/age-lock-maths.ts:89`). It
says **card** now. Everything else was clean: every on-screen string quoted in
the three player-facing documents exists in `web/src`, every counted scene
number matches the data files, every setting name and shape in
`.claude/commands/setup.md` matches `.env.example` and the two config modules,
and that command neither reads, prints nor requires a value and spends nothing.

**`02-payment-x402.md` steps 4–7 are confirmed against the code**, header
spellings included — `PAYMENT-SIGNATURE`, `PAYMENT-REQUIRED` and
`PAYMENT-RESPONSE` (`server/src/payer.ts:59-61`,
`packages/shared-types/src/protocol.ts:24-30`) — along with the 402-then-retry
sequence, `scheme: 'exact'` with `CONCORDIUM_TESTNET_CAIP2` on all three sides,
and `/settle` taken inside the signing queue with a 60 s finalisation wait.
**And the agent's refusal of a request with no order is confirmed**: `400` with
"this request names no order" (`agent/src/merchant.ts:66,167-170`), placed
_after_ the library has verified the payment and _before_ settlement, with a
second guard behind it in `agent/src/deliver.ts:83-86` — and a bare `GET` with
no order still gets its `402` and requirements, so price discovery still works
(`agent/src/round-trip.test.ts:240-253`).

**Nineteen judgement calls were reported rather than changed**, because each is
a matter of emphasis or of a decision that is the operator's to make. The three
worth acting on one day are recorded in `handoff/obligations.md`.

**One of them is about the code and not a document.** `server/src/paying.ts:213`
discards the `payee` and `price` the server established, while its own comment
at `:214-219` says both "are checked against what the agent demands, and a
disagreement is refused loudly". The only client-side check that runs is
`spendControls.allowedAssets` — network, asset and `maxAmountPerPayment`
(`server/src/payer.ts:143-156`); the demand's `payTo` is never compared with the
`get_agent_wallet` answer. **The guard that matters is server-side and does run**
(`server/src/payment.ts:292-299`), so nothing is unsafe and no document claims
otherwise — but that comment overclaims and should be corrected or made true.

**Then, in order:** make the repo **public**; take the **captures** — the hero
screenshot and the four loops (portal arrival, verdict looks, pay to report,
age unlock), two of which have no evidence at all today; record the **video**;
build the **pitch deck**; and make the **submission**.

## The game, where it stands

**Nothing is active.** The most recent change is `root-and-favicon`, archived on
2026-12-07 as the **35th** after its by-hand round passed: the game page took
the root URL, the harness moved to a plain `dev.html` of its own behind the same
`?dev-round` marker, and the tab got a torii gate generated from the gate's own
box list. `age-lock` was the **34th** and `delivery-panel` the **33rd**, the
same day. `openspec/changes/` holds only `archive/`. Every section below is
labelled with where it stands.

**Section 4 below is now closed** — both of its owed items were this change.
What is left on this file is §3 `browser-reported-log`, which was only ever
"before the real game page if time allows", and §5 and the order-persistence
item, both deferred until after the submission.

## 0c. The age lock — **archived 2026-12-07**

`age-lock`, from `docs/visual-spec/11-age-lock.md`: the 18+ lock on the
Age-restricted shop card, the age-check area that expands inside the service
window, the connected account in the header, the real waiting steps, and the
card turning green on the server's pass with **View record ↗**. A new capability
with 7 requirements, four of `service-window`'s re-worded, one added to
`wallet-connection`. `web` went from 1726 tests to **1926**; the repo holds
**3161**.

**Section 1 was the whole risk and it is done.** The step machine was in
`web/src/dev/age-panel.ts`, which `eslint.config.mjs` does not let a non-dev
entry file import — so the lock could not have reached it. It is
`web/src/services/age-flow.ts` now, unchanged in behaviour, with the harness as
its view and every one of the harness's sentences byte-identical.

**Two things the brief assumed and the code could not give, both answered on
2026-12-07.** The audit anchor's transaction can never reach a browser, so the
link is the **request** anchor's and the card says so; and decision 5 gained a
seventh message for the server's `failed` outcome, with no Try again.
`handoff/status.md` has both in full.

**Its by-hand round passed and found no bugs.** The locked card, Connect wallet
with the account shortened in the header, the real steps, UNLOCKED · 18+
VERIFIED with **View record ↗** on the request anchor, the relock on reload with
no connection requested on load, and a declined proof with its own message, no
Try again and no audit anchor after it. **It settled the check owed since
`age-anchor-visibility`**: the server's `age audit anchor registered` line was
seen beside two real audit anchors, `105055b4…3b5` and `b1179716…678`.

**Five checks stay owed at the video run** — no extension, an extension too old,
another wallet window open, an outage, and the keyboard pass — and the server's
`failed` outcome stays owed as a gap rather than a check, because the wallet
pre-filters a request its holder cannot meet.

## 0. The payment wiring — **archived 2026-12-06**

Done: a real EUDemo payment behind Pay, the payment states driven by the real
outcomes rather than reachable only from a test, and `round-runtime`'s "What is
in flight is visible without being part of the game" re-worded to name the
paying agent — which `handoff/obligations.md` had carried since `agents`.

Two things it did that the plan did not ask for, both because the code made
them necessary. **`unsure` became a fourth payment outcome**: the browser was
collapsing the server's `unknown` into `failed` with a phrase appended to the
reason, which made "may we offer Retry?" a question about a substring and
contradicted `payment`'s own requirement that a failure means no value moved.
And **the three paying step texts were deleted from `07-agent-card.md`** rather
than implemented, because `/pay` is one call and there is nothing real to
report between its halves.

**Its by-hand round passed and spent 0.25 EUDemo once** — order
`ord-20261206-203405-wsczeocerh`, transaction `236f50b6…01ce`, the first time a
press on the player-facing page moved money. **It found no bugs**, which no
by-hand round here had managed before. Five states it could not force are owed
at the video run; `handoff/obligations.md` says why each is unforcible, and the
awkward one is that **`/pay` never answers `unknown`**, so payment-unsure is
reachable only from Check again on a payment the server can no longer read.

## 0a. "Finish round" belongs to the delivery panel, not to the card

**Decided 2026-12-06, while wiring the payment, and deliberately not built.**
Nothing on the game page ends a round today: only the dev harness calls
`endRound`, and `web/src/game-page.ts` says so in a comment. The finished branch
exists and is reached by test.

It must stay that way until the delivery panel lands, because of what a finish
does: it calls `flow.reset()`, which clears every card phase and hides the open
card **on the same tick**. A player who had just paid would lose "Paid · report
delivered" before reading it — and that line is the only thing on screen saying
their money bought something.

So **"Finish round" belongs to brief 10, the delivery panel, and comes after the
report has been read.** Whichever change adds it has to sequence the two: the
paid card may not be hidden while it is still the only account of the payment.
Recorded here rather than fixed, because the brief's decision 9 says to report
what ends a round and not to change it, and because the right place to put the
control does not exist yet.

## 0b. The delivery panel — **archived 2026-12-07**

`delivery-panel`, from `docs/visual-spec/10-delivery-panel.md`, is built,
checked by hand and archived: **Open report** on the delivered paid card, the
panel with its proof block and the report rendered from untrusted markdown into
DOM nodes, Download through the existing path, and **Finish round** — the first
control on the player-facing page that may end a round.

**§0a is answered and the answer is held by a test, not a comment.** The finish
is reachable only from inside the panel, which opens only after the report
arrived and only because the player asked; the panel owns its content; and the
round is ended **before** the panel closes, so a refusal changes nothing.
`web/src/delivery-panel-finish.test.ts` drives the real card flow and the real
panel together. `round-runtime` is not modified — every value the panel needs
was already readable.

**Its by-hand round found one bug and then passed.** The report body overflowed
the panel instead of scrolling, so Download and Finish round could not be
reached — `.vg-dp__body` had no CSS rule at all, and a flex item's `min-height`
defaults to `auto`. Fixed, with the column, the scrolling body and the
always-visible footer asserted from the stylesheet, and a scroll gesture over
the panel, the card and the window held inside it by `scroll-guard.ts`. **It
also settled the robots' verdict looks**, owed since `agents`.

**It cost 1.00 EUDemo over four payments** rather than one, because resuming
after the fix meant reloading and **an order does not survive a reload**. Four
transactions in `handoff/concordium.md`. **Four checks stay owed at the video
run**: a second paid round in the same session after Finish round, the
couldn't-load state, the narrow layout under 900 px, and the Tab order.

**Two things are deferred until after the submission, and neither is dropped.**
The page's wiring, lifted out so a test can construct it, is §5 below. And
**orders surviving a page reload** — which the panel's round proved is not free:
it charged three extra payments in one morning. It stays in
`handoff/obligations.md` under what is owed before the real game page.

## 1. Age verification

A real unlock gating other, locked features. **Planned and split in two**; the
researched facts behind both are in `handoff/concordium.md`, "Age
verification".

1. **`age-proof-unlock`** — **archived on 2026-12-04.** The server half: the
   claims, the request anchored on chain before the wallet sees it, the
   judgement with `@concordium/web-sdk` (already installed), the session gate
   with its expiry and its cap, the trust-log entry, and three routes. Every
   section was probed in the failing direction with the chain stood in, and
   **nothing in it has signed, submitted or spent anything**. What it has never
   met is a real wallet — see `handoff/status.md`.
2. **`age-proof-browser`** — **archived, its by-hand round complete**, along
   with `age-proof-body-limit`, the server-only change it turned up. The
   browser half: two pinned dependencies in `web`, the wallet port, the
   age-check service over the three routes, and a harness panel with four
   named waits and a Cancel at each.

   **Done by hand: §4.0 through §4.2a. §4.2 PASSED on 2026-12-04** — a real
   wallet's proof judged by the server, the gate unlocked, trust-log entry 19
   written with no personal data, and the audit anchor confirmed on chain
   carrying exactly that entry's record hash. The proof is shown as a
   **date-of-birth range only**: no birthdate, no address, no other attribute.

   **Three findings, each bought with an anchor.** §4.1a: an able wallet answers
   nothing until the site is connected, so the browser now connects **before**
   the server is asked to begin. `age-proof-body-limit`: a real presentation is
   larger than the 4 KiB cap every route shared. §4.2a: the extension refuses a
   second window while one is open, and now says so with the remedy.

   **§4.3, the refusal, could not be bought at any price.** Raising
   `AGE_MINIMUM_YEARS` to 120 made the wallet refuse first — red text, Reject
   only, no presentation produced — so nothing was ever submitted or judged.
   Any age a holder cannot meet is an age the wallet can see they cannot meet,
   so no setting would have worked. **The server's `failed` verdict has still
   never met a real proof**; `handoff/obligations.md` names the cheapest way
   left to reach it.

   **An age anchor costs ~4.43 CCD, not the ~5.8 assumed** — measured over six —
   so a passing check is ~8.85 rather than ~11.6. The running total moved on
   after this was written: `handoff/status.md` and `handoff/concordium.md` are
   the figures to trust.

3. **`age-lock`** — **archived 2026-12-07, its by-hand round complete.** The
   third part, and the one the MVP's "age verification as a real unlock" was
   waiting for: the check is reachable from the game page, and a real wallet has
   unlocked it. See §0c above. What it does **not** do is gate a real shop —
   there is none, and the card says "Coming soon" behind the lock, which is the
   decision of 2026-12-05.

The split falls where the work stops being provable without a wallet.
Everything in the first change is probed in the failing direction with no chain
and no extension; nothing in the second can be proved any way but by hand in a
browser.

**The precondition is met.** Checked by hand on 2026-12-03:
`typeof window.concordium?.requestVerifiablePresentationV1` is `'function'` in
Chrome against the installed Concordium Wallet for Web. That was the one fact
the documentation could not settle and the one that would have wasted the first
change. What it does not settle is the round trip — a present function can
still refuse or answer a shape we misread — and that is what
`age-proof-browser`'s last section is for.

## 2. `age-anchor-visibility` — **archived on 2026-12-05**

Both decided parts were built, server-only, **spending nothing**: the labelled
line, and the pre-flight listing recent audit anchors with the record hash each
carries. The server also keeps its own index of the audit anchors it submits —
needed because the installed SDK cannot list an account's past transactions, so
the anchors had to be written down as they went out rather than discovered
afterwards.

**What changed from the plan as written here:** the index records an anchor on
**submission**, not on confirmation. `age-anchoring.ts` waits for no
finalisation by design, and making it start would have put a wait on the path
that follows a pass; confirming moved to the pre-flight, which re-reads each
transaction for free whenever somebody looks.

By-hand evidence, and the one finding it bought, are in `handoff/concordium.md`
under "Reading an audit anchor back". Still owed: the labelled line has never
been seen beside a real audit anchor — it is proven by test only, and will be
observed during the video recording, which includes a real pass anyway.

**Rejected and still rejected**: the transaction in the trust-log entry or in
`AgeOutcome`, whose field lists are fixed by the same compile-time proofs that
keep personal data out; and any external indexer. The deeper discovery problem
— an audit anchor has no back-link, unlike the record's anchors — is narrowed
but **not closed**, and stays recorded in `handoff/obligations.md`.

## 3. `browser-reported-log`

**Lower priority: before the real game page only if time allows.** The
browser's half of the trust trail — the append route that stamps the source and
refuses a caller that tries to claim one, the player-action payloads, the
recorder that subscribes to the runtime, and the readout showing both sources.

It also inherits the deferred question of what ties a browser-reported pick to
the server-observed verification that followed it; see
`handoff/obligations.md`. Until this is done the record is a faithful account
of the server's work and **not** a narrative of a round, which is worth saying
out loud rather than discovering from a readout.

`log-anchor` left it nothing to revisit: the entry vocabulary already named
`browser-reported` without writing it, and an anchor pins a hash over whatever
an entry's source says — so the second writer adds a writer and changes no
shape the anchors have already committed to.

## 4. The real game page — **its page and build work archived 2026-12-07**

The player-facing interface. **`handoff/obligations.md` has one item owed
before it** — orders surviving a page reload, whose precondition
`unique-order-refs` has met.

**The page is now at the root URL and has its icon** — `root-and-favicon`,
archived 2026-12-07. What a later round still needs from it is below, under the
favicon's note: the icon is generated, not maintained.

It arrives one brief at a time, and five have landed. **`game-scene`**
(archived 2026-12-05) built the stage — renderer, background, camera, orbit
limits, light rig. **`game-grid`** (archived the same day) put the floor on it.
**`game-torii`** (archived the same day too) built the gate and its portal wall
from `docs/visual-spec/03-torii-gate.md`, with the gate's shape as a 233-box
data file; its by-hand round cleared framing, glow colours and light direction.
**`service-window`** (archived 2026-12-06) built the modal the gate opens from
`docs/visual-spec/03b-service-window.md` — the first player-facing interface,
and the first thing a click on the gate does. **`agents`** (archived the same
day) brought the cast out of the portal from `docs/visual-spec/05-robots.md`:
three robots, one of each kind, identical until verified, and the first time a
player action starts a round. **`agent-card`** (archived 2026-12-06, the 31st)
built the panel beside a selected robot from
`docs/visual-spec/07-agent-card.md` and wired Verify to the game's real
verification — the first time a player's press asks the chain a question, and
it spends nothing.

Of the checks those rounds left owed, **fourteen** are banked for the video run:
the gate's front and side views, the grid's rim from straight above at distance
400, a grid line pixel reading about #296348, the service window's hover, Tab
ring, closing routes and narrow layout, the card's edge placement, keyboard pass
and fee-balance reading, and the delivery panel's four — a second paid round in
the same session after Finish round, the couldn't-load state, the narrow layout
under 900 px, and the Tab order. **The robots' leaving and verdict looks are no
longer among them**: `agent-card`'s round took the leaving, and
`delivery-panel`'s round settled the verdict looks — the villain a red X with a
red marker, the legit agent blue, the stranger grey.

**Those fourteen are not the whole video run.** `handoff/obligations.md` is the
authority and it carries **24**, in six groups: these fourteen plus the five
payment states and the age lock's five. A sitting planned off this paragraph
alone would be ten checks short — corrected on 2026-12-08, after
`docs/facts/F-known-issues.md` found the disagreement. Nothing from
`game-scene`'s own backlog is left.

**The round flow now stops short of nothing.** A whole round plays on the
player-facing page: the gate opens the window, a service brings three robots
out, a card opens beside the one the player picks, Verify asks the live
registry, Pay moves real EUDemo, the report arrives in the delivery panel to be
read and downloaded, and Finish round ends it. The paragraph below is the state
of things before `delivery-panel` and is kept for the record.

**What the round flow stopped short of, until 2026-12-07, was payment alone.** The three robots
arrive, stand, can be selected, and a card opens beside the one the player
chose; Verify runs the real check against the live registry and the verdict
reaches the robot and its card on the same frame; Send away sends one home.
**Pay reports "pay requested" and nothing else** — see section 0, which is the
next change.

Still unbriefed, and so unbuilt: **the roadmap bar, the order tracker, the
guide hand and the walkthrough.** Never invent their layout —
`openspec/config.yaml`. **The Agent Card and the delivery panel have left this
list**: spec 07 and spec 10 were written and both are built and archived
(`agent-card`, `agent-card-payment`, `delivery-panel`) — corrected on
2026-12-08, after `docs/facts/H-scene-and-ui.md` found the sentence still
listing them.

**`start-pose` is archived (2026-12-05).** The game opens on a **front view**:
camera **(0, 17.5, 123)** looking at **(0, 32, 8.5)**, field of view unchanged
at 40° (distance 115.4, polar 97.2°, azimuth 0), replacing `(34, 22, 86)` →
`(0, 13, 14)`. Decided and checked by hand the same day; it also cleared resize,
the 115° look-up limit and one more pan at the limits. Reasoning in
[`decisions.md`](decisions.md), the record in [`status.md`](status.md).

**The robots have now arrived, and the pose stands.** This was written as owed
because a front view is judged on where the agents stand and walk, and there
were none — so the pose was right for a gate standing alone and was not a
verdict on a round being played. `agents`' by-hand round on 2026-12-06 is that
sitting: three robots stepped out to left, centre and right in the front pose
and nothing about the framing was raised, so it is left as it is. Worth knowing
for the next sitting: the pose looks **up** at the gate — its target is 32 units
high — so the middle of the screen passes well above a robot's head, and the
cast sits low in frame. Three briefs' start-pose screenshots are still labelled
as captured at the old pose rather than re-shot, so a future round re-reading
them needs that label first.

**Both of this section's remaining items were done by `root-and-favicon` on
2026-12-07** — the favicon and the root URL. The favicon's decision is in
`decisions.md`; what follows is only what a later round still needs to know.

The icon is **generated, not maintained**: `web/src/assets/favicon-icon.ts`
projects the gate's own box list onto a 16-cell square and
`npm run favicon -w web` writes `web/public/favicon.svg`. A test holds the
committed file byte-identical to what the generator produces, so a change to
`torii-boxes.json` fails there rather than in a tab — run the command and
commit what it writes. It keeps only the pillars and the beam: the head, visor
and glyph fill the opening at 16 px.

## 5. The page's wiring, lifted out so a test can construct it

**Deferred until after the submission, for time — not dropped.** It was §0b and
was next in line; the delivery panel took that slot because it is the payoff the
video is for. Moved on 2026-12-07, with the reason recorded rather than the
entry quietly deleted.

`web/src/game-page.ts` cannot be instantiated in a test — it builds a real
renderer — so its behaviour is asserted by reading it as text, and **both** of
`agent-card`'s by-hand bugs lived in that gap: a missing `pickAgent` call, and a
sent-away agent kept in the cast and so rebuilt mid-exit.

`agent-card-payment` narrowed this rather than closing it.
`web/src/agent-card-round.test.ts` now drives the real round runtime and the
real card flow from Verify through to a delivered report, and renders a real
card under `happy-dom`; and the payment-row decision was written straight into
`web/src/ui/agent-card-payment.ts` as a pure function rather than into the page.
But the ports in that test are still written by the test, so **nothing proves
the page passes the same ones** — `game-page.source.test.ts` asserts the shape
of the wiring and not its behaviour.

The fix is to lift that wiring out of the page into something a test can
construct — leaving the page with a `querySelector`, a renderer and a call —
and then drive the real flow end to end. Recorded in `handoff/obligations.md`
as well, under what is owed.

**`delivery-panel` narrows it again rather than closing it**, and in the same
way: the panel takes a snapshot and its ports and imports no runtime, so its
whole states table, its proof block and its renderer are probed without a
browser. What stays unproven is the same thing — that the page hands it the
ports it is tested with.

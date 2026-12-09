# Status

The game core is complete as pure logic, a runtime drives it, and **a whole
round has been played by hand, ending in a real report the player viewed and
downloaded**, and **a player has now paid for one from the game page itself**:
verification asks the Concordium agent registry, payment moves
real testnet EUDemo over x402 to the agent's own on-chain wallet confirmed by
re-reading the chain, and the report the agent produced for that payment came
back through the server to the browser. **The server now keeps a hash-chained
record of everything it witnesses**, readable in the harness and provably
breakable by hand. **The player-facing page opens front-on to the torii gate
standing on its lit floor, clicking it opens the service window, and choosing a
service brings three robots out of the portal** — the game's own cast, on screen
for the first time, arriving as one stranger, one legit agent and one villain
and giving nothing away until a check has run. `game-torii`, `start-pose`,
`service-window`, `agents`, `agent-card`, `agent-card-payment` and
`delivery-panel` are all built, checked by hand and archived. **A whole round
now plays end to end on the player-facing page**: the gate, a service, three
robots, a verdict, a real payment, the bought report read and downloaded, and a
finish. **And the gatekeeper is reachable: a real wallet has unlocked the
age-restricted card from the game page, by hand.** **And the root URL opens that
page**, with the harness on a plain page of its own and a torii gate in the tab.
`root-and-favicon`, `age-lock`, `delivery-panel`,
`agent-card-payment`, `agent-card`, `agents`, `service-window`, `start-pose` and
`game-torii` are all built, checked by hand and archived. **Nothing is active.**

## Phase 2 — the analyser files, complete 2026-12-08

**Nine analyser files in `docs/facts/`, A–I — deleted 2026-12-08, in history
only.** Batch 1 (A–D) landed
2026-12-07; **batch 2 (E–H) on 2026-12-08** — `E-controls-and-flow.md`,
`F-known-issues.md`, `G-build-facts.md`, `H-scene-and-ui.md` — and
**`I-transactions.md` the same day**. All nine were written read-only, no code
touched and nothing spent. They are **working material for the submission
documents and are removed when the final docs land**; nothing else in the repo
may come to depend on them.

**The judge-facing document set is placed, fully verified, and `docs/facts/` is
deleted** — 2026-12-08. `handoff/next.md`, "Phase 3", has the file list, what
the verification found and fixed, and the lessons it produced. The nine analyser
files are **gone from the working tree and remain in git history**; every
reference to `docs/facts/…` in these handoff files from here on is a historical
attribution, not a path to follow.

**The verification is complete and took two passes.** The first ran out of
budget with seven files holding only mechanical checks; the second finished them
line by line and closed the two claims left open in
`docs/concordium/02-payment-x402.md`. **Eight factual errors in all, every one
fixed in a document and never in the code** — seven on the first pass, and
`docs/vision.md:27` on the second, which listed the age unlock as opening a
service when the card behind it reads "Coming soon". **Nineteen judgement calls
were reported rather than changed**; three are recorded in
`handoff/obligations.md`, including one about the code — `paying.ts`'s comment
claims a client-side payee and price check that is not there, while the
server-side guard that matters does run.

### `I-transactions.md` — the chain, read rather than recalled

> **Superseded on 2026-12-09, and kept as the record of that pass.** Three more
> paid rounds and two more passed age checks have since been played, so the
> count is **55** — 18 payments, 14 `CCDVRA`, 7 `CCDVAA`, 16 checkpoints. The
> figures in this section are the 2026-12-08 ones and are correct for that day;
> `handoff/concordium.md` carries the current count, the ten new transactions
> and the measured fees. **The enumeration caveat below is also closed**: the
> testnet wallet proxy lists an account's whole history, so the three
> `register-data` counts are now counts rather than floors.

**Every transaction is now confirmed on chain with a free read.** 47 hashes
submitted, **47 confirmed finalized**, none unresolved, by
`getBlockItemStatus` and `getBlockInfo` against
`grpc.testnet.concordium.com:20000` — type, 6-byte tag, finalizing block,
amounts, parties, sponsor and payload hash on each. Nothing was signed,
submitted or spent to get it.

**The count is 45, and it is 45 for a different reason than before.** Fifteen
EUDemo payments, **twelve** `CCDVRA` request anchors, five `CCDVAA` audit
anchors and thirteen trust-log checkpoints — 15 + 12 + 5 + 13. The old 45 had
**eleven** `CCDVRA` and counted the research `register-data`; the twelfth
anchor was recovered and the research transaction came out, so the total is
unchanged and two of its parts are not.

**Two of the 47 confirmed hashes are not Voxel Guard transactions**, and both
are excluded from the 45 deliberately:

- the **2026-11-04 research `register-data`**, signed by a third account
  `3bQ7VWM6sve26SYdzVfN9RX4GRp65e9itK79Q3EkdQAcxJhCMC` — foreign prior art,
  confirmed on chain and not ours;
- the **EUDemo faucet's funding of the player** — allow-list, mint, then a
  100.0 EUDemo transfer with a "Faucet distribution" memo, sent by the faucet
  and not by anything in this repo.

Both are confirmed finalized and both are recorded in `I-transactions.md` for
what they are; neither is counted as a transaction this project made. **The
judge-facing documents say 45** and this is the arithmetic behind it.

**All eight hashes B recorded as missing or shortened are recovered** — five
`CCDVRA` with no hash at all,
`7a250b26f5d869435142c877ca71c3cc677e5760943637c924c46748569f0595`, and
`28c393c1fb80d979ab7f8d81bfa1052ec128049e0a912826ba6c941ef8f07871`. The route
was **CCDScan testnet GraphQL**, `https://api-ccdscan.testnet.concordium.com/api/graphql`
by POST: the node can confirm a hash but can never find one, because the
installed SDK cannot enumerate an account's transactions. **ccdexplorer was no
use** — v1 answered 404 and v2 401, exactly as `obligations.md` already
recorded. Matching was on exact UTC second plus exact six-decimal fee for the
four of 2026-12-04, and on both ends of the hash for `28c393c1…`. The method
validated blind twice: the nine `register-data` of 2026-12-04 sum to
**39.887949 CCD**, the hand-measured figure to the digit.

**Every fee is now measured rather than estimated** — **166.319324 CCD** of
`register-data` and **116.048987 CCD** of sponsored payment fees, against the
~146 this file's sources used to estimate. **The sender's own cost was 0 on all
fifteen payments**, which is what the sponsorship design intends and had only
been inferred from balances before.

**Twenty contradictions with `B-proof-on-chain.md`** are itemised there with
line cites. The ones that change a claim: twelve `CCDVRA` and not eleven; the
research transaction is **2026-11-04**, signed by a **third account**
`3bQ7VWM6sve26SYdzVfN9RX4GRp65e9itK79Q3EkdQAcxJhCMC`, and not 2026-12-03 by the
facilitator — it is foreign prior art, not ours; two of B's shortened forms
carry a **wrong suffix character**; **twelve** payments reached the trust log,
not fourteen; `prev` in a checkpoint is the previous anchor's **transaction**
hash and not the previous head hash; and `agent/.reports/` exists and B never
mentions it.

**One thing stays open and is said plainly.** The repo expects one unrecorded
`CCDVRA` for 2026-12-07; **the chain has two**,
`5fdcf0093895…` at 11:29:35 and `b4b590c7…` at 11:36:11, both recovered and
neither in any repo file before today. Nothing on chain separates them, and the
ordering argument for the second is circumstantial only. **Twelve is therefore
a floor rather than a count**, because an account's transactions cannot be
enumerated with what is installed.

**`handoff/concordium.md` is still the file that needs correcting**, now from
`I-transactions.md` rather than from B alone. That correction is part of
placing the document set.

**Batch 2 found three things about the code that no document said.**

1. **There is no WebGL fallback at all.** `createGameScene` is called
   un-caught (`web/src/game-page.ts:185`), so a browser without a context
   throws, the module stops, and nothing else on the page is ever built — the
   player gets a bare #14171f document with no message. No feature detection
   and no `noscript` anywhere in `web/src`. The largest gap batch 2 found.
2. **No minimum screen size is stated anywhere**, and only two breakpoints
   exist: 760 px (the service window to one column) and 900 px (the delivery
   panel to full width less 16 px). The agent card is a fixed 300 px with no
   width query.
3. **The agent card has no focus trap and no Tab order of its own**, so its ×
   is reached before Verify and Pay. Two of the four panels control their
   order: the service window overrides the document (its × is earlier in the
   DOM) and the delivery panel keeps document order deliberately. The card's
   keyboard pass is owed at the video run anyway, which is where it would have
   been seen.

**And two smaller ones.** The click/drag threshold is **6 CSS pixels**
(`web/src/scene/gate-maths.ts:434`), suppressing the click and never the orbit.
And the four narration texts **have nowhere to appear** — no caption bar
exists, so they go to `console.info`, and pressing a coming-soon card tells the
player nothing on screen.

**The scene's numbers are now counted rather than quoted.** The gate is **233
boxes** (225 lit, 8 lights), one variant; a robot is **7,224 voxels of which
2,212 are drawn**, with 18 lights, 57 flame cubes and a 40-segment ring; the
grid's rim makes **4 lobes** measured at 4,000 samples, which is what
`grid-maths.test.ts:231` already asserts against the brief's "about 10 bumps"
prose. Both voxel data files are `diff`-identical to their copies under
`docs/visual-spec/`.

**Nothing visual is third-party art.** No loaders, no textures, no models,
`scene.environment = null`, and the favicon is generated from the gate's own
box list. What is bundled is **three 0.187.0 (MIT)** and **two fonts** —
`@fontsource/inter` 400/600 and `jetbrains-mono` 400/700, both OFL-1.1, 46
woff/woff2 files in the build. `@concordium/web-sdk` ships no LICENSE file,
only an Apache-2.0 `license` field.

**The build window holds, and the limit of that claim is stated.** Remeasured
2026-12-09: 235 commits, one author, **20 consecutive days** from 2026-11-20
20:25 to 2026-12-09; 697 tracked files; 31,801 lines of source TypeScript
against 46,080 of test TypeScript; every dependency pinned exactly, no `^` or
`~` anywhere. (The figures first recorded here were 227 commits over 18 days to
2026-12-07, 678 tracked files and 31,797 source lines; the document set and this
pass account for the difference.) The first commit is `.gitignore` and an empty `.env.example` — not an
initial import — there is no vendored tree, no submodule, and the two largest
files are the project's own voxel data and its own screenshots. **What git
cannot prove is authorship rather than paste**, so the stronger "every line
written in-window" is marked unconfirmed with no evidence against it.

**Three figures in this repo's own documents are wrong, and two are in this
file.** `npm run check` is **four** gates and not three — typecheck, lint,
**`format:check`**, test (`package.json:25`), and it is the pre-commit hook.
The capability **table** below at `status.md:330-357` is **stale**: 28 rows
summing to 381, missing `delivery-panel`'s row entirely and under-counting
`agent-card` (13 for 17) and `round-runtime` (25 for 26) — the three defects
account for exactly the missing 13, so the **29 capabilities / 394
requirements** headline is right and the table is not. And `status.md:364`'s
"11 read-only live checks" is **not reproducible** — 7 live files, 36 cases, 10
ungated describes — so it is unconfirmed. Recorded rather than corrected, the
same way batch 1 recorded the chain's under-count.

**One gap in the test setup.** `web` has no `vitest.config.mjs`, so the
`*.network.test.ts` exclusion that keeps live checks out of `npm run check` in
`server`, `agent` and `registry` **does not exist for `web`**. Harmless today,
because `web` has no live test; a web live check added later would land inside
`check` without anybody choosing that.

**Six contradictions between the handoff files themselves** are listed in
`docs/facts/F-known-issues.md`. The ones that would have cost something: the
owed by-hand checks number **24** in `obligations.md`, which is the authority,
against "fourteen" at `next.md:292` — a video run taken from `next.md` would
have been ten checks short; and `main.ts` is **gone**, deleted by
`root-and-favicon`, so the obligation calling it half-wired was stale. Both are
corrected in place, because they are facts about code and not records of
by-hand evidence. The other four are figures in `concordium.md` and in this
file and stay recorded.

**Two of the four planned loops have no screenshot evidence whatsoever.** The
repo holds **39 PNGs and no video at all**; `10-delivery-panel.md`,
`07b-payment.md` and `11-age-lock.md` reference no image, so **pay-to-report**
and **age-unlock** are uncaptured, and portal arrival and the verdict looks are
covered only by stills. Three briefs' start-pose screenshots are still at the
superseded `(34, 22, 86)` → `(0, 13, 14)` pose and labelled as such in four
places.

### Batch 1 — done 2026-12-07

`A-concordium-features.md`, `B-proof-on-chain.md`, `C-architecture.md`,
`D-setup.md`.

**They found what this file and `handoff/concordium.md` under-count.** The chain
holds **45** real testnet transactions — 15 EUDemo payments (3.75 EUDemo), 11
`CCDVRA`, 5 `CCDVAA`, 13 trust-log record anchors and one other `register-data` —
against the four payments and four record anchors `concordium.md` names.
**This breakdown was superseded by `I-transactions.md`**: the total is still
45, but there are twelve `CCDVRA` and the research `register-data` is not ours.
See the section above. A
**third age pass on 2026-12-07 at 19:32:22 UTC** is in no document, and nine
record anchors from 12-06 and 12-07 are undocumented. Recorded rather than
corrected: amending a record of by-hand evidence is its own change.

**Three corrections to what the docs say about the code**, all from reading it:
`/age-check/state` is the route, not `/age-check/status`; **only
`agent/src/figures.ts` pins node reads to a block**, while `server/src/chain.ts`
does not; and `card_sha256` appears nowhere in the repo — token 1484's failing
check is `hash_matches_on_chain` on field `metadata_hash`
(`server/src/badge-check.network.test.ts:68-71`). Full lists are in each file's
own gaps section.

## `root-and-favicon` — built, checked by hand, archived 2026-12-07

**The game page is what `/` opens.** `index.html` carries the chrome that was in
`game.html` — the four values that must be right before the first paint — and
loads `game-page.ts`; `game.html`, `main.ts` and the placeholder it rendered are
gone, and the Vite input map names `index.html` and `dev.html` only. The harness
has **`dev.html` of its own, an empty document**, so `dev-round-page`'s "the
page stays empty without the marker" is true by the document rather than by code
that could stop doing it. It still opens only at `/dev.html?dev-round`, and
**`?dev-round` on the root does nothing** — nothing on the game page reads it.
`eslint.config.mjs` moved the `dev-entry` category from `main.ts` to
`dev-page.ts`, so the game page's root still cannot import `dev`; probed both
ways. `vite preview` is pinned to 5173 with `strictPort` like the dev server, so
the built pages share the one `WEB_ORIGIN` — and the two cannot run at once.
`web` went from 1926 tests to **1953**; the repo holds **3188**. A new
capability, `page-chrome`, with **3 requirements**, plus the root URL added to
`game-scene` and `dev-round-page`'s marker requirement restated — the **35th**
archived change. **Nothing in it anchors, signs, pays or reaches the chain**, and
the by-hand round spent nothing.

**The favicon was a decision, and it was asked rather than invented.** It had
sat in `next.md` through five changes because nothing in the visual spec said
what the icon should be. It is a voxel torii gate in #3ee07a on #14171f,
**generated** from `torii-boxes.json` — the same 233 boxes the scene builds the
gate from — projected onto a 16-cell square. A test holds
`web/public/favicon.svg` byte-identical to what the generator produces, so a
gate change fails there rather than in a tab; `npm run favicon -w web`
regenerates it. Only what forms the pillars and the beam is kept: the head,
visor and 49-box glyph fill the opening at 16 px, and the beam's upturned tips
survive. The selection is one exported line, `isGateStructure`.

**Its by-hand round passed.** `/` opened the game with the favicon in the tab,
`/dev.html?dev-round` opened the harness and `/dev.html` alone was blank,
`?dev-round` on `/` did nothing, `favicon.svg` answered 200 with no
`/favicon.ico` request, and the production preview served both pages on 5173.

**It got its own spec wrong first.** The `page-chrome` delta asked the icon to
show "both crossbeams" with the gap between them visible; the gate has one top
beam with upturned tips and an antenna above it
(`docs/visual-spec/03-torii-gate.md:56`). The requirement described a torii in
general, not this one, and was unsatisfiable until corrected against the brief.
**A spec can invent a visual as easily as code can.**

## `age-lock` — built, checked by hand, archived 2026-12-07

**The gatekeeper is reachable from the game page.** From
`docs/visual-spec/11-age-lock.md`: the Age-restricted shop card carries an
amber **18+** pill instead of a coming-soon one, pressing it expands an
age-check area **inside the service window**, Connect wallet asks the extension
and the header then shows the account shortened **4 + 4**, the real waiting
steps appear with the blinking dot, and the server's pass turns the card green —
**UNLOCKED · 18+ VERIFIED**, "Age proven · request recorded on chain", **View
record ↗**, and the shop's own "Coming soon". `web` went from 1726 tests to
**1926**; the repo holds **3161**. A new capability with **7 requirements**,
four of `service-window`'s re-worded and one added to `wallet-connection` — the
**34th** archived change. **No automated test anchors, signs, pays or reaches
the chain**; the by-hand round is the only thing in it that spent.

**Its by-hand round passed, and it found no bugs.** The locked card with the
amber 18+ pill and the other two tiles still coming soon; the area expanding
inside the window; Connect wallet and the account shortened 4 + 4 in the header;
the real steps in order, including the chain's several seconds named as the
chain's; **UNLOCKED · 18+ VERIFIED** with **View record ↗** opening the request
anchor; the card locked again after a reload with **no connection requested on
load**; and a declined proof showing its own message, offering no Try again, and
leaving **no audit anchor** after its request anchor.

**It settled the check owed since `age-anchor-visibility` on 2026-12-05.** The
server's `age audit anchor registered` line was seen beside **two real audit
anchors** — `105055b4…3b5` and `b1179716…678`, from two passed checks in one
session. That line had been proven by test only, because an age check that
anchors costs CCD and `age-anchor-visibility` spent nothing.
`handoff/concordium.md` has the transactions and says plainly what was not
captured: the three request anchors of the round were not recorded, so the fee
total is estimated at about 22 CCD rather than measured.

**The flow it was told to reuse could not be reached, and that was section 1.**
The five waits, the cancellable set, the spend ladder and the whole sequence
lived in `web/src/dev/age-panel.ts`. `eslint.config.mjs` gives a non-dev entry
file `game`, `services`, `assets`, `shared`, `scene` and `ui` and never `dev` —
so `game-page.ts` could not have called it, and copying it would have given the
player steps no by-hand round has ever run. It is
`web/src/services/age-flow.ts` now, unchanged in behaviour, and the harness is
its view: every one of the harness's own sentences is byte-identical and its
tests still hold them.

**A stop carries a cause, because two views word the same stop differently.**
`wallet-connection` requires that a wallet's own message is never passed on and
that the words shown are the caller's — and there are two callers now. So
`AgeStopCause` is a value with thirteen members, the harness maps it to the
operator's words and the card to the brief's, and neither branches on prose.

**`ui` may not import `services`, so the vocabulary lives in `shared`.** The
brief needs the card to show the flow's **real** steps and to map its **real**
answers; neither is possible if the two layers cannot name the same things.
`web/src/shared/age-answer.ts` holds the five waits, the thirteen causes, the
spend ladder and a flattened `AgeAnswer`. `answerOf` stays beside the flow,
because `shared` may not import `@voxel-guard/shared-types` either and reading
an `AgeOutcome` is exactly what it does. The projection is mechanical and
decides nothing; every decision is `ageLockView`, a pure function over one
snapshot, tested without a browser.

**The audit anchor's transaction can never reach a browser, and now never
will.** Decision 6 asked for it behind the link. The only transaction the
browser is given is `AgeOutcome.anchorTransaction` — the **request** anchor, the
`CCDVRA` written before the wallet saw the request. The audit anchor's `CCDVAA`
is named in one local variable in `server/src/age-anchoring.ts:126-131` and
reaches only its own log line and `server/.age-anchors.jsonl`; no route serves
it, and `age-anchor-visibility` rejected adding it to `AgeOutcome` or to a
trust-log entry because the same compile-time proofs fix those field lists.
**Decided 2026-12-07**: the card reads "Age proven · request recorded on chain"
with **View record ↗**, and a scenario asserts the words audit anchor appear
nowhere on it.

**Decision 5 had six messages and needed seven.** None of them covered the
server's `failed` outcome — a proof that **was** shared and did not hold.
"Your wallet didn't share a proof" is false of it, "nothing was decided" is
false of it, and decision 5 forbids showing anything as "failed". The brief
carries the seventh row now: "The proof your wallet shared didn't pass the 18+
check, so the shop stays locked. It held no birthdate or other detail." **No Try
again** — the same proof will not read differently and a session is judged once.

**The badge needed a value the wallet port was throwing away.** `connected()`
called `getMostRecentlySelectedAccount` and reduced the answer to a boolean, so
nothing could name the account the badge shows. `account()` keeps it and
`connected()` is that answer compared against null, so the two cannot disagree
about one wallet. It prompts nobody, an address is public and the player's own,
and `wallet-connection` gained the requirement rather than the port gaining it
quietly.

**Three claims the lock is built around, each its own test.** An outage never
reaches a refusal's message, and no refusal reaches the outage's. The word
failed appears on no card, in any state. And the page shows unlocked **only**
for the server's pass — a gate that answers `locked` after one does not unlock,
because `age-gate` says an unlock is earned and never claimed.

**Two guards failed on their own prose, which is now four times.** The colour
sweep read `age-lock.css`'s doc comment, which names two colour syntaxes as an
example, and reported one of them as an invented colour — it strips block
comments now. And the page's no-state-named-here assertion failed on
`'unlocked'`, which is also the server's own `GateState`: the page does compare
that word, legitimately, and the test says why and asserts the boolean it passes
on instead.

**Five checks stay owed at the video run**, each because a working machine will
not produce the state: no extension, an extension too old, another wallet window
already open, an outage — and the keyboard pass, which is held by test but whose
focus ring nobody has seen against the card. **The server's `failed` outcome is
owed differently: it is not reachable by hand at all**, because the wallet
pre-filters a request its holder cannot meet. `handoff/obligations.md` has
carried that gap since `age-proof-browser`, this change does not close it, and
what it adds is the sentence a player would read if it ever happened.

## `delivery-panel` — built, checked by hand, archived 2026-12-07

**The bought report is on screen, a player has read and downloaded it, and a
round has been finished.** From
`docs/visual-spec/10-delivery-panel.md`: Open report on the delivered paid card,
the panel on the right, the report rendered from untrusted markdown into DOM
nodes, a proof block over the real order, Download through the existing path,
and **Finish round — the first control on the player-facing page that may end a
round**. `web` went from 1506 tests to **1704**; the repo holds **2939**. A new
capability, `delivery-panel`, with **8 requirements** and 23 scenarios, and
three of `agent-card`'s re-worded — the **33rd** archived change.
`round-runtime` is not modified at all, because every value the panel needs was
already readable. **No automated test pays**; the by-hand round spent **1.00
EUDemo over four payments**, and why it was four rather than one is below.

**The markdown renderer is ours, and the reason is the brief's own decision 3.**
`markdown-it` with `DOMPurify` was considered and rejected: both render to an
HTML _string_, so using them means `innerHTML` with report content and then
trusting a sanitiser — which makes the safety of the panel a property of two
dependencies agreeing. There is no code path in
`web/src/ui/delivery-panel-markdown.ts` that produces markup, so **there is
nothing to sanitise**: a `<script>` in a report is characters in a paragraph. A
link becomes its own text and an image its alt text, so **no URL is ever
produced** — no `javascript:` question, and no image that could fetch anything.
Asserted in a real tree: the hostile report creates no script, img, iframe or
anchor, and every element it does create carries zero attributes.

**`handoff/next.md` §0a is answered without weakening `flow.reset()`.** Three
things do it: Finish round is reachable only from inside the panel, which opens
only after the report arrived and only because the player asked; the panel owns
its content, a snapshot taken at open, so clearing the card cannot blank it; and
the page ends the round **first** and closes the panel only on an accepted
answer, so a refusal leaves everything as it was.
`web/src/delivery-panel-finish.test.ts` drives the real card flow and the real
panel together and holds both halves — the reset still closes the card on the
same tick, and the panel does not notice.

**Where each proof value comes from, because picking the wrong source is how
the panel and the card come to disagree.** The amount is the order's own, with
the asset from the service the order names (an order carries no asset, and the
panel must not become a fifth copy of the price). The transaction is the
receipt, shortened 6 + 4 for display while the link is always built from the
whole hash. The agent id is the **verdict's** token id, through `namedId`
exported from `agent-card-view.ts` — so "Delivered by Agent #1309" and the
card's own "Agent #1309" are one function's answer rather than two reads. A
missing value hides its line; nothing is filled in.

**Four findings worth carrying.**

1. **A blanket "no `innerHTML` in the `ui` layer" was impossible**: the layer
   already has three, in `agent-card.ts` and `service-window.ts`, parsing
   repo-authored markup into a detached `<template>`. No report reaches them. So
   the guard is in two halves — none of those APIs in the panel's own modules at
   all, and `innerHTML` in **exactly** those two files and only assigned into a
   `template`. A fourth use anywhere fails.
2. **There are no colour-valued CSS variables to reuse.** Neither existing
   stylesheet declares a `--vg-*` colour; every colour is a literal and the
   variables are lengths and durations. So "no new colours" is a source test
   that fails on any hex in `delivery-panel.css` absent from the other two.
   Probed with a planted `#ff00ff`.
3. **A one-home test can only be probed from the places that are not the home.**
   Planting "Open report" in `agent-card-view.ts` left it green, correctly.
4. **A premise in the plan was wrong**: a pending payment does **not** refuse a
   finish — `round-runtime` says a payment awaiting an answer is not a payment
   in flight. That test became the second-round claim instead, which is true and
   was owed.

**Two texts the brief does not spell** are named and explained in
`web/src/ui/delivery-panel-view.ts`: the ×'s accessible name, and "Copied ✓",
which mirrors the brief's own "Downloaded ✓" and its 1500 ms.

**The by-hand round found one bug and then passed.** Steps 1–3 passed on
2026-12-07 — Open report on the delivered card, the panel, and the proof block
against the real payment. Then the report body **overflowed the panel instead of
scrolling**: the text ran past the bottom edge and Download and Finish round
could not be reached.

**The cause was a missing rule, not a wrong one.** `.vg-dp__body` — the box the
report is rendered into — had **no CSS rule at all**, so the scrolling
`.vg-dp__report` nested inside it was sizing itself against a box with no height
of its own rather than against the panel; and a flex item's `min-height`
defaults to `auto`, which means "never shrink below your content", so
`overflow-y: auto` had nothing to do. The column now gives the body
`flex: 1 1 auto; min-height: 0`, the report scrolls with
`overscroll-behavior: contain` and `touch-action: pan-y`, and the controls sit
in a `.vg-dp__footer` that is `flex: 0 0 auto` — a shrinkable footer is a footer
that disappears first.

**No test could have caught it, and that is worth being exact about.** Every
assertion was over the view model and the nodes, and both were correct: the
right elements with the right text in the right order. What was wrong was how
they were _laid out_, which only a browser computes. The guards added after it
are the honest ones — the stylesheet's own rules, read as text.

**And a claim that was true only by accident is now a property.** A wheel over
the panel, the card or the window could not reach the camera because
`OrbitControls` is on the canvas and all three are mounted outside it. All three
take a `host`, so that was a fact about placement rather than a rule;
`scroll-guard.ts` makes it one, stopping the gesture travelling and **never**
calling `preventDefault`, which would be the thing that stops the scrolling.

**Resumed, and it passed.** Open report, the proof block, **View payment ↗** on
the real transaction, the report rendered with its "In short (AI-written)"
label, Download saving the server's JSON, × and Escape closing the panel while
the round, the robots and the paid card stay, and **Finish round ending the
round** — the first time a press on the player-facing page has done that.

**It also settled the robots' verdict looks, owed since `agents`**: the villain
a red X with a red marker, the legit agent blue, the stranger grey.

**It cost four payments rather than one, and that is the finding to carry.**
Resuming after the fix meant reloading, and **an order does not survive a
reload** — so three of the four payments bought nothing a test could not have
told us. `handoff/concordium.md` has the four transactions;
`handoff/obligations.md` carries the fix, **deferred until after the
submission**. Anybody taking another by-hand round before then should expect to
pay once per reload.

**Four checks stay owed at the video run**: a second paid round in the same
session after Finish round, the couldn't-load state, the narrow layout under
900 px, and the Tab order.

## Capabilities

**29 capabilities, 394 requirements.** Each one's requirements live in
`openspec/specs/<name>/spec.md` — read those, not a summary of them.

| capability           | reqs | what it owns                                                   |
| -------------------- | ---- | -------------------------------------------------------------- |
| `round-progression`  | 23   | what may happen when; the core rules                           |
| `agents`             | 16   | the robots: their looks, the cast of three, arriving, leaving  |
| `agent-card`         | 13   | the panel beside a selected agent: its states and its actions  |
| `trust-log`          | 17   | what the server witnessed, chained so an edit shows            |
| `server-runtime`     | 49   | where the server listens, configured, and its routes           |
| `round-runtime`      | 25   | the player's actions, guards, findings, unresolved             |
| `dev-round-page`     | 29   | the harness: a round played by hand, and only in dev           |
| `x402-payment`       | 15   | how EUDemo is priced, paid, and confirmed on chain             |
| `agent-badge-check`  | 14   | what the registry is asked, what each answer means             |
| `age-proof`          | 18   | a player's age proved, nothing disclosed, who decides          |
| `age-gate`           | 8    | what a locked feature is; an unlock earned, never claimed      |
| `agent-verification` | 14   | an outage is never a verdict; a verdict says why               |
| `game-events`        | 11   | the fifteen events, recordable by construction                 |
| `orders`             | 11   | a payment's promise, outliving its round                       |
| `merchant-agent`     | 9    | the selling agent as its own party: price, payment, one        |
| `agent-identity`     | 9    | who an agent is; the one reveal operation                      |
| `market-data-report` | 8    | what is sold: chain figures, both forms, the AI summary        |
| `fake-services`      | 6    | deterministic stand-ins, never in production                   |
| `game-scene`         | 18   | the player's view: the stage, camera, floor, gate and portal   |
| `service-window`     | 8    | the modal the gate opens: what is sold, and the two answers    |
| `payment`            | 5    | only a verified-legit agent can be paid; four outcomes         |
| `shared-types`       | 14   | the vocabulary the browser and the server share                |
| `delivery`           | 4    | opaque reference, view and download                            |
| `trust-anchor`       | 15   | the record's head on chain, where its holder cannot edit       |
| `round-steps`        | 4    | the six-step journey                                           |
| `wallet-connection`  | 8    | asking a real wallet; five ways it says no, none an age        |
| `age-lock`           | 7    | the 18+ lock on the shop card, and the check behind it         |
| `page-chrome`        | 3    | what the tab is told: the icon, where it is served, its limits |

## Tests

**3188** (1953 web, 939 server, 276 agent, 20 registry), plus 11 read-only live
checks run by hand per workspace (`npm run test:network --workspace …`,
excluded from `npm run check`) and **2 that spend real EUDemo**, gated again
behind `VG_ALLOW_LIVE_PAYMENT=yes`. The agent's live checks sit behind that
same gate but spend nothing; the one that calls the Anthropic API needs
`VG_ALLOW_LIVE_SUMMARY=yes` too.

## `agent-card-payment` — built, checked by hand, archived 2026-12-06

**Pay makes a real payment, and a player has made one.** The card's Pay goes
through the round runtime's `payAgent` to the server's existing `/pay`, the
payment states are driven by the real outcomes, Check again asks
`/payment-status` through `resolvePayment`, and the paid card follows its
order's delivery. `web` went from 1393 tests to **1506**; the repo holds
**2741**. Three capabilities modified — `agent-card`, `round-runtime` and
`payment` — with six requirements re-worded and five added. **No automated test
pays**: every one stands the payment ports in, and the live checks stayed behind
`VG_ALLOW_LIVE_PAYMENT=yes` and were not run. The by-hand round spent **0.25
EUDemo, once**.

**The round passed on 2026-12-06**, and it is the **first time a press on the
player-facing page has moved money**. Order `ord-20261206-203405-wsczeocerh`,
transaction `236f50b6…01ce`, 250000 EUDemo to agent 1309's own wallet. What it
settled: PAYING on the paid agent's card and on neither of the others, the card
turning PAID and then reading "Paid · report delivered", **View payment ↗**
opening the real transaction on ccdexplorer.io, the player's EUDemo down by
**exactly 0.25**, and Pay blocked on both the villain and the stranger.
`handoff/concordium.md` has the figures.

**It found no bugs** — the first by-hand round in this project that did not.
The reason is worth naming rather than celebrating: the two bugs it would have
found were designed out instead of caught, because the payment-row decision was
written into a pure module from the start rather than into the page, which is
where the last two hid.

**Five checks were deliberately not taken** and are owed at the video run, each
because a testnet will not produce the state on request: pending and Check
again, unsure and no Retry, failed and Retry, delivery failed and Try again, and
a second paid round. All five are held by test; `handoff/obligations.md` carries
them with why each is unforcible.

**A failure stopped claiming what it cannot know.** The browser collapsed the
server's `refused` and `unknown` outcomes into one `failed`, with
"; it may still have moved value" glued onto the reason — so the only thing
separating "your money is where it was" from "your money may be gone" was a
substring of a sentence, and that is precisely what decides whether Retry may
be offered. It also contradicted `payment`'s own requirement that a failure
means no value moved. **`unsure` is a fourth outcome now**, the reason travels
as the server wrote it, and the card says what unsure means in its own words.

**The widening was caught by a guard put there for it.** Adding the case
produced compile errors immediately: the exhaustive `switch` with a `never`
default was already in place, added by the change that introduced `pending`
with a comment saying a fourth outcome should one day be a compile error rather
than another silent branch. It was. Probed by removing the case again.

**`InFlight.paying` names the agent**, discharging the obligation carried since
`agents`. Naming it licensed nothing: a second payment is still refused
`payment-already-running` for the same agent and for a different one, asserted
both ways, because "one at a time" and "which one" are separate claims.

**The three paying step texts were removed from the brief, not built.**
`07-agent-card.md` promised "requesting the invoice…", "signing…", "confirming
on chain…" and said this change would map the real steps onto them. There are
no real steps: `/pay` is one call that answers once the server has run the x402
round trip and read the chain. Animating three texts on a timer would have been
a lie about what the software knows. The paying card says one line.

**The reasoning was kept out of the page as it was written.**
`web/src/ui/agent-card-payment.ts` decides the payment row as a pure function
over three parts of the runtime's readable state, tested directly, because that
is exactly the kind of decision that hid both of `agent-card`'s by-hand bugs.
`web/src/agent-card-round.test.ts` now drives the real runtime and the real
card flow from Verify through to a delivered report — and renders a real card
under `happy-dom` to read the text and the explorer link off it. **The page's
own wiring is still only read as text**; the extraction is the next change.

## `agent-card` — built, checked by hand, archived 2026-12-06

**A player can ask who an agent is, and the chain answers.** The panel that
opens beside a selected robot, built from `docs/visual-spec/07-agent-card.md`:
placement that follows its robot, the whole state table, the four check rows
over the registry's real checks, and Verify wired to the game's own
verification. `web` went from 1171 tests to **1393**; the repo holds **2628**.
A new capability, `agent-card`, with **13 requirements**, and three others
gained two, two and one. **It spent nothing** — verification reads the registry
over MCP, and the server's only chain writer is `/anchor`.

**Three decisions the brief could not settle.** There is **no agent name
anywhere** in what the registry answers, so a verdict's title is the token id:
"Agent #1309" over "Listed in the Agent Registry", and a caught one reads
"Impostor" over "Claims to be #1484". **No check row carries an explorer
link**, because a verification submits no transaction and the only explorer
shape this repo holds addresses one. And **decision 14 makes the price a
deliberate tell**: the legit agent quotes the catalogue, the villain undercuts
at 0.10 and the stranger quotes 0.25, so the cheap one is visible before
anybody verifies. That overrides the brief's decision 1, and the brief carries
the amendment rather than contradicting the build.

**The verdict needs no role, and the card obeys that too.** It maps a claim
plus a plain pass or fail onto one of three faces and never reads the role the
answer carries, held by a source test that was probed by making the module read
`result.role` — exactly two tests failed. It is also _more_ correct in one case:
a claimed token the registry has no record of answers `stranger`, and the card
rightly calls it an impostor, because it did claim and the claim did not hold.

**Where the real answer and the brief's screenshots disagree, the answer
wins.** `07-card-villain-caught.png` blanks the rows after the failing one; the
real answer for token 1484 carries all seven checks with only the hash failing,
so "Agent is active" shows passed on a caught villain, over "6 of 7 checks
passed".

**The by-hand round found two bugs, and both were in the page's own wiring.**
Verify was refused `out-of-order` on every agent, because the round puts
picking an agent third and the page went straight from the arrivals to
verifying; and an agent sent away came back to replay its exit whenever another
was sent, because the page kept it in the cast and a robot dropped after its
exit left no trace to tell a stale id from a new one. Both fixed with tests
that failed first, and the second on both sides: the page drops a sent-away
agent from the cast, which is the model `game/cast.ts` already stated, and the
scene now remembers what has walked home.

**The lesson worth carrying is where they hid.** `game-page.ts` builds a real
renderer, so it cannot be instantiated in a test and is asserted by reading it
as text — and a source test does not think to assert a call nobody knew was
missing. `web/src/agent-card-round.test.ts` now drives the **real** round
runtime through the card's flow and reproduced the first bug before the fix,
but the ports in it are the test's own. Closing the rest is scheduled after the
payment wiring in `handoff/next.md`.

**Three checks were not taken** and are owed at the video run: the card at the
screen edge against `07-card-edge.png`, the keyboard pass, and the fee balance
read before and after verifying — the one reading that would settle "it spends
nothing" from outside rather than by construction.

## `agents` — built, checked by hand, archived 2026-12-06

**Choosing a service brings out three robots.** The game's own cast, on screen
for the first time, built from `docs/visual-spec/05-robots.md`: the 2,212
visible voxels of `05-robot.json` as instanced meshes, the four looks, the
57-cube flame, the quest marker, the selection ring, stepping out of the portal,
the idle bob, hover and selection, and pointer priority over the gate. `web`
went from 977 tests to **1171**; the repo holds **2390**. A new capability,
`agents`, with **14 requirements**, and `game-scene` gained two re-worded ones.
It spent nothing.

**The reveal needs no role, which is what let `game-events` and `round-runtime`
stay untouched.** The brief needs a failed disguised agent to turn into the
villain and a failed agent that claimed nothing to stay grey — which looked like
it needed the role those specs forbid stating. But the brief words the reveal as
a claim plus a verdict, and whether an agent claimed an identity is public from
the moment it arrives. So the look is a function of claim, stage and verdict,
and no role crosses anything. The cast's _kinds_ live in a plan consumed once
when the arrivals are built, then dropped.

**What the by-hand round settled**, at 1440 × 900 and pixel ratio 1 from the
front start pose: stepping out (three robots from the portal centre to left,
centre and right, the later ones taking longer), sameness over several rounds,
the marker turning flat silver, the ring flat on the floor and not bobbing,
selection moving between robots with only one ring ever shown, empty floor
changing nothing, and pointer priority — a robot in front of the gate takes the
cursor with no gate hover light, and clicking it never opens the service window.

**One bug it found, fixed in `b1b496a`:** the neutral face left two holes beside
the mouth. The data bakes the _smile_ in — its nine `glyph` voxels stand where
nine visor voxels would be — so swapping faces removed its cells without
restoring the visor underneath. The X eyes would have lost four more. The visor
is now drawn as a complete 11 × 7 plate that a face only recolours, which also
brings the drawn count back to exactly 2,212. **No cell-counting test would have
caught it** — the question has to be asked of every plate cell, does something
draw you.

**Two things it left owed**, both for the change that wires payment: the robots
leaving, and the verdict looks. Nothing on the page can finish a round yet, so
`endRound` is wired to the runtime's own finished phase and reached by test.

## `service-window` — built, checked by hand, archived 2026-12-06

**Clicking the gate opens a window, and it lists what is sold.** The first
player-facing interface in the repo, built from
`docs/visual-spec/03b-service-window.md`: the backdrop, the window, four cards
in a two-by-two grid, the three ways of closing, a focus trap, and two plain
events. `web` went from 864 tests to **977**; the repo holds **2196**. A new
capability, `service-window`, with **8 requirements**. It spent nothing — no
chain call, no payment, no API key.

**What the by-hand round settled**, at 1440 × 900 and pixel ratio 1: the window
centred over the dimmed scene, the four cards with their icons, the Market data
report reading **"from 0.25 EUDemo · Instant · 3 agents available"** — the price
and the count arriving from the catalogue rather than typed into the window,
which is the whole of decision 3 — three amber coming-soon cards, no focus ring
on open, and nothing in the bottom 140 px.

**Four checks were deliberately not taken** and are listed in
`handoff/obligations.md`: hover on both kinds of card, the Tab ring, the three
ways of closing with the camera still behind the dim, and the narrow window.
Every one is held by test, which is why the round stopped rather than being
blocked; what no test can give is the look of them, and the video run is already
a sitting with the app open.

**The gate has a third state, and only a round is amber.** `GateState` gained
`'service-window-open'`, so the window-open gate is busy everywhere busy already
meant something — `hoverLightTarget` and `gate-pointer` needed **no new branch**,
because their condition was already `=== 'free'` and never a list of what is
not. Only `portalColourHex` grew a case. That is also what forced a `game-scene`
rewrite rather than an extension: **"Portal colour per state" said #3ee07a while
free and #f5b041 while a round is running, which leaves a third state's portal
unstated**, and the brief requires green. It now ties amber to the round. Two
requirements modified, every existing scenario heading byte-identical, one
scenario added to each — `game-scene` still carries **18**.

The case that cannot be reached any other way is a pointer already resting on
the gate when the window opens: the backdrop swallows every event after that, so
no `pointermove` follows to re-decide the hover. `setGateState`'s existing
`pointer.refresh()` covers it, and a test holds it.

**The window's numbers live in one DOM-free module** and reach the stylesheet as
custom properties written on open. **A blanket ban on the brief's numbers
appearing in the CSS turned out to be impossible**: 16 is the edge padding _and_
the header gap _and_ the card's padding, 8 is the entrance lift _and_ a border
radius, 0.6 is the dim _and_ the coming-soon fade. So the source test asserts
what does hold — the stylesheet declares no `--vg-sw-*` of its own, every
exported property is consumed, and the unambiguous figures (860, 92%, 140px,
220ms, 0.96, the curve) appear nowhere. The one number that can never be a
variable is the 760 px breakpoint, because a `@media` query cannot read `var()`;
its literal is pinned to the module instead.

**This is the repo's first CSS.** It arrives through
`import './service-window.css'`, so Vite bundles and fingerprints it and the
game page keeps no stylesheet link — which is why
`game-page.source.test.ts`'s "brings in no stylesheet" still passes unchanged.
The fonts are self-hosted from `@fontsource/jetbrains-mono` and
`@fontsource/inter`, pinned exact; the build emits 22 woff2 files and no CDN is
reached. Neither `eslint.config.mjs` nor `tsconfig` needed a line: externals are
allowed by default with only `three` carved out, and `web/tsconfig.json` already
types `vite/client`, which declares `*.css`.

**The price is now a fourth copy, and the first one held by a test.** The real
figure is **0.25 EUDemo = `250000` atomic units at 6 decimals**, stated by
`agent/src/price.ts:35-38`. The browser can import neither the agent's nor the
server's copy, and `shared-types` ships no JavaScript, so the catalogue carries
its own. `web/src/game/services.price.test.ts` reads the agent's source as
**text** — reading a file is not importing it, so the boundary keeping the
merchant a separate party is untouched — and fails if the amount, asset or
decimals differ. Asserting against the brief instead would have let both copies
drift together away from what the agent charges. The web formatter also differs
from the agent's `wholeTokens` on purpose: two decimals minimum, so `1000000`
reads `1.00` and not `1`.

**The agent count is 3, decided 2026-12-06** — the legit agent, a villain and a
stranger, and telling them apart is the game. Nothing in the repo held the figure
before. **The round-flow change inherits the obligation** to take its cast size
from the catalogue rather than declare its own; recorded in
`handoff/obligations.md`.

**Two findings worth carrying.** A card's click listener still runs after the
node is detached, so a double press reported a **second** choice with the window
already gone — the same shape as the order paid twice in `unique-order-refs`,
arriving a layer earlier, and caught by the test written for "reports the id
once". Nothing downstream would have caught it, because nothing downstream exists
yet; by the time the round flow is listening it would have been a paid order. And
**a source test that greps for a word finds the word in prose**: the check that
the window imports no three failed on the window's own comment saying "no three".
It matches import specifiers now, and every `*.source.test.ts` in this repo reads
a file as a string, so the lesson generalises.

**The brief's Values section cites a combined `03b-icons.svg` that does not
exist** — four separate drawings were delivered and the brief's own file list
names them, so the four are the authority. They are copied into
`web/src/assets/` with a byte-for-byte guard, as the gate's box data is, and need
**no** `.prettierignore` entry because prettier has no SVG parser. All four carry
`fill`, `stroke`, `stroke-width` and the cap and join on the **root `<svg>`**,
not on the paths, so the paths alone render nothing.

## `start-pose` — built, checked by hand, archived 2026-12-05

**The game opens front-on.** Camera **(0, 17.5, 123)** looking at
**(0, 32, 8.5)**, field of view unchanged at 40° — distance 115.4, polar 97.2°,
azimuth 0 — replacing `(34, 22, 86)` → `(0, 13, 14)`. Decided by hand the same
day, at the first sight of the gate at the brief's own pose: square on, the gate
reads as a gate and the opening reads as a way through. The three-quarter pose
is the better photograph of the model and the worse first frame.
`handoff/decisions.md` has the reasoning.

**Checked by hand and passed**: the view is head-on with the whole beam and the
navy tips in frame — which the old pose cut off — the first logged pose is
exactly `(0.0, 17.5, 123.0)` → `(0.0, 32.0, 8.5)` at distance 115.4, polar
97.2°, azimuth 0.0°, and **nothing snapped on the first frame**.

**It cleared three checks owed since spec 01**, all better taken at the pose the
game actually opens on: **resize** (fills the window at every width, no stretch,
no scroll bars, proportions hold), the **115° look-up limit** (the camera stops
dead with the gate overhead, no bounce), and **one more pan at the limits** (the
logged pose never goes past one). That last one is also the by-eye confirmation
of the clamp-order fix `game-scene` found and could only prove by test.

**The pose moved in the brief, not only in the code**, because the brief is
where it lives: the spec says "the camera is at the start pose" and "the
camera starts at the brief's pose" and never states the numbers, deferring to
`docs/visual-spec/01-scene-camera-lighting.md` exactly as it defers to it for
the renderer's settings. An authority still reading `(34, 22, 86)` would have
been worse than no record.

**Three requirements were modified, not one.** There is no single start-pose
requirement: `Renderer and stage` gained the claim that the opening pose is
square on and looking slightly up, and `Grid floor` and `Torii gate` had
"Start pose" scenarios describing the old framing — _"the top beam is cut by the
top edge"_ — and pointing at old-pose screenshots. `game-scene` still carries
**eighteen** requirements: three rewritten, none added, none dropped.

**The brief's screenshots are relabelled, not replaced.** Three briefs now say
which pose their start-pose images were captured at. They cannot be re-shot from
this repo and inventing replacements is forbidden, so each keeps its value as
evidence of what does not depend on the camera — the grid's spacing and fade,
the gate's silhouette and colours, the hover state — and stops implying it is
the opening frame. The front, side, foot close-up, hover and round views are
orbit views and unaffected.

**One new test earns its place**, and it is the one that would have caught a bad
decision: the pose is probed against all five limits that could snap it back
before anyone saw it — distance inside 20–400, polar under both the hard 115°
and `allowedMaxPolarAngle` at this target height and distance (≈ 105.6°), the
camera's y above the height floor of 1, the focus point inside the pan radius of
60 and its height inside 0–67.2. The browser then confirmed what it predicted:
no snap.

**Still owed, and recorded on purpose: the framing gets one more look when the
robots arrive.** A front view is judged on where the agents stand and walk, and
there are none yet. This is the right pose for a gate standing alone and not a
verdict on a round being played.

## `game-torii` — built, checked by hand, archived 2026-12-05

**The gate stands on the floor and has been clicked.** 233 boxes as two
instanced meshes over a unit cube, the portal wall flowing, hover and click
over the whole gate. `web` went from 731 tests to **863**; the repo holds
**2082**. It spent nothing — no chain call, no payment, no API key.

**What the by-hand round settled**, at 1440 × 900 and pixel ratio 1:

- **Framing at the start pose** against `03-gate-start.png` and
  `01-first-load.png` — the top beam cut by the top edge, the navy beam ends in
  the top corners, the slabs at the right height, **a grid line through each
  pillar's centre**, the portal filling the opening down to the floor, pose
  exact at distance 80.1 and polar 83.6°. This clears the framing check owed
  since spec 01.
- **Glow colours** — a pillar light sampled **exactly #3ee07a**. That is the
  first proof in this project that an unlit colour reaches the screen untouched
  by tone mapping, which no test could give. The rim runs bright along both
  pillars and the beam's underside and **not** along the floor, the grid and the
  far side of the gate show through the portal, nothing behind it is darkened,
  and there is no bloom halo — hard voxel edges. Clears the glow-colour check
  owed since spec 01.
- **Hover** — the light fades in, the cursor becomes a pointer, and the lights,
  portal and grid keep their colours.
- **Click told from drag** — a click on the gate reports "gate clicked" once; a
  drag only orbits. Two listeners share the canvas with `OrbitControls` and
  neither fights the other.
- **The portal moves** — folds drifting smoothly and continuously, nothing
  pulsing or flashing.

- **Light direction** — confirmed after the round rather than during it,
  because the orbit that would have settled it turned into the pose decision
  below instead. Front faces brightest, −x faces distinctly darker, undersides
  darkest but not black, no shadows anywhere and the grid unbroken under the
  feet, each face one flat tone — and from behind the gate the near faces are
  the dark ones, which is what proves the rig is fixed to the **world** and not
  the camera. Clears the last of spec 01's five deferred checks.

**What the round deliberately did not take.** Four checks moved to the video
run and are listed in `handoff/obligations.md`: the front and side views, the
grid's rim from straight above, and the #296348 line-pixel reading — plus the
limits and resize, which `start-pose` has since taken. Nothing from
`game-scene`'s backlog is outstanding.

**How to sample a colour on this machine.** The display is Display P3, so a raw
screenshot sample of the pillar light reads **#48de7e** — the profile, not the
render. Converted to sRGB it is exactly #3ee07a. Every future pixel reading
needs that conversion first, or it cannot be judged at all. This is the single
most reusable thing the round produced.

**Two findings worth carrying.** `resolveJsonModule` was **already in force**:
the installed TypeScript implies it from `moduleResolution: bundler`, so the
typecheck passed before the option was added and fails only when it is set
false. It is set anyway in `web/tsconfig.json`, but the task's premise that
only `tsc` objects is a version out of date. And `.prettierignore` needed the
**copy** as well as the source — prettier would rewrite the new
`web/src/assets/torii-boxes.json` from 39,187 bytes to 34,655 without changing
a value, breaking the byte-for-byte test that is the whole point of the
decision. Formatting one side of a byte-for-byte pair breaks the pair.

**One reading had to be settled where the brief says two things.** The portal's
time is "seconds × 1.2, wrapped every 3600 s", and the spec says it "returns to
zero every 3600 seconds … one jump an hour". Both hold only if the elapsed
**seconds** wrap and the speed is applied after: wrapping the product would
reset every 3000 seconds, which is not an hour. Recorded in `gate-maths.ts`
beside the constant.

**Two console items, neither a defect.** The page asked for `/favicon.ico` and
got a 404 — closed by `root-and-favicon` on 2026-12-07, which supplied the icon
as a decision rather than inventing one. And the first frame took 131 ms once:
harmless by construction, because `lastFrameMs` starts null so the first frame's
`dt` is 0, and any long frame is capped at 0.1 s so the hover ease can never
jump because a frame was slow.

**It is the first change to MODIFY a requirement rather than only add**, and the
rewrite survived: `game-scene` now carries **18 requirements**, the eleven it
had plus seven, with `Lighting` rewritten rather than duplicated. The scenario
that read _"nothing in this change switches the hover light on"_ now says the
pointer on a free gate is the only thing that asks for it. The guard behind it
is intact — `game-scene.ts` still has `let hoverOn = false` and still never
writes `hoverOn = true`, because the value is computed through
`hoverLightTarget`.

**A decision came out of the round, and is deliberately not in this change.**
The game will open on a **front view**: camera (0, 17.5, 123) looking at
(0, 32, 8.5), fov 40. It lands next as `start-pose`, because these checks
compare the screen against six screenshots taken at the old pose. Reasoning in
`handoff/decisions.md`; the change's shape is in `handoff/next.md`.

Three commits carry the change, and two more carry the brief and the proposal:

- **8cee447** — `docs/visual-spec/03-torii-gate.md` and
  `docs/visual-spec/data/03-torii-boxes.json`, the gate's 233 boxes (225 lit,
  8 lights, 12 materials, 51 plaque boxes tilted −0.105 rad about (0, 352, 36)).
  That commit also added `docs/visual-spec/data/` to `.prettierignore`: the
  brief's first decision keeps a copy of the data inside `web/src/assets/` and
  ties a byte-for-byte test to it, and prettier would rewrite 39,187 bytes into
  34,655 without changing a value.
- **107ce60** — the proposal, design, spec delta and 22 tasks over six
  sections.
- **ccb5407** — sections 1–5: the data copy and its byte-for-byte guard,
  `gate-maths.ts`, the two instanced meshes, the portal wall and its shader,
  the collider and pointer, and the wiring into the scene, the barrel and the
  page.
- **2ac6982** — the front-view pose decision, recorded without touching this
  change.

**Worth knowing before the next MODIFIED block:** OpenSpec refuses one that
drops a scenario, **and renaming a scenario reads as dropping it** — so the
heading stays byte-identical and only the bullets change. `start-pose` is the
next change to need this.

**And a tooling trap found while archiving: a bare `openspec validate --strict`
is a silent no-op.** It prints "Nothing to validate" and exits **0**, so any
script or habit relying on that form validates nothing and passes. Use
`--all --strict`, or `--specs --strict` and `--changes --strict`. The archive
above was verified with `--all --strict`: 23 passed, 0 failed **at the time** —
the count is 24 now that `service-window` has landed.

Three findings from the installed three@0.187 are recorded in the change's
`design.md`: `colorspace_fragment` still exists and still works for a
`ShaderMaterial` but not a `RawShaderMaterial`; `resolveJsonModule` and the box
data as the repo's first `.json` import — now **corrected** above, since the
option turned out to be implied already; and `OrbitControls` neither swallows
pointer events nor touches the cursor unless its `cursorStyle` is set to
`'grab'`, which held in the browser: a drag orbits and a click still clicks.

## The game page: the stage is up, and the gate stands on it

`game-scene` is built and was **checked by hand in a browser on 2026-12-05**.
It is the scene half of the real game page: a full-window renderer on flat
#14171f, the camera at the start pose with a 40° vertical field of view, free
orbit with hard limits, and the light rig. **The pose it was built with was
`(34, 22, 86)` → `(0, 13, 14)`; `start-pose` has since replaced it** with
`(0, 17.5, 123)` → `(0, 32, 8.5)`, so the numbers in this section's by-hand
record below are the ones that round was judged against and not what the page
opens on today. Every value comes from
`docs/visual-spec/01-scene-camera-lighting.md`, the first brief to land; nothing
visual was guessed, and where the brief stops, the work stops.

**There is a floor now.** `game-grid` followed on the same day, built from
`docs/visual-spec/02-grid.md`: one flat plane with a custom unlit shader —
lines every 47⅓ voxels in #3ee07a at brightness 0.25, a halo, a glow pool at
the gate centre, and a wavy edge fading into the background. It was seen in a
browser and matches `02-grid-start.png`. The grid is static by decision: it
does not drift, and nothing in the frame loop touches it.

**And there is a gate on it now.** `game-torii`, archived the same day, built
it from `docs/visual-spec/03-torii-gate.md`: 233 boxes as two instanced meshes,
eight pillar lights at exactly #3ee07a, the portal wall flowing in two fold
layers over a vertical ramp, and hover and click over the whole gate. The
section above is the by-hand record.

**A player sees the gate standing on the lit floor, and clicking it opens the
service window.** That last part arrived with `service-window` on 2026-12-06;
this section's own decision 6 — a click logs "gate clicked" and opens nothing,
because there is no placeholder interface — held until the brief for the window
landed, and is the reason the window waited for one. The robots and every panel,
the roadmap bar included, are still out of all four briefs' scope and each wait
for a brief of their own.

**The pose a player first sees changed on 2026-12-05.** `start-pose` made it a
front view, camera (0, 17.5, 123) looking at (0, 32, 8.5) — so the numbers below
and the brief's screenshots describe the pose the game opened on **until** that
change, and not what it opens on today. `handoff/decisions.md` has the
reasoning.

**What the by-hand check settled**: flat #14171f with no scroll bars and no
error from our own code, the start pose exact to the brief's own numbers
(distance 80.1, polar 83.6°), zoom stopping dead at 20 and 400, the camera's
height floor holding at y 1.0, straight down at 0°, the focus point stopping
60 units out, and both the harness and the ordinary page untouched.

**What it could not settle, with nothing in frame**: framing against
`01-first-load.png`, light direction, glow colours, the 115° look-up limit and
resize — the brief defers the first three itself. **All five are now settled**:
`game-torii`'s round took framing and glow colours and light direction was
confirmed just after it; `start-pose`'s round took the look-up limit and resize,
at the pose the game actually opens on. `handoff/obligations.md` keeps the
record.

**It found one real bug.** The focus point's clamp ran before
`controls.update()`, which is what applies the player's pan, so each frame
rendered and reported from just outside the limit — y 67.5 against 67.2, a pan
radius of 60.1 against 60 — and snapped back a frame later. The frame is now a
named function over a small port, with the angle limit set before the
controls' step and the focus point pulled back after it, and seven tests hold
the order and all three observed overshoots. **The corrected numbers have since
been watched**, during `start-pose`'s round on 2026-12-05: at the edge of the
pan circle the logged pose never went past a limit, and the look-up limit
stopped the camera dead with no bounce.

The page is now `index.html`, the root URL — swapped by `root-and-favicon` on
2026-12-07. The harness has `dev.html` of its own and still opens only with the
marker, at `/dev.html?dev-round`; `?dev-round` on the root does nothing, because
nothing on the game page reads it.

## The age check: a real proof has now been judged

`age-proof-unlock` is archived and built the **server half**: the claims a
wallet is asked for (one range over date of birth, nothing disclosed), the
request anchored to Concordium before any wallet sees it, the judgement by
`VerificationAuditRecordV1.createChecked`, the audit anchor after a pass, the
server-observed log entry, the session gate with its expiry and its cap, and
three routes. Nothing in that change ever signed or spent anything.

`age-proof-browser`'s **by-hand round is complete**, and so is
`age-proof-body-limit`, the server-only change it turned up.

**A real proof has been judged and passed, twice.** The extension accepts an
anchored V1 request and renders it as a zero-knowledge proof of age — a
**date-of-birth range only**, no birthdate, no account address, no other
attribute — and the server's five checks, the audit anchor, the log entry and
the unlock have now all run against a real one. Trust-log entries 19 and 20 are
`server-observed`, the record is intact at 20 entries, and each pass's audit
anchor was read back off the chain carrying **exactly** that entry's record
hash. A real proof is **6,377 bytes**.

**What is still not demonstrated, and matters: the server's `failed` verdict has
never met a real proof.** §4.3 raised `AGE_MINIMUM_YEARS` to 120 to force a
genuine refusal, and **the wallet refused first** — red text, Reject only, no
presentation produced. No setting could have fixed that: any age a holder cannot
meet is an age the wallet can see they cannot meet. So the gate is **proven to
let the right people in, and proven only against stand-ins to keep the wrong
ones out.** `handoff/obligations.md` names it and the cheapest way to close it.

**Four findings, each bought with a real anchor**, which is what the round was
for:

1. **§4.1a** — an installed, able wallet answers nothing until the site is
   connected, and from the page's side that is indistinguishable from silence.
   The browser now connects **before** the server is asked to begin, so an
   unconnected wallet cannot cost an anchor.
2. **`age-proof-body-limit`** — a real presentation is larger than the 4 KiB cap
   every route shared, so the first approved proof came back `413`. Every
   stand-in proof was a few hundred bytes: the right shape at the wrong
   magnitude.
3. **§4.2a** — the extension refuses a second window while one is open, and said
   so only in the console. `prompt-open` is now its own answer with the remedy.
4. **§4.3** — the wallet pre-filters an impossible request, so the server's
   refusing path cannot be reached this way at all.

**The round cost 39.887949 CCD over nine anchors** — seven `CCDVRA`, two
`CCDVAA`, **~4.43 each**, so ~8.87 per passing check and ~4.43 per refusal. The
~11.6-per-check figure the docs carried was an honest estimate from the trust
log's larger anchors. Five request anchors have no audit anchor after them: four
findings and one refusal.

## Archived changes

**35 archived**, in `openspec/changes/archive/` — the dated directories there
are the record of what was built and why. The most recent is
`2026-12-07-root-and-favicon`, which gave the game the root URL, the harness a
plain `dev.html` of its own behind the same `?dev-round` marker, and the tab an
icon generated from the gate's own box list rather than drawn. Before it, the
same day, `2026-12-07-age-lock`, which put the gatekeeper on the game page: a
real wallet's proof unlocked the age-restricted card by hand, and the server's
audit-anchor line was finally seen beside two real anchors. Before it, the same
day, `2026-12-07-delivery-panel`, which put the bought report on screen and gave
the page its first control that may end a round. Before them,
`2026-12-06-agent-card-payment`, which made Pay move real money from the
player-facing page and had the report delivered after it. Before it, the same
day, `2026-12-06-agent-card`, which put a panel beside a selected robot and made
a player's press ask the chain who an agent is. Before it, the same day,
`2026-12-06-agents`, which put the game's own cast on screen and made a player
action start a round for the first time. Before it, and the same day,
`2026-12-06-service-window`, the first player-facing interface; the five before
it are all 2026-12-05: `start-pose`, `game-torii`, `game-grid`, `game-scene`
and `age-anchor-visibility`, the last of those server-only and spending
nothing: the
labelled line, the server's own index of the audit anchors it submits, and the
pre-flight that lists them and resolves one by hand. Before it,
`2026-12-04-age-proof-browser` brought the age check's browser half and the new
`wallet-connection` capability, and `2026-12-04-age-proof-body-limit` the
server-only fix that round turned up. Those two added 16 requirements across
four capabilities, and the by-hand evidence behind both is above.

Before them, `2026-12-04-age-proof-unlock` built the server half: two new
capabilities, `age-proof` and `age-gate`, and 39 new requirements across seven.

Before it, `2026-12-03-log-anchor` put the trust record's latest hash on
Concordium with a `register-data` transaction, where the party holding the
record cannot rewrite it — so a record that was edited and rehashed throughout
now reads `intact` and `CONTRADICTED` at the same time.

Before that, `2026-12-02-unique-order-refs` makes an order reference unique
across sessions: `ord-<UTC stamp>-<ten random base32 characters>`, minted by a
generator the runtime is **given** rather than one it reaches for. The waste it
removes was real and growing — a live round had to press Pay once for every
order the ledger already held, which was one press, then two, then four.

Before it, `2026-12-02-hash-chain-log` built the server's half of the trust
trail: the
server writes down each verification with its checks, each payment and each
delivery **at the moment it does the work**, in a chain where every entry
carries its source and the hash of the entry before it. A pure verification
names the first broken link; the harness reads the record over `GET /log` and
says whether it holds together.

Before it, `2026-12-01-agent-delivery` wired delivery from the browser through
the server to the agent: the server keeps the report it bought, answers a
delivery for an order, and serves it in both forms; the browser resolves the
server's relative paths into handles; and the harness views and downloads the
real report.

Proven along the way and no longer at risk: a real EUDemo payment from the dev
page (tx hashes in `handoff/concordium.md`); the ledger path made absolute from
the module's own URL, so a restart from another directory cannot pay an order
twice; the `realPayment` switch, off by default and paired with
`realVerification` so the two cannot disagree about who the agent is; and **a
refusal now meaning "nothing was signed" and nothing else**, so an agent that
settles and then cannot deliver is no longer recorded as never paid — which
would have let the next attempt pay twice.

## Where to look for the active change

**Nothing is active.** `root-and-favicon`, `age-lock` and `delivery-panel` were
archived on
2026-12-07; `agent-card-payment`, `agent-card`, `agents` and `service-window` on
2026-12-06; `start-pose`, `game-torii`, `game-grid`, `game-scene` and
`age-anchor-visibility` on 2026-12-05; `age-proof-browser` and
`age-proof-body-limit` on 2026-12-04. `handoff/next.md` has what comes next —
and both of the things still on it, **the page's own wiring lifted out so a test
can construct it** and **orders surviving a reload**, are deferred until after
the submission.

**An audit anchor is now findable, and finding one cost nothing.**
`age-anchor-visibility` labelled the success line so a watching operator sees
it — `[voxel-guard/server] age audit anchor registered: transaction <tx>
carries audit record <hash>` — gave the server its own index of the audit
anchors it submits, and taught `preflight:anchor` to list the recent ones and
read each back off the chain. Handed a transaction it resolves that one anchor
whether or not the index knows it, which is the only way back for the two
written before the index existed. **By hand on the real chain it resolved
`79843c2e…66db` to exactly entry 19's record hash and `0af95df8…7f70` to
exactly entry 20's**, told a request anchor and an EUDemo payment apart from an
audit anchor, and the fee account read the same `19896.854871 CCD` before the
first run and after the last.

**It found one thing, for free:** an unknown transaction reported
`is the node reachable?` while the node was fine, because the node's `RpcError`
carries `code: 'NOT_FOUND'` as a string and the first attempt compared it
against `@grpc/grpc-js`'s numeric `status`. The two are indistinguishable in
the types. Fixed in the script only; `registered` keeps its retry-under-deadline
meaning for the record's anchors.

**Still owed: nobody has seen that labelled line beside a real audit anchor.**
Its text is held by test and the real path runs the identical code, but an age
check that anchors costs ~8.85 CCD and this change spent nothing. It will be
observed during the video recording, which includes a real pass anyway.

After `service-window`, `handoff/next.md` has the order.

Its by-hand round on 2026-12-02 is the shortest evidence in this file and the
most pointed: **the first and only Pay press went through.** Order
`ord-20261202-201101-tiafcaue5t`, transaction
`53576190aa99fe1a559723b20bcb4866c515ea7e7d5a1aaf57377926b5d058c7`, 0.25 EUDemo
spent once. The record grew to 12 entries, all `server-observed`, verdict
intact — the verification, the report kept, the payment, and both forms served.
A free pre-check against the stand-ins minted
`ord-20261202-200844-ejzrvntwt3` first, spending nothing and recording nothing,
to rule out a stale tab before anything was signed.

The round before it, `hash-chain-log`'s on 2026-12-02, paid 0.25 EUDemo and
produced a seven-entry intact chain — order `order-3`, transaction
`b79bd968…5b88`, last hash `f7997f83…bf44` — and then had its tamper performed
by hand against the real file: a changed claimed token gave
`contents-do-not-match-hash` at 1, a source changed to `browser-reported` gave
the same at 2, which is what hashing the source was for, a deleted line gave
`position-missing` at 3, and restoring from the backup read intact again. That
round cost two wasted presses, which is what made unique references the change
that followed it.

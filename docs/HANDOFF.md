# Voxel Guard — handoff

## Where it stands

A whole round has been played by hand and delivered a real report. The selling
agent is its own process, paying itself on chain; the server hash-chains what
it witnesses, **with that head on Concordium where it cannot rewrite it**. A
real wallet's proof has passed twice; the `failed` verdict never has. The
player-facing page opens front-on to the torii gate standing on a lit floor,
clicking it opens the service window, and **choosing a service brings three
robots out of the portal** — the game's own cast, one stranger, one legit agent
and one villain, identical until a check has run. Selecting one opens its card,
and Verify asks the live registry who it is. Pay makes a real payment, and **the
report arrives in a panel the player opens, reads and downloads — and Finish
round ends the round, the first control on this page that may.** A whole round
has now been played end to end on the player-facing page, by hand. **And the
gatekeeper is now reachable from the page too**: the Age-restricted shop card
carries an 18+ lock, the wallet connects inside it, and the server's yes turns
the card green — **and a real wallet has now unlocked it from the game page, by
hand.** And **the root URL now opens that page**, with the harness on a plain
page of its own and a torii gate in the tab. 29 capabilities, 394 reqs, 3188
tests.

## The active change

**None.** `root-and-favicon` was built, checked by hand and archived on
2026-12-07 as the **35th** archived change — the third of the day, after
`age-lock` and `delivery-panel`.

**Phases 2 and 3 are both complete, and neither touched code.** Nine analyser
files, A–I, were written read-only in `docs/facts/` with a source on every fact
— batch 1 on 2026-12-07, batch 2 and `I-transactions.md` on 2026-12-08 — and
**then deleted on 2026-12-08**, as working material always was going to be. They
are in git history; **every `docs/facts/…` path in these handoff files is now a
historical attribution rather than something to open.**

**The judge-facing document set is placed.** `README.md` rewritten for a judge,
`LICENSE` (MIT), `docs/setup.md`, `chain-setup.md`, `how-to-play.md`,
`known-issues.md`, `showcase.md`, `planned-ui.md`, `vision.md`,
`docs/concordium/` with `transactions/` inside it, `.claude/commands/setup.md`,
and the old README's developer content carried over whole into
`docs/development.md`.

**It is verified fact by fact against the code, and the verification is
finished** — it took two passes, the second on 2026-12-08 closing seven files
that the first could only check mechanically, plus the two open claims in
`02-payment-x402.md`. **Eight factual errors in all, every one fixed in a
document and never in the code.** The mechanical checks — 45 transaction
hashes, 70 explorer URLs, 52 links, every setting name, every script, every
cited path — came out clean, and so did every on-screen string, every counted
scene number and the whole of `.claude/commands/setup.md`. **Nineteen judgement
calls were reported rather than changed**, three of them recorded in
`handoff/obligations.md`; one is about the code, not a document.
`handoff/next.md`, "Phase 3", has the detail.

**`docs/handoff/concordium.md` is corrected** from the chain reads: **45**
transactions that are this project's, **12** `CCDVRA` rather than eleven, every
fee measured rather than estimated, the four record anchors written out in full
with two one-character errors fixed, and the age-lock round's cost measured.

**Recounted on 2026-12-09: the chain holds 55.** Three more paid rounds and two
more passed age checks were played on 2026-12-08 and 12-09, adding 3 payments, 2
`CCDVRA`, 2 `CCDVAA` and 3 checkpoints — **18 + 14 + 7 + 16**, 347.454055 CCD of
fees and 4.50 EUDemo. All ten were verified finalized against the node and are
listed in `handoff/concordium.md` and `docs/concordium/transactions/`. **The
"twelve `CCDVRA` is a floor, not a count" caveat is closed**: the testnet wallet
proxy enumerates an account's whole history, and the facilitator's holds exactly
the 37 `register-data` the documents list. Payments remain the one count that
cannot be enumerated on chain, because a PLT `tokenUpdate` is absent from that
index.

The findings that still bear on the submission: there is **no WebGL fallback**,
so an unsupported browser gets a blank page with no message — that one **is**
listed in `docs/known-issues.md`; **no minimum screen size is stated anywhere**,
which review decided is covered well enough by that file's "No mobile support"
row and is **deliberately not a row of its own**, as is the Agent Card's
keyboard order; and
**pay-to-report and age-unlock have no captured evidence at all**, against 39
stills and no video in the repo, which is work for the capture sitting.

**What it is.** `/` opens the game page: `index.html` carries the chrome that
was in `game.html`, and `game.html`, `main.ts` and the placeholder it rendered
are gone. The harness has `dev.html` of its own — an empty document, so "the
page stays empty without the marker" is true by the document rather than by
code — and still opens only at `/dev.html?dev-round`. `?dev-round` on the root
does nothing, because nothing on the game page reads it. `vite preview` is
pinned to 5173 with `strictPort` like the dev server, so the built pages share
the one `WEB_ORIGIN`; the two therefore cannot run at once. A new capability,
`page-chrome`, with **3 requirements**, plus the root URL added to
`game-scene`'s "A page of its own" and `dev-round-page`'s marker requirement
restated for the harness's own page. `web` went from 1926 tests to **1953**.

**The favicon was a decision, and it was asked.** It had sat in `next.md`
through five changes because nothing in the visual spec said what the icon
should be. It is a voxel torii gate in #3ee07a on #14171f, **generated** from
`torii-boxes.json` — the same 233 boxes the scene builds the gate from —
projected onto a 16-cell square by `web/src/assets/favicon-icon.ts`. A test
holds the committed `web/public/favicon.svg` byte-identical to the generator's
output, so the icon cannot drift from the gate on screen; `npm run favicon -w
web` regenerates it. Only what forms the pillars and the beam is kept: the gate
is the game variant, and its head, visor and 49-box glyph fill the opening at
16 px until it stops reading as a gate at all.

**Its by-hand round passed**: `/` opened the game with the favicon in the tab,
`/dev.html?dev-round` opened the harness and `/dev.html` alone was blank,
`?dev-round` on `/` did nothing, `favicon.svg` answered 200 with no
`/favicon.ico` request, and the production preview served both pages on 5173.

**One thing it got wrong and recorded.** The change's own `page-chrome` delta
first asked the icon to show "both crossbeams" with the gap between them
visible. The gate has one top beam with upturned tips and an antenna above it
(`docs/visual-spec/03-torii-gate.md:56`), so the requirement described a torii
in general and not this one, and was unsatisfiable until corrected against the
brief. **A spec can invent a visual as easily as code can** — the rule was
being obeyed in the code and broken in the requirement at the same time.

**Before it, `age-lock`** put the gatekeeper on the game page, and its by-hand
round passed: the locked card, Connect wallet with the shortened
account in the header, the real waiting steps, UNLOCKED · 18+ VERIFIED with
**View record ↗** on the request anchor, the card locked again after a reload
with no connection requested on load, and a declined proof showing its own
message with no Try again and leaving no audit anchor.

**It settled the check owed since `age-anchor-visibility`.** The server's
`age audit anchor registered` line was seen beside **two real audit anchors** —
`105055b4…3b5` and `b1179716…678`, two passed checks in one session. Until today
that line was proven by test only. `handoff/concordium.md` has the figures and
says plainly what was not captured.

**What `age-lock` was.** The 18+ lock on the shop card, replacing its
coming-soon look;
an age-check area that expands **inside the service window** with the
explanation, Connect wallet, the real waiting steps and the outcome; the
connected account shortened 4 + 4 in the window's header; and the card turning
green on the server's pass with **View record ↗** over the request anchor. `web`
went from 1726 tests to **1926**; the repo holds **3161**. A new capability,
`age-lock`, with **7 requirements**, four of `service-window`'s re-worded with
every heading byte-identical, and one added to `wallet-connection`.

**Two things the brief assumed that the code could not give, both answered.**
The **audit anchor's transaction can never reach a browser** — the only one the
browser is given is `AgeOutcome.anchorTransaction`, the `CCDVRA` request anchor,
and `age-anchor-visibility` had already rejected putting the audit anchor in a
response or a log entry. So the card reads "Age proven · request recorded on
chain" with **View record ↗**, and a test asserts the words audit anchor appear
nowhere on it. And decision 5 had **no message for the server's `failed`
outcome** — a proof that was shared and did not hold — which is a seventh row
now, with no Try again.

**The flow it was told to reuse was unreachable.** It lived in
`web/src/dev/age-panel.ts`, and `eslint.config.mjs` gives a non-dev entry file
every layer but `dev` — so section 1 lifted the machine into
`web/src/services/age-flow.ts` unchanged, and the harness became its view. A
stop now carries a structured cause, because the harness and the card word the
same stop differently and `wallet-connection` requires the words to be the
caller's.

Before it, `delivery-panel` was built, checked by hand and archived on
2026-12-07 as the **33rd** archived change. It is the payoff: the paid card's **Open
report** opens a panel on the right carrying the proof of the payment and the
report itself, rendered from untrusted markdown into DOM nodes with no raw HTML;
Download saves the server's own JSON file; and **Finish round ends the round**,
which nothing on this page could do before.

`web` went from 1506 tests to **1726**; the repo holds **2961**. A new
capability with **8 requirements**, three of `agent-card`'s re-worded, and
**`round-runtime` untouched** — every value the panel needs was already
readable.

**Its by-hand round found one bug and then passed.** The report body overflowed
the panel instead of scrolling, because `.vg-dp__body` had no CSS rule at all
and a flex item's `min-height` defaults to `auto`. Fixed, and the column, the
scrolling body and the always-visible footer are asserted from the stylesheet.
**It also settled the robots' verdict looks**, owed since `agents`. **It cost
1.00 EUDemo over four payments** — resuming after the fix meant reloading, and
an order does not survive a reload, which is an obligation charging rent rather
than a surprise.

**The markdown renderer is ours on purpose.** `markdown-it` with `DOMPurify`
was named and rejected: both emit an HTML string, so using them means the
`innerHTML` the brief forbids. There is no path in our renderer that produces
markup, so there is nothing to sanitise — and links become their own text, so
**no URL is ever produced**.

**§0a is answered without weakening `flow.reset()`**: the finish is reachable
only from inside the panel, the panel owns its content, and the round is ended
before the panel closes. See `handoff/status.md`.

Before it, `agent-card-payment` was built, checked by hand and archived on
2026-12-06 as the **32nd** archived change, with `agent-card`, `agents` and
`service-window` the same day; `game-torii` and `start-pose` on 2026-12-05.
`handoff/next.md` has what comes after — and **the page's own wiring, lifted
out so a test can construct it, has moved to after the submission**.

**`agent-card-payment`** made Pay move real money. The card's Pay goes through
the round runtime to the server's existing `/pay`; the payment states are
driven by the real outcomes; Check again asks `/payment-status` and never pays;
one explorer link points at the real transaction; and the paid card follows its
order's delivery. `web` went from 1393 tests to **1506**; the repo holds
**2741**. Three capabilities modified, six requirements re-worded and five
added.

**Its by-hand round is the first time a press on the player-facing page has
moved money.** Order `ord-20261206-203405-wsczeocerh`, transaction
`236f50b6…01ce`, 0.25 EUDemo to agent 1309's own wallet; PAYING on that card
and neither of the others, PAID then "Paid · report delivered", **View payment
↗** opening the real transaction, the player's EUDemo down by exactly 0.25, and
Pay blocked on the villain and the stranger. **It found no bugs** — the first
round here that did not, and the reason is that the payment-row decision was
written into a pure module rather than into the page, where the last two bugs
hid.

**Three answers the code forced, none of them in the plan.** A failure had been
claiming what it cannot know: the browser collapsed the server's `refused` and
`unknown` into one `failed` with "; it may still have moved value" appended, so
"may we offer Retry?" rested on a substring of a sentence — and it contradicted
`payment`'s own requirement that a failure means no value moved. **`unsure` is
a fourth outcome now.** The three paying step texts promised by
`07-agent-card.md` were **removed from the brief rather than built**, because
`/pay` is one call and there are no real steps to map onto them. And
`InFlight.paying` **names the agent**, discharging the obligation carried since
`agents`, which is what lets one card of three show PAYING.

**Five by-hand checks were not taken and are owed at the video run**, each
because a testnet will not produce the state on request: pending and Check
again, unsure and no Retry, failed and Retry, delivery failed and Try again, and
a second paid round. All five are held by test. **`/pay` never answers
`unknown`**, so the unsure row is reachable only from Check again on a payment
the server can no longer read — worth knowing before anybody tries to force it.

**The by-hand checks owed at the video run are listed in
`handoff/obligations.md`**, which is the authority — the counts this file used
to carry disagreed with it and are not repeated. They are, by change: the gate's
front and side views, the grid's rim from straight above at distance 400 and a
line pixel reading about #296348; the service window's hover, Tab ring, closing
routes and narrow layout; the card's edge placement, keyboard pass and
fee-balance reading; the five payment states above; the delivery panel's
couldn't-load state, narrow layout and Tab order; and **the age lock's five** —
no extension, an extension too old, another wallet window open, an outage, and
its keyboard pass. **Sampling a colour on this machine needs a
Display-P3-to-sRGB conversion first** — raw, the pillar light reads #48de7e.

**No decision in `openspec/config.yaml` is open.** The favicon, which was never
on that list, **was settled on 2026-12-07** by `root-and-favicon` — asked rather
than invented, and now under "Decided" with its reasoning in
`handoff/decisions.md`. **"Finish round" is now decided too**: it belongs to the delivery
panel, after the report has been read, because a finish hides the open card on
the same tick and would take "Paid · report delivered" off the screen before a
player could read it.

## Topic files — read only the ones your task needs

- [`status.md`](handoff/status.md) — capabilities, tests, what is archived
- [`decisions.md`](handoff/decisions.md) — reasoning no spec records
- [`obligations.md`](handoff/obligations.md) — owed work, gaps, open decisions
- [`concordium.md`](handoff/concordium.md) — chain facts and by-hand evidence
- [`next.md`](handoff/next.md) — the next changes, in order
- [`game-page-plan.md`](handoff/game-page-plan.md) — the real game page

**Working rules** `CLAUDE.md` · **running it** `docs/development.md`,
`web/src/dev/README.md` · **the judge's way in** `README.md`, `docs/setup.md` ·
**open decisions** `openspec/config.yaml`.

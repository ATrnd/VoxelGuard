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
hand.** 28 capabilities, 391 reqs, 3161 tests.

## The active change

**None.** `age-lock` was built, checked by hand and archived on 2026-12-07 as
the **34th** archived change — the second of the day, after `delivery-panel`.
**Its by-hand round passed**: the locked card, Connect wallet with the shortened
account in the header, the real waiting steps, UNLOCKED · 18+ VERIFIED with
**View record ↗** on the request anchor, the card locked again after a reload
with no connection requested on load, and a declined proof showing its own
message with no Try again and leaving no audit anchor.

**It settled the check owed since `age-anchor-visibility`.** The server's
`age audit anchor registered` line was seen beside **two real audit anchors** —
`105055b4…3b5` and `b1179716…678`, two passed checks in one session. Until today
that line was proven by test only. `handoff/concordium.md` has the figures and
says plainly what was not captured.

**What it is.** The 18+ lock on the shop card, replacing its coming-soon look;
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

**No decision in `openspec/config.yaml` is open.** The favicon is still
unsettled and was never on that list — it is in `handoff/next.md`, and must not
be invented. **"Finish round" is now decided too**: it belongs to the delivery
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

**Working rules** `CLAUDE.md` · **running it** `README.md`,
`web/src/dev/README.md` · **open decisions** `openspec/config.yaml`.

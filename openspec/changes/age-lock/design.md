# Design

## Context

`docs/visual-spec/11-age-lock.md` is the authority for every text, state and
figure. The age check itself is finished and has been exercised by hand against
a real wallet and the real chain: `openspec/specs/age-proof` carries 18
requirements, `age-gate` 8 and `wallet-connection` 7, and
`docs/handoff/concordium.md` has the nine anchors that proved them.

Six facts about the existing code shaped this plan more than the brief did.

**The flow the brief calls "the existing age-check flow" is in the `dev`
layer.** `web/src/services/wallet.ts` and `web/src/services/age-check.ts` are
ports over the extension and the three routes, and neither sequences anything.
The sequence — the five steps, which of them may be cancelled, what each one
costs, and which answer stops it — is `web/src/dev/age-panel.ts:51-108` and
`:239-421`. And `eslint.config.mjs` gives a non-dev entry file
`['game','services','assets','shared','scene','ui']` and not `dev`, so
`web/src/game-page.ts` cannot reach it at all. Decision 1.

**`ui` may not import `services`.** `eslint.config.mjs` allows `ui` only
`['ui','game','assets','shared']`. The age-lock card therefore cannot call the
wallet or the server any more than the delivery panel could fetch its report: it
takes ports, wired at the page's entry. That is the pattern
`web/src/game-page.ts:312-346` and `:516` already follow for the card and the
panel.

**The browser is never given the audit anchor's transaction.** A pass answers
`{outcome: 'passed', anchorTransaction, recordHash}`
(`packages/shared-types/src/age-proof.ts:100-117`), and `anchorTransaction` is
the **request** anchor — `server/src/age-proof.ts:417-421`. The audit anchor's
transaction is named in exactly one place in the running server, the local
`transaction` in `server/src/age-anchoring.ts:126-131`, from which it reaches
stderr and `server/.age-anchors.jsonl` and nothing else. No route reads that
index. Decision 2.

**Widening the outcome to carry it was already decided against.**
`2026-12-05-age-anchor-visibility/proposal.md:46-51`: "The transaction is not
put in the trust-log entry or in `AgeOutcome`. Those field lists are fixed by
the same compile-time proofs that keep personal data out, and widening them for
an operator's convenience is how those proofs stop meaning anything." So
decision 2 is not a shortcut around a missing feature; it is the standing
decision applied.

**The browser may never remember an unlock.**
`2026-12-04-age-proof-browser/design.md:91-96` — the locked state is asked for,
never remembered, because remembering makes the browser the authority on
something the server owns and would survive a restart that locked everything.
`age-gate`'s own "An unlock does not outlive the server" says the same from the
other side. The brief's "unlocked lasts for the page session; reload locks
again" is exactly what falls out of that, so nothing new is needed to get it.

**There is no colour variable to reuse, and the no-new-colour test is per
file.** Neither `service-window.css` nor `agent-card.css` declares a single
`--vg-*` colour; every colour is a literal, and the custom properties are
lengths, durations and curves written onto the element from a frozen record.
`delivery-panel.source.test.ts:189-218` is the only "no new colours" guard and
it names its own three files. Decision 6.

## Goals / Non-Goals

**Goals.** A player meets the gatekeeper from the game page. The wallet is asked
for a connection once, when it is needed. What is shown while waiting is what
the flow really reports. Every answer gets a plain sentence that is true, and no
outage is ever dressed as a refusal. The card turns green only because the
server said so.

**Non-Goals.** A shop behind the lock. Any change to the server, the agent or
`shared-types` — the routes, both anchors, the cap, the expiry and the minimum
age are untouched. Any new dependency. Connecting the wallet for payment. Any
automated test that anchors, signs or spends. Any invented colour, layout or
sentence.

## Decisions

### 1. The flow is lifted into `services`, not copied

`web/src/dev/age-panel.ts` is today both the step machine and the harness's
view of it. The machine moves to `web/src/services/age-flow.ts` with its
behaviour unchanged — the same five steps, the same `CANCELLABLE` set, the same
`AgeSpend` ladder, the same ordering of ability, then connect, then begin — and
`age-panel.ts` keeps only the DOM and the harness's own strings, driving the
lifted flow.

**Copying it was the alternative and it is the wrong one.** The brief's decision
4 says the waiting steps must be the real ones the flow reports; two flows means
two sets of step names, and the one the player sees would be the one no by-hand
round has ever exercised. The harness has run this machine against a real wallet
nine anchors' worth of times, and that is the value being moved rather than
re-typed.

**What this does not change**: the harness's behaviour, its texts or its four
named waits, so `openspec/specs/dev-round-page` is not modified. Its existing
tests are the regression guard, and the section stops if any of them move.

**Why `services` and not `game`.** The flow calls the wallet and the three
routes, which are `services`; `game` may not see `services` at all
(`eslint.config.mjs`). The round runtime is not involved — an age check is not a
step in a round, and `round-runtime` gains nothing.

### 2. View proof ↗ links the transaction the browser actually holds

**The brief asks for the audit anchor's transaction and the browser can never
have it** — see Context, and see `docs/handoff/obligations.md`, which carries
"An audit anchor cannot be found again" as an open obligation whose remedy is a
back-link in the anchor, not a new field in a response.

So **View proof ↗ links `anchorTransaction` from the passed outcome**: the
request anchor, a real `register-data` transaction on testnet, written before
the wallet ever saw the request and therefore the thing that binds the proof to
a request nobody could have altered afterwards. It is built with
`explorerTransactionUrl` from `web/src/ui/explorer-link.ts`, shortened 6 + 4
with `shortenTransaction` from `delivery-panel-maths.ts`, and the link is always
built from the whole hash. That is the brief's own "07b explorer helper",
unchanged and still the only place the host is named.

**The line says what it links. Decided 2026-12-07**: the unlocked card reads
**"Age proven · request recorded on chain"** and the link is **View record ↗**.
Both avoid the word proof for the transaction — what is on chain is the record of
the request, not the proof, and the proof itself was never transmitted anywhere
but to the server. The audit anchor is **not** exposed to the browser at all, and
a scenario asserts the words audit anchor appear nowhere on the card.

**Two alternatives, both rejected.** Adding the audit anchor's transaction to
`AgeOutcome` reopens a decision taken three changes ago and widens a field list
two compile-time proofs exist to hold. A new `GET` route over
`server/.age-anchors.jsonl` would hand an unauthenticated caller the server's
anchor history, and the brief puts the server out of scope.

**The record hash is deliberately not shown.** `recordHash` reaches the browser
and is exactly what the audit anchor carries, so a line showing it would be
true — but the brief does not ask for it, and a 64-character hash a player
cannot check against anything is noise. It stays available for the operator
through `npm run preflight:anchor`.

### 3. The server's `failed` outcome gets its own message, decided 2026-12-07

Decision 5's six rows map every wallet answer and every outage. They do not
cover `{outcome: 'failed'}` — a proof that was built, shared and judged, and did
not hold. "Your wallet didn't share a proof" would be false, because one was
shared; "We couldn't complete the check. Nothing was decided." would be false,
because something was decided; and decision 5 forbids showing it as "failed".

**So it is a seventh row, and the brief now carries it**: "The proof your wallet
shared didn't pass the 18+ check, so the shop stays locked. It held no birthdate
or other detail." **No Try again** — the same proof will not read differently on
a second submission, and the gate judges a session once in any case
(`server/src/age-gate.ts:182-186`), so a retry would need a whole new check and
another anchor. The second sentence is there because it is the one thing a player
in that position would want to know and it is true by construction: a `failed`
outcome carries a reason and no evidence, and the proof itself disclosed nothing.

Worth knowing while deciding it: **no real proof has ever reached this
outcome.** `docs/handoff/obligations.md` records that the wallet refuses an
impossible request before any proof exists, so `failed` is proven by stand-ins
only — it is a message a player is very unlikely to see and which must still be
true if they do.

### 4. The steps are shown, not interpreted

The flow reports `preparing`, `connecting`, `recording`, `wallet` and
`checking`. The brief's Connecting state is `connecting`; its Proving state is
the other four, each showing its own sentence. `recording` says the wait is the
chain's and takes several seconds, which the brief requires and which the
harness's own line has said since `age-proof-browser`.

**A step the flow does not report is not shown**, and there is no timer, no
progress bar and no third state between two steps. `ready`, `done` and `stopped`
are not waits: `ready` is the collapsed card, `done` is Unlocked or a message,
`stopped` is a message.

### 5. The answer mapping is a pure function over the real unions

`ui/age-lock-view.ts` maps `WalletAbility`, `WalletConnection`, `ProofAnswer`,
`AgeBegun`, `AgeJudged` and `AgeOutcome` onto one state and one message each,
with an exhaustive `switch` and a `never` default on every one — the guard that
caught `PaymentResult` widening to three cases and then to four.

**This is where the last two by-hand bugs would otherwise hide.** Both of
`agent-card`'s lived in the page, because the page was where a decision got
made; `agent-card-payment` wrote the payment row as a pure function instead and
its round found no bugs. The same shape is used here deliberately.

**An outage can never reach a refusal's message**, and that is asserted as its
own claim rather than inferred from the table: every `unreachable`,
`unreadable`, `refused` and `unavailable` answer lands on the "Nothing was
decided" state, and no wallet refusal does.

### 6. Reuse means copying the literal, in the syntax of the sheet it came from

`delivery-panel.source.test.ts:189-194` normalises a colour by lowercasing it
and stripping whitespace, then compares strings. `service-window.css` writes
`rgb(62 224 122 / 0.35)` and `agent-card.css` writes
`rgba(255, 255, 255, 0.04)`, and the two forms are not interchangeable to that
test even where they mean the same colour. So `age-lock.css` takes each literal
from the sheet it is copying, and its own mirror of that guard reads
`service-window.css`, `agent-card.css` and `delivery-panel.css` as the known
set.

The palette this change needs already exists: `#f5b041` and
`rgb(245 176 65 / 0.3)` for the amber 18+ pill and its border, `#3ee07a` and its
alpha family for the unlocked card, `#e6edf3` and `#8b95a1` for text, `#1f2a33`
for a rule, `#ff5a5a` for nothing in this change — there is no red state here,
because none of decision 5's messages is a failure.

### 7. The area expands inside the window, and closing the window does not cancel

The brief is explicit that this is not a new panel. The age-check area is a
child of the shop card's own cell, so the two-by-two grid, the 760 px stacking
and the window's own scrolling all keep working with no new rule.

**Closing the window mid-check leaves the check running.** The brief gives
Connecting and Proving no buttons at all — no Cancel — and the flow lives at the
page's scope, not the card's, so reopening the window shows wherever it got to.
This is the smaller claim: the harness's Cancel exists and says what a
cancellation costs, and introducing that sentence here would be inventing a
control and a text the brief does not have. **What it must never do is lose a
pass** — a check that completes while the window is shut is a pass the card
shows when it reopens, and a test holds that.

### 8. The badge is the window's, the requirement is `age-lock`'s

The connected account shows in the window's header, and `service-window`'s spec
has no header requirement to modify — the header's texts live in
`service-window-maths.ts:92-96`. So the badge is an ADDED requirement in
`age-lock` even though the node it writes into belongs to the window, and the
shortening (4 + 4) is the `age-lock` module's, because nothing in the repo
shortens an account today.

## Risks / Trade-offs

**The lifted flow is the whole risk of section 1.** It is the most-exercised
untested-by-browser code in `web/src`, and moving it moves the one thing nine
real anchors proved. Mitigated by moving behaviour not a line of logic, keeping
`age-panel.test.ts` green throughout, and stopping the section if any harness
test needs changing for a reason other than an import path.

**A second by-hand age round costs about 8.9 CCD** and is the only way to see
any of this. The free half is taken first: steps 1, 2, 4 and 5 of the brief's
check list spend nothing, and only step 3 anchors.

**Four of decision 5's six messages cannot be forced on a working machine** — no
extension, too old, another window open, and the outage — exactly as the brief
says. They are held by test and owed at the video run.

## Migration Plan

None. Nothing persists, no shape changes, and the harness keeps working
throughout.

## Open Questions

**Both of the two this change stopped for were answered on 2026-12-07** and are
recorded in decisions 2 and 3 and in the brief: the line reads "Age proven ·
request recorded on chain" with **View record ↗**, the audit anchor stays off the
browser, and `failed` has its own message and no Try again.

1. **Whether anything the server keeps should gate the shop later**, which the
   brief's decision 7 asks to be reported rather than built. What it keeps is an
   in-memory `{phase: 'judged', outcome, expiresAt}` against a session
   reference, swept on every read and gone on restart — so it can gate a shop
   within one server lifetime and nothing longer. A shop that must still be
   unlocked tomorrow needs a decision this change does not take.

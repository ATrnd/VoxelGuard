# 11 · Wallet connect and age lock

The age check already works end to end on the server and in the browser services (V1 zero-knowledge verifiable
presentation from the Concordium Wallet for Web extension, request and audit anchors on chain, server-side check).
It isn't reachable from the game page. This change wires it into the service window: the **Age-restricted shop**
card carries an 18+ lock, the player connects the wallet, proves they are over 18 without sharing a birthdate, and
the card unlocks. The shop itself stays "coming soon"; the Market data report stays open to everyone.

Wallet connect is not a separate screen: it is the first step of the age check, shown inside the same card.

## Scope of this change

- The 18+ lock on the Age-restricted shop card in the service window (03b), replacing its "coming soon" disabled look.
- An inline age-check area in the service window: explanation, connect wallet, prove my age, the waiting steps, the
  outcome.
- The connected badge (shortened account) in the service window header once connected.
- Wiring to the existing wallet service and age-check flow. No change to the server's age rules, anchors or limits.

Out of scope: a real shop behind the lock, connecting the wallet for payment (payment is signed by the server, 07b),
the roadmap bar (04), the caption bar (06).

## Decisions (final)

1. **Connect only where it's needed.** The wallet is asked to connect only when the player starts the age check,
   never on page load and never for payment. Connected stays connected for the page session; the badge shows the
   shortened account (first 4 and last 4 characters).
2. **One card, one flow, inside the service window.** Clicking the locked card expands an age-check area within the
   service window (no new panel): the explanation, then **Connect wallet** (if not connected) or **Prove I'm 18+**.
   Choosing Market data report still works at any time.
3. **Plain words for newcomers.** The explanation reads: "This shop is for adults. Your Concordium wallet can prove
   you're over 18 without sharing your birthdate or any other detail: only a yes, checked by a zero-knowledge proof
   and recorded on chain."
4. **No invented progress.** The waiting steps are the real ones the age-check flow reports (for example: preparing,
   recording the request on chain, waiting for your wallet, checking). Report the real step names in the proposal;
   if a step isn't reported, it isn't shown. "Recording on chain" says it takes several seconds.
5. **Every answer gets its own plain message, and an outage is never a "no".**
   - no extension: "Install Concordium Wallet for Web, then try again." with a link to its official store page,
     https://www.concordium.com/wallet
   - extension too old: "Update Concordium Wallet for Web, then try again."
   - another wallet window open: "Close the open wallet window, then try again."
   - connect declined or no answer: "The wallet didn't connect. Nothing was shared."
   - proof declined (including a wallet that can't prove 18+): "Your wallet didn't share a proof, so the shop stays
     locked. Nothing was shared."
   - the proof did not pass the server's check: "The proof your wallet shared didn't pass the 18+ check, so the shop
     stays locked. It held no birthdate or other detail." **No Try again** — a proof that did not hold will not hold
     on a second reading, and the player shared one, so neither of the two sentences above is true of it. Added
     2026-12-07: the six rows above did not cover the server's own `failed` outcome, and that gap was found while
     proposing this change rather than after building it.
   - unavailable (server, chain or anchor problem): "We couldn't complete the check. Nothing was decided." with
     **Try again**
     Each offers Try again where trying again makes sense. None is shown as "failed".
6. **Unlocked look.** The card turns green: an UNLOCKED · 18+ VERIFIED pill, "Age proven · request recorded on chain",
   the transaction shortened with **View record ↗** (the 07b explorer helper), and the shop's own "Coming soon".
   Unlocked lasts for the page session; reload locks again.

   **The transaction is the request anchor's, and it is never called the audit anchor.** Decided 2026-12-07, after
   the code was read: the only transaction the browser is ever given is `AgeOutcome.anchorTransaction`, the `CCDVRA`
   written **before** the wallet saw the request. The audit anchor's `CCDVAA` is named in one local variable inside
   the server and reaches only its own log line and `server/.age-anchors.jsonl`; no route serves it, and
   `age-anchor-visibility` rejected adding it to `AgeOutcome` or to a trust-log entry, because the same compile-time
   proofs fix those field lists and keep personal data out. **The audit anchor stays off the browser entirely.** An
   operator reads it with `npm run preflight:anchor -w @voxel-guard/server`.

7. **The server stays the authority.** The page shows unlocked only when the server's check says so. Report what the
   server keeps after a passed check and whether anything there should gate the shop later.
8. **Look: reuse what exists.** Same colours, fonts and button styles as the service window and the agent card; the
   lock badge is the amber "18+" pill in the card's corner. No new colours.

## States

| State          | Card shows                                                           | Buttons                                                         |
| -------------- | -------------------------------------------------------------------- | --------------------------------------------------------------- |
| **Locked**     | 18+ badge, "Age-restricted shop", "Prove you're over 18 to open it." | **Prove I'm 18+** (expands)                                     |
| **Explaining** | the explanation (decision 3)                                         | **Connect wallet** or, if connected, **Prove I'm 18+**; Not now |
| **Connecting** | "Approve the connection in your wallet…" with the blinking dot       | none                                                            |
| **Proving**    | the current real step with the blinking dot                          | none                                                            |
| **Unlocked**   | decision 6                                                           | none                                                            |
| **Message**    | the matching message from decision 5                                 | Try again where it applies; Not now                             |

The header's connected badge appears as soon as the wallet connects and stays for the session.

## Requirements (new capability age-lock; MODIFIED on service-window where its requirements exist)

### Requirement: Locked shop card

The Age-restricted shop card SHALL show an 18+ lock and offer Prove I'm 18+, and the Market data report SHALL stay
open to everyone.

#### Scenario: Open the service window

- WHEN the player opens the service window
- THEN the shop card shows the amber 18+ badge and Prove I'm 18+, and Market data report can be chosen as before

### Requirement: Connect before proving

The age check SHALL connect the wallet first when it isn't connected, and SHALL NOT ask for a connection at any other
time.

#### Scenario: First age check

- WHEN the player presses Connect wallet and approves in the extension
- THEN the header shows the shortened account and the card offers Prove I'm 18+

#### Scenario: Page load

- WHEN the game page loads
- THEN no connection is requested

### Requirement: Real waiting steps

While proving, the card SHALL show the age-check flow's real current step and nothing invented.

#### Scenario: Recording on chain

- WHEN the flow is recording the request on chain
- THEN the card says so and that it takes several seconds

### Requirement: Unlocked only on the server's yes

The card SHALL show unlocked only after the server's check passes, with the audit anchor's link.

#### Scenario: Proof accepted

- WHEN the player approves the proof in the wallet and the server's check passes
- THEN the card shows UNLOCKED · 18+ VERIFIED, "Age proven · request recorded on chain", View record ↗ to the real
  transaction, and Coming soon

### Requirement: Plain messages, outage is not a no

Each non-success answer SHALL show its own plain message from decision 5, and an outage SHALL never read as a refusal
or a failure.

#### Scenario: Server unavailable

- WHEN the server or the chain can't complete the check
- THEN the card reads "We couldn't complete the check. Nothing was decided." with Try again, and stays locked

#### Scenario: No extension

- WHEN the wallet extension isn't installed
- THEN the card says to install Concordium Wallet for Web and try again

## Tests without a browser (none of them spend)

- The view model for every state and message; shortened account (4 + 4); the proof link only through the 07b helper.
- Mapping every real wallet and age-check answer onto exactly one state and message; an outage never maps to a
  declined message.
- Connect is never requested outside the age check; page load requests nothing.
- Market data report stays choosable in every age-lock state.

## How to check the rebuild (by hand) — rewritten 2026-12-07 to match what was built

**Before.** Chrome with Concordium Wallet for Web, connected to **testnet** in the extension's Network Settings,
holding an identity whose date of birth is over 18. The server, the agent and the web dev server running on their
usual ports. `WEB_ORIGIN` must be **the origin the browser actually uses** — `http://localhost:5173` and
`http://127.0.0.1:5173` are not interchangeable, and a mismatch reads as a check that could not be completed rather
than as a configuration error. `AGE_MINIMUM_YEARS` at 18 and `AGE_IDENTITY_PROVIDERS` set; the facilitator account
funded with CCD. **Read the facilitator's CCD before and after.**

Steps 1, 2, 4 and 6 **spend nothing**. Step 3 and step 5 each write one request anchor, and only step 3 writes an
audit anchor as well.

1. **The locked card — free.** Open the gate, then the service window. The shop card shows the amber **18+** pill,
   "Age-restricted shop" and **Prove I'm 18+**, and is **not** muted: no COMING SOON pill on it. The other two
   coming-soon cards are unchanged, and pressing one still says it is not available. Market data report still reads
   "from 0.25 EUDemo · Instant · 3 agents available".
2. **Explaining, and connecting — free.** Press the shop card: the area expands **inside the window**, with decision
   3's explanation and **Connect wallet** / **Not now**. No new panel opens. Press Connect wallet and approve in the
   extension: the header shows the account shortened to **4 + 4** (`4JPY…rCsG` for the usual player), and the card
   now offers **Prove I'm 18+**. Press **Not now** and the card collapses to locked; nothing has been spent.
3. **⚠️ THIS STEP SPENDS CCD — about 8.9 over two anchors.** Press Prove I'm 18+. The real steps appear in order with
   the blinking dot: "Getting ready…", then "Recording the request on chain… this takes several seconds." (that wait
   is the chain's, about 7 s), then "Approve the request in your wallet…". Approve the proof in the extension — it
   shows a **date-of-birth range only**, no birthdate and no other attribute — then "Checking your proof…" and the
   card turns green: **UNLOCKED · 18+ VERIFIED**, "Age proven · request recorded on chain", the transaction shortened
   6 + 4 with **View record ↗**, and the shop's own "Coming soon". Open the link: it is the **`CCDVRA` request
   anchor** on ccdexplorer.io testnet — not the audit anchor, which no browser is given. Market data report is still
   choosable throughout.
4. **The reload — free.** Reload the page. The card is **locked** again, the badge is gone, and no connection is
   requested on load (the extension shows no prompt and the console no wallet call).
5. **⚠️ THIS STEP SPENDS ONE ANCHOR — about 4.43.** Prove I'm 18+ again and **decline** the proof in the wallet. The
   card reads "Your wallet didn't share a proof, so the shop stays locked. Nothing was shared.", offers **Not now**
   and **no Try again**, and stays locked. The request anchor was already written and cannot be undone; no audit
   anchor follows it, which is what a check that did not pass looks like from the chain alone.
6. **The operator's line, and the keyboard — free.** In the server's output, find
   `[voxel-guard/server] age audit anchor registered: transaction <tx> carries audit record <hash>` beside step 3's
   pass — **the first time anybody will have seen that line beside a real audit anchor**, owed since
   `age-anchor-visibility`. Then Tab through the open window: the four cards in reading order, the area's controls
   immediately after the shop card, then the close button. Esc closes the window.

**Owed at the video run, because a working machine will not produce them.** Each is held by test and each needs a
state that cannot be forced on request:

- **no extension** — needs the extension disabled or removed, which also ends the session's connection.
- **extension too old** — needs a build without `requestVerifiablePresentationV1`.
- **another wallet window open** — needs a second prompt racing the first; reachable by leaving a wallet window open
  and pressing Prove, but it is a timing exercise rather than a step.
- **unavailable** — needs the server, the node or an anchor to fail mid-check.
- **the proof judged and refused** — the server's `failed` outcome. **Not reachable at all by hand**: the wallet
  pre-filters a request its holder cannot meet, so no proof is ever produced to be refused.
  `docs/handoff/obligations.md` carries this as a named gap and the cheapest way left to close it.

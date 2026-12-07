# Proposal

## Why

The age check works. A real wallet's proof has been judged by the server twice,
both anchors went on chain, the gate unlocked, and the trust log recorded it with
no personal data in it. **None of that is reachable from the game page.** It
lives in `web/src/dev/age-panel.ts`, behind `?dev-round`, and
`eslint.config.mjs` will not let an entry file outside the harness import the
`dev` layer at all — so today the one feature the MVP calls "age verification as
a real unlock" can only be demonstrated from a developer's harness.

The service window already draws the card it belongs on. The Age-restricted shop
sits there as one of three coming-soon tiles, saying it "unlocks with the
gatekeeper" and offering no way to meet one.

So this change gives the player the gatekeeper: an 18+ lock on that card, the
wallet connected when and only when the check begins, the real waiting steps
shown while the chain and the wallet take their time, and the card turning green
on the server's yes.

`docs/visual-spec/11-age-lock.md` is the authority for every text, state and
figure below.

## What Changes

- **The age-check flow is lifted out of `dev` into `services`**, unchanged in
  behaviour. It is the one place the step names, the spend ladder and the
  answer-to-stop mapping live today, and the harness keeps using it — so the
  steps have one home rather than two. This is the change's first section and
  nothing player-facing works without it.
- **An 18+ lock on the Age-restricted shop card**, replacing its coming-soon
  disabled look: the amber "18+" pill in the corner, "Prove you're over 18 to
  open it." and **Prove I'm 18+**.
- **An age-check area inside the service window** — no new panel: the
  explanation, **Connect wallet** or **Prove I'm 18+**, the waiting steps with
  the blinking dot, and the outcome. Six states, exactly the brief's table.
- **The wallet is connected only when a check begins**, never on page load and
  never for payment, and the window's header shows the shortened account
  (4 + 4) once it is.
- **Every real wallet and age-check answer maps onto exactly one state and one
  plain message**, with Try again where trying again makes sense, and an outage
  never reading as a refusal. The mapping is a pure function over the real
  unions, not a string compared against a substring.
- **Unlocked only on the server's yes**, with the passed outcome's on-chain
  transaction behind **View proof ↗** through the existing explorer helper.
  Unlocked lasts the page session; a reload asks again and shows locked until
  it does.
- **The Market data report stays choosable in every age-lock state**, and the
  shop stays "Coming soon" behind the lock — there is no shop.

Out of scope, and unchanged: **every line of the server, the agent and
`shared-types`.** The three age routes, the request and audit anchors, the
session cap, the expiry and the minimum age are exactly as they are. No real
shop. No wallet connection for payment — a payment is signed by the server. No
roadmap bar, no caption bar.

## Capabilities

### New Capabilities

- `age-lock`: the 18+ lock on the shop card and the age check behind it — the
  six states, connecting before proving and at no other time, the real waiting
  steps, the plain message for every answer, unlocking only on the server's yes,
  the connected badge, and where the texts and figures live.

### Modified Capabilities

- `service-window`: the shop card stops being a coming-soon tile and becomes a
  locked one, which four of the window's nine requirements already describe —
  what the four cards are, what a coming-soon card looks like, that the
  available card can still be chosen, and the keyboard ring, which the
  age-check area's controls now join.
- `wallet-connection`: the connection can name the account it is connected to.
  The badge needs one and the port was making exactly that call and reducing
  the answer to a boolean — so this keeps a value rather than asking for a new
  one. It prompts nobody, it is a public address, and it is still never an age.

## Impact

- `web/src/services/age-flow.ts` — new, lifted from `web/src/dev/age-panel.ts`:
  the step machine, the five steps, the spend ladder and the answer mapping,
  with no DOM in it. `web/src/dev/age-panel.ts` becomes its harness view.
- `web/src/ui/age-lock.ts`, `age-lock.css`, `age-lock-maths.ts`,
  `age-lock-view.ts` — new, plain TypeScript and CSS in the `ui` layer, taking
  a snapshot and its ports and importing no services and no runtime.
- `web/src/ui/service-window.ts`, `service-window-maths.ts`,
  `service-window.css` — the shop card's lock, the age-check area it expands
  into, the header badge, and the focus ring that now includes them.
- `web/src/game-page.ts` — the flow built at the entry and handed to the window
  as ports, as the card's and the panel's ports already are.
- `docs/handoff/` — `status.md`, `next.md`, `obligations.md`, `HANDOFF.md`.
- **No new dependency.** `@concordium/browser-wallet-api-helpers` and
  `@concordium/web-sdk` are already in `web`, and the explorer helper and the
  4 + 4 / 6 + 4 shortening patterns already exist.
- **No automated test spends, anchors, signs or reaches the chain.** The live
  checks stay behind `VG_ALLOW_LIVE_PAYMENT=yes` and outside `npm run check`;
  there is no automated age check at all and this change adds none. **Only the
  last section spends, by hand: two anchors, about 4.43 CCD each.**

## Two things the brief assumed that the code cannot give — both answered

Both were found while proposing rather than while building, and both were
answered on 2026-12-07. The brief carries the answers; `design.md` carries why.

1. **The audit anchor's transaction cannot reach a browser**, and now never
   will. Decision 6 asked for it behind **View proof ↗**. The only transaction
   the browser is ever given is the **request** anchor's, in
   `AgeOutcome.anchorTransaction`; `age-anchor-visibility` explicitly rejected
   adding the audit anchor's to `AgeOutcome` or to a log entry, because the same
   compile-time proofs fix those field lists and keep personal data out. So the
   unlocked card reads **"Age proven · request recorded on chain"** with **View
   record ↗**, the audit anchor stays off the browser entirely, and a scenario
   asserts the words audit anchor appear nowhere on the card.
2. **The server's `failed` outcome had no message in decision 5.** Its six rows
   covered no extension, too old, a prompt already open, connect declined or
   silent, a proof not shared, and an outage — but not a proof that _was_ shared
   and did not hold. It is a seventh row now: "The proof your wallet shared
   didn't pass the 18+ check, so the shop stays locked. It held no birthdate or
   other detail." **No Try again**, because the same proof will not read
   differently and a session is judged once.

# Proposal

## Why

Three robots stand on the floor and can be selected, and nothing happens next.
`agents` left "agent selected" reported and consumed by nothing, so the player
can reach the cast but cannot ask who any of them is. The card is the only
interface in the round that asks the chain a question on a player's press: it
is where the game's real verification, already built and proven against the
real registry, finally reaches a player-facing page. Until it exists, the
verdict looks and the robots leaving are unreachable by hand, and two by-hand
checks stay owed.

`docs/visual-spec/07-agent-card.md`, approved 2026-12-06, is the authority for
everything the card shows. This change builds it, wires Verify to the real
verification, and stops short of payment.

## What Changes

- **A new capability, `agent-card`**: the panel that opens beside a selected
  robot, follows it, shows what can be known about that agent, runs its real
  verification, and offers the actions the brief lists.
- **Verify runs the game's real verification.** The card's Verify calls
  `RoundRuntime.verifyAgent`, which already asks the server, which already asks
  the live Concordium agent registry. No stand-in, and **nothing is spent** —
  `/verify` reads the registry and submits no transaction.
- **The verdict reaches the robots and the card together.** `agents` keeps its
  rule that the look is a function of claim, stage and verdict and never of a
  role; this change adds that a verdict arriving changes robot and card on the
  same frame, and that Send away from the card is what makes an agent leave.
- **The verification answer carries the agent's token id.** The registry already
  returns `token_id` and `agent-badge-check` already reads it for payment, then
  drops it before answering. The card needs it to name a verified agent, so the
  answer carries it and the browser stops being the only place an id could come
  from.
- **Each agent carries its own offer price** (decision 14, below), formed with
  the cast and read without any role check.
- **Pay only reports "pay requested"**, which the page logs. The payment states
  are built and tested here so the payment change can drive them.
- Not in this change: a real payment, the delivery panel, the caption bar, the
  roadmap bar.

### Three decisions the brief could not settle, answered by the owner

1. **There is no agent name, so the title is the token id.** `check_badge`
   returns `badge_valid`, `checks`, `issues`, `token_id`, `token_address`,
   `agent_uri`, `card_sha256` and an `on_chain` block — and **no name**, in the
   response or anywhere this repo reads. The Agent Card document's body is never
   fetched; only its SHA-256 is compared. So a passed card reads `Agent #1309`
   and a caught one reads the struck-through claimed id then **Impostor**. The
   brief's "registry name" has no source and is recorded as having none.
2. **No explorer links in this change.** The brief wants "a real explorer URL,
   never a placeholder" on each passed row. The repo holds exactly one explorer
   shape, `https://ccdexplorer.io/testnet/transaction/<transaction>`, and **a
   verification submits no transaction**, so there is nothing to address. The
   rows, their states and the "N of M" line are built; the link is left out
   rather than invented, and stays an open decision.
3. **BREAKING, against the brief: the offer price is a deliberate tell.** The
   brief's decision 1 lists the price among the things every arrived card shows
   identically. Decision 14 overrides it: each agent shows **its own** offer —
   the legit agent's from the real catalogue, the villain's 0.10 and the
   stranger's 0.25 from their own offer data — so the villain openly undercuts
   before any check runs. The sameness requirement is written to exclude the
   price, and the brief is amended to say so rather than left contradicting the
   build.

## Capabilities

### New Capabilities

- `agent-card`: the panel beside a selected agent — when it opens, how it
  follows its robot, what it may show before a verdict, what each verdict and
  payment state shows, and what its actions do.

### Modified Capabilities

- `agents`: ADDED only — a verdict changes the robot and its card on the same
  frame, and an agent sent away from its card leaves. The existing rules that
  the look needs no role and that agents reach the scene as plain state are
  untouched.
- `agent-verification`: ADDED only — a verdict names the agent it is about by
  its registry token id, and an answer that reached no verdict names none.
- `agent-badge-check`: ADDED only — the established token id stops being dropped
  before the answer, so the id a payment already uses is the id a verdict
  reports.

`server-runtime`'s `/verify` requirement says it "answers with a verification
result" without fixing that result's fields, and no `shared-types` requirement
names the verification vocabulary, so neither capability changes at the level of
a requirement — only the types and the route's test do.

## Impact

- **New**: `web/src/game/agent-card-*.ts` (placement, verdict mapping, view
  model — all DOM-free), `web/src/ui/agent-card.ts` and
  `web/src/ui/agent-card.css`, per-agent offer data in `web/src/game/`.
- **Changed**: `packages/shared-types/src/verification.ts`,
  `server/src/badge-check.ts`, `server/src/http.ts` (`/verify`'s answer),
  `web/src/game/cast.ts` and `cast-identities.ts` (the offer), and
  `web/src/game-page.ts`, which gains the card and the only wiring that may see
  both the view and the game's services.
- **Spends nothing.** Verification reads the registry over MCP; the only chain
  writer in the server is `/anchor`, which this change does not touch. The
  by-hand round costs no CCD and no EUDemo.
- **Dependencies**: none added. The card is plain TypeScript and CSS, in the
  one font already self-hosted.
- **Owed after this change**: the explorer link, and the brief's "registry
  name" if a source for one is ever found.

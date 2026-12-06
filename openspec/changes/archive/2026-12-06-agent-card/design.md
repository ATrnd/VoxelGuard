# Design

## Context

See `proposal.md` for motivation, and `docs/visual-spec/07-agent-card.md` for
every figure, text and state — it is the authority and is not restated here.

What already exists and shapes the approach:

- **The verification is built and real.** `VerificationPort.verify(agent)`
  (`web/src/game/verification.ts:41-43`) is driven by
  `RoundRuntime.verifyAgent(agentId)` (`web/src/services/round-runtime.ts:315-368`),
  which dispatches `verification-started`, turns a throw into `unavailable`,
  then dispatches `verification-unavailable` or `verification-finished`. The
  real port (`web/src/services/verification.ts:164-208`) posts
  `{claimedToken}` to the server's `/verify`, which asks the live registry. It
  is wired in `web/src/game-page.ts:131-135` but the page notes verification
  "is not reachable from this page yet" — this change is what reaches it.
- **Nothing in that path spends.** `/verify` calls `badges.check` →
  `registry.checkBadge`, a read-only MCP `check_badge`
  (`packages/concordium-registry/src/registry.ts:16, 356-357`). The server's
  only chain writer is `/anchor` (`server/src/http.ts:164-170`). The one side
  effect of a verification is a line in the local append-only log.
- **`service-window` is the pattern to follow**: a DOM-free maths module
  (`web/src/ui/service-window-maths.ts`) exporting the brief's figures as
  custom properties, a thin DOM module importing its own CSS, and composition at
  the page. The repo's first CSS arrived that way and `game.html` keeps no
  stylesheet link.
- **The cast already decides looks without a role.** `cast.ts:231-249` maps
  claim + stage + verdict onto a look; `AgentView.claimed` (`cast.ts:203`) is the
  public claim signal. The card reuses exactly this, so the two cannot diverge.

## Goals / Non-Goals

**Goals:**

- The card's placement, view model and verdict mapping are decided in modules
  with no DOM and no `three`, so the whole state table is probed without a
  browser.
- One answer drives the robot and the card, so a verdict cannot be shown by one
  and not the other.
- The real verification's checks become the four rows honestly, including when
  the real answer disagrees with the brief's mock screenshots.

**Non-Goals:**

- No real payment. `Pay` emits one event the page logs.
- No explorer link (see Decision 4), no delivery panel, no caption bar.
- No change to what reaches the scene. The offer price and the token id stay out
  of `AgentView`, so `agents`' "Agents reach the scene as plain state" — which
  pins the field list to id, slot, stage and verdict — is untouched.

## Decisions

### 1. The four rows map onto the registry's real checks, and the real answer wins over the mock

The registry returns seven boolean checks for a healthy badge
(`server/src/badge-check.test.ts:21-32`): `on_chain_agent_found`,
`status_active`, `has_agent_uri`, `card_fetched`, `hash_matches_on_chain`,
`badge_present`, `badge_well_formed`. (`badge_embedding` is the string
`"extension"` and the server already drops non-booleans.) The mapping:

| Row                          | Real checks                                             |
| ---------------------------- | ------------------------------------------------------- |
| Listed in the Agent Registry | `on_chain_agent_found`                                  |
| Owner's identity verified    | `badge_present`, `badge_well_formed`                    |
| Agent Card matches the chain | `has_agent_uri`, `card_fetched`, `hash_matches_on_chain` |
| Agent is active              | `status_active`                                         |

A row passes only if every mapped check is **present and passed**; a row with no
mapped check present reads "not checked". `M` is every check in the answer and
`N` those that passed, so checks the registry adds later still count in the line
without silently joining a row. The registry documents eight more checks
(`openspec/changes/archive/2026-11-27-verification-server/design.md:35-42`) that
this repo has never observed; they would count in `N of M` and belong to no row,
which is the honest reading of the brief's "if the real result has more checks".

**The real answer overrides the brief's screenshots.** The brief's villain state
says the rows after the failing one read "not checked", because that is what the
prototype's mock did. The real answer for token 1484 carries every check, with
only `hash_matches_on_chain` false — so "Agent is active" will show **passed**
on a caught villain. Decision 5 of the brief says the rows show the real
verification, and the brief says to compare the look and not the words, so the
rows follow the answer. Alternative rejected: blanking rows after the first
failure to match the mock, which would hide true facts the chain gave us.

### 2. The verdict is mapped from claim + outcome, never from the answer's role

`VerificationResult` does carry `role` (`packages/shared-types/src/verification.ts:39-56`),
and the card must not read it — `agents`' "The reveal needs no role" is a rule
about how a look is chosen, and the card showing the same three looks must obey
it or the two drift apart. So the mapping is `(claimed, outcome)`:

| claimed | outcome       | card                                 |
| ------- | ------------- | ------------------------------------ |
| any     | `unavailable` | CHECK UNAVAILABLE, nothing revealed  |
| true    | `passed`      | token id, VERIFIED, gold             |
| true    | `failed`      | Impostor, claims-to-be id, FAILED, red |
| false   | `failed`      | Unknown agent, FAILED, red           |

Pinned by a **source** test that the mapping module names no role at all, the
pattern `cast.source.test.ts` already uses — an equality assertion would stay
true right up to the day somebody reached for `result.role`.

Note a real subtlety the server already has: a claimed token the registry has no
record of also answers `stranger` (`server/src/badge-check.ts:145-147`). The
card does **not** use the role, so such an agent is "Impostor" by its claim, not
"Unknown agent" — which is correct, because it did claim an identity and the
claim did not hold. The cast makes this unreachable today (1484 is registered),
and the mapping is right either way.

### 3. The token id comes from the registry, not from the browser

The browser already holds the villain's and the legit agent's token addresses
(`web/src/game/cast-identities.ts:40-48`), so the card *could* show an id with
no server change at all. It must not: `openspec/config.yaml` says verification
results come from the server and are never decided in the browser, and an id
shown beside VERIFIED is part of the verdict. The server already establishes it
(`EstablishedBadge.tokenId`, `server/src/badge-check.ts:40-48`) and then drops it
at `check()` (`:222-223`) — so this is a field stopping being thrown away, not a
new question asked of the chain. No extra registry call, nothing more spent.

Two guards come with it: the id is a **display** value and never a payment
route (the payee stays `get_agent_wallet`'s answer, `server-runtime`'s "The
payee is the agent's own on-chain wallet"), and it must not widen the trust-log
entry, which keeps carrying the claimed token, the outcome and the checks
exactly as `trust-log` requires. `agent-identity`'s rule that a game-side id and
an on-chain token id cannot be swapped means the id stays its own branded kind.

### 4. No explorer link, recorded as owed rather than invented

The brief wants "a real explorer URL, never a placeholder" per passed row. The
repo holds one shape, `https://ccdexplorer.io/testnet/transaction/<transaction>`
(`web/src/dev/README.md:310`), and a verification submits no transaction, so
there is no transaction to address. Options considered: an account or token
explorer URL (would be invented here, and `openspec/config.yaml` forbids
guessing), or linking `agent_uri` (real, but it is the agent's own card and not
an explorer, so it answers a different question). The rows are built with no
link, the brief's link icon is unused, and the gap goes to
`docs/handoff/obligations.md`.

### 5. Decision 14: each agent carries its own offer, and it amends the brief

The owner's decision 14 gives the legit agent the catalogue price, the villain
**0.10 EUDemo** and the stranger **0.25 EUDemo**, from their own offer data and
never from a role check. This **overrides decision 1 of the brief**, which lists
the price among what every arrived card shows identically — so the villain now
undercuts in plain sight before any check runs, and the price is a deliberate
tell rather than a leak.

The offer is formed **with the cast**, where the kinds are already known and
already dropped afterwards (`cast.ts` consumes a plan once). So the card reads
`agent.offer` and no role, kind or verdict is consulted for a price — the same
shape as the look. The legit agent's offer is read from the chosen service's own
price (`web/src/game/services.ts:36-39`), which keeps the window and the card
from ever disagreeing about the real service's cost and avoids a fifth copy of
the price; `services.price.test.ts` already ties that copy to the agent's own
`price.ts`. The villain's and the stranger's are their own data, pinned by a
source test that the offer module holds no bare `3` of a cast size and that the
legit offer is not a literal.

**The brief is amended in place**, as `start-pose` amended the pose in its own
brief: an authority still saying every card shows the catalogue price would be
worse than no record.

### 6. Checking is held for at least 1200 ms, measured from the press

The real answer arrives at once, and how long it takes must never hint at the
role — a stranger is decided with no registry call at all
(`badge-check.ts:206-209`), so it answers measurably faster than a real badge
check. The card therefore holds the checking state for a minimum of 1200 ms from
the press and applies the verdict when both the answer and the floor have
passed. This is a card-level delay over the runtime's own timing, so the runtime
keeps dispatching as fast as it likes and nothing about the round's rules moves.

### 7. The card lives in `ui` and is composed at the page

`web/src/ui/agent-card.ts` plus `agent-card.css`, with the figures in a DOM-free
`web/src/game/agent-card-*.ts`. `eslint.config.mjs` is authoritative for the
boundaries; the card imports no `three`, reads no service itself, and is handed
its data by `web/src/game-page.ts`, which is the one place allowed to see both
the view and the game's services (`game-scene`'s "A page of its own"). The
anchor is projected by the scene, which already owns `three`, and reaches the
card as plain numbers.

## Risks / Trade-offs

- **The real villain answer may not match the brief's mock rows** → Decision 1
  settles it in favour of the real answer; the by-hand round reports what the
  rows actually read, and the brief's screenshot is compared for look only.
- **A card that reads `result.role` would silently work** and would break
  `agents`' no-role rule without failing anything → the source test in Decision
  2 fails on the word, which is the only check that bites before a review does.
- **The 1200 ms floor could hide a slow real answer** → it is a floor, not a
  fixed wait; an answer slower than 1200 ms is shown as soon as it lands.
- **The token id widens a shared type** → the three existing proofs that keep
  the shape honest stay as they are: an unavailable answer carries no id, the
  browser's validator refuses one that does, and the log entry is unchanged. All
  three are probed in the failing direction.
- **Per-agent prices could leak into the scene** and make the robots differ
  before a verdict → the offer never enters `AgentView`; `agents`' pinned field
  list is the guard, and it is left untouched on purpose.
- **A card's button still firing after the node is detached** → the exact shape
  `service-window` found, where a double press reported a second choice. Pay,
  Verify and Send away each report once and are tested for a second press.

## Open Questions

- The brief's **"registry name"** has no source anywhere in the registry's
  answer or in anything this repo reads. The title is the token id for now; if a
  name is ever wanted, where it comes from is a decision, not a task.
- **A real per-check explorer URL** (Decision 4), if the rows are ever to carry
  links.

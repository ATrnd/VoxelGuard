# Concordium facts

Testnet only. Every setting named here is documented in `.env.example`, which
is the authoritative list; the requirements are in `openspec/specs/x402-payment`
and `openspec/specs/agent-badge-check`. **Public addresses only below — no key,
ever.**

## The registry

- `https://agent-registry-mcp.concordium.com/mcp`, over MCP, the default for
  `CCD_REGISTRY_URL`. Plain http is refused. Timeout 15000 ms, longer than the
  node's, because a badge check fetches the agent's card over the internet
  before answering.
- Two questions, and they are separate: **`check_badge`** by token id gives the
  verdict and the owner; **`get_agent_wallet`** by that same token id gives the
  CIS-8004 payment-routing wallet. The payee is only ever the second answer —
  see `handoff/decisions.md`.

## The node

`grpc.testnet.concordium.com:20000`, 5000 ms timeout (`CCD_NODE_*`).

## EUDemo

- A PLT with **6 decimals**; `1000000` atomic units is 1 EUDemo.
- Its token id is spelled **`EUDemo`** by the registry, the chain and x402
  alike (`EUDEMO_ASSET` in `server/src/price.ts`).
- The one service costs **0.25 EUDemo** = `250000` atomic units.
- `CCD_PAYMENT_CAP_ATOMIC=1000000` is a backstop against a wrong price, not a
  limit the demo runs up against.

## x402

- The **merchant** is the agent: it states its own price and establishes its own
  payment on the chain before delivering. It holds no key and no account, so its
  settings have no field one could be put in.
- The **facilitator** belongs to the server, holds the fee-paying key, and
  listens on a fixed loopback port (`CCD_FACILITATOR_PORT=8789`) because an x402
  resource server asks a facilitator what it supports before serving anything.
  `AGENT_FACILITATOR_URL` must point at it. Start order does not matter: the
  agent retries and reports itself not ready on `/health` until it connects.
- Ports: server 8787, agent 8788, facilitator 8789, web dev server 5173. All on
  127.0.0.1, and that address is deliberately not a setting.

## Accounts and identities (public)

- Player, EUDemo is paid from it —
  `4JPYw1tFceEy9WbkstsKgKFLJhThnhUvfAK8azupgCBkXTrCsG`
- Facilitator, pays the chain fee in CCD and holds **no** EUDemo —
  `39N2jBEw45qkKLwJ836R43t4nsSwkjUWyruF1jsSbE3b2thNdL`
- Legit merchant agent, **token id 1309** (`AGENT_TOKEN_ID`), registry address
  `JyP9USAPxy4jtXQMrtKT9`, payment wallet
  `3X1KoThneXvcquLG34ywC6jXDx9KNcVmyUSNiD4sQTYXauC5Y1` — which here **equals**
  its owner, which is why a fixture must have wallet ≠ owner.

## What is on chain, counted (corrected 2026-12-08, recounted 2026-12-09)

**This file under-counted the chain, and the figures below replace the ones it
carried.** Every transaction was confirmed with a free `getBlockItemStatus` read
against `grpc.testnet.concordium.com:20000`; nothing was signed, submitted or
spent to establish them. The per-transaction detail — full hashes, block slot
times, finalizing blocks and measured fees — was in `docs/facts/I-transactions.md`,
which was working material and has been deleted; the judge-facing copy is
`docs/concordium/07-proof-on-chain.md` and `docs/concordium/transactions/`.

**55 transactions are this project's** as of 2026-12-09, and the breakdown is:

| category                        | count  | added since 2026-12-08 |
| ------------------------------- | ------ | ---------------------- |
| EUDemo payments (`tokenUpdate`) | **18** | 3                      |
| `CCDVRA` age request anchors    | **14** | 2                      |
| `CCDVAA` age audit anchors      | **7**  | 2                      |
| trust-log checkpoints           | **16** | 3                      |
| **total**                       | **55** | **10**                 |

Older prose below calls a checkpoint a "record anchor". **Only Concordium's
`CCDVRA` and `CCDVAA` are anchors**; ours are checkpoints, which is the wording
the judge-facing documents use throughout. The code's own names (`anchor.ts`,
`POST /anchor`, `preflight:anchor`) are unchanged and stay as they are.

**Two further confirmed transactions are deliberately not counted.** The
2026-11-04 research `register-data`, signed by a third account
`3bQ7VWM6sve26SYdzVfN9RX4GRp65e9itK79Q3EkdQAcxJhCMC` and unsponsored, is prior
art on a foreign account and not ours; and the EUDemo faucet's funding of the
accounts was sent by the faucet.

**Twelve `CCDVRA`, not eleven** — the count this file and
`docs/facts/B-proof-on-chain.md` carried, and the right count for 2026-12-08.
Seven were recovered then: the four 2026-12-04 anchors recorded here with no
hash, one carried shortened, and two that appear in **no repo file at all**.

**Every fee is measured rather than estimated.** The facilitator's 37
`register-data` transactions cost **206.940593 CCD** — `CCDVRA` 69.174199,
`CCDVAA` 36.040714, checkpoints
101.725680 — and the sponsored payment fees total **140.513462 CCD**, so the
whole on-chain cost of this project is **347.454055 CCD**. **The sender's own
cost was `0` on all eighteen payments**, which is what the sponsorship design
intends and had only been inferred from balances before.

### The enumeration gap is closed (2026-12-09)

**The three `register-data` counts are now counts rather than floors.** This
file said twelve `CCDVRA` was "an established floor, not a count" because the
installed SDK cannot enumerate an account's transactions. The **testnet wallet
proxy can**, and it is a free public read:

```
https://wallet-proxy.testnet.concordium.com/v1/accTransactions/<account>?limit=1000&order=descending
```

The facilitator's whole history is **38 transactions**: one incoming faucet
transfer and **37 `register-data`** — 16 checkpoints, 14 `CCDVRA`, 7 `CCDVAA`,
which is exactly what `docs/concordium/transactions/` lists and nothing more.
There is no undocumented thirteenth request anchor, and there never was.

**Payments are the one count this does not settle.** A protocol-level-token
`tokenUpdate` does not appear in that index at all: the player's history there
is one faucet transfer and agent 1309's is three transactions, none of them the
eighteen incoming EUDemo transfers. So the **set** of payments still comes from
`server/.payments.jsonl` and each **hash** is confirmed against the node. If a
payment were made that the ledger never recorded, nothing here would find it.

**Two `CCDVRA` stay unattributed**, both on 2026-12-07 and both 5.485203 CCD —
`5fdcf0093895d913316fc506197ca45c316ecef8d6f7abc7c7524d8439fb877c` at 11:29:35
and `b4b590c70aff0e4d6f3f24c91df42c485694c327a1eb8339f097739534eaf2be` at
11:36:11. One of them is the age-lock round's declined proof; **nothing on chain
can say which**, because a request anchor carries a hash and no outcome and no
back-link. The ordering argument for `b4b590c7…` is circumstantial only. The
enumeration closes the question of whether there is a thirteenth, not the
question of which of these two was the decline.

**Two transactions of ours are in none of the four categories**, and are not
counted in the 55 — agent 1309's own CIS-8004 calls on contract `<12802,0>`,
both 2026-11-19, which put the agent in the registry in the first place:
`66a8fbd6ce9f8367a8ab212b63a49ff6549be24ba50a39d2e3442d7dd2c54e3b`
(`register`, 15.358596 CCD) and
`545c614646c0ef173ddd2fa3230046065769508566588b70014b4aacf2214133`
(`setAgentURI`, 14.286229 CCD, pointing at the Agent Card gist). They predate
every documented transaction, they are the subject of `docs/chain-setup.md`
rather than of a round, and whether a judge-facing count should include them is
a judgement call rather than a correction — so they are recorded here and
nowhere changed.

## The ten transactions of 2026-12-08 and 12-09

Three more paid rounds and two more passed age checks, all read back off the
chain on 2026-12-09 and all finalized. Nothing was signed or spent to document
them.

| UTC              | type       | transaction                                                        | fee CCD  | what                             |
| ---------------- | ---------- | ------------------------------------------------------------------ | -------- | -------------------------------- |
| 2026-12-08 16:17 | payment    | `f3cabd2d58047f354469745da02b3ef14e0f5636ca41879b50a95b2eacbe4c92` | 8.373386 | `ord-20261208-161658-pbwscuuzbc` |
| 2026-12-08 16:17 | checkpoint | `35762f6a1e2fbba759a0c99bc480470aedc9a097e65a5e4b2e5fc600289ddacd` | 6.647897 | seq 107, the first 165-byte one  |
| 2026-12-08 20:04 | payment    | `32d4c47b5ad6711e09bb5b68c702a78b696b182664f28942be23bf0add731802` | 8.420451 | `ord-20261208-200451-kdwwkb5ocy` |
| 2026-12-08 20:05 | checkpoint | `0fdc27e77b86195a720586ec3819d19af6ed5d47e2af3fafa6c7f574aefe2b45` | 6.685263 | seq 115                          |
| 2026-12-08 20:35 | `CCDVRA`   | `a03912c90528a49b928ae04e921a34891536a9cd26caa5cddbda626320e35a38` | 5.686873 | the pass at trust-log seq 118    |
| 2026-12-08 20:36 | `CCDVAA`   | `85fdd866eb1264d499d78181a50dea06a89464a8a1e28ca3e80d7f90ac087b89` | 5.686873 | covers seq 118's record hash     |
| 2026-12-09 06:55 | `CCDVRA`   | `c4e2a4383b9794e2127bbf0e6beaebf43c17d7894474d967fb212597057172bb` | 4.912200 | the pass at trust-log seq 119    |
| 2026-12-09 06:55 | `CCDVAA`   | `1fddcf0a820d325314b7d58003877952ba9f6501886a79ebb311131faf8c5f35` | 4.912200 | covers seq 119's record hash     |
| 2026-12-09 09:13 | payment    | `aeb3b9d8469588e527f95b2ca91de9a5026f759ca570a8cf63b9d5b8f44bae9e` | 7.670638 | `ord-20261209-091329-7glmoyk36z` |
| 2026-12-09 09:13 | checkpoint | `70b2ba3f304b44382b51d6cb06e7b022dd42fd8e82be717387cadd36edcb2257` | 6.089963 | seq 124                          |

**Both age checks passed and both wrote their audit anchor**, and each
`CCDVAA`'s payload hash is exactly its trust-log entry's `recordHash` —
`dc24a1cb…32de` for seq 118 and `4764d163…1b39` for seq 119. The gap from
request to audit was **22 s** and **20 s**, against 14 s on 2026-12-04 and 72 s
on §4.3: the variance is block inclusion and the shared signing queue, as
before.

**Every one of the three payments shows the sponsorship arrangement.** Sender
cost `0`, sponsor the facilitator, one `TokenTransfer` of 250000 atomic `EUDemo`
from the player to agent 1309's wallet, 791 NRG each.

**Two fee movements worth recording.** The 2026-12-09 `CCDVRA`/`CCDVAA` pair
cost **4.912200** each — below the 2026-12-07 rate and the cheapest age anchors
since 12-04 — while the 12-08 pair at **5.686873** is the **dearest age anchor
measured so far** and took the request-anchor range's top end up from 5.608800.
A passing check therefore now costs between **9.824400 and 11.373746 CCD**. The
checkpoint and payment ranges did not move: 6.089963–6.685263 and
7.670638–8.420451 both sit inside what was already measured.

## Anchoring the record

- The trust log's latest hash is written with a **register-data** transaction,
  signed by the **facilitator** account above — the one that already holds CCD
  and no EUDemo, because a register-data fee is paid in CCD.
- `CCD_ANCHOR_FINALIZATION_TIMEOUT_MS`, optional, default 60000 — the same wait
  a settlement gets. A register-data transaction was observed finalising in
  about 7 s.
- Because the facilitator also settles payments, **everything that account
  signs goes through one queue**, so two transactions never claim the same
  nonce. An anchor releases the queue after submitting; a settlement holds it
  to the end, because the library will not let that call be divided. Moving
  anchors to their own account is owed before production — see
  `handoff/obligations.md`.
- The anchored bytes are at most 167 of the 256 a transaction may carry: a
  version, a position and two hashes. **No order reference and no address.**
  **What was actually written is narrower** (node read, 2026-12-08, extended
  2026-12-09): the first, seq 12, is **90 bytes at 553 NRG** carrying **one**
  hash because it has no `prev` key; the twelve checkpoints from seq 13 to
  seq 95 are **exactly 164 bytes at 627 NRG**; and the three from seq 107 on are
  **165 bytes at 628 NRG**. **The one byte is the third digit of `seq`** — the
  2026-12-08 reading said "none is 165–167" and that was true of a log under 100
  entries and is not a property of the format. Nothing is 166–167.
  `prev` is the previous anchor's **transaction** hash, not the previous head
  hash.
- **A record anchor costs 6.357855 CCD on average**, measured over all sixteen
  (101.725680 CCD in total, node reads 2026-12-08 and 12-09). The **~5.8 CCD** this file
  carried came from one by-hand balance reading on 2026-12-03 — the fee account
  went 19966.644427 → 19936.742820 CCD over four anchors and one settlement —
  and it was a fair reading of that day only: those four anchors cost 5.127314,
  5.813429, 5.813429 and 5.813429, while the 2026-12-06 and 12-07 anchors cost
  between 6.563402 and 6.711293. Not sponsored, so it is the facilitator's own
  fee throughout.

## Anchors written for real

All on 2026-12-03, by hand, from the harness. Each `prev` is the one above it,
which is the chain of anchors read from the chain alone.

**The hashes are in full below, and two of the shortened forms this file carried
were wrong by one character** — corrected 2026-12-08 against the chain. `2e326`
should have been `2d326`, and `b3f49` should have been `b3b49`; both wrong forms
were repeated in `docs/facts/A-concordium-features.md`, and the claim that every
shortened form in this repo matched its full counterpart was false as written.
Shortening a hash by hand is how that happens, which is why the full forms are
here now.

- `986c98fc4ef8e77d2b8a833b81e4cba30210a633b73b39b53ee093568f7feeb9` — the
  first, at seq 12, 5.127314 CCD. Names no predecessor, and is the one 90-byte
  anchor.
- `1d6d90f15f11bf95358e1c5be746d253c03386994838e2efbf26488a1514bbb3` — at seq
  13, 5.813429 CCD, `prev` = `986c98fc…feeb9`. Decoded on ccdexplorer to
  confirm it.
- `7f16efddd48863fe7823a08e13d4dc50b724e7a3b78062173945b4e17ce2d326` — at seq
  **15**, 5.813429 CCD, **written with nobody pressing anything**, after the
  paid round below settled.
- `293c93453353edbd4f85677c7eb4b17b1db5fc359ec5d96fe828d034af2b3b49` — at seq
  18, 5.813429 CCD, pressed after the report was viewed and downloaded, to pin
  the three entries the automatic anchor could not reach.

**Nine more record anchors followed on 2026-12-06 and 12-07** and were
undocumented here until 2026-12-08: seq 41, 57, 60, 64, 70, 75, 83, 90 and 95,
thirteen in total. **Three more followed on 2026-12-08 and 12-09** — seq 107,
115 and 124, sixteen in total. The record is now **125 entries** and anchored up
to **seq 124**, so only entry 125 (a delivery served) is unanchored.

The paid round that triggered the third: order
`ord-20261203-105006-yuzfgjujcz`, payment `f0476a73…20059`, 250000 EUDemo to
agent 1309's wallet.

## Payments made for real

**Eighteen EUDemo payments in total**, 4.50 EUDemo, every one of them a
`tokenUpdate` carrying one `TokenTransfer` to agent 1309's own wallet, every one
confirmed finalized and every fee measured — **140.513462 CCD, all of it the
facilitator's**, with the **sender's own cost `0` on all eighteen**. The first
two were on 2026-11-28, at 13:57:19.830Z and 15:50:21.830Z, dates this file
previously left unconfirmed. **Fifteen of the eighteen reach the trust log** as
`kind: payment` entries with a transaction: of the seventeen `kind: payment`
entries in `server/.log.jsonl`, two are `outcome: refused` and carry no
transaction, and three settled payments — `live-100000000`, `order-1` and
`order-2` — are absent as paid events.

`3fd36b2f…13605` (from the dev page) and `775fcf9f…e946` (a by-hand live
check): both finalized, each one `TokenTransfer` of 250000 EUDemo from the
player to agent 1309's own wallet.

**And the first one a player made from the game page**, on 2026-12-06, from
`agent-card-payment`'s by-hand round — the first time a press on the
player-facing interface has moved money:

| what        | value                                                              |
| ----------- | ------------------------------------------------------------------ |
| order       | `ord-20261206-203405-wsczeocerh`                                   |
| transaction | `236f50b62e5596c9c83ab490b93460550026bf1e5d17c10db119cafd897a01ce` |
| amount      | 250000 atomic units — 0.25 EUDemo                                  |
| payee       | `3X1KoThneXvcquLG34ywC6jXDx9KNcVmyUSNiD4sQTYXauC5Y1` (agent 1309)  |

The ledger carries it as `recorded` → `submitted` → `settled`, which is the
record-before-signing order `x402-payment` requires. The player's EUDemo went
down by **exactly 0.25**, checked before and after.

**Read back off the chain rather than from the server's claim**, the same day
and spending nothing: `Finalized` in block
`a2fd437ea3a50fa591843654fc154a5a63b1bd23b88d09a21390fdee7640c89c`, an
`accountTransaction` / `tokenUpdate` carrying one `TokenTransfer` event of
`250000` atomic `EUDemo` from the player account
`4JPYw1tFceEy9WbkstsKgKFLJhThnhUvfAK8azupgCBkXTrCsG` to agent 1309's wallet.

**The fee was sponsored, and the player paid none of it** — sponsor
`39N2jBEw45qkKLwJ836R43t4nsSwkjUWyruF1jsSbE3b2thNdL`, the facilitator, at a
cost of `8337649`, with the sender's own cost `0`. That is the arrangement the
design intends — the facilitator holds CCD and no EUDemo, the player the
reverse — and this is the first time it has been read back off the chain rather
than inferred from the two accounts' balances.

**Worth knowing for the next lookup.** `preflight:anchor` will resolve this
transaction and say "not a registration of data at all", which sounds like a
failure and is not: that branch in `server/src/anchor-node.ts:109-129` is
reachable only _after_ the status is `Finalized`, so the unhelpful-looking
answer is itself proof the chain has the transaction and has finalised it. The
explorer's own API gave nothing — ccdexplorer v1 answered `Not Found` and v2
`Unauthorized` — so the asset, amount and parties had to come from
`getBlockItemStatus` through this repo's own node client. **There is no
read-only tool here that reports a payment the way `preflight:anchor` reports
an anchor**, and that is the gap to close if this needs doing again.

**The transaction was opened on the explorer by hand**, through the card's own
**View payment ↗** link — `https://ccdexplorer.io/testnet/transaction/<hash>`.
That is also the first use of that URL shape in this project: it existed only
as prose in two documents until `explorer-link.ts` was written, and it is now
the only place the host is named.

## The delivery panel's by-hand round (2026-12-07)

**Four settled payments in one day, and the reason there were four is itself the
finding.** The panel's by-hand round paid once, found the scroll bug, and then
had to pay again on every resume — because **an order does not survive a page
reload**, and applying the fix meant reloading. Read off
`server/.payments.jsonl`, each `recorded` → `submitted` → `settled`, which is
the record-before-signing order `x402-payment` requires.

| UTC stamp | order                            | transaction                                                        | amount |
| --------- | -------------------------------- | ------------------------------------------------------------------ | ------ |
| 07:53:44  | `ord-20261207-075344-ugfypohxvn` | `b54c90c12035aec352e813cd89118e45d4d6bb04ef977f2cdec38b04c1aa3986` | 250000 |
| 08:05:25  | `ord-20261207-080525-tdns67mspt` | `65d82d808bd32d83a1e4bb873c70baec02473974919a76a3148ec45faa130da4` | 250000 |
| 09:22:43  | `ord-20261207-092243-epcy7kossy` | `4d59344092d3131598581801bf893a9ca6ccebcdac151cbf04540f951f7d9887` | 250000 |
| 09:27:29  | `ord-20261207-092729-4to5cigjwz` | `89f75f89565eafff4aeeef6c8c2aea3cb5a35da58a7b51a2978fd5e44ad91fea` | 250000 |

**1.00 EUDemo in total**, all four to agent 1309's own wallet
`3X1KoThneXvcquLG34ywC6jXDx9KNcVmyUSNiD4sQTYXauC5Y1`. The trust log grew by
**14 server-observed entries** — four payments, four reports kept and six
deliveries served, the last count being higher because a report viewed in the
panel and then downloaded is served twice.

**What the round proved**, and none of it was provable by test: the paid card's
Open report, the proof block against the real payment, **View payment ↗**
opening the real transaction on ccdexplorer.io, the report rendered with its
"In short (AI-written)" label, Download saving the server's JSON, × and Escape
closing the panel without ending the round, and Finish round ending it. It also
settled the robots' **verdict looks**, owed since `agents`: the villain a red X
with a red marker, the legit agent blue, the stranger grey.

**The cost of the reload gap, stated plainly**: three of these four payments
bought nothing a test could not have told us, and they were spent because the
browser forgets an order. `handoff/obligations.md` carries the fix; it is
deferred until after the submission, and anybody taking another by-hand round
before then should expect to pay once per reload.

## The age lock's by-hand round (2026-12-07)

**The age check is reachable from the game page, and it passed.** `age-lock`'s
by-hand round settled the whole of `docs/visual-spec/11-age-lock.md`'s check
list: the locked card, Connect wallet with the account shortened 4 + 4 in the
window's header, the real waiting steps, **UNLOCKED · 18+ VERIFIED** with **View
record ↗** opening the **request** anchor, the card locked again after a reload
with no connection requested on load, and a declined proof showing its own
message with no Try again and leaving **no audit anchor** after its request
anchor.

**Two passed checks this session, and their audit anchors were seen as they were
written.** The operator watched the server's own line —
`[voxel-guard/server] age audit anchor registered: transaction <tx> carries
audit record <hash>` — beside each of them:

| what                        | transaction    |
| --------------------------- | -------------- |
| `CCDVAA`, the first pass's  | `105055b4…3b5` |
| `CCDVAA`, the second pass's | `b1179716…678` |

**That settles the check owed since `age-anchor-visibility` on 2026-12-05.**
Until today that line was proven by test only; `docs/handoff/obligations.md`
carried "nobody has seen that labelled line beside a real audit anchor" and it
no longer does. The line is findable in scrollback, says which record the anchor
covers, and arrives after the page has already said passed — which is the whole
reason it was labelled.

**What was not captured on the day, and what the chain has since supplied.** The
two transactions above are as the operator reported them, shortened; in full
they are
`105055b46486a248f49e350e0d37ce0899b9de916430d4bdd86d4606a87af3b5` (11:29:05,
trust-log seq 77) and
`b11797164f2b0e23bd2325626d5ccf7f9e3346d560d6444ce55f7a2e02a54678` (11:30:47,
seq 78). The **request** anchors that preceded each pass, and the one the
declined check wrote, were not recorded on the day — **they were read off the
chain on 2026-12-08**, and the round's cost is now measured rather than
estimated.

The 11:28–11:36 window holds **four `CCDVRA` and two `CCDVAA`, six anchors at
5.485203 CCD each — 32.911218 CCD measured**, against the ~22 CCD this file
estimated. **The round accounts for only three of the four `CCDVRA`** — two
passes and the declined proof — so one of
`5fdcf0093895d913316fc506197ca45c316ecef8d6f7abc7c7524d8439fb877c` (11:29:35)
and `b4b590c70aff0e4d6f3f24c91df42c485694c327a1eb8339f097739534eaf2be`
(11:36:11) is the declined check's and the other is unexplained; see "What is on
chain, counted" above. Either way the round's own floor is **27.426015 CCD over
five anchors**.

**The ~22 CCD estimate was low because the ~4.43 rate was a 2026-12-04 rate**,
and a 2026-12-07 `CCDVRA` cost 5.485203 — about 24 % more. Across the whole of
2026-12-07 there were **eight age anchors costing 44.128818 CCD**. The whole
hashes are in the server's own index, `server/.age-anchors.jsonl`, and any of
them can be read back for nothing:

```
npm run preflight:anchor --workspace @voxel-guard/server -- <transaction>
```

**Still owed from this round**, and recorded in `handoff/obligations.md`: no
extension, an extension too old, another wallet window already open, an outage,
and the keyboard pass — plus the server's **`failed`** outcome, which is not
reachable by hand at all, for the reason the §4.3 section below gives.

## Age verification (researched 2026-12-03)

Every fact below was read from the current docs or from the installed package,
not from memory. Two of them have since been **confirmed against the real
chain and a real wallet** — see the by-hand section at the end of this file,
which supersedes the "nothing has been run yet" this section used to say.

- **Two proof generations, and the wallet decides which.** Read from
  `@concordium/verification-web-ui@0.2.1`'s own
  `dist/constants/walletconnect.constants.js`:
  `request_verifiable_presentation_v1` is the **Concordium ID app**,
  `request_verifiable_presentation` (V0, no anchor) is **Concordium Wallet
  (CryptoX)**. The **Concordium Wallet for Web** extension speaks both over its
  injected API — `requestVerifiablePresentation` and
  `requestVerifiablePresentationV1` — and switches testnet/mainnet in Network
  Settings.
- **We take V1 from the extension.** No WalletConnect, no project id, no phone.
  CryptoX has testnet deep-link schemes (`cryptoxtestnet`,
  `cryptox-wc-testnet`) and the ID app's registry entry has **no testnet
  variant**, so the ID app's testnet support is unconfirmed; the extension
  avoids the question entirely.
- **The whole V1 flow is already installed.** `@concordium/web-sdk@12.1.0`
  exports it from `@concordium/web-sdk/wasm` — loaded under Node 26.13.1 and
  confirmed present: `VerificationRequestV1` (`claimsBuilder`,
  `createSimpleContext`, `createAnchor`, `computeAnchorHash`, `decodeAnchor`,
  `verifyAnchor`), `VerifiablePresentationV1` (`verifyWithNode`, `verify`,
  `revealRequestedStatements`, `noRevealRequestedStatements`) and
  `VerificationAuditRecordV1` (`createChecked`, `createAnchor`, `verifyAnchor`).
  No new server dependency.
- **`createChecked` is the server's judgement**, in five steps: the contexts
  match, the presentation verifies against the node, every credential is
  `Active`, the request anchor is registered on chain, and the proven claims
  match the claims that were asked for.
- **Two `register-data` transactions per check.** The request anchor is CBOR
  `{type: 'CCDVRA', version: 1, hash: <32 bytes>, public?}`, written **before**
  the request reaches the wallet; the audit anchor is `CCDVAA`, written after a
  pass. Both carry a hash and no personal data. Estimated here at 5.8 CCD per
  register-data and so ~11.6 per check; **both numbers turned out wrong rather
  than merely high — an age anchor is cheaper than a record anchor, but its
  price moved.** On 2026-12-04 an age anchor cost ~4.43 and a passing check
  ~8.86; on 2026-12-07 a `CCDVRA` cost 5.485203 or 5.608800, so a passing check
  cost **10.970406 or 11.217600** — within a few per cent of the ~11.6 first
  estimated. An age anchor's CBOR is 61 bytes against the record anchor's 164.
  See the by-hand section at the end.
- **`createAndAnchor` and `registerAnchor` are not used.** Both read
  `getNextAccountNonce` and sign internally, outside the signing queue — the
  nonce race the queue exists to prevent. The anchors go out as bytes from
  `createAnchor()` through the existing queued submitter.
- **The wallet refuses a request whose anchor is not `Finalized`**, so the
  player waits for finalization (about 7 s, measured) before the wallet
  prompts.
- **`dob` is mandatory on every Individual ID**, ISO8601 `YYYYMMDD`, so a test
  identity carries one. On testnet the identity provider is a mock and the
  attributes are self-entered. Accounts created with the **legacy backup file**
  cannot generate ZK proofs at all.
- **The statement is a range proof, built by the SDK**: `addMinimumAge(18)`, so
  no date arithmetic of ours. Nothing is ever revealed.
- Testnet identity-provider DIDs are `did:ccd:testnet:idp:0` through `:3`;
  the testnet chain id is `ccd:4221332d34e1694168c2a0c0b3fd0f27`.
- **Not used, and why.** The hosted verifier
  `https://web3id-verifier.testnet.concordium.com/v0/verify` is live but **V0
  only**, and trusting it means trusting Concordium to verify. The
  `concordium/credential-verification-service` Docker image does V1 with
  anchors but **mounts an exported account private key** — a second key we do
  not need, since the SDK does the same work in our own process.
- **The one new dependency** is in the browser:
  `@concordium/browser-wallet-api-helpers@3.3.0`, whose peer range is
  `@concordium/web-sdk ^12.0.2` against our 12.1.0.
  `requestVerifiablePresentationV1` arrived in its 3.2.0.
- **The extension really does expose it — checked by hand on 2026-12-03.** In
  Chrome, against the installed Concordium Wallet for Web,
  `typeof window.concordium?.requestVerifiablePresentationV1` is `'function'`.
  This was the one fact the documentation could not settle, and it is now
  settled: the V1 entrypoint exists on the wallet a player actually has.
  **It is the presence of a function and not a round trip** — whether the
  extension answers a real anchored request with a usable presentation, from a
  real testnet identity, is still unproven and waits on the full by-hand round.

## The age check, put to a real wallet (2026-12-04, by hand)

First time a real Concordium wallet has been asked for a proof by this project.
**Two request anchors were spent getting here**, and the first was wasted — see
the finding below, which is the reason it was.

**What the extension showed, on the second attempt.** A "Proof of identity"
request from `localhost`, described as a zero-knowledge proof of **age 18 or
older**, shown only as a **date-of-birth range**. No birthdate, no account
address, and no other attribute. That is the thing the whole design rests on and
it is now observed rather than inferred. The request was cancelled on the page
without being approved, so no audit anchor was written and no proof was judged.

**The finding: an installed, able wallet still answers nothing until the site is
connected.** The first attempt recorded the request anchor, paid its fee, and
then waited for a prompt that never opened. The page reported "the wallet did
not answer"; the browser console showed no error at all. The cause was that
`localhost:5173` had never been connected to the wallet. Running
`window.concordium.requestAccounts()` by hand and approving returned an account,
after which the request opened normally.

Why it was not caught earlier: `requestVerifiablePresentationV1` being a
function says nothing about whether this origin may call it, and from the page's
side an unconnected wallet is indistinguishable from one that did not answer.

**What it cost and what changed.** One anchor's fee, about 5.8 CCD, for nothing.
The browser now connects **before** the server is asked to begin a check, so an
unconnected or declined wallet cannot cost an anchor; a declined connection is
reported as a connection declined and never as an age result. The server was not
touched — `getMostRecentlySelectedAccount` answers without prompting and
`requestAccounts` throws when declined, so both halves are browser-side.

## A real proof, refused by our own server (2026-12-04, by hand)

§4.2, attempt 1. **The first time a real wallet has built and approved a proof
for this project** — and it never reached the judge. The extension reported
"Proof of identity request successful"; `POST /age-check/finish` answered **413
Payload Too Large**. **One request anchor, about 5.8 CCD. No audit anchor, no
outcome, nothing unlocked.**

**The finding: the server's body cap was smaller than a real presentation.**
`readBody` capped every route at **4,096 bytes**, which is ample for the bodies
it was written for — one token address, one order reference, one session
reference — and was never a size anybody chose for a zero-knowledge proof. The
proof route inherited it. A `VerifiablePresentationV1` carries the echoed
request, the credential DIDs, the commitments and the range proof itself,
hex-encoded, and is larger than that.

**Why no test caught it.** Every stand-in presentation in the suite is a few
hundred bytes — the right _shape_ at the wrong _magnitude_, and magnitude was
the one property no case asserted. That is the transferable lesson: a stand-in
differing from the real thing only in size will pass everything and fail on the
first real attempt.

**What is known about the real size, and what is not.** Only that it exceeds
4,096 bytes. A 413 says the body passed the cap, not how far past it went. The
cap is now **65,536 bytes on `/age-check/finish` alone**, with every other route
left at 4,096 — reasoned from the protocol's structure with roughly an order of
magnitude of headroom, and bounded above by the fact that the body is buffered
before anything authenticates. **The real figure is still owed**: §4.2's retry
reports it from the browser's network panel, and a real size anywhere near
65,536 is a finding rather than a tidy-up.

**The browser was right.** The page showed "the server reported a problem" and
unlocked nothing — the correct reading of a 413, which says nothing whatever
about a player's age. Fixed server-side in `age-proof-body-limit`; the only
browser change is a test pinning 413 by name, because that answer arrives
through a catch-all branch rather than a case written for it.

**A second number the round pinned down.** The extension displayed the range's
late end as **`Dec 05 2008`**, with the minimum age at 18 and the check made on
2026-12-04. That is the bound being **exclusive**: a holder born 2008-12-04
meets 18, and one born 2008-12-05 does not. A date shown in a UI is ambiguous
between the last date that qualifies and the first that does not — one person on
one day — so it is now asserted against the displayed string rather than against
the SDK's source.

## The age check passed, end to end (2026-12-04, by hand)

§4.2, third attempt. **A real wallet's proof was judged by the server and the
gate unlocked** — the one thing `age-proof-browser` exists to demonstrate. The
page showed `step: passed — the server judged the proof and it holds` and
`age-restricted features: unlocked`.

**Trust-log entry 19**, `server-observed`: `age check — passed, anchor
d1cc708a…51ad, record 412173a0…2384`. No date of birth, no attribute value, no
address, no session reference. Chain `intact` at 19 entries, anchored up to 18.

**Both anchors, read back from the chain rather than from the server's claim:**

| what     | transaction                                                        | when         |
| -------- | ------------------------------------------------------------------ | ------------ |
| `CCDVRA` | `d1cc708a06a184ffa0d56a1d7b903644cf78b3e8fb90e5d0da8200a7c16951ad` | 20:11:50 UTC |
| `CCDVAA` | `79843c2e928181ad6975adcb942da37b4f06cef985c9ce95ff0ff9fbd90766db` | 20:12:04 UTC |

The audit anchor's hash is
`412173a070addee3a515a4a8e484420f03ced05dadd12b643153965e036c2384` — **exactly
entry 19's record hash**, which is the equality the whole audit trail claims. It
went out **14 s** after the request anchor. Both are 61-byte CBOR payloads,
524 NRG.

**The cost was wrong in this file, and on this day the real figure was lower.**
On **2026-12-04** an age anchor cost **~4.43 CCD**, not 5.8, so a **passing
check cost ~8.86 CCD** and a refusal ~4.43 — not the ~11.6 estimated above. The
5.8 figure was measured on the trust log's anchors, whose payload is 164 bytes
of JSON; an age anchor's CBOR is 61 bytes, and a register-data fee follows its
payload. The estimate was honest and the arithmetic was right; the per-anchor
input was from a different kind of anchor.

**That ~4.43 is a 2026-12-04 rate and not a constant** — corrected 2026-12-08.
By 2026-12-07 a `CCDVRA` cost 5.485203 or 5.608800, about 24 % more, putting a
passing check at **10.970406 or 11.217600**. Quoting ~8.86 for any later round
under-states it.

**Every age anchor so far, oldest first**, from the facilitator's account
history on testnet:

| when (UTC)     | type     | fee           | what it bought                       |
| -------------- | -------- | ------------- | ------------------------------------ |
| 19:03:34       | `CCDVRA` | 4.439430      | §4.1 attempt 1 — wasted, unconnected |
| 19:10:48       | `CCDVRA` | 4.439430      | §4.1 attempt 2 — the range observed  |
| 19:45:32       | `CCDVRA` | 4.421784      | §4.2 attempt 1 — the 413 finding     |
| 20:06:00       | `CCDVRA` | 4.426958      | §4.2 attempt 2 — the blocked prompt  |
| 20:11:50       | `CCDVRA` | 4.426958      | §4.2 attempt 3 — the pass            |
| 20:12:04       | `CCDVAA` | 4.426958      | the audit anchor for that pass       |
| **six, total** |          | **26.581518** |                                      |

**Not captured: the presentation's size.** The network panel was not read before
the request was gone, so `age-proof-body-limit`'s 65,536-byte cap still rests on
a lower bound of 4,096 rather than a measurement. Owed, and cheapest to take on
§4.3's pass-confirming check.

### The server wrote the audit anchor and told nobody where to look

The operator watched `dev:server` and saw no transaction hash. The anchor had
gone out correctly, 14 s later. Three things combine, and none is a bug on its
own:

1. `age-anchoring.ts:81` prints `an age check was anchored: <transaction>`
   through a sink wired to **`console.error`** (`index.ts:117`) — one unprefixed
   line on **stderr**, indistinguishable at a glance from an error.
2. It is printed **after the submission returns**, which here was 14 s after the
   page already said `passed`. By then nobody is watching that terminal.
3. **Nothing else names it.** Entry 19's `anchor` field is the _request_ anchor
   (`age-proof.ts:419`), the `AgeOutcome` carries the same, and
   `.anchors.jsonl` indexes only the record's own anchors. The scrollback line
   is the single pointer — which `age-anchoring.ts:78` already admitted in a
   comment, pointing at `obligations.md`.

So it is a reporting gap rather than a failure, and it was found by reading the
chain. Options and a recommendation are in `obligations.md`; **nothing has been
built** — see §4.2b.

### A second finding: the wallet would not open a second window

Before the pass, the previous attempt's extension window was still open showing
its own success. The extension then threw `Another prompt is already open` for
everything asked next. The console said so; the page said only "the wallet did
not answer the request to connect" — true, and leaving the player with the
remedy visible on screen and no reason to think closing it would help.

Fixed browser-side in §4.2a: `prompt-open` is now its own answer on both the
connect and the proof path, and the player is told to close the open window.

**The 20:06:00 anchor, and why it was spent.** The chain shows a request anchor
for that episode even though the page reported a connection failure, and a
blocked `connect` cannot spend — `begin` comes after it. **The operator's best
recollection, recorded as such and not as a confirmed sequence: two presses
after a restart.** The first got past connecting, anchored, and was then blocked
at the **proof** prompt — which is the anchor on chain. The second was blocked
at **connect** and spent nothing, and is the one whose message was remembered.
That fits both the chain and what was seen, and it is consistent with §4.2a's
two paths needing separate handling rather than one.

## The refusal, and reading it all back (2026-12-04, by hand)

§4.3 and §4.4, the end of the by-hand round.

**The refusal did not reach the server, and that is the finding.** With
`AGE_MINIMUM_YEARS=120` the extension showed `120 years or older` **in red**,
said `One or more attributes do not meet the requirements from the verifier`,
and offered **Reject only** — no approve control. **The wallet refused before
any proof existed**, so nothing was submitted, nothing was judged, and
`createChecked` was never reached. The request anchor was still written and
paid for: `7a250b26…`, 4.435477 CCD, with **no audit anchor after it**.

So the server's `failed` path is still proven only by stand-ins, and no setting
could have fixed that: **any age a holder cannot meet is an age the wallet can
see they cannot meet.** Recorded as a named gap in `handoff/obligations.md`,
with the cheapest honest way to close it — submit one check's proof against
another check's session.

**The restore, confirmed by a full pass rather than a begin.** Back at
`AGE_MINIMUM_YEARS=18` the wallet showed `18 years or older` with the range
ending **Dec 05 2008** — the same exclusive bound §4.2 pinned, which is
independent evidence the restore took. The check passed and the feature
unlocked. **A real proof is `Content-Length` 6,377 bytes**, so
`age-proof-body-limit`'s 65,536-byte cap is **~10×** a real proof and the old
4,096 was short by about 56%.

**§4.4, read back from the file and the chain rather than from the server:**

- **The record holds together**: 20 entries, `prev` chaining intact throughout,
  entry 1's `prev` sixty-four zeros.
- **Both age entries are `server-observed`**, at positions 19 and 20, and their
  payloads carry exactly four keys — `kind`, `outcome`, `anchorTransaction`,
  `recordHash`. **No date of birth, no eight-digit date anywhere, no attribute
  value, no account address, no session reference.** The only subject-adjacent
  word in either is `passed`.
- **The audit anchor matches**:
  `0af95df827233a66e767390c7a953addb0f7c25df5f7c1fa85175424a6037f70` is a
  `CCDVAA` carrying `d6c86cf830754f2205bae19ec9cdaaf2e40799109e9b754bbe13dfea4c647304`
  — **exactly** entry 20's record hash.
- **`3281a4abaf27e6b4c123522ba76c6168d6c67cabb4f70a5cc661aa4d236e11cb` is a
  `CCDVRA`**, carrying
  `0bc2376c4c091e9a614dedcbb943daa8fb315924eeca51ca3bc5ecf4546fb65d` — a
  different hash, and a **payload** hash rather than a transaction, which is why
  it never resolves on an explorer. Both forms were shortened here until
  2026-12-08. The record hash appears **only** in the audit anchor, which is the
  shape the design intends and is worth stating because the two are easily
  conflated.

**The request→audit gap was 72 s, against 14 s on §4.2.** Nothing depends on
it — the audit anchor submits and does not wait for finalisation — and the
variance is block inclusion plus the shared signing queue. It is recorded
because it bears directly on `age-anchor-visibility`: an operator who learned to
wait 14 s would conclude nothing was written.

## Every age anchor, and what the round cost

Nine `register-data` transactions on 2026-12-04, all v1, 61 bytes, 524 NRG,
read off the facilitator's account history.

| UTC      | type     | fee CCD  | bought                               |
| -------- | -------- | -------- | ------------------------------------ |
| 19:03:34 | `CCDVRA` | 4.439430 | §4.1 — wasted, wallet unconnected    |
| 19:10:48 | `CCDVRA` | 4.439430 | §4.1 — the range observed            |
| 19:45:32 | `CCDVRA` | 4.421784 | §4.2 — the 413 body-limit finding    |
| 20:06:00 | `CCDVRA` | 4.426958 | §4.2 — the blocked-prompt finding    |
| 20:11:50 | `CCDVRA` | 4.426958 | §4.2 — the first pass                |
| 20:12:04 | `CCDVAA` | 4.426958 | §4.2 — its audit anchor              |
| 20:43:22 | `CCDVRA` | 4.435477 | §4.3 — the refusal, no audit follows |
| 20:46:34 | `CCDVRA` | 4.435477 | §4.3 — the confirming pass           |
| 20:47:46 | `CCDVAA` | 4.435477 | §4.3 — its audit anchor              |

**Seven `CCDVRA`, two `CCDVAA`, 39.887949 CCD, mean 4.431994 per anchor.**
Five request anchors have no audit anchor after them — four findings and one
refusal — which is exactly what a check that did not pass looks like from the
chain alone, and is itself a readable fact about this account's history.

**So, on 2026-12-04: ~4.43 CCD per anchor, ~8.86 per passing check, ~4.43 per
refusal** — nine anchors, 39.887949 CCD, mean 4.431994, so twice the mean is
8.863988 and the ~8.85 and ~8.87 this file quoted in two places were both
roundings of it. The ~5.8 and ~11.6 it carried before the round were honest
estimates taken from the trust log's larger JSON anchors; an age anchor's CBOR
is 61 bytes.

**These are that day's rates.** The 2026-12-07 anchors cost 5.485203 and
5.608800, so a passing check cost 10.970406 or 11.217600 — see the correction
above and "What is on chain, counted" at the top of this file.

## Reading an audit anchor back, by hand and for nothing

`age-anchor-visibility`, 2026-12-05. `preflight:anchor` now resolves any
transaction it is handed, which is the way back from a bare hash to the audit
record it covers:

```
npm run preflight:anchor --workspace @voxel-guard/server -- <transaction>
```

Run against the real chain on 2026-12-05, **spending nothing** — the fee
account read `19896.854871 CCD` before the first run and after the last:

| transaction     | what it said                                                       |
| --------------- | ------------------------------------------------------------------ |
| `79843c2e…66db` | an age audit anchor, version 1                                     |
| ↳ covers        | `412173a070addee3a515a4a8e484420f03ced05dadd12b643153965e036c2384` |
| `0af95df8…7f70` | an age audit anchor, version 1                                     |
| ↳ covers        | `d6c86cf830754f2205bae19ec9cdaaf2e40799109e9b754bbe13dfea4c647304` |
| `d1cc708a…51ad` | an age request anchor, not an audit anchor                         |
| `53576190…58c7` | not a registration of data at all                                  |
| `0000…0000`     | the chain has no record of that transaction                        |

The first is **exactly entry 19's record hash** and the second **exactly entry
20's** — the same equality §4.2 and §4.3 established by reading the account's
history by eye, now answered by a command. The request anchor and the EUDemo
payment are named for what they are rather than reported as audit anchors,
which matters because the two anchor kinds are easily conflated.

**One finding, bought for free.** The all-zero hash first reported
`COULD NOT BE READ — is the node reachable?` while the node was answering
perfectly. The node returns an `RpcError` whose `code` is the **string**
`'NOT_FOUND'`, not `@grpc/grpc-js`'s numeric `status` — the two are
indistinguishable in the types, and comparing against the numeric one silently
never matches. A hash the chain never saw is now told from a node that cannot
be reached, because sending an operator to check a healthy node is the wrong
answer. `registered` in `anchor-node.ts` is left as it was: for the record's
anchors a throw is something to retry under a deadline, and changing that to
suit a script would be the wrong trade.

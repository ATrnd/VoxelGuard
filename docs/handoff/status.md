# Status

The game core is complete as pure logic, a runtime drives it, and **a whole
round has been played by hand, ending in a real report the player viewed and
downloaded**: verification asks the Concordium agent registry, payment moves
real testnet EUDemo over x402 to the agent's own on-chain wallet confirmed by
re-reading the chain, and the report the agent produced for that payment came
back through the server to the browser. **The server now keeps a hash-chained
record of everything it witnesses**, readable in the harness and provably
breakable by hand. No player-facing UI.

## Capabilities

**21 capabilities, 287 requirements.** Each one's requirements live in
`openspec/specs/<name>/spec.md` — read those, not a summary of them.

| capability           | reqs | what it owns                                              |
| -------------------- | ---- | --------------------------------------------------------- |
| `round-progression`  | 23   | what may happen when; the core rules                      |
| `trust-log`          | 17   | what the server witnessed, chained so an edit shows       |
| `server-runtime`     | 43   | where the server listens, configured, and its routes      |
| `round-runtime`      | 25   | the player's actions, guards, findings, unresolved        |
| `dev-round-page`     | 25   | the harness: a round played by hand, and only in dev      |
| `x402-payment`       | 15   | how EUDemo is priced, paid, and confirmed on chain        |
| `agent-badge-check`  | 13   | what the registry is asked, what each answer means        |
| `age-proof`          | 10   | a player's age proved, nothing disclosed, who decides     |
| `age-gate`           | 8    | what a locked feature is; an unlock earned, never claimed |
| `agent-verification` | 12   | an outage is never a verdict; a verdict says why          |
| `game-events`        | 11   | the fifteen events, recordable by construction            |
| `orders`             | 11   | a payment's promise, outliving its round                  |
| `merchant-agent`     | 9    | the selling agent as its own party: price, payment, one   |
| `agent-identity`     | 9    | who an agent is; the one reveal operation                 |
| `market-data-report` | 8    | what is sold: chain figures, both forms, the AI summary   |
| `fake-services`      | 6    | deterministic stand-ins, never in production              |
| `payment`            | 5    | only a verified-legit agent can be paid; three outcomes   |
| `shared-types`       | 14   | the vocabulary the browser and the server share           |
| `delivery`           | 4    | opaque reference, view and download                       |
| `trust-anchor`       | 15   | the record's head on chain, where its holder cannot edit  |
| `round-steps`        | 4    | the six-step journey                                      |

## Tests

1630 (448 web, 886 server, 276 agent, 20 registry), plus 11 read-only live
checks run by hand per workspace (`npm run test:network --workspace …`,
excluded from `npm run check`) and **2 that spend real EUDemo**, gated again
behind `VG_ALLOW_LIVE_PAYMENT=yes`. The agent's live checks sit behind that
same gate but spend nothing; the one that calls the Anthropic API needs
`VG_ALLOW_LIVE_SUMMARY=yes` too.

## The age check: a real wallet has now been asked

`age-proof-unlock` is archived and built the **server half**: the claims a
wallet is asked for (one range over date of birth, nothing disclosed), the
request anchored to Concordium before any wallet sees it, the judgement by
`VerificationAuditRecordV1.createChecked`, the audit anchor after a pass, the
server-observed log entry, the session gate with its expiry and its cap, and
three routes. Nothing in that change ever signed or spent anything.

`age-proof-browser` is **active and part way through its by-hand round**. The
browser half is built; §4.0 and §4.1 have been run by hand.

**What a real wallet has now shown.** The extension accepts an anchored V1
request and renders it as a zero-knowledge proof of age — a **date-of-birth
range only**, with no birthdate, no account address and no other attribute.
That was the claim the whole design rests on and it is now observed rather than
inferred.

**What is still not demonstrated**, and worth being exact about: **no proof has
been approved, so none has been judged.** The server's five checks, the audit
anchor, the log entry and the unlock have still only met stand-ins. §4.2 is the
first task that will put a real proof through them, and it spends about 11.6
CCD.

**§4.1a is the finding the round paid for.** An installed, able wallet answers
nothing at all until the site has been connected — the first attempt recorded
an anchor, paid its fee, and waited for a prompt that never opened. The browser
now connects before the server is asked to begin, so an unconnected or declined
wallet cannot cost an anchor. The server was right and was not touched. About
11.6 CCD has been spent so far, on two request anchors, one of them wasted.

## Archived changes

**21 archived**, in `openspec/changes/archive/` — the dated directories there
are the record of what was built and why. The most recent,
`2026-12-04-age-proof-unlock`, is described above: two new capabilities,
`age-proof` and `age-gate`, and 39 new requirements across seven.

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

## Active change

**None.** `unique-order-refs` was archived on 2026-12-02 with five new
requirements promoted across two capabilities. Next up is
`browser-reported-log` — see `handoff/next.md`.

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

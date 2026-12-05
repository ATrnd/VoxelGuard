# Status

The game core is complete as pure logic, a runtime drives it, and **a whole
round has been played by hand, ending in a real report the player viewed and
downloaded**: verification asks the Concordium agent registry, payment moves
real testnet EUDemo over x402 to the agent's own on-chain wallet confirmed by
re-reading the chain, and the report the agent produced for that payment came
back through the server to the browser. **The server now keeps a hash-chained
record of everything it witnesses**, readable in the harness and provably
breakable by hand. **The first player-facing page now exists and has been seen
in a browser** — a lit floor on a dark stage, with nothing standing on it yet.
The active change, `game-torii`, puts the gate on it; it is proposed and
approved and **not yet applied**.

## Capabilities

**23 capabilities, 323 requirements.** Each one's requirements live in
`openspec/specs/<name>/spec.md` — read those, not a summary of them.

| capability           | reqs | what it owns                                                    |
| -------------------- | ---- | --------------------------------------------------------------- |
| `round-progression`  | 23   | what may happen when; the core rules                            |
| `trust-log`          | 17   | what the server witnessed, chained so an edit shows             |
| `server-runtime`     | 49   | where the server listens, configured, and its routes            |
| `round-runtime`      | 25   | the player's actions, guards, findings, unresolved              |
| `dev-round-page`     | 29   | the harness: a round played by hand, and only in dev            |
| `x402-payment`       | 15   | how EUDemo is priced, paid, and confirmed on chain              |
| `agent-badge-check`  | 13   | what the registry is asked, what each answer means              |
| `age-proof`          | 18   | a player's age proved, nothing disclosed, who decides           |
| `age-gate`           | 8    | what a locked feature is; an unlock earned, never claimed       |
| `agent-verification` | 12   | an outage is never a verdict; a verdict says why                |
| `game-events`        | 11   | the fifteen events, recordable by construction                  |
| `orders`             | 11   | a payment's promise, outliving its round                        |
| `merchant-agent`     | 9    | the selling agent as its own party: price, payment, one         |
| `agent-identity`     | 9    | who an agent is; the one reveal operation                       |
| `market-data-report` | 8    | what is sold: chain figures, both forms, the AI summary         |
| `fake-services`      | 6    | deterministic stand-ins, never in production                    |
| `game-scene`         | 11   | the player's view: the stage, the camera, its limits, the floor |
| `payment`            | 5    | only a verified-legit agent can be paid; three outcomes         |
| `shared-types`       | 14   | the vocabulary the browser and the server share                 |
| `delivery`           | 4    | opaque reference, view and download                             |
| `trust-anchor`       | 15   | the record's head on chain, where its holder cannot edit        |
| `round-steps`        | 4    | the six-step journey                                            |
| `wallet-connection`  | 7    | asking a real wallet; five ways it says no, none an age         |

## Tests

1950 (731 web, 923 server, 276 agent, 20 registry), plus 11 read-only live
checks run by hand per workspace (`npm run test:network --workspace …`,
excluded from `npm run check`) and **2 that spend real EUDemo**, gated again
behind `VG_ALLOW_LIVE_PAYMENT=yes`. The agent's live checks sit behind that
same gate but spend nothing; the one that calls the Anthropic API needs
`VG_ALLOW_LIVE_SUMMARY=yes` too.

## The active change: `game-torii`, proposed and not yet applied

**Proposed, approved, nothing built.** No file under `web/` has changed for it.
Two commits carry it:

- **8cee447** — `docs/visual-spec/03-torii-gate.md` and
  `docs/visual-spec/data/03-torii-boxes.json`, the gate's 233 boxes (225 lit,
  8 lights, 12 materials, 51 plaque boxes tilted −0.105 rad about (0, 352, 36)).
  That commit also added `docs/visual-spec/data/` to `.prettierignore`: the
  brief's first decision keeps a copy of the data inside `web/src/assets/` and
  ties a byte-for-byte test to it, and prettier would rewrite 39,187 bytes into
  34,655 without changing a value.
- **107ce60** — the proposal, design, spec delta and 22 tasks over six
  sections. `openspec validate game-torii --strict` passes, as do
  `--changes --strict` and `--specs --strict`.

**It is the first change to MODIFY a requirement rather than only add.**
`game-scene`'s `Lighting` carries a scenario reading _"GIVEN nothing in this
change switches the hover light on … nothing in the scene turns it on by
itself"_, written when the light was built with no caller. `game-torii` adds
the caller, so the GIVEN and half the THEN stop being true. The rewrite keeps
"built dark" and replaces the no-caller clause with the brief's decision 5: the
pointer on a free gate is the only thing that asks for it. Worth knowing before
the next one — **OpenSpec refuses a MODIFIED block that drops a scenario, and
renaming a scenario reads as dropping it**, so the heading stays byte-identical
and only the bullets change.

Three findings from the installed three@0.187 are recorded in the change's
`design.md`: `colorspace_fragment` still exists and still works for a
`ShaderMaterial` but not a `RawShaderMaterial`; `resolveJsonModule` is not set
anywhere in the repo and the box data is the first `.json` import; and
`OrbitControls` neither swallows pointer events nor touches the cursor unless
its `cursorStyle` is set to `'grab'`.

**Section 6 is a by-hand round, and it is where the backlog is cleared.** It
takes the gate's own checks — framing, front and side, light direction, glow
colours, hover, click, the portal's motion — and with them everything owed from
the two changes before it: the 115° look-up limit, resize, one more pan at the
limits, the grid's rim from straight above at distance 400, and the #296348
line-pixel reading. `handoff/obligations.md` is the list.

## The game page: the stage is up, and empty on purpose

`game-scene` is built and was **checked by hand in a browser on 2026-12-05**.
It is the scene half of the real game page: a full-window renderer on flat
#14171f, the camera at `(34, 22, 86)` looking at `(0, 13, 14)` with a 40°
vertical field of view, free orbit with hard limits, and the light rig. Every
value comes from `docs/visual-spec/01-scene-camera-lighting.md`, the first
brief to land; nothing visual was guessed, and where the brief stops, the work
stops.

**There is a floor now.** `game-grid` followed on the same day, built from
`docs/visual-spec/02-grid.md`: one flat plane with a custom unlit shader —
lines every 47⅓ voxels in #3ee07a at brightness 0.25, a halo, a glow pool at
the gate centre, and a wavy edge fading into the background. It was seen in a
browser and matches `02-grid-start.png`. The grid is static by decision: it
does not drift, and nothing in the frame loop touches it.

**A player sees a lit floor and nothing standing on it, and that is correct.**
The torii gate, the portal, the robots, the service window and every panel —
the roadmap bar included — are out of both briefs' scope and each wait for a
brief of their own.

**What the by-hand check settled**: flat #14171f with no scroll bars and no
error from our own code, the start pose exact to the brief's own numbers
(distance 80.1, polar 83.6°), zoom stopping dead at 20 and 400, the camera's
height floor holding at y 1.0, straight down at 0°, the focus point stopping
60 units out, and both the harness and the ordinary page untouched.

**What it could not settle, with nothing in frame**: framing against
`01-first-load.png`, light direction, glow colours, the 115° look-up limit and
resize — the brief defers the first three itself. **The floor has since made
two of those five checkable**, because there is finally something in frame
with proportions to judge them by: resize, and the look-up limit. The other
three still wait for the gate. All of it is in `handoff/obligations.md`.

**It found one real bug.** The focus point's clamp ran before
`controls.update()`, which is what applies the player's pan, so each frame
rendered and reported from just outside the limit — y 67.5 against 67.2, a pan
radius of 60.1 against 60 — and snapped back a frame later. The frame is now a
named function over a small port, with the angle limit set before the
controls' step and the focus point pulled back after it, and seven tests hold
the order and all three observed overshoots. The corrected numbers have not
been watched in a browser yet.

The page is `game.html`; the root URL still opens the ordinary page and the
harness still lives behind `?dev-round`. **Before the video that has to swap
over** — recorded in `handoff/next.md`.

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

**26 archived**, in `openspec/changes/archive/` — the dated directories there
are the record of what was built and why. The most recent three are all
2026-12-05: `game-grid`, `game-scene` and, before them,
`age-anchor-visibility`, server-only and spending nothing: the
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

**`game-torii`, proposed and not yet applied** — described at the top of this
file. `age-anchor-visibility` was archived on 2026-12-05 along with
`game-scene` and `game-grid`, and `age-proof-browser` and
`age-proof-body-limit` on 2026-12-04.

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

After `game-torii`, `handoff/next.md` has the order.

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

Development-only tooling; loaded by `dev-page.ts` — the harness's own page root
— only when `import.meta.env.DEV`, and proven absent from the production build.
Nothing but that one entry file may import this layer, which is what keeps a
stand-in service out of what players receive, and what keeps the game page at
the root URL from reaching in here at all.

## The round harness

A page for playing a whole round by hand against the stand-in services.

```
npm run dev:web
# then open the harness's own page, with the marker appended:
http://localhost:5173/dev.html?dev-round
```

The dev server is **pinned to 5173** with `strictPort`, so a busy port fails at
startup rather than quietly moving — the server allows exactly one browser
origin, and a silent move would break verification with CORS as the only clue.
Free the port rather than looking for another address.

Without `?dev-round` the page is empty; the harness only appears when it is
asked for. The root URL is the game page, and `?dev-round` on it does nothing
at all — there is no code on that page that reads it.

What it offers: a cast (which agents arrive, what each turns out to be when
verified, whether payments or deliveries fail, whether answers are held back), a
control for every action the runtime exposes, plain-text readouts of the step,
the agents, the orders and what is in flight, and a running list of everything
accepted, rejected or refused with its reason.

Two ways to start over, which are not the same thing: **request a round** again
begins the next round and keeps the orders, because an order outlives its round;
**reset** throws the runtime away and starts clean.

With **hold answers** on, a verification, payment or delivery waits until
**release** is pressed, and each release frees only what is waiting at that
moment — so the steps can be watched one at a time.

### Proving an age against the real server and a real wallet

**This spends real CCD, about 8.85 per passing check and 4.43 per refusal**,
from the server's facilitator account: a request anchor before your wallet is
asked, and an audit anchor after a pass. **Measured** over six anchors on
2026-12-04 at ~4.43 CCD each — an earlier estimate of 11.6 per check was based
on the trust log's larger anchors. A session is judged once, so **every retry is
a new check and a new fee**. Nothing in `npm run check` can reach any of this.

Two things are yours to have before starting, and neither is the repo's:

1. **The Concordium Wallet for Web extension**, on testnet, with a testnet
   identity whose date of birth is at least `AGE_MINIMUM_YEARS` ago. On testnet
   the identity provider is a mock and the attributes are self-entered, so this
   is a form to fill in rather than a document to produce.
2. **A funded facilitator.** The balance is visible on any explorer; the address
   is in `docs/handoff/concordium.md`.

With `npm run dev:server` and `npm run dev:web` running, open the harness and
find **the age check**.

- **open the age check** — starts the proof library downloading, which is
  several megabytes and is why it is a separate press. It **begins no session
  and spends nothing**: a visitor who opens this and walks away has cost the
  facilitator nothing.
- **prove my age** — runs the whole check. You will see four named waits, in
  order, and never a blank panel:
  1. _preparing the check_ — the proof library, usually already there.
  2. _recording the request on chain_ — **several seconds.** This is the chain,
     not the page: the wallet refuses a request whose anchor is not final, so
     the server waits for it. This is the step that looks like a hang if you do
     not know what it is.
  3. _waiting for your wallet_ — approve or decline in the extension.
  4. _checking the proof_ — the server judging it.
- **cancel** — offered at every step **before the proof is sent**, and not
  after. Cancelling abandons the session, which the server lets expire on its
  own. It does **not** undo a request anchor that has already been written: that
  transaction and its fee are on the chain for good, and the panel says so
  rather than implying you got the fee back.

Afterwards, **age-restricted features** shows `locked` or `unlocked` — asked of
the server each time rather than worked out from the outcome, so a restarted
server correctly shows everything locked again.

What a result means:

- **passed** — the server verified the proof. The feature unlocks.
- **failed** — the proof did not hold, or the holder is not old enough.
- **could not be checked** — the chain could not be asked. **Not** a statement
  about your age, and worth trying again.
- **no wallet / wallet too old / declined** — none of these is an age check
  result at all, and each says its own thing. Nothing is spent for the first
  two, because the wallet is asked what it can do before the server is asked
  for anything.
- **the wallet already has a window open** — the extension will not show a
  second prompt while one is open, including one left showing a previous
  check's success. **Close the Concordium Wallet window and press again.** Found
  by hand on 2026-12-04, when it cost an anchor and the page could only say the
  wallet had not answered. Caught during connecting it costs nothing; caught at
  the proof prompt the request anchor is already spent, and the panel says so.

### Verifying against the real server

With `npm run dev:server` running, tick **verify against the real server** and
verification is answered by the Concordium agent registry instead of the
stand-in. Delivery stays stood in, so a whole round still completes; payment
follows the switch below.

Changing the switch starts a fresh session, as every cast change does.

**Against the real server the claimed token decides the verdict**, not the
cast's role — the answer comes from the chain. Each cast member claims its own:
`agent-legit` claims token 1309's address and passes as legit; `agent-villain`
claims 1484's, whose card no longer hashes to the chain, and fails as a villain;
`agent-stranger` claims nothing and fails as a stranger.

`agent-outage` is the awkward one. An outage is a property of the service, not
of an agent, so no token can truly stage one — and it cannot claim _nothing_,
because the stand-ins treat an absent token as deciding the matter, which would
cost the harness its outage role. So it claims a deliberately invalid address:
the registry cannot make sense of it and no verdict comes back, which reads as
`check-unavailable` on both paths. **To see a genuine outage, stop the server.**

If the server is not running, verification reads `check-unavailable` and the
agent is not branded — an outage is never a verdict. A `BAD REQUEST` line in the
activity list means the browser sent something the endpoint refused; the console
says what.

### A payment that comes back pending

Tick **payments come back pending** and the stand-in answers every payment as
submitted-but-not-confirmed. Nothing is announced as a failure, no order is
created yet, and the payment appears under **unresolved payments** with its
reference — press **resolve** to ask again.

With the stand-in, resolving reports the payment as settled: the order appears,
the delivery that follows a payment begins, and the round reaches a collected
delivery. That is the path a real pending payment would take.

**Stand-in only.** A real pending payment needs a confirmation that times out,
which a testnet will not do on request, so with **pay for real** on this switch
does nothing. It exists because the alternative is never exercising the path.

Why it matters: a pending payment used to be reported as a failure, and a
failure carries no order — so a player could pay and have nothing to show for
it. An unresolved payment is money that may have moved, so it is kept until the
chain settles the question.

### Paying for real

**This spends real testnet EUDemo.** Tick **pay for real** and the payment is
made by the server over x402 instead of by the stand-in: 0.25 EUDemo moves from
the player's account to the agent's own on-chain payment wallet, and the server
confirms it by reading the chain.

It needs the server's four paying settings in `.env` — see `.env.example` for
the names. Without them the server refuses to start and says which are missing.

**Pay for real requires verify for real**, and the two switches move together:
ticking payment on turns verification on, and turning verification off turns
payment off. The reason is that the server establishes the agent's verdict
_again_ before it pays, so paying for real while verifying against a stand-in
would mean the round and the money disagreed about who the agent is. The
session refuses that combination outright rather than quietly picking one.

Only the legit agent can be paid: the server verifies the claimed token itself,
so the villain and the stranger are refused with a reason, whatever the cast
says. The price, the per-payment cap and the payment ledger are the server's and
this switch does not touch them.

An order can only be paid once. The ledger survives a restart, so paying the
same order again is refused — start a new round for a new order.

**Order references are unique across sessions**, so the first paid press is
the one that pays. They look like `ord-20261202-143055-a7k3m9x2qp`: a UTC stamp
so a reference is legible beside a ledger line or a log entry, and ten random
characters that are what actually make it unique.

This was not always true. A per-session counter named every session's orders
`order-1`, `order-2`, `order-3` again, and the ledger — which refuses an order
it has already settled — refused the first paid press of every round. The waste
grew by one press per round until `unique-order-refs` fixed it.

The harness tests still name `order-1`, because they are handed a counting
generator through `mountDevRoundPage`. That is deliberate and is explained in
that change's `design.md`; one test uses the real generator so the page cannot
come to depend on a reference being short or numbered.

### Collecting the real report

Tick **collect the real report from the server** and the delivery is collected
from the server instead of the stand-in, so the round ends in the report the
agent actually produced. **It spends nothing of its own** — the report was
bought when the order was paid for, and this only decides who is asked to hand
it over.

It needs **pay for real**, which needs **verify for real**, so the three
switches move together: ticking this one turns both on, and turning either off
turns this one off. The reason is plainer than the payment coupling — the
server can only deliver an order it actually bought, so collecting for real
after a stood-in payment would ask about an order the server has never heard of
and fail every time. The session refuses that combination outright rather than
presenting a misconfiguration as a delivery failure.

**Change switches before you start a round, not during one.** Toggling any of
them builds a fresh session, which resets the order counter.

### Viewing and downloading a delivered report

An order the runtime reports a delivery for gets two extra controls:

- **view report** fetches the readable form at the handle the runtime gave and
  shows it as plain text under the readout. Unrendered on purpose: this page
  has no markdown renderer and no stylesheet, and a truncation is visible in
  plain text where it would hide inside a rendered heading.
- **download report** is an ordinary link at the handle, so the browser does
  the saving. The server's `content-disposition` names the file
  `voxel-guard-report-<order>.json`.

Neither appears for an order that is unpaid, awaiting delivery or failed —
there is no delivery to offer, which is not the page deciding anything. Both
stay after the order is collected. A delivery that failed says why and still
offers **retry delivery**.

The handles are opaque to the page: the server answers where each form is
relative to itself, the service layer resolves that against the server's
address, and the page simply opens what it was handed.

### The log, and proving it can be broken

The server writes down what it witnessed — each verification with its checks,
each payment, each delivery kept or served or refused — in a hash-chained
record at `server/.log.jsonl`, one JSON object per line. Every entry carries its
position, its source, and the hash of the entry before it. Nothing in the
browser writes to it; the harness only reads it.

Press **refresh the log** to read it. The readout lists each entry and says
whether the chain holds together. It is read on demand rather than on arrival,
because every cast switch rebuilds the session and reading there would send a
request per toggle.

**What "intact" means, and what it does not.** It means the entries are
consistent with one another. It is _not_ a claim that they are the entries that
were written: anyone who can edit the file can edit one entry and rehash every
entry after it, and the readout will still say intact. Closing that needs the
latest hash kept somewhere its holder cannot rewrite, which is the `log-anchor`
change. Until then, read an intact verdict as "nothing careless has happened to
this file".

To see the chain catch a tamper, do it yourself. **Back the file up first** —
the record is append-only and the server will not repair it:

```
cp server/.log.jsonl server/.log.jsonl.bak
```

Then, with the server stopped so an append cannot race the edit:

| edit `server/.log.jsonl`                               | restart, press **refresh the log**                      |
| ------------------------------------------------------ | ------------------------------------------------------- |
| change `claimedToken` inside the first entry's payload | `BROKEN at entry 1: contents-do-not-match-hash`         |
| change an entry's `"source"` to `browser-reported`     | the same, at that entry — provenance is inside the hash |
| delete a whole line in the middle                      | `BROKEN at entry 3: position-missing`                   |
| `cp server/.log.jsonl.bak server/.log.jsonl`           | intact again, with the full count                       |

A removal and a reordering give the same answer, and that is deliberate: at the
first break they are the same evidence, because the position is part of what is
hashed. See `openspec/changes/archive/*-hash-chain-log/design.md`.

One ordering surprises people and is correct: **a delivery recorded as `kept`
appears before the payment that bought it.** Keeping the report happens inside
`/pay`, and the payment's own entry is written after the answer has gone out —
so that is the order the server genuinely witnessed them in.

## The anchor

Beside the log readout is **anchor the record now**, and a line saying what the
chain says about the record. Anchoring writes the record's latest hash to
Concordium in a `register-data` transaction, signed by the facilitator account
— so it **spends a real CCD fee** each time. An anchor is also written on its
own after every paid order.

The standing is one of four, and they say different things:

| it says                             | it means                                                                             |
| ----------------------------------- | ------------------------------------------------------------------------------------ |
| `nothing is anchored`               | the record has never been written to the chain, so it is only as good as the file    |
| `anchored up to entry N`            | the entries up to N are the ones that were written; it also counts what came after   |
| `CONTRADICTED at entry N`           | the chain holds a different hash there — this is **not** the record that was written |
| `the anchor could not be confirmed` | the node could not be asked; nothing either way is claimed                           |

Two things worth knowing:

- **An anchor only covers its own prefix.** The standing counts the entries
  written since, and those are not covered. A paid order's `served` entry is
  written _after_ the automatic anchor, so pressing the control is what pins
  the tail.
- **`intact` and `CONTRADICTED` appear together** when a record has been
  rewritten and rehashed throughout. That pairing is the whole point of the
  anchor: the entries agree with each other and are still not the entries that
  were written. While nothing is anchored, the verdict keeps saying so in those
  words.

### Reading an anchor back by hand

The anchored bytes are UTF-8 JSON, 167 bytes at most, and carry **no order
reference and no address** — a version, a position and two hashes:

```json
{ "v": 1, "seq": 42, "hash": "<the entry's hash>", "prev": "<the previous anchor's transaction>" }
```

To check one yourself, take the transaction the readout names and open
`https://ccdexplorer.io/testnet/transaction/<transaction>`. The registered data
is shown as hex; decode it and compare `hash` with the `hash` field of entry
`seq` in `server/.log.jsonl`. They must be equal — that equality is the whole
claim.

`prev` is what makes the anchors findable. The server keeps an index at
`server/.anchors.jsonl`, but that file is a convenience its holder could edit or
delete; each anchor naming the one before it means **any single transaction
hash walks a reader back to the first anchor with nothing but a node**. Delete
the index and you lose the index, not the anchors.

### Two terminal tools

Neither is a route and neither ships: `tsconfig.build.json` keeps every
`server/src/*.script.ts` out of `dist`, and `server/src/scripts.test.ts` holds
that true — it also checks that nothing which _does_ ship imports one, and that
a build which has been made contains none of them.

```
npm run preflight:anchor --workspace @voxel-guard/server
```

**Reads only, submits nothing, costs nothing.** Prints the record's state and
head, the index's state, the exact bytes the next anchor would register, the
fee-paying account's CCD, the paying account's EUDemo, and the standing right
now. It prints no setting's value — no accounts, no node address, no key — only
chain state, file state and bytes. Run it before spending anything.

```
npm run tamper:log --workspace @voxel-guard/server -- --at 1
```

**Rewrites the record** the way somebody covering their tracks would: edits one
entry and rehashes that entry and every one after it, so the file is internally
consistent again and verifies as `intact`. That is the one tamper a hash chain
cannot catch, and the whole reason the anchor exists. It backs the record up to
`server/.log.jsonl.bak` first and **refuses to run if that backup already
exists** — a second run would back up the already-tampered file and the good
copy would be gone, and the record is gitignored so git cannot give it back. It
checks its own work and refuses to claim success if the rewrite did not come out
intact.

When a backup is already there it prints **both files' entry counts and times**
and only suggests restoring when the backup is not shorter than the record. On
the first real round a backup from the day before held 7 entries beside a
record of 18, and the advice it printed then — "restore the record first" —
would have thrown 11 away. Where the backup is shorter it now says to move it
aside instead.

Restore with:

```
cp server/.log.jsonl.bak server/.log.jsonl && rm server/.log.jsonl.bak
```

### By hand, against the real chain

This spends real money: a **CCD fee per anchor** from the facilitator, and
**0.25 EUDemo** for one paid round. The sequence below is budgeted at **four
anchors and one round**, with one anchor spare.

Start the server, the agent and the web dev server, open the harness, and run
the pre-flight first. Note the fee account's CCD so the real cost of an anchor
can be read off afterwards.

1. **Anchor once.** Press `anchor the record now`. The readout should say
   `anchored up to entry N`, `nothing has been recorded since`, and name a
   transaction. Keep that transaction — call it **A**.
2. **Record something without paying.** Verify an agent. Refresh the log: the
   standing still says `anchored up to entry N` and now counts `1 entry
recorded since, which the anchor does not cover`. That sentence is the
   prefix-only rule doing its job.
3. **Anchor again.** Press it. Keep this transaction — **B**. The standing
   should move to the new head with nothing beyond it.
4. **Prove the back-chain.** Open `https://ccdexplorer.io/testnet/transaction/B`
   and decode the registered data: its `prev` is **A**. Open **A** and it has no
   `prev`, because it was the first. That is the whole chain of anchors, read
   from the chain alone.
5. **Prove losing the index costs the index and not the anchors.** Move
   `server/.anchors.jsonl` aside and refresh the log: the standing says nothing
   is anchored, because the server no longer knows where to look. **A** and
   **B** are still on chain and step 4 still works from either one. Move the
   file back and the standing returns.
6. **Play one paid round.** Request, choose the service, send the legit agent in,
   pick it, Verify, Pay. The payment answers first; the anchor starts after it
   and waits for finalisation, so give it a few seconds and then refresh the
   log. A third anchor appears on its own — nobody pressed anything.
7. **See the tail the automatic anchor cannot reach.** View or download the
   report. That writes a `delivery … served` entry _after_ the automatic anchor,
   so the standing now counts an entry beyond it. Press `anchor the record now`
   and it drops back to nothing beyond. This is why the control exists and the
   automatic anchor is not enough on its own.
8. **See a rewritten record caught.** Stop the server. Run the tamper script.
   Start the server and refresh the log. The verdict says the chain **holds
   together** and the standing says **CONTRADICTED** — both true at once, which
   is exactly what a rewritten record looks like. Restore the backup, refresh,
   and the standing goes back to anchored.

Read the fee account's CCD again at the end: the difference over four anchors is
what an anchor actually costs.

### What it is not

It is a developer harness, not the game. It is deliberately not the roadmap bar,
the Agent Card, the service window or the order tracker, it has no stylesheet,
and nothing about how it looks should be read as a decision about the real
interface. Those screens get specified one change at a time; if this page starts
to look like a design, that is the signal to stop and specify the real one
instead.

It also builds the runtime the same way the real interface will — the session
module is the only place that knows about stand-ins, and a lint rule stops the
page itself reaching past the `RoundRuntime` interface.

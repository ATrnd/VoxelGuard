# The next changes, in order

**Nothing is active.** The most recent change is `service-window`, archived on
2026-12-06 as the 29th; `openspec/changes/` holds only `archive/`. Every section
below is labelled with where it stands.

## 1. Age verification

A real unlock gating other, locked features. **Planned and split in two**; the
researched facts behind both are in `handoff/concordium.md`, "Age
verification".

1. **`age-proof-unlock`** — **archived on 2026-12-04.** The server half: the
   claims, the request anchored on chain before the wallet sees it, the
   judgement with `@concordium/web-sdk` (already installed), the session gate
   with its expiry and its cap, the trust-log entry, and three routes. Every
   section was probed in the failing direction with the chain stood in, and
   **nothing in it has signed, submitted or spent anything**. What it has never
   met is a real wallet — see `handoff/status.md`.
2. **`age-proof-browser`** — **archived, its by-hand round complete**, along
   with `age-proof-body-limit`, the server-only change it turned up. The
   browser half: two pinned dependencies in `web`, the wallet port, the
   age-check service over the three routes, and a harness panel with four
   named waits and a Cancel at each.

   **Done by hand: §4.0 through §4.2a. §4.2 PASSED on 2026-12-04** — a real
   wallet's proof judged by the server, the gate unlocked, trust-log entry 19
   written with no personal data, and the audit anchor confirmed on chain
   carrying exactly that entry's record hash. The proof is shown as a
   **date-of-birth range only**: no birthdate, no address, no other attribute.

   **Three findings, each bought with an anchor.** §4.1a: an able wallet answers
   nothing until the site is connected, so the browser now connects **before**
   the server is asked to begin. `age-proof-body-limit`: a real presentation is
   larger than the 4 KiB cap every route shared. §4.2a: the extension refuses a
   second window while one is open, and now says so with the remedy.

   **§4.3, the refusal, could not be bought at any price.** Raising
   `AGE_MINIMUM_YEARS` to 120 made the wallet refuse first — red text, Reject
   only, no presentation produced — so nothing was ever submitted or judged.
   Any age a holder cannot meet is an age the wallet can see they cannot meet,
   so no setting would have worked. **The server's `failed` verdict has still
   never met a real proof**; `handoff/obligations.md` names the cheapest way
   left to reach it.

   **An age anchor costs ~4.43 CCD, not the ~5.8 assumed** — measured over six —
   so a passing check is ~8.85 rather than ~11.6. The running total moved on
   after this was written: `handoff/status.md` and `handoff/concordium.md` are
   the figures to trust.

The split falls where the work stops being provable without a wallet.
Everything in the first change is probed in the failing direction with no chain
and no extension; nothing in the second can be proved any way but by hand in a
browser.

**The precondition is met.** Checked by hand on 2026-12-03:
`typeof window.concordium?.requestVerifiablePresentationV1` is `'function'` in
Chrome against the installed Concordium Wallet for Web. That was the one fact
the documentation could not settle and the one that would have wasted the first
change. What it does not settle is the round trip — a present function can
still refuse or answer a shape we misread — and that is what
`age-proof-browser`'s last section is for.

## 2. `age-anchor-visibility` — **archived on 2026-12-05**

Both decided parts were built, server-only, **spending nothing**: the labelled
line, and the pre-flight listing recent audit anchors with the record hash each
carries. The server also keeps its own index of the audit anchors it submits —
needed because the installed SDK cannot list an account's past transactions, so
the anchors had to be written down as they went out rather than discovered
afterwards.

**What changed from the plan as written here:** the index records an anchor on
**submission**, not on confirmation. `age-anchoring.ts` waits for no
finalisation by design, and making it start would have put a wait on the path
that follows a pass; confirming moved to the pre-flight, which re-reads each
transaction for free whenever somebody looks.

By-hand evidence, and the one finding it bought, are in `handoff/concordium.md`
under "Reading an audit anchor back". Still owed: the labelled line has never
been seen beside a real audit anchor — it is proven by test only, and will be
observed during the video recording, which includes a real pass anyway.

**Rejected and still rejected**: the transaction in the trust-log entry or in
`AgeOutcome`, whose field lists are fixed by the same compile-time proofs that
keep personal data out; and any external indexer. The deeper discovery problem
— an audit anchor has no back-link, unlike the record's anchors — is narrowed
but **not closed**, and stays recorded in `handoff/obligations.md`.

## 3. `browser-reported-log`

**Lower priority: before the real game page only if time allows.** The
browser's half of the trust trail — the append route that stamps the source and
refuses a caller that tries to claim one, the player-action payloads, the
recorder that subscribes to the runtime, and the readout showing both sources.

It also inherits the deferred question of what ties a browser-reported pick to
the server-observed verification that followed it; see
`handoff/obligations.md`. Until this is done the record is a faithful account
of the server's work and **not** a narrative of a round, which is worth saying
out loud rather than discovering from a readout.

`log-anchor` left it nothing to revisit: the entry vocabulary already named
`browser-reported` without writing it, and an anchor pins a hash over whatever
an entry's source says — so the second writer adds a writer and changes no
shape the anchors have already committed to.

## 4. The real game page

The player-facing interface. **`handoff/obligations.md` has one item owed
before it** — orders surviving a page reload, whose precondition
`unique-order-refs` has met.

It arrives one brief at a time, and four have landed. **`game-scene`**
(archived 2026-12-05) built the stage — renderer, background, camera, orbit
limits, light rig. **`game-grid`** (archived the same day) put the floor on it.
**`game-torii`** (archived the same day too) built the gate and its portal wall
from `docs/visual-spec/03-torii-gate.md`, with the gate's shape as a 233-box
data file; its by-hand round cleared framing, glow colours and light direction.
**`service-window`** (archived 2026-12-06) built the modal the gate opens from
`docs/visual-spec/03b-service-window.md` — the first player-facing interface,
and the first thing a click on the gate does.

Of the checks those rounds left owed, seven are banked for the video run: the
gate's front and side views, the grid's rim from straight above at distance 400,
a grid line pixel reading about #296348, and the service window's hover, Tab
ring, closing routes and narrow layout. `handoff/obligations.md` carries the
full list. Nothing from `game-scene`'s own backlog is left.

**What the service window stops short of, by its decision 10:** choosing a
service emits "service chosen" and the page logs it. No round starts, no agent
walks out, and the portal stays green — amber is the round's, not the window's.
That is the round flow's change, and it inherits one obligation from this one:
**the cast it sends must be the three agents the window promises**, read from
the catalogue rather than declared again.

Still unbriefed, and so unbuilt: the robots, the roadmap bar, the Agent Card,
the delivery panel, the order tracker, the guide hand and the walkthrough. Never
invent their layout — `openspec/config.yaml`.

**`start-pose` is archived (2026-12-05).** The game opens on a **front view**:
camera **(0, 17.5, 123)** looking at **(0, 32, 8.5)**, field of view unchanged
at 40° (distance 115.4, polar 97.2°, azimuth 0), replacing `(34, 22, 86)` →
`(0, 13, 14)`. Decided and checked by hand the same day; it also cleared resize,
the 115° look-up limit and one more pan at the limits. Reasoning in
[`decisions.md`](decisions.md), the record in [`status.md`](status.md).

**Owed from it, and the reason it is written here rather than only in a commit:
the framing gets one more look when the robots arrive.** A front view is judged
on where the agents stand and walk, and there are none yet — so the pose is
right for a gate standing alone and is **not** a verdict on a round being
played. Whichever brief brings the agents is the moment to look again, and the
pose may move with it. Three briefs' start-pose screenshots are labelled as
having been captured at the old pose rather than re-shot, so a future round
re-reading them needs that label first.

**The page has no favicon.** Seen in the console during `game-torii`'s by-hand
round on 2026-12-05: `game.html` asks for `/favicon.ico` and gets a 404. It
costs nothing and shows up in any recording, so it belongs with the page and
build work below rather than with a scene brief. Nothing in the visual spec
says what the icon should be, so it is a decision, not a task — do not invent
one.

**Owed before the video: the root URL must open the game page, with the harness
behind `?dev-round`.** `game-scene` does the opposite on purpose — the game
page is `game.html` and the root still opens the ordinary page — because the
brief's full-window chrome would otherwise redress the harness's own host page,
which `openspec/specs/dev-round-page/spec.md` forbids. Swapping them means
moving the harness's host out of `index.html` so the harness keeps a plain,
undecorated page to mount into while the root becomes the game. It is a page
and build change, not a scene change, and nothing in the brief settles it.

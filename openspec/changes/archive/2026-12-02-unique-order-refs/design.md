# Design

## Context

See `proposal.md` — Why. Three facts in the tree fix most of this design.

The generator is three lines, and it is the only one
(`web/src/dev/fake-services.ts:324`):

```ts
newOrderRef: (): OrderRef => {
  orderCount += 1;
  return `order-${orderCount}` as OrderRef;
},
```

The seam it plugs into already exists, so nothing has to be invented to inject
it (`web/src/services/round-runtime.ts:64,389`):

```ts
readonly newOrderRef: () => OrderRef;
…
const order = parts.newOrderRef();
```

And the server already states the shape a reference must have, as a
path-traversal guard rather than tidiness (`server/src/report-store.ts:72`):

```ts
function storableOrder(order: string): boolean {
  return /^[A-Za-z0-9_-]{1,64}$/.test(order);
}
```

## Goals / Non-Goals

**Goals:**

- A reference that cannot collide with one an earlier session minted, so the
  first paid press of a round is the one that pays.
- A generator the runtime is *given*, so production gets uniqueness and a test
  can still have predictability.
- A reference the server will store without complaint, by construction.

**Non-Goals:**

- Orders surviving a page reload. Named in `proposal.md`; a unique reference is
  its precondition, not its companion.
- Making the delivery reference properly unguessable. This improves it
  substantially and does not fix it — see the decision below, which is the one
  place this change is easy to over-claim.
- Any new meaning for a reference. It stays opaque.
- Any player-facing UI, and any change to what the server does with a
  reference.

## Decisions

### The format: `ord-` + UTC stamp + 10 random base32 characters

```
ord-20261202-143055-a7k3m9x2qp
```

Thirty characters of `[a-z0-9-]`, which satisfies the server's
`[A-Za-z0-9_-]{1,64}` with room to spare.

Each part earns its place:

- **`ord-`** says what the string is when it turns up in a ledger line, a file
  name or a `content-disposition` header with no context around it.
- **The UTC stamp** makes references sort and makes them legible: somebody
  reading `.payments.jsonl` beside `.log.jsonl` can see which order came first
  without decoding anything. It is **not** what makes them unique.
- **The ten random characters** are what make them unique. Fifty bits from
  `crypto.getRandomValues`.

**UTC, not local time.** A local stamp would make two machines disagree about
which order came first, and would jump an hour twice a year — in a string that
is meant to be sortable and that goes into an append-only record.

_Alternative considered:_ `crypto.randomUUID()`. One call, no format to get
wrong, and plenty unique. Rejected because a bare UUID is unreadable in the
three places a reference actually surfaces, and because the stamp costs nothing
— the uniqueness is carried by the random part either way.

### Masking a byte to five bits is exactly unbiased, so there is no sampling to get wrong

Base32 has 32 symbols and a byte has 256 values, and **256 is exactly 8 × 32**.
So `byte & 31` maps every byte to a symbol with no bias at all: each of the 32
symbols is produced by exactly 8 of the 256 byte values.

This is worth stating because the usual version of this code is wrong. Reducing
a byte modulo an alphabet that does *not* divide 256 — base58's 58, or 62 for
alphanumerics — makes early symbols more likely, and the usual fix is rejection
sampling. Here the arithmetic removes the problem rather than the code
handling it, and a test asserts the distribution so that a later change of
alphabet cannot quietly reintroduce the bias.

The alphabet is RFC 4648's, lowercased: `abcdefghijklmnopqrstuvwxyz234567`. No
`0`, `1` or `8`, so nothing in it can be misread as a letter.

_Alternative considered:_ hex. Unbiased just as trivially, and 10 characters of
hex is 40 bits against base32's 50. Same length, less randomness, for no gain.

### The generator is given to the runtime, never reached for

`newOrderRef` stays a member of `RuntimeParts` and the runtime keeps calling it
exactly where it does now. What changes is who supplies it: `round-session.ts`
supplies the unique generator by default and accepts one, and
`mountDevRoundPage` passes one through.

This is the decision that makes the change small. The alternative — the runtime
or the page calling the generator directly — would mean every test that drives
an order either accepts an unpredictable reference or stubs a global clock.
Injection keeps the runtime free of both a clock and a source of randomness,
which is the same discipline `web/src/game/event.ts` already applies in saying
that reading a clock is a side effect.

It also follows a precedent rather than inventing one: `createKeepReport` in
`paying.ts` takes its store as an argument for exactly this reason — "so a test
can drive it without a filesystem".

_Alternative considered:_ a cast switch on the harness choosing predictable
references. Rejected as the demo-only code path `openspec/config.yaml` forbids:
it would put a control in the product whose only purpose is to make tests
easier.

### The page tests keep their literal references, deliberately

Forty places in `round-page.test.ts` drive the page by
`[data-order="order-1"]`. With injection they can keep doing so, because the
page is handed a counter.

That is the honest choice rather than the lazy one. What those tests are about
is whether a control is wired to the right action for the right order — and
naming the order makes that legible in a way `orders()[0]` does not. Rewriting
forty assertions to discover a reference would make every one of them slightly
harder to read in order to test something they are not about.

**But exactly one of them must not.** A single case drives a whole order
through the page using the *real* generator, discovering the reference on
screen. Without it, nothing would stop the page quietly coming to depend on a
reference being short, or starting with `order-`, or being a number — and every
other test would still pass. That one test is the guard; the other forty are
documentation.

### What this does and does not do about the guessable delivery reference

`docs/handoff/obligations.md` records, under "Owed before production", that a
delivery's reference is guessable because **it is the order reference** — so
anybody who can name an order can fetch the report bought for it from
`/delivery/view` and `/delivery/download`.

This change **partly** addresses that, and the boundary matters:

- **What improves.** A delivery reference stops being guessable in practice.
  `order-4` was trivially enumerable; `ord-20261202-143055-a7k3m9x2qp` carries
  fifty bits of randomness, so guessing one is not a thing anybody does by
  hand or by script.
- **What does not change.** The reference is *still the order reference*, so it
  is still a single value that both names an order and unlocks its report, and
  it is still handed to the browser as an ordinary identifier rather than
  treated as a secret. Nothing about the design fault moves: the fix recorded in
  `agent-delivery`'s `design.md` — minting a reference when the report is kept
  and holding it beside the report — is still the fix, and is still owed.
- **What is now weaker than it looks.** The timestamp is not secret and not
  random. Only the ten random characters make a reference hard to find, which
  is enough, but it means the strength is fifty bits and not thirty characters'
  worth. Anybody reasoning about this later should know which part is load
  bearing.

So this downgrades the obligation from "trivially enumerable on a loopback
server" to "needs a proper capability token before the server faces anyone" —
and it is recorded that way rather than ticked off.

### Nothing migrates

`order-1`, `order-2`, `order-3` and `live-100000000` stay settled in the
ledger, and the reports bought under them stay where they are. There is nothing
to convert: the old references were valid and remain so, and the collisions
simply stop happening. A reference minted before this change and one minted
after can sit in the same ledger without either having to know about the other.

## Risks / Trade-offs

- **Fifty bits, not a hundred and twenty-eight.** Ten base32 characters is
  ample against collision for one player on one machine — and if the reference
  ever has to stand alone as a capability token, fifty bits is the number
  somebody should be checking rather than assuming. Written into the decision
  above for that reason.
- **The stamp says when an order was made.** A reference now carries its own
  creation time to the second, visible to anyone who sees it. For a local
  single-player game that is a convenience; it is worth knowing it is there
  before a reference is ever shown to somebody who should not have it.
- **A clock that goes backwards does not break anything.** If the system clock
  moves back, references stop sorting correctly — they do not stop being
  unique, because the random part carries that. Sorting is a convenience here
  and uniqueness is the requirement, which is the right way round.
- **References get longer in every readout.** Thirty characters instead of
  seven, in the harness order list, the ledger and the log. Legibility is why
  the format is not a bare UUID; it is still a cost.
- **Forty tests still name `order-1`.** They are now relying on an injected
  counter, so they prove nothing about real references. That is the point of the
  single test that uses the real generator, and if that one is ever deleted the
  suite goes quietly blind.

## Migration Plan

Nothing to migrate; see the decision above. No stored data changes shape, no
file is rewritten, and a mixture of old and new references in the ledger is
fine.

## Open Questions

None blocking.

One thing is deliberately left where it is: **the delivery reference still
needs its own unguessable value**, minted when the report is kept. This change
makes guessing impractical and does not remove the need, and
`obligations.md` is updated to say so in those terms rather than to tick the
item off.

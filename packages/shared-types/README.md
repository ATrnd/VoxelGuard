# @voxel-guard/shared-types

The vocabulary the browser and the server must both agree on: the shape of
answers that cross between them. Nothing else.

**It ships no JavaScript.** `exports` points only at `types`, there is no
`main`, and there is no build. That is deliberate, and it is what makes the
rule below true rather than merely asked for:

> Types and plain data shapes only. No logic, no runtime code.

Write a function here and nothing can import it — there is no JavaScript to
load. Consumers use `import type`, which `verbatimModuleSyntax` already forces
them to spell out and which erases completely at compile time.

## It depends on nothing

Not on `web`, not on `server`, not on any npm package. A package that can only
be depended upon cannot create a cycle, and a package with no runtime cannot
quietly become a second home for rules that belong in the game.

## Who may import it

A workspace package is an ordinary external import, which the lint boundaries
allow everywhere by default — so `eslint.config.mjs` denies this package and
then allows it back from `game`, `services` and `dev` only. `ui`, `scene`,
`assets` and `shared` get what they need through `game`. A layer added later is
refused until somebody names it deliberately.

The server workspace is outside those boundaries and imports it directly.

## The brands it owns

`AgentTokenId`.

`Branded` is declared here as well as in `web/src/shared`, because `shared` is
the layer that imports nothing and should not start depending on a package for
a four-line type. **Two `unique symbol` declarations produce two incompatible
brands**, so an id must be branded in exactly one place. Today that holds: the
ids above live here and nowhere else; `AgentId`, `ServiceId`, `OrderRef` and
`Amount` live in `web/src/game` and not here. Do not re-brand an id that
already exists on the other side.

## What is here

| type                 | what it is                                                  |
| -------------------- | ----------------------------------------------------------- |
| `VerificationResult` | what a verification found: passed, failed, or could not run |
| `PaymentRequest`     | what the browser sends in order to pay                      |
| `PaymentOutcome`     | how a payment ended, including pending and unknown          |
| `DeliveryRequest`    | what the browser sends in order to collect a delivery       |
| `DeliveryAnswer`     | whether the delivery can be served, or why not              |
| `ServedDelivery`     | a delivery's reference, and each form's path on the server  |
| `Price`              | an amount in EUDemo's smallest unit, with its asset         |
| `AgentTokenId`       | an agent's claimed on-chain token, opaque                   |
| `LogEntry`           | one record, its place in the chain, its source and its hash |
| `LogSource`          | whether an entry was observed by the server or reported     |
| `LogPayload`         | what an entry is about: a verification, payment or delivery |
| `LogVerdict`         | whether the chain holds together, and where it stops if not |
| `LogView`            | the entries and their verdict, as a reader is handed them   |

The log's types carry a compile-time proof that they survive the record's JSON
round trip, which is why they are declared as `type` aliases. **The runtime list
of payload kinds is not here** — a `const` array is JavaScript and this package
ships none, so the server declares the list and keeps it in step with
`LogPayload` by assertion.

`LogSource` names `browser-reported` although nothing writes it yet. The server
writes what it witnessed itself; the change that lets the browser report a
player's own actions adds a writer rather than widening a type that entries
have already been hashed against.

`ServedDelivery` names **paths**, not URLs, and that is load-bearing: the
server says where each form is relative to itself and the caller resolves it,
so the server never has to be told its own public address. The game's own
`Delivery` carries resolved handles instead, which is why it is a separate type
in `web/src/game` rather than this one.

# Proposal

## Why

The server workspace prints a line and exits. It has no HTTP, no configuration,
and has never spoken to Concordium — yet two of the project's core rules already
depend on it: verification results come from the server, never decided in the
browser, and the server holds the facilitator key while the browser holds none.

Everything still unbuilt — badge checks, x402 payments, the hash-chained log —
sits behind the same three unknowns: can this Node version run the Concordium
packages at all, can the server be configured without leaking what it was
configured with, and can an unreachable node be a reported condition rather than
a crash. This change answers those three and nothing else.

### The first unknown is already answered

Proven before writing this, so the plan does not rest on hope. On Node 26.13.1,
a live read-only call to `grpc.testnet.concordium.com:20000` returned the
consensus status (block height 51,288,298) and the node's version (10.0.11):

| package                     | version | engines         |
| --------------------------- | ------- | --------------- |
| `@concordium/web-sdk`       | 12.1.0  | node >= 16      |
| `@grpc/grpc-js`             | 1.14.7  | node >= 12.10.0 |
| `@concordium/rust-bindings` | 4.1.0   | node >= 16      |

Only `@concordium/web-sdk` is installed directly; it depends on the other two.
Its `./nodejs` entry point supplies the gRPC client, so no separate transport
package is needed. The WASM bindings loaded without complaint.

## What Changes

- **An HTTP server** in the server workspace, built on **`node:http`** — no new
  runtime dependency. Two endpoints and a one-origin CORS reply do not justify a
  framework in a project that has added one dependency in its life. **Checked
  against the payment work before committing to this**, see below.
- **It listens on `127.0.0.1` only**, never on every interface, and the address
  is not a configuration option that can be widened by accident. It will hold
  the facilitator key later; a server bound to the world is the wrong default to
  ever have had.
- **Configuration from the environment, validated at startup.** A missing or
  malformed required setting stops the server before it listens, and the message
  names **which settings** are wrong — never what they contained.
- **`.env` loaded by Node itself**, with `--env-file`. No `dotenv`, and nothing
  in the code that reads a file: the environment is already populated by the
  time the server starts, so the one module that reads `process.env` stays the
  only thing that knows a setting's name.
- **`GET /health`** — the server is up, and which network it is configured for.
- **`GET /status`** — the health answer plus one read-only call to the
  Concordium testnet node, reporting the node's version and the chain height, or
  `unavailable` with a reason.
- **The testnet call has a timeout.** A slow or unreachable node makes `/status`
  report it unavailable; the server keeps running and keeps answering. **An
  unreachable node is never a crash** — the same rule the game core already
  holds for verification, applied one layer down.
- **CORS allows exactly one origin**, the web workspace's development origin,
  and nothing else. Not a wildcard, not a list.
- **Tests in Vitest** for configuration validation and both endpoints, with the
  testnet call behind a small interface so tests use a stand-in.
- **One real-network check, clearly marked and excluded** from `npm run check`
  and the pre-commit hook, run by hand when somebody wants to know the testnet
  still answers. **Commits never need the internet.**
- **`.env.example` filled in** with every name the server reads, placeholder
  values only.
- **Logging that cannot print a secret**: the server logs setting *names*, never
  values, and never the environment as a whole.

Out of scope, deliberately: badge checks, payments, the facilitator key,
delivery, the hash-chained log, and deployment.

## Does the payment work force a framework? No — checked, not assumed

`node:http` would be the wrong choice if x402 only shipped framework
middleware, because the payment change would then have to undo this one. It
does not:

- **`@x402/core@2.32.0` exposes the merchant side directly.** Its `./server`
  entry point has `x402ResourceServer` — `buildPaymentRequirements`,
  `createPaymentRequiredResponse`, `verifyPayment`, `settlePayment` — and
  `x402HTTPResourceServer` — `processHTTPRequest`,
  `createHTTPPaymentRequiredResponse`, `requiresPayment`, `extractPayment`.
  There is a `./facilitator` entry point too.
- **`@x402/express` and `@x402/hono` are adapters over that core**, each
  depending only on `@x402/core` and `@x402/extensions` with the framework as a
  peer. They save wiring, not capability.

So the 402 side is reachable from a plain `node:http` handler, and this change
does not corner the next one.

Two things found while checking, both for the payment change rather than this
one, recorded so they are not discovered late:

- **`@x402/concordium@2.32.0` exists** and ships what the facilitator will need:
  `ExactConcordiumScheme`, `toConcordiumFacilitatorSigner`, and the testnet gRPC
  and CAIP-2 constants. It depends on `@concordium/web-sdk`, the same package
  proven above.
- **Its default assets are CCD and USDR, not EUDemo.** `DEFAULT_ASSETS`,
  `CCD_ASSET_IDENTIFIER` and `USDR_TOKEN_ID` are what it knows out of the box,
  so the project's EUDemo PLT looks like something to register as a custom
  asset rather than select. Worth settling early in the payment change.
- **There are two generations on npm**: the legacy unscoped `x402-*@1.2.0`
  packages and the scoped `@x402/*@2.32.x` family. The scoped family is the
  current one and the only one with a Concordium implementation.

## The question this change was asked to answer, not decide

**How does the server get the game's port and result types without copying
them?** It will need the verification, payment and delivery result shapes that
`web/src/game` already defines. The recommendation, agreed before writing:

**A `@voxel-guard/contracts` workspace package** holding only the shared
vocabulary — the three result types and the branded identifiers — imported by
both `web/src/game` and `server/src`. The rules stay where they are; only the
words both sides must agree on move.

**What it may contain, decided now so the later change cannot drift:** types and
plain data shapes only. **No logic and no runtime code** — no validation, no
helpers, no deciders, nothing that executes. It **imports nothing from `web` or
`server`**; both sides import it and it depends on neither. A package that can
only be depended upon cannot create a cycle, and a package with no runtime
cannot quietly become a second home for rules that belong in `game`.

**What it changes for the lint layers, precisely.** Less than expected, and in a
direction worth knowing about:

- `eslint.config.mjs` opens externals up first
  (`allow: { to: { module: { origin: ['external', 'core'] } } }`), so a
  workspace package is **already importable by every layer** — `game`,
  `services`, `ui`, `scene`, `assets` and `shared` alike. Sharing the types
  needs **no lint change at all**.
- That is exactly the problem. The layer discipline would not constrain the new
  package, so `ui` could reach for a payment result directly. Keeping the
  discipline needs a **deny-then-allow carve-out**, written the same way as the
  existing `three` rule: forbid `@voxel-guard/contracts` by default, then allow
  it from the layers that may hold it.
- The `server` workspace is outside `boundaries/include` (`web/src/**/*.ts`), so
  nothing there needs saying.

**This change does not do the move.** Nothing in it needs a result type: there
is no verification, payment or delivery here. The move belongs to the change
that first needs it, where it can be proven by something that actually imports
it from both sides.

## Capabilities

### New Capabilities

- `server-runtime`: what the server is and how it comes up — where it listens,
  how it is configured, what it refuses to start without, what it tells anyone
  who asks whether it is working, and the rule that a dependency being
  unreachable is reported rather than fatal.

### Modified Capabilities

None. No existing requirement changes. `agent-verification` already says a check
that could not run is never a verdict; this change adds the same discipline one
layer down without touching it, and the verification endpoint that will have to
honour it is out of scope here.

## Impact

- **Code**: new modules in `server/src` (configuration, the HTTP server, the
  chain client behind its interface, and the two endpoints) plus their tests. A
  `server/vitest.config.ts` to exclude the real-network check from the default
  run. `server/src/index.ts` becomes the entry that reads configuration and
  listens. **No file in `web/` changes.**
- **Dependencies**: **one added, to `server` only** — `@concordium/web-sdk`
  pinned to `12.1.0`, the version proven above. No HTTP framework, no CORS
  package, no environment-variable library: `node:http` and `node:process.env`
  with hand-written validation, which is also what makes the validation
  messages say exactly what this project wants them to say.
- **Install**: `npm install` will warn that `protobufjs` has a postinstall
  script not covered by `allowScripts` — observed during the proving run. **The
  script is not to be allowed**: the proving run made a real testnet call with
  it unapproved, so nothing appears to need it. If something does turn out to
  need it, that is a stop-and-report, not a quiet approval — allowing a
  postinstall script is a decision about what runs on a developer's machine.
- **Running it**: `--env-file` is Node's own flag, so the `dev` and `start`
  scripts name the env file and no code reads one.
- **Scripts**: a `test:network` script in the server workspace, absent from
  `npm run check` by construction.
- **Later changes**: the real verification endpoint, the facilitator key and
  x402 payments all build on this; the contracts package arrives with the first
  of them.

### Open decisions, left open

- **Where the server is hosted.** Not decided here, and nothing in this change
  assumes an answer: it binds to the local machine and documents how to run it.
  A submission only needs it to run locally with setup instructions.

### Recorded assumptions

- **The settings are**: the port to listen on, the Concordium network name, the
  testnet node's address and port, how long to wait for it, and the one allowed
  browser origin. Names and placeholders land in `.env.example`; the port and
  the timeout have sensible defaults, the rest are required.
- **The listen address is not configurable.** `127.0.0.1` is written in the
  code, not read from the environment, so no deployment mistake can widen it.
  When hosting is decided, that is a change somebody makes on purpose.
- **`/status` calls the node on every request**, with no caching. Simpler, and
  at this stage the point is to see the truth rather than a remembered one.
- **The network name is validated against the networks the project knows** —
  testnet for now — rather than echoed back, so `/health` cannot report a
  network nobody configured.
- **Nothing here authenticates anybody.** Both endpoints are public to anything
  that can reach the loopback address, which is why neither says anything a
  stranger should not know: no settings, no paths, no versions of our own.

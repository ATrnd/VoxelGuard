# Design

## Context

See proposal.md — Why, and the proving run recorded there. What shapes the
approach:

- **The server workspace is a stub.** One module returning a string, one test.
  `tsx watch` for development, `tsc` to `dist`, `vitest run --dir src` for
  tests, `@types/node` pinned. Nothing to undo.
- **`npm run check` runs `test --workspaces`**, and the pre-commit hook runs the
  whole of `check` on the `.nvmrc` Node. So excluding the real-network check is
  not a matter of choosing not to run it — it has to be excluded by
  construction, where the server's own test script decides what runs.
- **The lint boundaries do not reach the server.** `boundaries/include` is
  `web/src/**/*.ts`; the server gets `js.configs.recommended`,
  `recommendedTypeChecked` and Node globals. Discipline here is the module
  structure and the review, not a rule that bites.
- **`exactOptionalPropertyTypes` and `noUncheckedIndexedAccess` are on**, which
  matters for reading `process.env`: every lookup is `string | undefined`
  whether or not the key exists.

## Goals / Non-Goals

**Goals:**

- Prove the Concordium packages on this Node, with a real call, and pin what was
  proven.
- Make an unreachable node a value the status answer carries, never an
  exception that escapes.
- Make it impossible to learn a setting's value from anything the server writes.
- Keep every standard check offline.

**Non-Goals:**

- No authentication, no sessions, no rate limiting. Loopback-only, and nothing
  worth protecting here yet.
- No caching of the chain answer. `/status` is for seeing the truth now.
- No logging framework. `console` with a fixed prefix, as the project already
  does.
- No general-purpose routing. Two paths.
- No `.env` library, and no file reading in our code at all — see the decision
  below.

## Decisions

### `node:http`, and what that costs

Two endpoints and one allowed origin. The whole server is a `createServer`
callback with two path comparisons, a 404, and a JSON writer; CORS is three
headers and an `OPTIONS` reply.

*Alternatives considered:* Hono (two packages, typed routing, standards-based
Request/Response) and Fastify (schema validation and logging built in). Both
were rejected for **now** on the same ground: the project has added one
dependency in its life and reviews each one. If the payment work wants a
framework, adopting one is a contained change — the endpoints are already
behind handler functions that take and return data.

**The one thing that could have made this the wrong call was checked first.**
If x402's merchant side only existed as Express/Hono middleware, choosing
`node:http` now would mean undoing it later. It does not: `@x402/core@2.32.0`
exposes `x402ResourceServer` and `x402HTTPResourceServer` directly, and the
framework packages are adapters over them. Evidence and the two incidental
findings are in proposal.md — *Does the payment work force a framework?*

### Configuration is parsed once, into a value, and never read again

`process.env` is read in exactly one module, which returns either a settings
object or a list of problems. Nothing else in the server touches `process.env`,
so there is one place to audit for leaks and one place that knows the names.

The parse collects **every** problem before returning, rather than failing on
the first — the spec requires one attempt to reveal all of them.

Each problem names the setting and what was expected (`CCD_NODE_PORT must be a
port number between 1 and 65535`). **It never includes the value.** That is the
one rule the module exists to keep, so the problem type has no field that could
carry one: a problem is `{ name, expected }`, and there is nowhere to put a
value even by mistake. Shaped that way deliberately — this project prefers a
rule the compiler holds to a rule a reviewer remembers.

Settings:

| name                | required | notes                             |
| ------------------- | -------- | --------------------------------- |
| `PORT`              | no       | defaults to 8787                  |
| `CCD_NETWORK`       | yes      | must be a network the code knows  |
| `CCD_NODE_ADDRESS`  | yes      | host name only, no scheme         |
| `CCD_NODE_PORT`     | yes      | 1–65535                           |
| `CCD_NODE_TIMEOUT_MS` | no     | defaults to 5000                  |
| `WEB_ORIGIN`        | yes      | the one browser origin allowed    |

`CCD_NETWORK` is checked against a list in the code rather than echoed, so
`/health` can only ever name a network the project recognises. Today that list
is `testnet` alone — mainnet is not a thing this project is ready to be pointed
at by setting a variable.

### The environment is populated before the server starts, by Node

`--env-file=.env` on the `dev` and `start` scripts. By the time any of our code
runs, `process.env` is already filled in, so:

- no `dotenv` dependency;
- **no file reading in our code at all** — nothing of ours opens `.env`, so
  there is no code path that could read a settings file and log what it found;
- the one module that reads `process.env` stays the only thing in the server
  that knows a setting's name.

`--env-file` tolerates a missing file with `--env-file-if-exists`, but the
scripts use the strict form: if somebody has not made their `.env` yet, failing
immediately is better than starting with half a configuration and getting a
refusal that blames the settings.

### The listen address is a constant, not a setting

`127.0.0.1` is written in the module that listens. There is no
`HOST`/`BIND_ADDRESS` to get wrong, and `0.0.0.0` appears nowhere in the
workspace. When hosting is decided, widening it is an edit somebody makes on
purpose, in a change with a title.

### The chain is behind an interface, and the interface is tiny

```
type ChainStatus =
  | { reachable: true;  nodeVersion: string; blockHeight: string }
  | { reachable: false; reason: string }

type ChainClient = { readonly check: () => Promise<ChainStatus> }
```

One method, returning a value in both cases. The real one wraps
`ConcordiumGRPCNodeClient` from `@concordium/web-sdk/nodejs`; tests supply an
object literal. This is the same shape the game core already uses for its
ports — a failure is a value, never an exception — applied one layer down, and
the reason it can be tested without the network.

`blockHeight` is text, not a number: the chain's height is a `bigint` and JSON
has no such thing. Text also stops anybody doing arithmetic on it by accident.

### The timeout is enforced by us, not only asked for

The SDK takes a `timeout` option, and it is passed. But the status handler also
races the call against its own timer, because "the library has an option" is a
weaker guarantee than "this function returns within the time". A `catch` around
the whole thing turns anything thrown — connection refused, TLS failure, a
protocol error, a timeout — into `{ reachable: false, reason }`, with the reason
being a short description, never a whole stack.

### Two test files, and only one of them can reach the internet

- `chain.network.test.ts` calls the real testnet. Named for what it does.
- Everything else uses the stand-in.

`server/vitest.config.ts` excludes `**/*.network.test.ts` from the default run,
and `test:network` runs exactly that pattern. The exclusion lives in the config
rather than in the script, so adding a second network test cannot accidentally
put it in `npm run check`.

The real-network test asserts what the proving run already showed: a reachable
node, a version string, a height that is a positive number as text.

### Health and status are functions of data, not of request handling

`health(settings)` and `status(settings, chain)` return plain objects; the HTTP
layer serialises them. So the endpoint tests are mostly tests of two functions,
and the HTTP layer gets tested for what only it does: paths, the 404, the method
handling, the CORS headers and the JSON content type.

## Risks / Trade-offs

- **The SDK is heavy for what this change uses** — WASM bindings and a gRPC
  stack to read a block height → accepted knowingly: it is the same package the
  badge check will need, and the same one `@x402/concordium` depends on, so
  proving it now on this Node is most of the point.
- **`protobufjs` wants to run a postinstall script** → it stays unapproved. The
  proving run reached the testnet with the script never having run, so nothing
  appears to need it. If something later does, that is reported rather than
  approved: what runs on a developer's machine at install time is not a detail
  to settle inside a task.
- **`/status` calls the node on every request**, so anything hammering it
  hammers the testnet → acceptable on loopback with no caching to get wrong; if
  it ever matters, caching is a change of its own.
- **A `reason` string could leak something** if it were built from an arbitrary
  error → reasons are short, written by us, and the test for an unreachable node
  checks the reason says something useful without quoting a setting.
- **The real-network test will fail when the testnet is down** → that is its
  job, and nothing requires it to pass before committing.
- **`--env-file` ties running the server to the scripts** → somebody starting
  `node dist/index.js` by hand without the flag gets a refusal naming the
  settings, which is the correct failure and says what to do.

## Migration Plan

None. The server has no users, no data and no API anybody depends on. Rollback
is reverting the commit and dropping one dependency.

## Open Questions

- **Where the server is hosted** — deliberately open, as the proposal records.
  Nothing here assumes an answer; the loopback-only decision is what makes the
  question safe to defer.
- **Which asset the EUDemo PLT is to x402** — `@x402/concordium` ships CCD and
  USDR as its defaults, so EUDemo looks like a custom asset. Belongs to the
  payment change and affects nothing here.

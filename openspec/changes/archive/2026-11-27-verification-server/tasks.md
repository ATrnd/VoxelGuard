# Tasks

Every task ends with the command named in it passing, run on the `.nvmrc` Node
(26.13.1). Per the standing rule, **commit or stash before any probe that
reverts files**; never `git checkout` over uncommitted work. **Never print, log
or commit a secret.**

**This change depends on slice 1 (`shared-types-package`) being archived** — the
check type goes in that package.

## 1. The vocabulary the checks need

- [x] 1.1 Add `VerificationCheck` (`{ name, passed }`) and `VerificationIssue`
      (`{ field, severity, message }`) to `@voxel-guard/shared-types`, as plain
      data with no runtime code; verify `npm run typecheck` passes
- [x] 1.2 Add `checks` and `issues` to the `passed` and `failed` branches of
      `VerificationResult` and **to neither on `unavailable`**, so an outage has
      nowhere to carry a verdict; verify `npm run typecheck` passes
- [x] 1.3 Prove `unavailable` cannot carry checks: temporarily add `checks` to an
      unavailable result, confirm `tsc` rejects it, record the error text in the
      change, then revert and verify `npm run typecheck` passes — **commit or
      stash before this probe**
- [x] 1.4 Verify `npm run test` passes with a case that a result carrying checks
      survives being written to text and read back unchanged, in the same order
      — the recordability requirement now covers the checks

## 2. The registry client, dependency-free

- [x] 2.1 Add `server/src/registry.ts` speaking JSON-RPC over `fetch`:
      `initialize` then the `notifications/initialized` notification, once per
      process, before any `tools/call`; parse the envelope and then the payload
      string inside `result.content[0].text`; verify `npm run typecheck` passes
- [x] 2.1a Carry the session properly: if `initialize` returns an
      `Mcp-Session-Id` header, send it on every later request; if it does not,
      send none; verify `npm run test` passes with a case for each, against a
      stubbed `fetch`
- [x] 2.1b Declare the **negotiated** protocol version on later requests —
      whatever `initialize` answered with, not what was asked for — and verify
      `npm run test` passes with a case that a server negotiating down is
      followed rather than contradicted
- [x] 2.1c Accept either framing: send
      `accept: application/json, text/event-stream`, parse a JSON body
      directly, and reassemble an `text/event-stream` body's `data:` lines into
      the JSON-RPC message; verify `npm run test` passes with a case for each,
      including an event stream split across chunks
- [x] 2.1d Recover a dropped session: on a `404` from a later call, run the
      handshake again **once** and retry that call — session recovery, not a
      retry of a failed badge check; verify `npm run test` passes with a case
      that a second `404` gives up as an outage
- [x] 2.2 Confirm no dependency was added: verify `server/package.json` still
      lists only `@concordium/web-sdk` and `@voxel-guard/shared-types`, and that no
      MCP SDK appears in the lockfile
- [x] 2.3 Add the settings for the registry — its URL and a timeout, with
      defaults — through the existing `config.ts`, reusing its problem type so a
      wrong value still names the setting and never its value; verify
      `npm run test` passes with cases for a missing and a malformed value
- [x] 2.4 Add the timeout the same way `chain.ts` does — our own timer, not only
      the transport's — and turn anything thrown into a reason; verify
      `npm run typecheck` passes
- [x] 2.5 Verify `npm run test` passes with cases, against a stubbed `fetch`,
      that **every** protocol surprise becomes an outage rather than a verdict or
      a crash: a JSON-RPC `error` member, a response id that does not match the
      request, a `result` without the expected content, a payload that is prose
      rather than JSON, an unparseable event stream, a non-2xx status, a missing
      session where one is required, and a timeout
- [x] 2.6 Confirm no protocol surprise can throw: verify every path out of the
      registry client returns a value, and that a stubbed `fetch` rejecting
      outright still produces an outage with a reason
- [x] 2.7 Confirm it only reads: grep `registry.ts` for anything that signs,
      submits or writes, and verify the only tool it names is `check_badge`

## 3. The badge check behind its interface

- [x] 3.1 Add `server/src/badge-check.ts` with a one-method `BadgeCheck`
      interface returning a badge report or an outage — **never throwing** — and
      its real implementation over the registry client; verify
      `npm run typecheck` passes
- [x] 3.2 Validate the claimed token's format before calling — short base58, no
      scheme, no slash, no colon, plausible length — so a malformed claim never
      reaches the registry and never produces its prose-at-200 reply; verify
      `npm run test` passes with cases for a valid address, a numeric id, a CAIP
      composite and an account-length address
- [x] 3.3 Verify `npm run test` passes with a case that nothing is called at all
      when the agent claims no token

## 4. The mapping, in one place and in a fixed order

- [x] 4.1 Add one function from a badge report to a verification result,
      implementing the order exactly: absent claim → stranger; not found on
      chain → stranger; card not fetched → unavailable; `badge_valid` →
      legit; otherwise → villain; verify `npm run typecheck` passes
- [x] 4.2 Verify `npm run test` passes with a case per branch, including that an
      agent not found on chain is a **stranger and not a villain** — the
      obligation `service-interfaces` recorded, now tested
- [x] 4.3 Verify `npm run test` passes with a case that a report with
      `card_fetched` false is **unavailable and not villain**, even when other
      checks also failed, because an outage is read before a verdict
- [x] 4.4 Carry the checks: take only the boolean entries from the report's
      `checks`, ignoring non-boolean ones rather than coercing them; verify
      `npm run test` passes with a case that `badge_embedding: "extension"`
      appears nowhere among the checks
- [x] 4.5 Carry the issues as field, severity and message, dropping `expected`
      and `actual`; verify `npm run test` passes with a case that no 64-character
      hash appears in a result
- [x] 4.6 Verify `npm run test` passes with a case that an unavailable result
      carries no checks and no issues

## 5. The endpoint

- [x] 5.1 Add `POST /verify` to the existing `node:http` server, taking a body
      of exactly one field, `claimedToken`, whose value is a token address or
      `null`; verify `npm run typecheck` passes
- [x] 5.2 Reject rather than ignore anything else: an unknown field, a `role`,
      an `outcome`, a `checks` array, a body that is not JSON, or a body that
      does not say what the agent claims — each a 400 naming what was wrong;
      verify `npm run test` passes with a case for each
- [x] 5.3 Verify `npm run test` passes with a case that a request carrying a
      role **does not** get verified — the core rule that a verdict comes from
      the server, enforced at the door
- [x] 5.4 Verify `npm run test` passes with cases that a rejected request and an
      unavailable result are plainly different answers, so nothing downstream
      confuses "you asked wrongly" with "the check could not be run"
- [x] 5.5 Confirm the existing rules still cover the new endpoint: verify
      `npm run test` passes with cases that `/verify` is answered for the
      configured origin and not for another, and that the server still answers
      `/health` after the registry has failed repeatedly
- [x] 5.6 Confirm nothing about the settings leaks: verify the endpoint's
      answers and any logging name no setting value, the registry URL included

## 6. The live check, excluded by construction

- [x] 6.1 Record the two fixtures as constants — 1309 →
      `JyP9USAPxy4jtXQMrtKT9`, 1484 → `JyP9XjhfyVMA6MyyU4S8Y` — with a comment
      saying they were resolved once with `agent_of` and are not looked up at
      run time; verify `npm run typecheck` passes
- [x] 6.2 Add `server/src/badge-check.network.test.ts` asserting against the
      live registry that 1309 passes as legit and 1484 fails as villain, and
      that 1484's failing check is `hash_matches_on_chain`; verify
      `npm run test:network` passes
- [x] 6.3 Confirm it is excluded by construction: verify `npm run test` runs no
      network test and that the existing `vitest.config.mjs` exclusion covers
      the new file without being edited
- [x] 6.4 Confirm no standard test can reach the registry. **The literal grep
      does not hold and something stronger does**: the URL appears in four
      standard test files as inert settings-fixture data, never as something
      called. What matters is that `fetch` lives in `registry.ts` alone, every
      case in the standard registry test stubs it, and its URL is
      `registry.invalid` — a reserved TLD that cannot resolve even if a stub
      were missed

## 7. The dev fixtures now say something true

- [x] 7.1 Change the harness's and the tests' claimed tokens from `'1309'` to
      the token address, since a claimed token is now an address; verify
      `npm run check` passes
- [x] 7.2 Confirm the game core was untouched by that: verify no file in
      `web/src/game` changed, because the token is opaque to it

## 8. Integration checks

- [x] 8.1 Confirm nothing out of scope crept in: grep the new modules for
      payment, delivery, signing, keys and a hash-chained log, and verify there
      are no matches
- [x] 8.2 Confirm the web side is untouched apart from the fixtures: verify
      `git diff --stat web/src/services web/src/ui web/src/scene` is empty —
      the port is slice 3
- [x] 8.3 Confirm the server still builds for production and ships no test
      code: verify `npm run build` exits 0 and `server/dist` contains no file
      matching `test`
- [x] 8.4 Confirm the layer and secret rules still hold: verify `npm run lint`
      passes with the boundaries rules unchanged, and that nothing prints
      `process.env` or a setting's value
- [x] 8.5 Run `npm run check` and verify it exits 0 across all three workspaces

## Verification evidence

**The live registry, run by hand** (`npm run test:network --workspace
@voxel-guard/server`, 6 cases, all passing). The verdicts, through the real
endpoint on testnet:

```
1309 legit merchant  JyP9USAPxy4jtXQMrtKT9
  outcome: passed  role: legit
  checks: 14 total, 0 failing

1484 villain         JyP9XjhfyVMA6MyyU4S8Y
  outcome: failed  role: villain
  checks: 14 total, 1 failing
    FAILED  hash_matches_on_chain
    issue   metadata_hash [error] card SHA-256 does not match the on-chain
            metadata_hash
```

Exactly what Machine A established, now reached through the game's own
vocabulary — and the result says *why* 1484 failed, which is what the Agent
Card will need.

**Task 1.3 — an outage cannot carry a verdict.** Constructing one with checks:

```
error TS2353: Object literal may only specify known properties, and 'checks'
  does not exist in type '{ readonly outcome: "unavailable";
  readonly reason: string; }'
```

**Task 2.5 — every protocol surprise is an outage.** Eight stubbed cases: a
JSON-RPC `error` member, an id that does not match the request, a `result` with
no content, prose at HTTP 200, prose inside a valid envelope, an unparseable
event stream, a 503, and a timeout. Plus a `fetch` that rejects outright. All
nine answer `{ ok: false, reason }`; none throws.

**Task 2.1c found a real bug, which is why the case exists.** An event stream
may carry a keep-alive or a progress notification before the answer, and
`data: {}` parses perfectly well as an object — so the first draft returned the
ping as the response. A JSON-RPC response must carry `result` or `error`, and
the parser now requires it.

**A test-only correction worth noting**: the multi-line event-stream case first
split the message at an arbitrary midpoint, which can land inside a string
literal and does not survive the newline join. A real server splits between
tokens. The test now splits after a comma — the client was right, the test was
not.

**Task 4.3 — the order of the mapping is load-bearing.** A report with
`card_fetched: false` *and* `hash_matches_on_chain: false` *and*
`badge_present: false` still reads `unavailable`, because the outage is read
before any verdict.

**Task 4.4 — `badge_embedding` is not a check.** It is the registry's one
non-boolean entry, and neither the string nor its name appears anywhere in a
result.

**Task 5.3 — a sender can never supply the verdict.** A villain's token with
`role: 'legit'` helpfully attached is a 400, and the badge check is never
called. Nine rejection cases in total, each asserting that nothing was
verified.

**Task 8.3** — `server/dist` holds eight production modules and zero test
files.

**Task 8.5** — `npm run check` exits 0: 223 web tests, 113 server tests.

### Deviations worth noting

- **Making `checks` required rather than optional had consequences**, and they
  were taken rather than dodged. The stand-ins now report the real registry's
  check names, so the harness shows the shape the server really produces, and
  whole-result equality assertions in two test files became assertions about
  the verdict — which is what they were actually testing. A `checks?` would
  have avoided the churn and weakened the requirement to nothing.
- **Task 6.4's literal check does not hold**, and the structural one is
  stronger. Recorded above.
- **The dev fixtures' claimed token changed** from `'1309'` to
  `'JyP9USAPxy4jtXQMrtKT9'`, since a claimed token is now a token address. No
  file in `web/src/game` changed: the token is opaque to the game core, exactly
  as `agent-identity` says.
- **`readText` gained an optional fallback**, so the registry URL can have a
  default in the same way the timeouts do. The problem type is untouched, so a
  wrong value still names the setting and never its value.

## Workflow follow-up

- Commit and push the change once `npm run check` passes.
- Archive the change after the project's review requirements are satisfied.
- Note in the handoff that the badge check is real, which fixtures stand for the
  legit and broken agents, that the token-encoding open decision is now closed
  (it is the CIS-8004 token address), and that slice 3
  (`verification-web-port`) is next.

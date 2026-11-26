# Tasks

Every task ends with the command named in it passing, run on the `.nvmrc` Node
(26.13.1). Per the standing rule, **commit or stash before any probe that
reverts files**; never `git checkout` over uncommitted work. **Never print, log
or commit a secret.**

**This change depends on slice 1 (`shared-types-package`) being archived** — the
check type goes in that package.

## 1. The vocabulary the checks need

- [ ] 1.1 Add `VerificationCheck` (`{ name, passed }`) and `VerificationIssue`
      (`{ field, severity, message }`) to `@voxel-guard/shared-types`, as plain
      data with no runtime code; verify `npm run typecheck` passes
- [ ] 1.2 Add `checks` and `issues` to the `passed` and `failed` branches of
      `VerificationResult` and **to neither on `unavailable`**, so an outage has
      nowhere to carry a verdict; verify `npm run typecheck` passes
- [ ] 1.3 Prove `unavailable` cannot carry checks: temporarily add `checks` to an
      unavailable result, confirm `tsc` rejects it, record the error text in the
      change, then revert and verify `npm run typecheck` passes — **commit or
      stash before this probe**
- [ ] 1.4 Verify `npm run test` passes with a case that a result carrying checks
      survives being written to text and read back unchanged, in the same order
      — the recordability requirement now covers the checks

## 2. The registry client, dependency-free

- [ ] 2.1 Add `server/src/registry.ts` speaking JSON-RPC over `fetch`:
      `initialize` then the `notifications/initialized` notification, once per
      process, before any `tools/call`; parse the envelope and then the payload
      string inside `result.content[0].text`; verify `npm run typecheck` passes
- [ ] 2.1a Carry the session properly: if `initialize` returns an
      `Mcp-Session-Id` header, send it on every later request; if it does not,
      send none; verify `npm run test` passes with a case for each, against a
      stubbed `fetch`
- [ ] 2.1b Declare the **negotiated** protocol version on later requests —
      whatever `initialize` answered with, not what was asked for — and verify
      `npm run test` passes with a case that a server negotiating down is
      followed rather than contradicted
- [ ] 2.1c Accept either framing: send
      `accept: application/json, text/event-stream`, parse a JSON body
      directly, and reassemble an `text/event-stream` body's `data:` lines into
      the JSON-RPC message; verify `npm run test` passes with a case for each,
      including an event stream split across chunks
- [ ] 2.1d Recover a dropped session: on a `404` from a later call, run the
      handshake again **once** and retry that call — session recovery, not a
      retry of a failed badge check; verify `npm run test` passes with a case
      that a second `404` gives up as an outage
- [ ] 2.2 Confirm no dependency was added: verify `server/package.json` still
      lists only `@concordium/web-sdk` and `@voxel-guard/shared-types`, and that no
      MCP SDK appears in the lockfile
- [ ] 2.3 Add the settings for the registry — its URL and a timeout, with
      defaults — through the existing `config.ts`, reusing its problem type so a
      wrong value still names the setting and never its value; verify
      `npm run test` passes with cases for a missing and a malformed value
- [ ] 2.4 Add the timeout the same way `chain.ts` does — our own timer, not only
      the transport's — and turn anything thrown into a reason; verify
      `npm run typecheck` passes
- [ ] 2.5 Verify `npm run test` passes with cases, against a stubbed `fetch`,
      that **every** protocol surprise becomes an outage rather than a verdict or
      a crash: a JSON-RPC `error` member, a response id that does not match the
      request, a `result` without the expected content, a payload that is prose
      rather than JSON, an unparseable event stream, a non-2xx status, a missing
      session where one is required, and a timeout
- [ ] 2.6 Confirm no protocol surprise can throw: verify every path out of the
      registry client returns a value, and that a stubbed `fetch` rejecting
      outright still produces an outage with a reason
- [ ] 2.7 Confirm it only reads: grep `registry.ts` for anything that signs,
      submits or writes, and verify the only tool it names is `check_badge`

## 3. The badge check behind its interface

- [ ] 3.1 Add `server/src/badge-check.ts` with a one-method `BadgeCheck`
      interface returning a badge report or an outage — **never throwing** — and
      its real implementation over the registry client; verify
      `npm run typecheck` passes
- [ ] 3.2 Validate the claimed token's format before calling — short base58, no
      scheme, no slash, no colon, plausible length — so a malformed claim never
      reaches the registry and never produces its prose-at-200 reply; verify
      `npm run test` passes with cases for a valid address, a numeric id, a CAIP
      composite and an account-length address
- [ ] 3.3 Verify `npm run test` passes with a case that nothing is called at all
      when the agent claims no token

## 4. The mapping, in one place and in a fixed order

- [ ] 4.1 Add one function from a badge report to a verification result,
      implementing the order exactly: absent claim → stranger; not found on
      chain → stranger; card not fetched → unavailable; `badge_valid` →
      legit; otherwise → villain; verify `npm run typecheck` passes
- [ ] 4.2 Verify `npm run test` passes with a case per branch, including that an
      agent not found on chain is a **stranger and not a villain** — the
      obligation `service-interfaces` recorded, now tested
- [ ] 4.3 Verify `npm run test` passes with a case that a report with
      `card_fetched` false is **unavailable and not villain**, even when other
      checks also failed, because an outage is read before a verdict
- [ ] 4.4 Carry the checks: take only the boolean entries from the report's
      `checks`, ignoring non-boolean ones rather than coercing them; verify
      `npm run test` passes with a case that `badge_embedding: "extension"`
      appears nowhere among the checks
- [ ] 4.5 Carry the issues as field, severity and message, dropping `expected`
      and `actual`; verify `npm run test` passes with a case that no 64-character
      hash appears in a result
- [ ] 4.6 Verify `npm run test` passes with a case that an unavailable result
      carries no checks and no issues

## 5. The endpoint

- [ ] 5.1 Add `POST /verify` to the existing `node:http` server, taking a body
      of exactly one field, `claimedToken`, whose value is a token address or
      `null`; verify `npm run typecheck` passes
- [ ] 5.2 Reject rather than ignore anything else: an unknown field, a `role`,
      an `outcome`, a `checks` array, a body that is not JSON, or a body that
      does not say what the agent claims — each a 400 naming what was wrong;
      verify `npm run test` passes with a case for each
- [ ] 5.3 Verify `npm run test` passes with a case that a request carrying a
      role **does not** get verified — the core rule that a verdict comes from
      the server, enforced at the door
- [ ] 5.4 Verify `npm run test` passes with cases that a rejected request and an
      unavailable result are plainly different answers, so nothing downstream
      confuses "you asked wrongly" with "the check could not be run"
- [ ] 5.5 Confirm the existing rules still cover the new endpoint: verify
      `npm run test` passes with cases that `/verify` is answered for the
      configured origin and not for another, and that the server still answers
      `/health` after the registry has failed repeatedly
- [ ] 5.6 Confirm nothing about the settings leaks: verify the endpoint's
      answers and any logging name no setting value, the registry URL included

## 6. The live check, excluded by construction

- [ ] 6.1 Record the two fixtures as constants — 1309 →
      `JyP9USAPxy4jtXQMrtKT9`, 1484 → `JyP9XjhfyVMA6MyyU4S8Y` — with a comment
      saying they were resolved once with `agent_of` and are not looked up at
      run time; verify `npm run typecheck` passes
- [ ] 6.2 Add `server/src/badge-check.network.test.ts` asserting against the
      live registry that 1309 passes as legit and 1484 fails as villain, and
      that 1484's failing check is `hash_matches_on_chain`; verify
      `npm run test:network` passes
- [ ] 6.3 Confirm it is excluded by construction: verify `npm run test` runs no
      network test and that the existing `vitest.config.mjs` exclusion covers
      the new file without being edited
- [ ] 6.4 Confirm no standard test can reach the registry: grep the standard
      tests for the registry URL and verify there are no matches, and that the
      only code that can call it is reached through the interface

## 7. The dev fixtures now say something true

- [ ] 7.1 Change the harness's and the tests' claimed tokens from `'1309'` to
      the token address, since a claimed token is now an address; verify
      `npm run check` passes
- [ ] 7.2 Confirm the game core was untouched by that: verify no file in
      `web/src/game` changed, because the token is opaque to it

## 8. Integration checks

- [ ] 8.1 Confirm nothing out of scope crept in: grep the new modules for
      payment, delivery, signing, keys and a hash-chained log, and verify there
      are no matches
- [ ] 8.2 Confirm the web side is untouched apart from the fixtures: verify
      `git diff --stat web/src/services web/src/ui web/src/scene` is empty —
      the port is slice 3
- [ ] 8.3 Confirm the server still builds for production and ships no test
      code: verify `npm run build` exits 0 and `server/dist` contains no file
      matching `test`
- [ ] 8.4 Confirm the layer and secret rules still hold: verify `npm run lint`
      passes with the boundaries rules unchanged, and that nothing prints
      `process.env` or a setting's value
- [ ] 8.5 Run `npm run check` and verify it exits 0 across all three workspaces

## Workflow follow-up

- Commit and push the change once `npm run check` passes.
- Archive the change after the project's review requirements are satisfied.
- Note in the handoff that the badge check is real, which fixtures stand for the
  legit and broken agents, that the token-encoding open decision is now closed
  (it is the CIS-8004 token address), and that slice 3
  (`verification-web-port`) is next.

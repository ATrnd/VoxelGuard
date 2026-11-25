# Tasks

Every task ends with the command named in it passing, run on the `.nvmrc` Node
(26.13.1) — a shell on an older one trips the engine constraint. Per the
standing rule, **commit or stash before any probe that reverts files**; never
`git checkout` over uncommitted work. **Never print, log or commit a secret.**

## 1. The dependency, pinned to what was proven

- [ ] 1.1 Add `@concordium/web-sdk` to the server workspace pinned to exactly
      `12.1.0`, the version the proposal's proving run used; verify
      `npm install` succeeds on Node 26.13.1 and `npm run check` still exits 0
- [ ] 1.2 Record the resolved versions of `@concordium/web-sdk`,
      `@grpc/grpc-js` and `@concordium/rust-bindings` in the change, and confirm
      the lockfile diff adds nothing unexpected beyond the SDK and its
      dependencies
- [ ] 1.2a Leave `protobufjs`'s postinstall script **unapproved**: confirm
      `npm install` warns about it, confirm the testnet call still works with it
      unapproved, and verify nothing in the workspace runs
      `npm install-scripts approve`. **If something genuinely fails without it,
      stop and report rather than approving it**
- [ ] 1.3 Confirm the package works on this Node before anything is built on it:
      import `ConcordiumGRPCNodeClient` from `@concordium/web-sdk/nodejs` in the
      server workspace and verify `npm run typecheck` passes — if the import or
      its types fail on Node 26, **stop and report it rather than working
      around it**

## 2. Configuration, and what a refusal may say

- [ ] 2.1 Add `server/src/config.ts` reading every setting from `process.env` in
      this one module and returning either settings or a list of problems,
      collecting **every** problem rather than stopping at the first; verify
      `npm run typecheck` passes
- [ ] 2.2 Give a problem no field that could hold a value — `{ name, expected }`
      and nothing else — so a leak is a compile error rather than a review
      note; verify `npm run typecheck` passes
- [ ] 2.3 Validate `CCD_NETWORK` against the networks the code knows (`testnet`
      only for now) rather than echoing it, so health can never name a network
      nobody configured; verify `npm run typecheck` passes
- [ ] 2.4 Apply the defaults — port 8787, timeout 5000ms — and require the rest;
      verify `npm run test` passes with cases for a complete environment, a
      missing required setting, a malformed port, an unknown network, and
      defaults applied when optional settings are absent
- [ ] 2.5 Verify `npm run test` passes with a case that three missing settings
      are **all** named in one refusal, not just the first
- [ ] 2.6 Verify `npm run test` passes with a case that a wrong *and* sensitive
      value is never reported: the problem names the setting and what was
      expected, and the value appears nowhere in the output
- [ ] 2.7 Fill in `.env.example` with every name the server reads, placeholder
      values only, and verify every required name in `config.ts` appears in it
      — and that nothing in it looks like a real value
- [ ] 2.8 Load the environment with Node's own `--env-file=.env` on the server's
      `dev` and `start` scripts — the strict form, so a missing file fails at
      once — and verify `npm run dev:server` starts from a copied `.env.example`
      with no `dotenv` dependency added
- [ ] 2.9 Confirm no code of ours reads an env file: grep the workspace for
      `.env`, `readFile` and `dotenv`, and verify the only mentions are the
      scripts and the example file — nothing that could read settings and log
      what it found
- [ ] 2.10 Confirm `.env` cannot be committed: verify it is ignored by git, and
      that `git check-ignore .env` agrees

## 3. The chain, behind an interface

- [ ] 3.1 Add `server/src/chain.ts` with the `ChainClient` interface — one
      `check()` returning reachable-with-details or unreachable-with-reason,
      never throwing — and its real implementation over
      `ConcordiumGRPCNodeClient`; verify `npm run typecheck` passes
- [ ] 3.2 Report the node's version and the chain height from one read-only
      call, with the height as text because the chain's height is a `bigint` and
      JSON has no such thing; verify `npm run typecheck` passes
- [ ] 3.3 Enforce the timeout in our own code as well as passing it to the SDK,
      and turn anything thrown — refused connection, TLS failure, protocol
      error, timeout — into a reason; verify `npm run typecheck` passes
- [ ] 3.4 Confirm the call only reads: grep `chain.ts` for anything that sends,
      signs or submits, and verify there is none
- [ ] 3.5 Verify `npm run test` passes with cases, against stand-ins, that a
      reachable node reports its version and height, that a refusing node
      reports unavailable with a reason, and that a node slower than the timeout
      reports unavailable without the test waiting for real time

## 4. The two answers, as data

- [ ] 4.1 Add `health(settings)` returning that the server is up and which
      network it is configured for, as a plain object; verify `npm run test`
      passes with a case that it names the configured network
- [ ] 4.2 Add `status(settings, chain)` returning the health answer plus the
      chain's answer; verify `npm run test` passes with cases that a reachable
      chain reports version and height, and that an unavailable chain still
      reports the server itself as up
- [ ] 4.3 Verify `npm run test` passes with a case that after a stand-in reports
      unavailable and then recovers, the next status reads reachable — nothing
      about the outage is remembered

## 5. The HTTP server

- [ ] 5.1 Add `server/src/http.ts` building a `node:http` server over the two
      handlers, serialising their objects as JSON with the right content type;
      verify `npm run typecheck` passes
- [ ] 5.2 Listen on `127.0.0.1` written as a constant in this module, with no
      setting that could widen it; verify `npm run typecheck` passes
- [ ] 5.3 Confirm the server is never offered to the network: grep the whole
      workspace for `0.0.0.0`, `::`, and any host read from the environment, and
      verify there is none
- [ ] 5.4 Add CORS permitting exactly the configured web origin — one origin,
      never a wildcard, never a list — including the preflight reply; verify
      `npm run typecheck` passes
- [ ] 5.5 Verify `npm run test` passes with cases that `/health` and `/status`
      answer with JSON, an unknown path is a 404, a request from the configured
      origin is told that origin is allowed, a request from another origin is
      not, and the allowed-origin header is never `*`
- [ ] 5.6 Make `server/src/index.ts` read the configuration, refuse to start
      with a problem list when it is wrong, and otherwise listen and say so —
      naming settings only, never values; verify `npm run typecheck` passes
- [ ] 5.7 Verify `npm run test` passes with a case that a server given a bad
      configuration never listens
- [ ] 5.8 Confirm nothing writes a secret: grep the workspace for anything
      printing `process.env` as a whole or a setting's value, and verify there
      is none

## 6. One real-network check, excluded by construction

- [ ] 6.1 Add `server/vitest.config.ts` excluding `**/*.network.test.ts` from
      the default run, with the exclusion in the config rather than the script
      so a second network test cannot drift into the standard checks; verify
      `npm run test` passes and runs no network test
- [ ] 6.2 Add a `test:network` script in the server workspace running exactly
      that pattern, and verify it is absent from `npm run check`
- [ ] 6.3 Add `server/src/chain.network.test.ts` calling the real testnet
      through the real client — a reachable node, a version string, a height
      that is a positive number as text; verify `npm run test:network` passes
      against `grpc.testnet.concordium.com:20000`
- [ ] 6.4 Prove the exclusion holds: confirm `npm run check` passes with the
      machine's network disabled, or with the node address pointed at an
      unreachable host, so a commit never needs the internet — **commit or stash
      first if this probe edits anything**

## 7. Documentation and integration checks

- [ ] 7.1 Add the server's setup and run instructions to `README.md` — copying
      `.env.example` to `.env`, the exact start command including `--env-file`,
      the two endpoints, and that it listens on the local machine only; verify a
      reader can start the server from the README alone
- [ ] 7.2 Confirm nothing out of scope crept in: grep the workspace for badge
      checks, payments, keys, signing, delivery and the hash-chained log, and
      verify there are no matches
- [ ] 7.3 Confirm `web/` is untouched: verify `git diff --stat web/` is empty,
      and that no port or result type was copied into the server — the contracts
      package is recorded as direction in the proposal, not built here
- [ ] 7.4 Confirm the server still builds for production: verify `npm run build`
      emits `server/dist`, that `node --env-file=.env dist/index.js` starts, and
      that `node dist/index.js` with no environment refuses while naming the
      settings — the correct failure, and one that says what to do
- [ ] 7.5 Run `npm run check` and verify it exits 0 across both workspaces

## Workflow follow-up

- Commit and push the change once `npm run check` passes.
- Archive the change after the project's review requirements are satisfied.
- Note in the handoff that the Concordium packages are proven on Node 26.13.1,
  with the versions, and that the contracts package is the recorded direction
  for sharing result types with the first change that needs one.

# Tasks

Every task ends with the command named in it passing, run on the `.nvmrc` Node
(26.13.1). Per the standing rule, **commit or stash before any probe that
reverts files**; never `git checkout` over uncommitted work. **Never print, log
or commit a secret.**

**Depends on slice 2 (`verification-server`) being archived** — this calls the
endpoint it built. No change to that endpoint belongs here: if this slice wants
one, that is a finding to report.

## 1. Believing a reply only when it is shaped like one

- [ ] 1.1 Add `web/src/services/verification.ts` with
      `asVerificationResult(body: unknown): VerificationResult | null` — the one
      way a reply becomes a result; verify `npm run typecheck` passes
- [ ] 1.2 Accept a well-formed `passed`, `failed` and `unavailable`, including
      the `checks` and `issues` a verdict carries; verify `npm run test` passes
      with a case for each
- [ ] 1.3 Verify `npm run test` passes with cases that each of these answers
      `null`: not an object, an unknown `outcome`, `passed` with a role other
      than legit, `failed` with legit, `unavailable` carrying a role,
      `unavailable` with no reason, and `checks` that is not an array of
      name-and-passed
- [ ] 1.4 Verify `npm run test` passes with a case that an **unknown extra
      field is ignored rather than rejected**, so a newer server that adds
      information stays compatible
- [ ] 1.5 Confirm a contradiction cannot be repaired into a result: grep the
      module for anything that fills in or corrects a role, and verify there is
      none — a contradictory reply is refused, not mended

## 2. The port

- [ ] 2.1 Add `createVerificationPort({ serverUrl, timeoutMs })` returning a
      `VerificationPort`, holding no state between calls; verify
      `npm run typecheck` passes
- [ ] 2.2 Send `POST /verify` with a body of exactly `{ claimedToken }` — the
      agent's claimed token or `null` — and nothing else; verify `npm run test`
      passes with a case that asserts the whole request body, and one that the
      agent's name, id and claimed service are absent from it
- [ ] 2.3 Give up after `timeoutMs` using `AbortSignal.timeout`, since `fetch`
      has no timeout of its own; verify `npm run test` passes with a case that a
      server which never answers becomes unavailable without the test waiting
      for real time
- [ ] 2.4 Map every failure to `unavailable` with its own short reason —
      unreachable, timed out, non-OK, rejected, unparseable, failed validation —
      written by us and never built from the response body; verify
      `npm run test` passes with a case for each
- [ ] 2.5 Verify `npm run test` passes with a case that a successful verdict
      comes through unchanged, checks and issues included
- [ ] 2.6 Verify `npm run test` passes with a case that an agent claiming no
      token sends `claimedToken: null` and is answered normally
- [ ] 2.7 Confirm the port never throws: verify every path returns a value, and
      that a `fetch` which rejects outright still answers `unavailable`

## 3. A request we got wrong, impossible to miss

- [ ] 3.1 Treat a `400` as `unavailable` to the game **and** report it loudly —
      `console.error` with the status and the server's own `error` text, since a
      400 can only mean the browser sent something the endpoint refuses; verify
      `npm run typecheck` passes
- [ ] 3.2 Verify `npm run test` passes with a case that a 400 answers
      `unavailable` *and* writes to the console, and that an ordinary outage
      (unreachable) does **not** write that same report — the two are
      distinguishable
- [ ] 3.3 Verify `npm run test` passes with a case that the reported text
      carries no setting value — not the server URL — so the log cannot leak
      configuration
- [ ] 3.4 Re-export the port from `web/src/services/index.ts`; verify
      `npm run lint` passes with the layer rules unchanged

## 4. The harness switch

- [ ] 4.1 Add the choice to the harness's `Cast` — verify against the stand-in
      or the real server — defaulting to the stand-in so the standard tests and
      the offline guarantee are unchanged; verify `npm run typecheck` passes
- [ ] 4.2 Assemble it in `round-session.ts`: a real verification port when
      chosen, stand-in payment and delivery either way, with the server address
      from `import.meta.env.VITE_SERVER_URL` defaulting to
      `http://127.0.0.1:8787`; verify `npm run typecheck` passes
- [ ] 4.3 Add the switch to the page as one more cast control, starting a fresh
      session when it changes, exactly as the other cast choices do; verify
      `npm run test` passes with a case that pressing it rebuilds the session
- [ ] 4.4 Confirm the page still cannot reach `services`: verify `npm run lint`
      passes with the `no-restricted-imports` rule on `round-page.ts` unchanged,
      and that the page names neither the port nor the stand-ins
- [ ] 4.5 Show a bad request distinctly in the activity list — "the request was
      wrong", not merely "unavailable"; verify `npm run test` passes with a case
      for it
- [ ] 4.6 Verify `npm run test` passes with a case that choosing the real server
      while nothing is listening leaves the agent unbranded, the round
      continuing, and the stand-in choosable again

## 5. Settings and documentation

- [ ] 5.1 Add `VITE_SERVER_URL` to `.env.example` with a placeholder and a note
      that it must agree with the server's `WEB_ORIGIN`; verify every setting
      the web side reads appears there
- [ ] 5.2 Document in the README how to run both halves together — the server,
      the web dev server, and the harness switch — **including that Vite taking
      a different port breaks CORS until `WEB_ORIGIN` matches**; verify a reader
      can do it from the README alone
- [ ] 5.3 Note in `web/src/dev/README.md` that the harness can now verify
      against the real server, and what that needs running

## 6. End to end, by hand

- [ ] 6.1 With the server running and the harness set to the real server, play
      a whole round by hand: the legit agent passes as legit, and the round
      reaches a collected delivery through stand-in payment and delivery; record
      what the readouts showed
- [ ] 6.2 By hand, verify the villain's token address against the real server
      and confirm the round shows it failing as a villain, with the failing
      check visible in the activity list
- [ ] 6.3 By hand, stop the server mid-round and confirm verification reads
      unavailable, the agent is not branded, and the harness keeps working
- [ ] 6.4 By hand, point `WEB_ORIGIN` at the wrong origin and confirm the
      failure is reported as unavailable with the cause visible in the console
      — the CORS case the README warns about

## 7. Integration checks

- [ ] 7.1 Confirm no standard check needs the network: verify `npm run check`
      passes with the machine offline, and that the real port is never
      constructed by a standard test
- [ ] 7.2 Confirm the server is untouched: verify `git diff --stat server/` is
      empty
- [ ] 7.3 Confirm the game core is untouched: verify `git diff --stat
      web/src/game/` is empty — the port interface was already right
- [ ] 7.4 Confirm the layer rules hold: verify `scene` and `ui` import nothing
      from `services`, and that nothing outside `main.ts` imports `dev`
- [ ] 7.5 Confirm nothing out of scope crept in: grep the new modules for
      payment, delivery, a hash-chained log and retries, and verify there are no
      matches
- [ ] 7.6 Run `npm run check` and verify it exits 0 across all three workspaces

## Workflow follow-up

- Commit and push the change once `npm run check` passes.
- Archive the change after the project's review requirements are satisfied.
- Note in the handoff that verification is now real end to end, that the harness
  can switch between the stand-in and the real server, and that `main.ts` is
  still unwired for players because a round cannot yet be completed — which
  belongs to the payment change.

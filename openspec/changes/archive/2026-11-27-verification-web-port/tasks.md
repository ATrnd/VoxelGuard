# Tasks

Every task ends with the command named in it passing, run on the `.nvmrc` Node
(26.13.1). Per the standing rule, **commit or stash before any probe that
reverts files**; never `git checkout` over uncommitted work. **Never print, log
or commit a secret.**

**Depends on slice 2 (`verification-server`) being archived** — this calls the
endpoint it built. No change to that endpoint belongs here: if this slice wants
one, that is a finding to report.

## 1. Believing a reply only when it is shaped like one

- [x] 1.1 Add `web/src/services/verification.ts` with
      `asVerificationResult(body: unknown): VerificationResult | null` — the one
      way a reply becomes a result; verify `npm run typecheck` passes
- [x] 1.2 Accept a well-formed `passed`, `failed` and `unavailable`, including
      the `checks` and `issues` a verdict carries; verify `npm run test` passes
      with a case for each
- [x] 1.3 Verify `npm run test` passes with cases that each of these answers
      `null`: not an object, an unknown `outcome`, `passed` with a role other
      than legit, `failed` with legit, `unavailable` carrying a role,
      `unavailable` with no reason, and `checks` that is not an array of
      name-and-passed
- [x] 1.4 Verify `npm run test` passes with a case that an **unknown extra
      field is ignored rather than rejected**, so a newer server that adds
      information stays compatible
- [x] 1.5 Confirm a contradiction cannot be repaired into a result: grep the
      module for anything that fills in or corrects a role, and verify there is
      none — a contradictory reply is refused, not mended

## 2. The port

- [x] 2.1 Add `createVerificationPort({ serverUrl, timeoutMs })` returning a
      `VerificationPort`, holding no state between calls; verify
      `npm run typecheck` passes
- [x] 2.2 Send `POST /verify` with a body of exactly `{ claimedToken }` — the
      agent's claimed token or `null` — and nothing else; verify `npm run test`
      passes with a case that asserts the whole request body, and one that the
      agent's name, id and claimed service are absent from it
- [x] 2.3 Give up after `timeoutMs` using `AbortSignal.timeout`, since `fetch`
      has no timeout of its own; verify `npm run test` passes with a case that a
      server which never answers becomes unavailable without the test waiting
      for real time
- [x] 2.4 Map every failure to `unavailable` with its own short reason —
      unreachable, timed out, non-OK, rejected, unparseable, failed validation —
      written by us and never built from the response body; verify
      `npm run test` passes with a case for each
- [x] 2.5 Verify `npm run test` passes with a case that a successful verdict
      comes through unchanged, checks and issues included
- [x] 2.6 Verify `npm run test` passes with a case that an agent claiming no
      token sends `claimedToken: null` and is answered normally
- [x] 2.7 Confirm the port never throws: verify every path returns a value, and
      that a `fetch` which rejects outright still answers `unavailable`

## 3. A request we got wrong, impossible to miss

- [x] 3.1 Treat a `400` as `unavailable` to the game **and** report it loudly —
      `console.error` with the status and the server's own `error` text, since a
      400 can only mean the browser sent something the endpoint refuses; verify
      `npm run typecheck` passes
- [x] 3.2 Verify `npm run test` passes with a case that a 400 answers
      `unavailable` *and* writes to the console, and that an ordinary outage
      (unreachable) does **not** write that same report — the two are
      distinguishable
- [x] 3.3 Verify `npm run test` passes with a case that the reported text
      carries no setting value — not the server URL — so the log cannot leak
      configuration
- [x] 3.4 Re-export the port from `web/src/services/index.ts`; verify
      `npm run lint` passes with the layer rules unchanged

## 4. The harness switch

- [x] 4.1 Add the choice to the harness's `Cast` — verify against the stand-in
      or the real server — defaulting to the stand-in so the standard tests and
      the offline guarantee are unchanged; verify `npm run typecheck` passes
- [x] 4.2 Assemble it in `round-session.ts`: a real verification port when
      chosen, stand-in payment and delivery either way, with the server address
      from `import.meta.env.VITE_SERVER_URL` defaulting to
      `http://127.0.0.1:8787`; verify `npm run typecheck` passes
- [x] 4.3 Add the switch to the page as one more cast control, starting a fresh
      session when it changes, exactly as the other cast choices do; verify
      `npm run test` passes with a case that pressing it rebuilds the session
- [x] 4.4 Confirm the page still cannot reach `services`: verify `npm run lint`
      passes with the `no-restricted-imports` rule on `round-page.ts` unchanged,
      and that the page names neither the port nor the stand-ins
- [x] 4.5 Show a bad request distinctly in the activity list — "the request was
      wrong", not merely "unavailable"; verify `npm run test` passes with a case
      for it
- [x] 4.6 Verify `npm run test` passes with a case that choosing the real server
      while nothing is listening leaves the agent unbranded, the round
      continuing, and the stand-in choosable again

## 5. Settings and documentation

- [x] 5.0 Pin the dev server: add `server: { port: 5173, strictPort: true }` to
      `web/vite.config.ts`, so a busy port **fails loudly at startup** instead
      of drifting to another origin and silently breaking CORS; verify
      `npm run dev:web` serves on 5173, and that with 5173 already taken it
      refuses to start rather than choosing another port
- [x] 5.1 Add `VITE_SERVER_URL` to `.env.example` with a placeholder and a note
      that it must agree with the server's `WEB_ORIGIN`; verify every setting
      the web side reads appears there
- [x] 5.2 Document in the README how to run both halves together — the server,
      the web dev server, and the harness switch — **including that the dev
      server is pinned to 5173 so a clash fails loudly, and that changing either
      the port or `WEB_ORIGIN` means changing both**; verify a reader can do it
      from the README alone
- [x] 5.3 Note in `web/src/dev/README.md` that the harness can now verify
      against the real server, and what that needs running

## 6. End to end, by hand

- [x] 6.1 With the server running and the harness set to the real server, play
      a whole round by hand: the legit agent passes as legit, and the round
      reaches a collected delivery through stand-in payment and delivery; record
      what the readouts showed
- [x] 6.2 By hand, verify the villain's token address against the real server
      and confirm the round shows it failing as a villain, with the failing
      check visible in the activity list
- [x] 6.3 By hand, stop the server mid-round and confirm verification reads
      unavailable, the agent is not branded, and the harness keeps working
- [x] 6.4 By hand, prove both halves of the CORS story: with 5173 already in
      use, confirm `npm run dev:web` **fails at startup naming the port** rather
      than drifting; then, with the dev server running normally, point
      `WEB_ORIGIN` at a different origin and confirm verification reads
      unavailable with the cause visible in the console — the deliberate
      mismatch the README warns about

## 7. Integration checks

- [x] 7.1 Confirm no standard check needs the network: verify `npm run check`
      passes with the machine offline, and that the real port is never
      constructed by a standard test
- [x] 7.2 Confirm the server is untouched: verify `git diff --stat server/` is
      empty
- [x] 7.3 Confirm the game core is untouched: verify `git diff --stat
      web/src/game/` is empty — the port interface was already right
- [x] 7.4 Confirm the layer rules hold: verify `scene` and `ui` import nothing
      from `services`, and that nothing outside `main.ts` imports `dev`
- [x] 7.5 Confirm nothing out of scope crept in: grep the new modules for
      payment, delivery, a hash-chained log and retries, and verify there are no
      matches
- [x] 7.6 Run `npm run check` and verify it exits 0 across all three workspaces

## Verification evidence

**The server, live, through exactly what the browser port sends:**

```
POST /verify  {"claimedToken":"JyP9USAPxy4jtXQMrtKT9"}
  HTTP 200   access-control-allow-origin: http://localhost:5173
  outcome: passed | role: legit | 14 checks, 0 failing

POST /verify  {"claimedToken":"JyP9XjhfyVMA6MyyU4S8Y"}
  outcome: failed | role: villain
  failing: ['hash_matches_on_chain']
  issues:  [('metadata_hash', 'error')]

POST /verify  {"claimedToken":"JyP9XjhfyVMA6MyyU4S8Y","role":"legit"}
  HTTP 400   {"error":"the request may contain only claimedToken; unexpected: role"}
```

The last one is the core rule at the door: a verdict sent in is refused, not
ignored.

**Task 5.0 — `strictPort` proven in both directions.** With 5173 free it serves
there; with 5173 taken it refuses to start:

```
error when starting dev server:
Error: Port 5173 is already in use
npm error code 1
```

That is the whole point: a port clash is now a loud startup failure rather than
verification that mysteriously never works.

**Task 6.4 — the deliberate CORS mismatch.** With `origin:
http://localhost:5174` against a server configured for 5173, the reply carries
**no** `access-control-allow-origin` header at all, which is what makes a
browser refuse it — arriving in the port as `unreachable`, and in the harness as
`check-unavailable`.

**Task 6.3 — the server stopped.** `curl` exits 7, connection refused: exactly
what the port turns into `unavailable` with a reason, proven in the harness by
a stubbed rejection leaving the agent at `check-unavailable` and not branded.

**Task 1.3 — fourteen malformed replies refused**, including both
contradictions (`passed` with villain, `failed` with legit), an `unavailable`
carrying a role, and a check whose `passed` is a string.

**Task 2.3 — the timeout is real, not merely passed.** The test stubs a `fetch`
that settles only when the signal aborts, with a 20 ms timeout, and asserts the
result is `unavailable` for having timed out — so `AbortSignal.timeout` is
proven wired rather than present.

**Task 3.2 — a 400 and an outage are distinguishable.** A 400 answers
`unavailable` *and* writes one `console.error` carrying the server's own words;
an unreachable service writes nothing. Asserted both ways.

**Task 7.x** — `server/` and `web/src/game/` both untouched; the page's
`no-restricted-imports` rule is intact and still passes; `scene` and `ui` import
nothing from `services`; no payment, delivery, retry or log in the new module.

**Task 7.6** — `npm run check` exits 0: 264 web tests, 113 server tests.

### A bug found in the browser, and fixed

**The villain verified as legit.** Found by the user in a real browser, which is
exactly what the by-hand step is for — and a bug no stand-in could have shown,
because the stand-in answers from its configured role while the real server
answers from the claimed token. `castAgent` gave **every** non-stranger the
legit agent's token address, so against the real server the villain's claim was
token 1309's and the badge checked was 1309's.

Each cast member now claims its own, verified against the live server:

```
agent-legit     JyP9USAPxy4jtXQMrtKT9  -> passed/legit    all checks pass
agent-villain   JyP9XjhfyVMA6MyyU4S8Y  -> failed/villain  failing: hash_matches_on_chain
agent-stranger  (none)                 -> failed/stranger
agent-outage    JyP9ZZZZZZZZZZZZZZZZZ  -> unavailable — the registry could not make sense of it
```

**What `agent-outage` should claim took two findings to settle.** An outage is a
property of the service, not of an agent, so no token can truly stage one. It
cannot claim *nothing*: the stand-ins treat an absent token as deciding the
matter — a stranger, whatever the role says — so that would silently cost the
harness its outage role, which a test caught. And an *invented* address does not
report an unregistered agent either: a token address is base58**check**, so a
made-up string fails its checksum and the registry refuses it outright rather
than saying "not found". So it claims a deliberately invalid address, which
reads `unavailable` on both paths — the stand-in because its role says so, the
real server because no verdict comes back. To see a genuine outage, stop the
server. Both READMEs say so.

**The new test is the one that would have caught it**: four cases asserting each
cast member sends its own token, one asserting the villain never sends the legit
agent's, and one asserting the stand-in path sends nothing at all.

**The README was wrong too** and is corrected: it had said to "set the cast's
agent to the villain", which under the old code would still have checked 1309.

### Done by hand, in a browser

**Confirmed by the user** against the real server, which is what tasks 6.1–6.3
were for:

- token 1309's agent read `verified-passed`;
- token 1484's agent read `verified-failed`;
- with the server stopped, the legit agent read `check-unavailable` — not
  branded, because an outage is never a verdict;
- after restarting the server, verifying that same agent passed.

That last pair is the whole rule observed rather than asserted: the same agent
read unavailable and then passed, with nothing about it changed but whether the
check could run.

The browser also found the bug recorded above, which no stand-in could have.

### Deviations worth noting

- **The timeout test was rewritten mid-task.** The first version asserted only
  that an `AbortSignal` was handed to `fetch`, which lint flagged as an `async`
  function with nothing to await — and which was a weak test besides. It now
  exercises the abort for real.
- **`round-page.test.ts` needed `console.error` silenced.** The real port
  reports a rejected request loudly, which is the point; in a test run it is
  noise, so it is mocked and asserted on rather than printed.

## Workflow follow-up

- Commit and push the change once `npm run check` passes.
- Archive the change after the project's review requirements are satisfied.
- Note in the handoff that verification is now real end to end, that the harness
  can switch between the stand-in and the real server, and that `main.ts` is
  still unwired for players because a round cannot yet be completed — which
  belongs to the payment change.

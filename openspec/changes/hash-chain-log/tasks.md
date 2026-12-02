# Tasks

**Status: 0/21 — proposed, 2026-12-02.**
Twenty-one tasks in eight sections. The deferred checks-in-the-log question is
decided in `design.md` before any of them: the checks are recorded, as their
own entry in the same chain, and no event changes shape.

Each section ends with `npm run check`, a commit and a push, and then waits for
the go-ahead before the next one. Section 7 is the by-hand browser round and
the tamper; it spends no EUDemo, because nothing in it pays for anything, but
it does require the server and the harness running together.

## 1. The log's vocabulary

- [ ] 1.1 Declare the log's shapes in `packages/shared-types/src/` — an entry
      carrying its position, the previous hash, a payload and its own hash; a
      payload union of an event payload and a finding payload; and a verdict of
      either intact-with-a-count or broken-at-a-position-with-a-problem, where
      the problems distinguish contents not matching their hash, a link
      pointing at the wrong entry, and a gap where an entry is missing — verify
      the finding payload has no field for a role, and that nothing in the file
      declares a function.

- [ ] 1.2 Prove the new types survive being written and read back, the way the
      package already requires of its types, and export them from the
      package's index — verify a round-trip of an entry and of each payload
      kind is identical to the original with the checks in the same order, and
      that the proof fails to compile if a non-plain field is added.

## 2. The chain, as pure functions

- [ ] 2.1 Write the canonical form and the hash in a new `server/src` module:
      a recursive key-sort that leaves array order alone, and a hash over the
      entry's position, previous hash and payload, excluding its own hash —
      verify two entries whose fields were written in different orders hash
      identically, that changing any one of position, previous hash or payload
      changes the hash, and that the same payload at two positions hashes
      differently.

- [ ] 2.2 Write the verification over a list of entries, answering intact with
      a count or the first break with its position and problem, with a fixed
      starting value for the first entry's previous hash — verify an unedited
      chain is intact, an empty list is intact and holds none, and that when two
      entries are broken the earlier one is reported.

- [ ] 2.3 Probe every tamper shape in the failing direction — an edited
      payload, a deleted entry, two entries swapped, a re-pointed previous
      hash, a deleted first entry, and a suffix rehashed after an edit. Verify
      each is caught at the right position with the right problem, and record
      in the test what the last one proves and does not: a fully rehashed
      suffix reads as intact, which is the limit `log-anchor` closes.

## 3. The log file

- [ ] 3.1 Write the log file module beside the ledger, one JSON object per
      line, appending only, with its path derived from the module's own
      location — verify an append lands in the file next to the installed
      server whatever directory it was started from, and that appending twice
      leaves two lines with the second carrying the first's hash.

- [ ] 3.2 Read the log back, treating an absent file as an empty chain and an
      unreadable one as an outage — verify a missing file answers no entries
      and not an error, an unreadable file answers an outage and never an empty
      chain, and a file whose last line is a partial write is reported as a
      break rather than skipped.

- [ ] 3.3 Refuse a payload carrying a URL or a value shaped like a machine
      account address, naming the kind of thing found and never the value —
      verify each is refused and nothing is appended, that the refusal text
      contains no part of the offending value, and that every payload a full
      round produces passes the guard.

## 4. The routes

- [ ] 4.1 Add the route that appends a payload, reading it with the strictness
      the other readers use — only a payload, unknown fields refused rather
      than dropped, and a request supplying a position, previous hash or hash
      refused rather than having them ignored — verify each refusal, and that
      an accepted payload answers the entry the server assigned.

- [ ] 4.2 Add the route that reads the log with its verdict, and wire the log
      into `server/src/index.ts` and the request handler alongside the other
      collaborators — verify the answer carries entries and a verdict, that a
      tampered file is answered with entries and a break naming the first bad
      entry, that the paths are in the POST-only list where they should be, and
      that the wrong method answers 405 and an unknown path 404.

## 5. The recorder

- [ ] 5.1 Write the recorder in `web/src/services`: it subscribes to a runtime,
      composes a payload per accepted event and posts it — verify it records
      accepted events and records nothing for a rejection, a refusal or a bare
      state change, and that unsubscribing stops it recording.

- [ ] 5.2 Attach the recorder where the runtime is built, so the dev harness
      gets it through `round-session.ts` and nothing in `web/src/dev` imports
      `services` — verify `npm run lint` passes, since that boundary is a lint
      rule and not a convention, and that a restart unsubscribes the old
      recorder before the new one is attached.

- [ ] 5.3 Record a verification's checks as a finding entry immediately after
      the event it belongs to, reading the agent's finding when the event is
      accepted — verify the finding is readable by the time the event is
      announced, against the real runtime and not a stand-in. If it is not,
      post it on the next notice rather than inventing one, and say so in a
      comment at the site.

- [ ] 5.4 Make a failing recorder harmless — verify a round completes
      unchanged when every post fails, when the server is not running, and when
      a post never answers; and that the recorder gives up on an entry rather
      than retrying it into a duplicate.

## 6. The readout

- [ ] 6.1 Hand the page a log reader beside the runtime, and show the entries
      with their positions and what each payload says, read from the server
      rather than from anything the page kept — verify a played round lists an
      entry per accepted event in order, a finished verification shows its
      checks in the following entry, and an empty log says nothing has been
      recorded.

- [ ] 6.2 Show the verdict beside the entries, naming the first broken entry
      and what is wrong with it, and say in the readout itself that intact
      means consistent-with-itself and not untampered — verify the intact line
      carries the count, a tampered file names the right entry and problem, and
      a server that is not running says the log could not be read rather than
      reporting a verdict.

## 7. The round by hand, and the tamper

- [ ] 7.0 **STOP HERE AND WAIT FOR AN OK.**

- [ ] 7.1 Play a round in the browser from request to collected delivery, with
      the server and the agent running — verify the readout lists the round's
      events in the order they happened, that a verification's checks appear in
      the entry after it, that no entry names a role, and that no entry
      contains a URL or an address. Record the entry count and the last hash.

- [ ] 7.2 Tamper by hand and watch it be caught: stop the server, edit one
      entry's payload in `.log.jsonl` in an editor, restart and refresh the
      readout — verify it names that entry as the first broken link with its
      contents not matching its hash. Then delete a different line and verify
      the gap is named instead. Restore the file and verify it reads intact
      again. Record which entry was edited and what the readout said for each.

## 8. Closing up

- [ ] 8.1 Add `.log.jsonl` to `.gitignore`, and note the tamper procedure in
      `web/src/dev/README.md` where somebody will find it — verify the file
      does not appear in `git status` after a round, and that the note says
      plainly what an intact verdict does and does not prove.

- [ ] 8.2 Update the handoff: `status.md` for the new capability and the test
      counts, `decisions.md` for the checks decision and for the chain hashing
      payloads it does not interpret, and `obligations.md` to retire the
      deferred checks question and record the two things `design.md` leaves
      open — whether rejections and refusals are recorded, and what an outside
      reader needs in order to verify a chain. Add `log-anchor` to `next.md` as
      the change that follows, with what it closes.

- [ ] 8.3 `npm run check`, commit, push, then `openspec validate --strict`,
      archive the change and promote its specs.

## Workflow follow-up

- Commit and push, then archive the change and promote its specs.
- The limitations named in `design.md` go to `docs/handoff/obligations.md` as
  owed work and deferred questions, not into this change: the log grows without
  bound, verification re-reads the whole file, a dropped post leaves a gap the
  chain cannot see, and a rehashed suffix reads as intact until there is an
  anchor.
- `log-anchor` is the next change and is not planned yet. It anchors the latest
  hash on Concordium with `register-data` together with the order reference,
  and it is what makes an intact verdict mean more than internally consistent.

# Voxel Guard — working rules

**Read `docs/HANDOFF.md` first, then only the topic files a task needs**
(`docs/handoff/status.md`, `decisions.md`, `obligations.md`, `concordium.md`,
`next.md`). Do not read them all by default.

## Working rules

- **Small changes, about 30 minutes each.** Each ends with `npm run check`,
  commit, push, archive.
- **Stop after each section of `tasks.md`** — report, check, commit, push, and
  wait for the go-ahead before the next section.
- **A section stop is reported in exactly this form:**

  ```
  Tasks: <ids> · Tests: <count> · Commit: <hash> · Blocking: <none/what>
  ```

- **Proposals stay at about 20 tasks.** A bigger plan gets split before any of
  it is applied.
- **Use the Node in `.nvmrc`** (26.13.1) for every command.
- `openspec/specs/` is authoritative for requirements and `eslint.config.mjs`
  for the layer boundaries. Point at them rather than restating them.

## Testing

- **Every guard is probed in the failing direction**, and specs are written as
  given/when/then so they become tests.
- **A stand-in and the real thing can disagree about what decides an answer, and
  only a browser finds it** — so every change ends with a by-hand browser step.
- Live checks are run by hand and excluded from `npm run check`. The ones that
  spend real EUDemo are gated again behind `VG_ALLOW_LIVE_PAYMENT=yes`, and the
  ones that call the Anthropic API behind `VG_ALLOW_LIVE_SUMMARY=yes` as well.

## Standing rules

- **Before any probe that reverts files, commit or stash first.** Never
  `git checkout` over uncommitted work — it has destroyed work once.
- **A probe stashes; it never commits with `--no-verify`.** Use `git stash` to
  park work before a probe and restore it after. A `--no-verify` commit was
  tried once as a safe point and the intended amend then failed, leaving an
  unverified `wip:` commit on `main`.
- **Nothing that skipped the hook is ever pushed.** If a commit was made
  without the hook running, it does not leave the machine until
  `npm run check` has passed on it.
- **Never print, log or commit secrets.** A config refusal names settings, never
  values. The server holds the keys; the browser never does.
- **Keys are pasted by the user only.** Never generate, invent or commit one,
  and never ask for one in a tracked file.
- **Never invent UI layout or visuals**, and never guess an open decision — the
  list is in `openspec/config.yaml`.
- **Use subagents for all codebase lookups, research, chain or explorer lookups,
  and for running tests and `npm run check`.** The main session receives only a
  short summary: pass/fail counts, failing test names, and `file:line`
  references. Never paste full test output or whole files into the main session.

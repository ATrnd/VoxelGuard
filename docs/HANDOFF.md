# Voxel Guard — handoff

Read this page first, then only the topic files your task needs.

## Where it stands

A whole round has been played by hand, ending in a real report the player viewed
and downloaded. The selling agent is its own process, establishing its own
payment on chain before parting with a report. The server hash-chains what it
witnesses, and **that head is on Concordium where the server cannot rewrite
it**. The first player-facing page exists, has been seen in a browser, and
now has a floor. 23 capabilities, 323 reqs, 1950 tests, 26 archived.

## The active change

**None.** `game-grid` was archived on 2026-12-05, straight after
`game-scene`, and both spent nothing.

`game-scene` built the stage: the renderer, the #14171f background, the camera
at the brief's start pose, the orbit limits and the light rig. Seen in a
browser, where the start pose, both zoom stops, the height floor, straight
down and the pan circle all held — and where a by-hand pan found the focus
point's clamp running a frame late, now fixed and held by the order of a named
frame function.

`game-grid` put a floor on it, from `docs/visual-spec/02-grid.md`: #3ee07a
lines every 47⅓ voxels with a halo, a glow pool at the gate centre and a wavy
edge fading out with no horizon. Its arithmetic lives in a three-free module
and the shader is assembled from it, so a number the tests pin is the number
the screen draws. It found that **the brief's prose and the brief's own
formula disagree about the wavy edge** — ten bumps against four — and the
screenshot sides with the formula.

**A player sees a lit floor with nothing standing on it, and that is
correct**: the gate, the portal, the robots, the service window and every
panel — the roadmap bar included — each wait for a brief of their own. Some
by-hand checks wait with them; `handoff/obligations.md` lists them.

Before it, `age-anchor-visibility` was archived on 2026-12-05 — the audit
anchor's success line is labelled, the server indexes the anchors it submits,
and `preflight:anchor` lists them and resolves any transaction by hand. It
spent nothing, and by hand read `79843c2e…66db` and `0af95df8…7f70` off the
chain as entries 19 and 20's record hashes. Next: `handoff/next.md`.

**A real wallet's proof has been judged and passed, twice.** The checks, the
anchor, the log entry and the unlock have all met one; entries 19 and 20 carry
nothing personal, each anchor carrying that entry's exact record hash. A real
proof is 6,377 bytes; the round cost 39.89 CCD over nine anchors. **Unproven:
the `failed` verdict has never met one** — see `handoff/obligations.md`.

## Topic files

- [`status.md`](handoff/status.md) — capabilities, tests, the change
- [`decisions.md`](handoff/decisions.md) — reasoning no spec records
- [`obligations.md`](handoff/obligations.md) — owed work, gaps, open decisions
- [`concordium.md`](handoff/concordium.md) — chain facts and by-hand evidence
- [`next.md`](handoff/next.md) — the next changes, in order
- [`game-page-plan.md`](handoff/game-page-plan.md) — the real game page

**Working rules** `CLAUDE.md` · **running it** `README.md`,
`web/src/dev/README.md` · **settings** `.env.example` · **open decisions**
`openspec/config.yaml`.

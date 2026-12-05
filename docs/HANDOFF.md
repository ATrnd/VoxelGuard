# Voxel Guard — handoff

Read this page first, then only the topic files your task needs.

## Where it stands

A whole round has been played by hand, ending in a real report the player viewed
and downloaded. The selling agent is its own process, establishing its own
payment on chain before parting with a report. The server hash-chains what it
witnesses, and **that head is on Concordium where the server cannot rewrite
it**. The first player-facing page exists but has not yet been seen in a
browser. 22 capabilities, 312 reqs, 1880 tests, 24 archived.

## The active change

**`game-scene`** — the player-facing 3D view, and the first player-facing code
in the repo. The stage only: the renderer, the #14171f background, the camera
at the brief's start pose, the orbit limits and the light rig. Every value comes
from `docs/visual-spec/01-scene-camera-lighting.md`, which landed and was
approved on 2026-12-05; nothing visual is guessed. It spends nothing, and
**sections 1–4 are built — what is left is the by-hand browser check**, which
is the only thing that can judge a scene.

The grid, the gate, the portal, the robots, the service window and every panel
— the roadmap bar included — each wait for a brief of their own.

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

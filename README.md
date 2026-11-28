# Voxel Guard

A browser voxel game (Three.js) with a small Node backend.

## Install

Requires Node 26.13.1 (see `.nvmrc`).

```sh
nvm use
npm install
```

## Run

The server needs its settings before it will start:

```sh
cp .env.example .env   # placeholders are enough for testnet
```

`.env` is git-ignored; `.env.example` names every setting and holds placeholder
values only. Node loads the file itself via `--env-file` — there is no `dotenv`
and nothing in the code reads it.

```sh
npm run dev:web      # Vite dev server
npm run dev:server   # Node server, watched
```

The server **listens on `127.0.0.1` only** — never on the network. That is a
constant in the code rather than a setting, because it will hold the facilitator
key later. Two endpoints:

```sh
curl http://127.0.0.1:8787/health
# {"up":true,"network":"testnet"}

curl http://127.0.0.1:8787/status
# {"up":true,"network":"testnet",
#  "chain":{"reachable":true,"nodeVersion":"10.0.11","blockHeight":"51289680"}}
```

`/status` reads one block height from the Concordium testnet node on every
request. A node that is slow or unreachable is reported as unavailable with a
reason — the server keeps running and keeps answering.

If a required setting is missing or malformed the server refuses to start and
names the settings it rejected. It never prints their values: the only setting
values it ever writes are the port and the network.

Browser requests are accepted from the one origin in `WEB_ORIGIN` and no other.

### Trying real verification in the browser

Both halves have to be running, and their settings have to agree.

```sh
cp .env.example .env     # placeholders are enough to verify; paying needs real keys
npm run dev:server       # terminal 1 — 127.0.0.1:8787
npm run dev:web          # terminal 2 — 127.0.0.1:5173
```

Then open <http://localhost:5173/?dev-round>, tick **verify against the real
server**, and play a round: request → choose → arrives → pick → **verify**. The
legit agent passes as legit, having really been checked on Concordium testnet;
payment and delivery are stood in, so the round still reaches a collected
delivery.

To pay for real as well, tick **pay for real** — which **spends real testnet
EUDemo** and needs the four paying settings filled in, not placeholders. The two
switches move together: the server verifies the agent again before it pays, so
paying for real requires verifying for real. See `web/src/dev/README.md`.

Each cast member claims its own on-chain token, so against the real server the
**claimed token decides the verdict** — the cast's role is ignored, because the
answer comes from the chain:

| cast member      | claims                  | real verdict                 |
| ---------------- | ----------------------- | ---------------------------- |
| `agent-legit`    | `JyP9USAPxy4jtXQMrtKT9` | passed, legit                |
| `agent-villain`  | `JyP9XjhfyVMA6MyyU4S8Y` | failed, villain              |
| `agent-stranger` | nothing                 | failed, stranger             |
| `agent-outage`   | an invalid address      | unavailable (see dev README) |

So to see the villain, tick `villain` in the cast and verify it: it fails as a
villain, and the activity list shows `hash_matches_on_chain` as the failing
check. **To see a genuine outage, stop the server** — an outage is a property of
the service, not of an agent.

**The dev server is pinned to port 5173** (`strictPort`), so a clash fails
loudly at startup instead of drifting to another port — because the server
accepts browser requests from `WEB_ORIGIN` only, and a drifted port would break
verification with CORS as the real cause. If you change either the port or
`WEB_ORIGIN`, change both.

### Checking the real testnet

```sh
npm run test:network --workspace @voxel-guard/server
```

Deliberately **not** part of `npm run check` or the pre-commit hook, so commits
never need the internet. Expect it to fail when the testnet is down. These read
the chain and the registry; none of them spends anything.

The one check that **does** spend — a real EUDemo payment — needs a second,
explicit opt-in on top of that:

```sh
VG_ALLOW_LIVE_PAYMENT=yes npm run test:network --workspace @voxel-guard/server
```

Without the setting it skips, so a routine check of whether the testnet is
answering cannot move money by accident. It needs the four paying settings
filled in with real values, and it asserts on chain — the transaction is
settled, the player is poorer by exactly the price, and the facilitator still
holds no EUDemo.

## Check

```sh
npm run check        # typecheck + lint + format check + tests, both packages
```

The same command runs on every commit via the `pre-commit` hook, which loads nvm
and switches to the `.nvmrc` version itself — so commits run the checks on the
project's Node even from a shell using a different one.

## Layout

`web/src` is split into layers whose import directions are enforced by ESLint
(`eslint-plugin-boundaries`); each folder's `README.md` says what belongs there.

| Layer      | May import                 | `three` |
| ---------- | -------------------------- | ------- |
| `shared`   | —                          | no      |
| `game`     | `shared`                   | no      |
| `assets`   | `shared`                   | yes     |
| `services` | `game`, `shared`           | no      |
| `scene`    | `game`, `assets`, `shared` | yes     |
| `ui`       | `game`, `assets`, `shared` | no      |
| `dev`      | anything                   | no      |

`scene` and `ui` cannot import each other or `services`. Nothing imports `dev`
except `web/src/main.ts`, which loads it behind `import.meta.env.DEV` so it is
tree-shaken out of production builds. Other npm packages are unrestricted; only
`three` is confined, to the two layers that render.

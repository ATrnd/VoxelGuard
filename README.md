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

### Checking the real testnet

```sh
npm run test:network --workspace @voxel-guard/server
```

Deliberately **not** part of `npm run check` or the pre-commit hook, so commits
never need the internet. Expect it to fail when the testnet is down.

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

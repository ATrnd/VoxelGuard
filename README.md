# Voxel Guard

A browser voxel game (Three.js) with a small Node backend.

## Install

Requires Node 26.13.1 (see `.nvmrc`).

```sh
nvm use
npm install
```

## Run

```sh
npm run dev:web      # Vite dev server
npm run dev:server   # Node server, watched
```

## Check

```sh
npm run check        # typecheck + lint + format check + tests, both packages
```

The same command runs on every commit via the `pre-commit` hook.

## Layout

`web/src` is split into layers whose import directions are enforced by ESLint
(`eslint-plugin-boundaries`); each folder's `README.md` says what belongs there.

| Layer      | May import                 |
| ---------- | -------------------------- |
| `shared`   | —                          |
| `game`     | `shared`                   |
| `assets`   | `shared`                   |
| `services` | `game`, `shared`           |
| `scene`    | `game`, `assets`, `shared` |
| `ui`       | `game`, `assets`, `shared` |
| `dev`      | anything                   |

`scene` and `ui` cannot import each other or `services`. Nothing imports `dev`
except `web/src/main.ts`, which loads it behind `import.meta.env.DEV` so it is
tree-shaken out of production builds.

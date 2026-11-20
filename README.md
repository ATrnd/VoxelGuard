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

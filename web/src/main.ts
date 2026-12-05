import { renderPlaceholder } from './ui/index';

const app = document.querySelector<HTMLElement>('#app');
if (app) {
  renderPlaceholder(app);
}

// The 3D view is not here. It has a page of its own — `game.html`, composed in
// `game-page.ts` — because this page hosts the development harness, whose spec
// requires it to stay plain and undecorated.

// main.ts is the only module allowed to import `dev`, and only in development:
// Vite replaces import.meta.env.DEV with `false` in a production build, so the
// dynamic import below is tree-shaken out of the bundle entirely.
if (import.meta.env.DEV) {
  void import('./dev/index');
}

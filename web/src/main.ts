import { describeScene } from './scene/index';
import { renderPlaceholder } from './ui/index';

const app = document.querySelector<HTMLElement>('#app');
if (app) {
  renderPlaceholder(app);
}

console.info(describeScene());

// main.ts is the only module allowed to import `dev`, and only in development:
// Vite replaces import.meta.env.DEV with `false` in a production build, so the
// dynamic import below is tree-shaken out of the bundle entirely.
if (import.meta.env.DEV) {
  void import('./dev/index');
}

import { resolve } from 'node:path';

import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    target: 'es2023',
    rollupOptions: {
      // Naming any input replaces Vite's default of index.html alone, so every
      // page has to be listed — leaving one out would drop it from the build
      // without saying so.
      //
      // `dev.html` is the harness's own page. It is built even though the
      // harness itself is not: `dev-page.ts` imports `dev` behind
      // import.meta.env.DEV, which a production build replaces with `false`, so
      // what ships is an empty document. `dev-round-page`'s spec is what
      // requires that, and `web/src/dev-page.source.test.ts` holds it.
      input: {
        game: resolve(import.meta.dirname, 'index.html'),
        dev: resolve(import.meta.dirname, 'dev.html'),
      },
    },
  },
  server: {
    // Pinned, and strict about it. Vite's default is to take the next free
    // port, which would change the origin — and the server allows exactly one,
    // so verification would start failing with CORS as the real cause and a
    // port number as the only clue. Failing loudly at startup is much the
    // better of the two ways to be wrong. Keep in step with WEB_ORIGIN.
    port: 5173,
    strictPort: true,
  },
  preview: {
    // The same port as `server` above, for the same reason: `WEB_ORIGIN` names
    // one origin, and the production preview has to be able to use it too, or
    // a by-hand round against the built pages fails on CORS. Vite's own
    // default here is 4173, a second origin the server would refuse.
    //
    // The consequence is that **dev and preview cannot run at the same time**.
    // `strictPort` makes that a loud failure at startup rather than a silent
    // move to another port, which is the whole point: stop the dev server
    // first, then preview.
    port: 5173,
    strictPort: true,
  },
});

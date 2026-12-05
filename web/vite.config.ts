import { resolve } from 'node:path';

import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    target: 'es2023',
    rollupOptions: {
      // Two pages. Naming any input replaces Vite's default of index.html
      // alone, so both have to be listed — leaving index.html out would drop
      // the ordinary page, and with it the development harness's host page,
      // from the build without saying so.
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        game: resolve(import.meta.dirname, 'game.html'),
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
});

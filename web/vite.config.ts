import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    target: 'es2023',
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

import { defineConfig } from 'vite';

export default defineConfig({
  server: { port: 5173, strictPort: true },
  // Rapier is only reached through a dynamic import (stunt mode). Listing it
  // here makes the dev server pre-bundle it at startup; otherwise it finds it
  // on first use and reloads the whole page in the middle of loading stunt mode.
  optimizeDeps: { include: ['@dimforge/rapier3d-compat'] },
});

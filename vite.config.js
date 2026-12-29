import { defineConfig } from 'vite';

export default defineConfig({
  server: { open: false },
  build: { chunkSizeWarningLimit: 1200 }, // three.js alone is ~700 kB
});

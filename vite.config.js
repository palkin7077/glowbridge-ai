import { defineConfig } from 'vite';

// In development the web app runs on :3000 and forwards /api calls to the Node server on :8787.
export default defineConfig({
  server: {
    port: 3000,
    proxy: { '/api': 'http://localhost:8787' },
  },
  build: { outDir: 'dist', chunkSizeWarningLimit: 1500 },
});

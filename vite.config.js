import { defineConfig } from 'vite';

// In development the Express server mounts Vite middleware on :3000.
export default defineConfig({
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
    hmr: false,
  },
  build: { outDir: 'dist', chunkSizeWarningLimit: 1500 },
});

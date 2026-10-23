import { defineConfig } from 'vite';

export default defineConfig({
  // Use relative base so assets load correctly on GitHub Pages (https://<user>.github.io/<repo>/), Vercel, or custom domains
  base: './',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false
  },
  server: {
    port: 5173,
    open: false
  }
});

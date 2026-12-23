import { defineConfig } from 'vite';

// Relative base so the build works at a subdomain root and on preview channels.
export default defineConfig({
  base: './',
  // the hunt and battles, and the jungle race at /race/
  build: { rollupOptions: { input: ['index.html', 'race/index.html'] } },
});

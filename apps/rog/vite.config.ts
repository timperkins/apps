import { defineConfig } from 'vite';

// Relative base so the build works at a subdomain root and on preview channels.
// games/ holds separate apps (see games/README.md); keep the picker's dev server out of them.
export default defineConfig({
  base: './',
  optimizeDeps: { entries: ['index.html'] },
  server: { watch: { ignored: ['**/games/**'] } },
});

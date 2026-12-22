import { defineConfig } from 'vite';

// Relative base so the build works at a subdomain root, under a path like rog.trom.dev/moon-base/ and on preview channels.
export default defineConfig({
  base: './',
});

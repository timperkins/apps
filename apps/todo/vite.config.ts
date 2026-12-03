import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative base so the build works at a subdomain root and on preview channels.
export default defineConfig({
  base: './',
  plugins: [react()],
  // Firebase Auth + Firestore are most of the bundle; one chunk is fine for this app.
  build: { chunkSizeWarningLimit: 1200 },
});

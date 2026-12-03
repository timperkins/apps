import { defineConfig } from 'vitest/config';

// Unit tests only; the security rules tests in rules-tests/ need the emulator (npm run test:rules).
export default defineConfig({ test: { include: ['src/**/*.test.ts'] } });

import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      '@twiggy/shared': path.resolve(__dirname, 'packages/shared/src/index.ts'),
      '@twiggy/db': path.resolve(__dirname, 'packages/db/src/index.ts'),
      '@twiggy/core': path.resolve(__dirname, 'packages/core/src/index.ts'),
    },
  },
  test: {
    environment: 'node',
    globals: false,
    include: ['packages/**/*.test.ts', 'apps/**/*.test.ts', 'evals/**/*.test.ts'],
    testTimeout: 30000,
    hookTimeout: 30000,
  },
});

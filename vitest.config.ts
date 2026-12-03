import { defineConfig } from 'vitest/config';

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
    setupFiles: ['tests/setup.ts'],
    // DB-backed API tests share one database, so test files run one after another.
    fileParallelism: false,
    testTimeout: 20_000,
  },
});

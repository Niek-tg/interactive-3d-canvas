import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: '/interactive-3d-canvas/',
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
  },
});

import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: '/alliander-3d/',
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
  },
});

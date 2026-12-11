/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Served from GitHub Pages at https://benm5-product.github.io/fall-log/
export default defineConfig({
  base: '/fall-log/',
  plugins: [react()],
  build: { target: 'safari14' },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});

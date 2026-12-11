/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { serviceWorker } from './scripts/sw-plugin';

// Web: served from GitHub Pages at https://benm5-product.github.io/fall-log/
// Native (`--mode native`): built into the Android/iOS apps, which load files from their own folder.
export default defineConfig(({ mode }) => ({
  base: mode === 'native' ? './' : '/fall-log/',
  plugins: [react(), serviceWorker()],
  build: {
    target: 'safari14',
    outDir: mode === 'native' ? 'dist-native' : 'dist',
    chunkSizeWarningLimit: 1500,
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
}));

/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { serviceWorker } from './build/serviceWorker.ts';

// `base` = nom du repo GitHub Pages (https://<user>.github.io/ludotheque/)
export default defineConfig({
  base: '/ludotheque/',
  plugins: [react(), tailwindcss(), serviceWorker()],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});

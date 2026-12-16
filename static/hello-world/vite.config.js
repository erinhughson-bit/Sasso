import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    fs: {
      allow: [resolve(process.cwd(), '../..')],
    },
  },
  build: {
    outDir: 'build'
  },
  base: './'
});

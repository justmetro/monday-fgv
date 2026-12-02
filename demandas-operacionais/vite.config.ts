import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import path from 'node:path';

const r = (p: string) => path.resolve(__dirname, p);

export default defineConfig({
  base: './',
  plugins: [react(), tailwind()],
  resolve: {
    alias: [
      { find: '@generated', replacement: r('src/generated') },
      { find: '@/context/MondayContextProvider', replacement: r('src/shims/MondayContextProvider.tsx') },
    ],
  },
  build: { outDir: 'deploy/public', emptyOutDir: true, chunkSizeWarningLimit: 4000 },
});

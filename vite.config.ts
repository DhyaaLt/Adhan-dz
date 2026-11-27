import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { resolve } from 'path';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: './',
  resolve: {
    alias: {
      '@shared': resolve(__dirname, 'src/shared'),
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        'adhan-notch': resolve(__dirname, 'adhan-notch.html'),
        'floating-notch': resolve(__dirname, 'floating-notch.html'),
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
});

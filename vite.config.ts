import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: path.resolve(__dirname, 'client'),
  publicDir: false,
  build: {
    outDir: path.resolve(__dirname, 'dist/public'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, 'client/index.html'),
        join: path.resolve(__dirname, 'client/join.html'),
        presenter: path.resolve(__dirname, 'client/presenter.html'),
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:4100',
      '/health': 'http://localhost:4100',
      '/ws': {
        target: 'ws://localhost:4100',
        ws: true,
      },
    },
  },
});

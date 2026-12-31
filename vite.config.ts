import preact from '@preact/preset-vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [preact()],
  server: { port: 5210, strictPort: true, host: '127.0.0.1', proxy: { '/api': 'http://127.0.0.1:8788' } },
  build: { target: 'es2023' },
  test: { include: ['tests/unit/**/*.test.ts'] },
});

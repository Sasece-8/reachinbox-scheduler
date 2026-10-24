import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true, // must match FRONTEND_URL in the backend .env
    proxy: { '/api': 'http://localhost:4000' }, // same-origin in dev, so no cookie or CORS trouble
  },
  test: { environment: 'node' },
});
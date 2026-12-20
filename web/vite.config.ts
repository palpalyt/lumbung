// Vite config. In development, /api is proxied to the Nest server, so the browser sees one
// origin and the refresh-token cookie just works without cross-site cookie settings.
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:3000' },
  },
});

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Extra dev-server hostnames can be passed in per process (for example the
// Freebuff preview hostname). Keep the list out of the repository.
const extraHosts = String(process.env.VITE_PREVIEW_ALLOWED_HOSTS || '')
  .split(',')
  .map((host) => host.trim())
  .filter(Boolean);

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    allowedHosts: extraHosts.length ? extraHosts : undefined,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});

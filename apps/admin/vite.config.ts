import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
const proxy = { '/api/v1': process.env.ZYRO_API_TARGET ?? 'http://127.0.0.1:8787' };
export default defineConfig({
  plugins: [react()],
  server: { host: '127.0.0.1', strictPort: true, proxy },
  preview: { host: '127.0.0.1', strictPort: true, proxy },
});

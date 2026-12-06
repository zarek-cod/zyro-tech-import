import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
const proxy = { '/api/v1': process.env.ZYRO_API_TARGET ?? 'http://127.0.0.1:8787' };
export default defineConfig({
  integrations: [react()], output: 'static', site:process.env.ZYRO_SITE_URL || undefined,
  devToolbar:{enabled:false},
  server: { host: '127.0.0.1' },
  vite: { server: { strictPort: true, proxy }, preview: { strictPort: true, proxy } },
});

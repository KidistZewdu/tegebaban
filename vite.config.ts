import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { resolve } from 'node:path'
export default defineConfig({
  root: resolve('apps/web'),
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5198,
    strictPort: true,
    fs: {
      allow: [process.cwd()],
      deny: [
        '.env',
        '.env.*',
        '**/.env*',
        '**/*.{crt,pem}',
        '**/.git/**',
        '**/*.sqlite*',
        '**/*.db*',
        '**/database/**',
        '**/.cache/**',
        '**/apps/api/**',
      ],
    },
    // Preserve Host so the API can validate the browser's Origin behind Vite.
    proxy: { '/api': { target: 'http://127.0.0.1:4180', changeOrigin: false } },
  },
  build: { outDir: 'dist', emptyOutDir: true },
})

import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Only the client, preset models, translations and public demo media are published.
export default defineConfig({
  root: resolve('apps/demo'),
  base: './',
  plugins: [react()],
  preview: { host: '127.0.0.1', port: 4287, strictPort: true },
})

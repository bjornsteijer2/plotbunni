import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  base: './',
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  // Loaded only by EPUB export: listed so the dev server does not reload the page when it is first used.
  optimizeDeps: { include: ['react-dom/server'] },
  build: {
    chunkSizeWarningLimit: 1500,
  },
})
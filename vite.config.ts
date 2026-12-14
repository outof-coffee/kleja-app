import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

export default defineConfig({
  base: '/',
  plugins: [vue()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: 'https://api.kleja.app', changeOrigin: true },
      '/xrpc': { target: 'https://api.kleja.app', changeOrigin: true },
      '/image': { target: 'https://api.kleja.app', changeOrigin: true },
    },
  },
})

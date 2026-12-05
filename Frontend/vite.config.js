import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/login/": {
        target: "http://127.0.0.1:8001",
        changeOrigin: true,
      },
      "/register/": {
        target: "http://127.0.0.1:8001",
        changeOrigin: true,
      },
      "/logout/": {
        target: "http://127.0.0.1:8001",
        changeOrigin: true,
      },
      "/admin/": {
        target: "http://127.0.0.1:8001",
        changeOrigin: true,
      },
      "/student/": {
        target: "http://127.0.0.1:8001",
        changeOrigin: true,
      },
      "/teacher/": {
        target: "http://127.0.0.1:8001",
        changeOrigin: true,
      },
    },
  },
})

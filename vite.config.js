import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig(({ mode }) => {
  const { TELEMETRY_PROXY_TARGET } = loadEnv(mode, process.cwd(), '')
  const proxy = TELEMETRY_PROXY_TARGET && {
    '/api': {
      target: TELEMETRY_PROXY_TARGET,
      changeOrigin: true,
      rewrite: (path) => path.replace(/^\/api(?=\/|$)/, ''),
    },
  }

  return {
    plugins: [vue()],
    server: { proxy },
    preview: { proxy },
    test: { environment: 'jsdom' },
  }
})

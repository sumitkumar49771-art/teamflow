import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Split the big libraries into their own files: the app code changes often, the libraries almost never,
// so returning visitors re-download only a few KB. Charts load only when a chart page is opened.
const chunk = (id) => {
  if (!id.includes('node_modules')) return undefined
  if (/[\\/](recharts|d3-[^\\/]+|victory-vendor|recharts-scale|internmap|decimal\.js-light|eventemitter3|lodash|react-smooth|react-transition-group|fast-equals|tiny-invariant|clsx)[\\/]/.test(id)) return 'charts'
  if (/[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'react'
  if (/[\\/](react-router|react-router-dom|@remix-run)[\\/]/.test(id)) return 'router'
  if (/[\\/](@reduxjs|redux|redux-thunk|reselect|immer|react-redux|use-sync-external-store)[\\/]/.test(id)) return 'state'
  if (/[\\/](socket\.io-client|engine\.io-client|socket\.io-parser|@socket\.io)[\\/]/.test(id)) return 'socket'
  return undefined
}
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: { target: 'es2020', cssCodeSplit: true, chunkSizeWarningLimit: 450, rollupOptions: { output: { manualChunks: chunk } } },
})

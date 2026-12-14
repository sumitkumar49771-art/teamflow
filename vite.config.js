import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Split the big libraries into their own files: the app code changes often, the libraries almost never,
// so returning visitors re-download only a few KB. Charts load only when a chart page is opened.
const chunk = (id) => {
  if (!id.includes('node_modules')) return undefined
  // The automation builder's canvas library. It must be matched BEFORE the rules below: its folder is called "react" and it
  // needs d3 helpers that the charts also use, which would make chunks import each other in a circle and blank the whole app.
  if (/[\\/](@xyflow|zustand|classcat)[\\/]/.test(id)) return 'flow'
  if (/[\\/]d3-(drag|selection|zoom|transition|dispatch|ease|timer)[\\/]/.test(id)) return 'flow'
  if (/[\\/]d3-(color|interpolate)[\\/]/.test(id)) return 'd3core' // small, shared by the canvas and the charts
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

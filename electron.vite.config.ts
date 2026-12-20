import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'

export default defineConfig({
  main: { build: { externalizeDeps: false, rollupOptions: { external: ['node:sqlite'] } } },
  preload: { build: { rollupOptions: { output: { format: 'cjs' } } } },
  renderer: {
    build: {
      minify: true,
      rolldownOptions: {
        output: {
          codeSplitting: { groups: [{ name: 'react-dom', test: /node_modules[\\/]react-dom[\\/]/ }] }
        }
      }
    },
    plugins: [react(), tailwind()]
  }
})

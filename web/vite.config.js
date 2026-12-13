import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],

  // Trei pagini: panoul, prezentarea si telefonul juratului.
  build: { rollupOptions: { input: ['index.html', 'scena.html', 'jurat.html'] } },

  server: {
    proxy: {
      '/api': 'http://localhost:8000',
      '/ws': { target: 'ws://localhost:8000', ws: true },
    },
    // Panoul citește piesele gata analizate din ../data/examples.
    fs: { allow: ['..'] },
  },
})

import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// `npm run build:html` genera dist-html/index.html: la app completa en un solo archivo
// que se abre con doble clic en Chrome/Edge (sin Node ni servidor).
export default defineConfig(({ mode }) => ({
  base: './', // rutas relativas: funciona también en GitHub Pages (/mruv-lab/)
  plugins: [react(), tailwindcss(), ...(mode === 'single' ? [viteSingleFile()] : [])],
  build: {
    chunkSizeWarningLimit: 1000,
    ...(mode === 'single' ? { outDir: 'dist-html' } : {}),
  },
}))

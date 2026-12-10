
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Só no site publicado: o navegador fica proibido de carregar/enviar qualquer coisa fora do próprio site e do Google
const CSP = [
  "default-src 'self'", "script-src 'self' 'wasm-unsafe-eval'", "object-src 'none'", "base-uri 'none'", "form-action 'none'",
  "connect-src 'self' blob: data: https://script.google.com https://script.googleusercontent.com",
  "img-src 'self' blob: data: https://lh3.googleusercontent.com", "media-src 'self' blob:",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", "font-src 'self' https://fonts.gstatic.com",
  "frame-src 'none'", "worker-src 'self' blob:",
].join('; ')
const seguranca = {
  name: 'seguranca', apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
    { tag: 'meta', attrs: { name: 'referrer', content: 'no-referrer' }, injectTo: 'head-prepend' },
  ],
}

export default defineConfig({
  plugins: [react(), seguranca],
  base: './', // caminho relativo: funciona com qualquer nome de repositório no GitHub Pages
  build: {
    rollupOptions: { // arquivos gerados só com códigos, sem nomes que deem pistas
      output: { entryFileNames: 'assets/[hash].js', chunkFileNames: 'assets/[hash].js', assetFileNames: 'assets/[hash][extname]' },
    },
  },
})

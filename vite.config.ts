import { defineConfig, loadEnv } from 'vite'
import preact from '@preact/preset-vite'

export default defineConfig(({ mode }) => {
  // La CSP solo deja hablar con la puerta (API propia); en desarrollo se cambia con VITE_API_URL.
  const api = new URL(loadEnv(mode, process.cwd(), 'VITE_').VITE_API_URL || 'https://fng.proplastic.com.mx').origin
  return {
    base: './', // rutas relativas: funciona dentro de la app de escritorio (app://ingresos)
    plugins: [preact(), { name: 'csp-api', transformIndexHtml: (html: string) => html.replace('%API_ORIGEN%', api) }],
    build: { target: 'es2022', sourcemap: false },
    test: { include: ['shared/**/*.test.ts', 'src/**/*.test.{ts,tsx}'], environment: 'node' },
  }
})

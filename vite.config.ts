import { defineConfig } from 'vite'
import preact from '@preact/preset-vite'

export default defineConfig({
  base: './', // rutas relativas: funciona en github.io/<repo>/ y en un dominio propio
  plugins: [preact()],
  build: { target: 'es2022', sourcemap: false },
  test: { include: ['shared/**/*.test.ts', 'src/**/*.test.{ts,tsx}'], environment: 'node' },
})

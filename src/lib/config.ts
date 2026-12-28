/** Dirección de la puerta propia (API de Ingresos FNG). En desarrollo se cambia con VITE_API_URL. */
export const API_URL: string = (import.meta.env.VITE_API_URL ?? 'https://fng.proplastic.com.mx').replace(/\/+$/, '')

export const ENDPOINT: string = import.meta.env.VITE_APPWRITE_ENDPOINT ?? 'https://sfo.cloud.appwrite.io/v1'
export const PROJECT_ID: string = import.meta.env.VITE_APPWRITE_PROJECT ?? '6ae50287002f8a4e87ba'
// Base compartida del proyecto (plan Free: una sola); las tablas de este sistema llevan el prefijo `ing_`.
export const DB_ID = 'fng'
export const PREFIJO_TABLAS = 'ing_'
export const FUNCTION_ID: string = import.meta.env.VITE_APPWRITE_FUNCTION ?? 'ingresos-api'


import { Client, Functions, TablesDB, Users } from 'node-appwrite'
import { conPrefijo } from './functions/_comun/prefijo.js'

export const ENDPOINT = process.env.APPWRITE_ENDPOINT ?? 'https://sfo.cloud.appwrite.io/v1'
export const PROJECT = process.env.APPWRITE_PROJECT
// Base compartida del proyecto (plan Free: una sola); las tablas de este sistema llevan el prefijo `ing_`.
export const DB = 'fng'
export const PREFIJO_TABLAS = 'ing_'
/** Id de la Function de este sistema (en el proyecto compartido ya existe `api` del sistema anterior). */
export const FUNCION = process.env.APPWRITE_FUNCTION_ID ?? 'ingresos-api'

export function cliente() {
  const key = process.env.APPWRITE_API_KEY
  if (!key || !PROJECT) throw new Error('Faltan APPWRITE_API_KEY y/o APPWRITE_PROJECT en el entorno')
  const c = new Client().setEndpoint(ENDPOINT).setProject(PROJECT).setKey(key)
  return { c, tdb: conPrefijo(new TablesDB(c), PREFIJO_TABLAS), users: new Users(c), fn: new Functions(c) }
}

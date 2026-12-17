import { Client, Functions, TablesDB, Users } from 'node-appwrite'

export const ENDPOINT = process.env.APPWRITE_ENDPOINT ?? 'https://sfo.cloud.appwrite.io/v1'
export const PROJECT = process.env.APPWRITE_PROJECT
export const DB = 'ingresos'

export function cliente() {
  const key = process.env.APPWRITE_API_KEY
  if (!key || !PROJECT) throw new Error('Faltan APPWRITE_API_KEY y/o APPWRITE_PROJECT en el entorno')
  const c = new Client().setEndpoint(ENDPOINT).setProject(PROJECT).setKey(key)
  return { c, tdb: new TablesDB(c), users: new Users(c), fn: new Functions(c) }
}

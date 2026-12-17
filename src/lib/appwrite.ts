import { Account, Client, ExecutionMethod, Functions, Query, TablesDB } from 'appwrite'
import { ENDPOINT, PREFIJO_TABLAS, PROJECT_ID } from './config'

export const client = new Client().setEndpoint(ENDPOINT).setProject(PROJECT_ID)
export const account = new Account(client)
export const tdb = new TablesDB(client)
export const functions = new Functions(client)
/** Nombre real de una tabla de este sistema (comparte base con otros: prefijo `ing_`). */
export const tabla = (nombre: string): string => PREFIJO_TABLAS + nombre
export { ExecutionMethod, Query }

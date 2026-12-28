// Crea las tablas que falten en la base configurada en servidor/.env (no borra nada).
import { crearEsquema } from './bd.js'
import { leerConfig } from './config.js'

await crearEsquema(leerConfig().mysql)
console.log('Esquema listo.')

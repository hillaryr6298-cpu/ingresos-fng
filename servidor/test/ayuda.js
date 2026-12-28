// Base de pruebas en el MySQL local. Se configura con MYSQL_PRUEBAS_HOST/PORT/USER/PASSWORD (por defecto root sin contraseña en 127.0.0.1).
import mysql from 'mysql2/promise'
import { crearEsquema, crearPool } from '../src/bd.js'

const cfg = {
  host: process.env.MYSQL_PRUEBAS_HOST ?? '127.0.0.1',
  port: Number(process.env.MYSQL_PRUEBAS_PORT ?? 3306),
  user: process.env.MYSQL_PRUEBAS_USER ?? 'root',
  password: process.env.MYSQL_PRUEBAS_PASSWORD ?? '',
}

/** Crea desde cero una base `ingresos_fng_prueba_<nombre>` con el esquema y devuelve { pool, cerrar }. */
export async function basePrueba(nombre) {
  const database = `ingresos_fng_prueba_${nombre}`
  const c = await mysql.createConnection(cfg)
  await c.query(`DROP DATABASE IF EXISTS \`${database}\``)
  await c.query(`CREATE DATABASE \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`)
  await crearEsquema({ ...cfg, database })
  const pool = crearPool({ ...cfg, database })
  return {
    pool,
    async cerrar() { await pool.end(); await c.query(`DROP DATABASE IF EXISTS \`${database}\``); await c.end() },
  }
}

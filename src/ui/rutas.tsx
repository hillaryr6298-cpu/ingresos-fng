import type { ComponentType } from 'preact'
import type { Rol } from '../../shared/dominio'
import { Auditoria } from './paginas/auditoria'
import { Catalogos } from './paginas/catalogos'
import { Graficas } from './paginas/graficas'
import { Importar } from './paginas/importar'
import { Ingresos } from './paginas/ingresos'
import { Usuarios } from './paginas/usuarios'

const TODOS: Rol[] = ['admin', 'capturista', 'consulta']
const ADMIN: Rol[] = ['admin']

export type Ruta = { ruta: string; titulo: string; grupo: string; icono: string; roles: Rol[]; vista: ComponentType }

export const RUTAS: Ruta[] = [
  { ruta: 'ingresos', titulo: 'Ingresos', grupo: 'Registro', icono: 'ingresos', roles: TODOS, vista: Ingresos },
  { ruta: 'graficas', titulo: 'Gráficas', grupo: 'Registro', icono: 'graficas', roles: TODOS, vista: Graficas },
  { ruta: 'catalogos', titulo: 'Catálogos', grupo: 'Administración', icono: 'catalogos', roles: ADMIN, vista: Catalogos },
  { ruta: 'importar', titulo: 'Importar Excel', grupo: 'Administración', icono: 'importar', roles: ADMIN, vista: Importar },
  { ruta: 'usuarios', titulo: 'Usuarios', grupo: 'Administración', icono: 'usuarios', roles: ADMIN, vista: Usuarios },
  { ruta: 'auditoria', titulo: 'Auditoría', grupo: 'Administración', icono: 'auditoria', roles: ADMIN, vista: Auditoria },
]

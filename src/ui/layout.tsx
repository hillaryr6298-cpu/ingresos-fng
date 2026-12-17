import { signal } from '@preact/signals'
import type { ComponentChildren } from 'preact'
import emblema from '../assets/emblema.png'
import { ETIQUETA_ROL, cerrarSesion, sesion } from '../lib/auth'
import { Icono } from './componentes/iconos'
import { IngresoForm } from './componentes/ingreso-form'
import { ingresoAbierto } from './estado'
import { RUTAS, type Ruta } from './rutas'

export const menuAbierto = signal(false)

export function Layout({ ruta, children }: { ruta: Ruta; children: ComponentChildren }) {
  const s = sesion.value!
  const visibles = RUTAS.filter((r) => r.roles.includes(s.rol))
  const grupos = [...new Set(visibles.map((r) => r.grupo))]
  return (
    <div class="shell">
      <nav class={`nav ${menuAbierto.value ? 'abierto' : ''}`} aria-label="Principal">
        <div class="marca"><img src={emblema} alt="" /><div><b>Grupo FNG</b><span>Registro de ingresos</span></div></div>
        {grupos.map((g) => (
          <div key={g}>
            <div class="nav-grupo">{g}</div>
            {visibles.filter((r) => r.grupo === g).map((r) => (
              <a key={r.ruta} href={`#/${r.ruta}`} aria-current={r.ruta === ruta.ruta ? 'page' : undefined} onClick={() => (menuAbierto.value = false)}>
                <Icono n={r.icono} />{r.titulo}
              </a>
            ))}
          </div>
        ))}
        <div class="nav-pie">
          <div class="quien">{s.nombre}</div>
          <div class="rol">{ETIQUETA_ROL[s.rol]}</div>
          <button class="btn-nav" type="button" onClick={() => cerrarSesion()}>Cerrar sesión</button>
        </div>
      </nav>
      {menuAbierto.value && <div class="velo" onClick={() => (menuAbierto.value = false)} />}
      <main class="contenido" id="contenido">
        <button class="btn menu-movil" type="button" onClick={() => (menuAbierto.value = true)} aria-label="Abrir menú"><Icono n="menu" /> Menú</button>
        {children}
        {ingresoAbierto.value !== undefined && <IngresoForm key={ingresoAbierto.value ?? 'nuevo'} id={ingresoAbierto.value} onCerrar={() => (ingresoAbierto.value = undefined)} />}
      </main>
    </div>
  )
}

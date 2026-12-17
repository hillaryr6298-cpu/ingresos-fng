import { useState } from 'preact/hooks'
import { ejecutar } from '../../lib/api'
import { CATALOGOS, cargarTodo, catalogos, ingresos, type NombreCatalogo } from '../../lib/store'
import type { Catalogo } from '../../lib/datos'
import { Modal } from '../componentes/drawer'
import { avisar } from '../componentes/toast'

const TITULO: Record<NombreCatalogo, string> = { bases: 'Bases', areas: 'Áreas', empresas: 'Empresas', puestos: 'Puestos', reclutadores: 'Reclutadores' }
const CAMPO_ING: Record<NombreCatalogo, 'base_id' | 'area_id' | 'empresa_id' | 'puesto_id' | 'reclutador_id'> = {
  bases: 'base_id', areas: 'area_id', empresas: 'empresa_id', puestos: 'puesto_id', reclutadores: 'reclutador_id',
}
type Dialogo = { tipo: 'crear' } | { tipo: 'renombrar' | 'alias'; fila: Catalogo }

export function Catalogos() {
  const [cat, setCat] = useState<NombreCatalogo>('reclutadores')
  const [dlg, setDlg] = useState<Dialogo | null>(null)
  const [texto, setTexto] = useState('')
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const filas = catalogos.value[cat]
  const usos = new Map<string, number>()
  for (const i of ingresos.value) if (!i.anulado) usos.set(i[CAMPO_ING[cat]], (usos.get(i[CAMPO_ING[cat]]) ?? 0) + 1)

  async function enviar(cuerpo: Record<string, unknown>, ok: string) {
    setOcupado(true); setError('')
    const r = await ejecutar('catalogos', { catalogo: cat, ...cuerpo })
    setOcupado(false)
    if (!r.ok) { setError(r.mensaje); return false }
    await cargarTodo(); avisar('ok', ok)
    return true
  }
  const abrir = (d: Dialogo) => { setDlg(d); setError(''); setTexto(d.tipo === 'renombrar' ? d.fila.nombre : '') }
  async function guardar(e: Event) {
    e.preventDefault()
    if (!dlg) return
    const hecho = dlg.tipo === 'crear' ? await enviar({ accion: 'crear', nombre: texto }, 'Registro agregado.')
      : dlg.tipo === 'renombrar' ? await enviar({ accion: 'renombrar', id: dlg.fila.id, nombre: texto }, 'Nombre actualizado.')
      : await enviar({ accion: 'agregar_alias', id: dlg.fila.id, alias: texto }, 'Alias agregado.')
    if (hecho) setDlg(null)
  }

  return (
    <section>
      <div class="cabecera">
        <div><h1>Catálogos</h1><p>Las listas que se eligen al capturar. Un alias hace que otra escritura del mismo nombre se reconozca al importar.</p></div>
        <div class="acciones"><button class="btn primario" type="button" onClick={() => abrir({ tipo: 'crear' })}>Agregar a {TITULO[cat].toLowerCase()}</button></div>
      </div>
      <div class="pestanas" role="tablist">
        {CATALOGOS.map((c) => <button key={c} role="tab" aria-selected={c === cat} class={`btn ${c === cat ? 'primario' : 'fantasma'}`} type="button" onClick={() => setCat(c)}>{TITULO[c]} <span class="dim">{catalogos.value[c].length}</span></button>)}
      </div>
      <div class="tabla-marco">
        <table class="tabla">
          <thead><tr><th scope="col">Nombre</th><th scope="col">Alias</th><th scope="col" class="num">Ingresos</th><th scope="col">Estado</th><th scope="col"><span class="sr-only">Acciones</span></th></tr></thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.id}>
                <td>{f.nombre}</td>
                <td class="dim" style="white-space:normal;min-width:160px">{f.alias.join(', ') || '—'}</td>
                <td class="num">{usos.get(f.id) ?? 0}</td>
                <td>{f.activo ? <span class="etiqueta ok">Activo</span> : <span class="etiqueta">Inactivo</span>}</td>
                <td style="text-align:right">
                  <button class="btn chico fantasma" type="button" onClick={() => abrir({ tipo: 'renombrar', fila: f })}>Renombrar</button>
                  <button class="btn chico fantasma" type="button" onClick={() => abrir({ tipo: 'alias', fila: f })}>Alias</button>
                  <button class="btn chico fantasma" type="button" disabled={ocupado} onClick={() => enviar({ accion: f.activo ? 'desactivar' : 'activar', id: f.id }, f.activo ? 'Desactivado: ya no aparece al capturar.' : 'Activado.')}>{f.activo ? 'Desactivar' : 'Activar'}</button>
                </td>
              </tr>
            ))}
            {!filas.length && <tr><td colSpan={5} class="vacio">Aún no hay registros.</td></tr>}
          </tbody>
        </table>
      </div>
      {dlg && (
        <Modal titulo={dlg.tipo === 'crear' ? `Agregar a ${TITULO[cat].toLowerCase()}` : dlg.tipo === 'renombrar' ? `Renombrar «${dlg.fila.nombre}»` : `Agregar alias a «${dlg.fila.nombre}»`} onCerrar={() => setDlg(null)}
          acciones={<><button class="btn" type="button" onClick={() => setDlg(null)}>Cancelar</button><button class="btn primario" type="submit" form="f-cat" disabled={ocupado || !texto.trim()}>Guardar</button></>}>
          <form id="f-cat" onSubmit={guardar}>
            <div class="campo"><label for="c-n">{dlg.tipo === 'alias' ? 'Otra forma de escribirlo' : 'Nombre'}</label><input id="c-n" class="input" maxLength={80} value={texto} onInput={(e) => setTexto(e.currentTarget.value)} /></div>
            {error && <div class="alerta bad" role="alert" style="margin-top:10px">{error}</div>}
          </form>
        </Modal>
      )}
    </section>
  )
}

import { useEffect, useMemo, useState } from 'preact/hooks'
import { Query, tabla, tdb } from '../../lib/appwrite'
import { DB_ID } from '../../lib/config'
import { diferencias, resumenAccion } from '../../lib/auditoria'
import { Sel } from '../componentes/filtros'

type Fila = { id: string; ts: string; usuario: string; entidad: string; registro: string; accion: string; antes: string | null; despues: string | null }
const ENTIDADES = ['ingresos', 'sueldos', 'perfiles', 'bases', 'areas', 'empresas', 'puestos', 'reclutadores']
const cuando = (iso: string) => new Date(iso).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' })

export function Auditoria() {
  const [filas, setFilas] = useState<Fila[] | null>(null)
  const [error, setError] = useState('')
  const [entidad, setEntidad] = useState('')
  const [abierta, setAbierta] = useState('')
  async function cargar() {
    setError('')
    try {
      const r: Record<string, any>[] = []
      for (let cursor: string | undefined, n = 0; n < 5; n++) {
        const { rows } = await tdb.listRows({ databaseId: DB_ID, tableId: tabla('auditoria'), queries: [Query.orderDesc('ts'), Query.limit(100), ...(cursor ? [Query.cursorAfter(cursor)] : [])] })
        r.push(...rows)
        if (rows.length < 100) break
        cursor = rows[rows.length - 1].$id
      }
      setFilas(r.map((x) => ({ id: x.$id, ts: x.ts, usuario: x.usuario_nombre, entidad: x.entidad, registro: x.registro_id, accion: x.accion, antes: x.antes ?? null, despues: x.despues ?? null })))
    } catch { setError('No se pudo cargar la auditoría.'); setFilas([]) }
  }
  useEffect(() => { void cargar() }, [])
  const vistas = useMemo(() => (filas ?? []).filter((f) => !entidad || f.entidad === entidad), [filas, entidad])
  return (
    <section>
      <div class="cabecera"><div><h1>Auditoría</h1><p>Quién hizo qué y cuándo. Se muestran los últimos 500 movimientos; no se pueden editar ni borrar.</p></div>
        <div class="acciones"><button class="btn" type="button" onClick={cargar}>Actualizar</button></div></div>
      <div class="barra-filtros"><Sel id="ae" etiqueta="Sobre" valor={entidad} onCambia={setEntidad} opciones={ENTIDADES.map((e) => ({ valor: e, etiqueta: e }))} /></div>
      {error && <div class="alerta bad" role="alert" style="margin-bottom:12px">{error}</div>}
      <div class="tabla-marco">
        <table class="tabla">
          <thead><tr><th scope="col">Cuándo</th><th scope="col">Usuario</th><th scope="col">Acción</th><th scope="col">Sobre</th><th scope="col"><span class="sr-only">Detalle</span></th></tr></thead>
          <tbody>
            {vistas.map((f) => {
              const d = abierta === f.id ? diferencias(f.antes, f.despues) : []
              return (
                <>
                  <tr key={f.id}>
                    <td class="mono">{cuando(f.ts)}</td><td>{f.usuario}</td><td>{resumenAccion(f.accion)}</td><td>{f.entidad}</td>
                    <td style="text-align:right"><button class="btn chico fantasma" type="button" aria-expanded={abierta === f.id} onClick={() => setAbierta(abierta === f.id ? '' : f.id)}>{abierta === f.id ? 'Ocultar' : 'Ver cambios'}</button></td>
                  </tr>
                  {abierta === f.id && (
                    <tr key={`${f.id}-d`}><td colSpan={5} style="height:auto;padding:10px 12px;background:var(--surface-2);white-space:normal">
                      {d.length ? <dl class="cambios">{d.map((x) => <div key={x.campo}><dt>{x.campo}</dt><dd><span class="dim">{x.antes}</span> → <b>{x.despues}</b></dd></div>)}</dl> : <span class="dim">Sin cambios de campos que mostrar.</span>}
                    </td></tr>
                  )}
                </>
              )
            })}
            {filas && !vistas.length && <tr><td colSpan={5} class="vacio">No hay movimientos.</td></tr>}
            {!filas && <tr><td colSpan={5} class="vacio">Cargando…</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  )
}

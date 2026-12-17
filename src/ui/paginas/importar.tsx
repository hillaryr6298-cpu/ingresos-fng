import { useMemo, useState } from 'preact/hooks'
import { ejecutar } from '../../lib/api'
import { leerLibro } from '../../lib/excel'
import { construirFilas, claveCatalogo, destinoDe, parsearHoja, proponerUnificacion, type IdsCatalogo, type Propuesta, type RegistroExcel } from '../../../shared/importacion'
import type { IngresoInput } from '../../../shared/dominio'
import { cargarTodo, catalogos, type NombreCatalogo } from '../../lib/store'
import { avisar } from '../componentes/toast'

const MAX_BYTES = 5 * 1024 * 1024
const LOTE = 50
const CATS: { cat: NombreCatalogo; campo: keyof RegistroExcel; titulo: string }[] = [
  { cat: 'reclutadores', campo: 'reclutador', titulo: 'Reclutadores' }, { cat: 'bases', campo: 'base', titulo: 'Bases' },
  { cat: 'areas', campo: 'area', titulo: 'Áreas' }, { cat: 'empresas', campo: 'empresa', titulo: 'Empresas' }, { cat: 'puestos', campo: 'puesto', titulo: 'Puestos' },
]
type Decisiones = Record<NombreCatalogo, Record<string, string>>
type Aviso = { fila: number; mensaje: string }
type Fase = 'archivo' | 'revision' | 'validado' | 'importando' | 'listo'
const ETIQUETA_ESTADO = { exacto: 'Ya existe', probable: 'Parece el mismo', ambiguo: 'Decidir', nuevo: 'Nuevo' } as const

export function Importar() {
  const [fase, setFase] = useState<Fase>('archivo')
  const [registros, setRegistros] = useState<RegistroExcel[]>([])
  const [advertencias, setAdvertencias] = useState<Aviso[]>([])
  const [erroresArchivo, setErroresArchivo] = useState<Aviso[]>([])
  const [decisiones, setDecisiones] = useState<Decisiones>({ reclutadores: {}, bases: {}, areas: {}, empresas: {}, puestos: {} })
  const [filas, setFilas] = useState<IngresoInput[]>([])
  const [validacion, setValidacion] = useState<{ validas: number; errores: Aviso[]; existentes: number } | null>(null)
  const [progreso, setProgreso] = useState('')
  const [resultado, setResultado] = useState<{ creadas: number; omitidas: number } | null>(null)
  const [mensaje, setMensaje] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const propuestas = useMemo(() => Object.fromEntries(CATS.map(({ cat, campo }) => [cat,
    proponerUnificacion(registros.map((r) => String(r[campo] ?? '')), catalogos.value[cat].map((c) => c.nombre))])) as Record<NombreCatalogo, Propuesta[]>, [registros, catalogos.value])
  const pendientes = CATS.reduce((n, { cat }) => n + propuestas[cat].filter((p) => p.estado === 'ambiguo' && !decisiones[cat][claveCatalogo(p.valor)]).length, 0)

  async function elegirArchivo(e: Event) {
    const input = e.currentTarget as HTMLInputElement
    const f = input.files?.[0]
    if (!f) return
    setMensaje('')
    if (!/\.xlsx$/i.test(f.name)) return setMensaje('Seleccione un archivo de Excel (.xlsx).')
    if (f.size > MAX_BYTES) return setMensaje('El archivo es demasiado grande (máximo 5 MB).')
    setOcupado(true)
    try {
      const hojas = await leerLibro(await f.arrayBuffer())
      const hoja = hojas.find((h) => /base de datos/i.test(h.nombre)) ?? hojas.find((h) => !parsearHoja(h.filas).errores.some((x) => /NOMBRE/.test(x.mensaje))) ?? hojas[0]
      if (!hoja) return setMensaje('El archivo no tiene hojas.')
      const r = parsearHoja(hoja.filas)
      setErroresArchivo(r.errores); setAdvertencias(r.advertencias); setRegistros(r.registros)
      if (r.errores.length && !r.registros.length) return setMensaje(r.errores[0].mensaje)
      if (r.registros.length > 600) return setMensaje('Son más de 600 filas. Importe el archivo por partes (por ejemplo, un semestre a la vez).')
      setDecisiones({ reclutadores: {}, bases: {}, areas: {}, empresas: {}, puestos: {} }); setFase('revision')
    } catch { setMensaje('No se pudo leer el archivo. Verifique que sea un .xlsx válido.') }
    finally { setOcupado(false); input.value = '' }
  }

  const destinoFinal = (cat: NombreCatalogo, p: Propuesta) => destinoDe(p, decisiones[cat][claveCatalogo(p.valor)])

  /** Crea en catálogos lo que sea nuevo, recarga y valida todo con el servidor (sin escribir ingresos). */
  async function validar() {
    setOcupado(true); setMensaje('')
    try {
      for (const { cat } of CATS) {
        const existentes = new Set(catalogos.value[cat].flatMap((c) => [c.nombre, ...c.alias]).map(claveCatalogo))
        const nuevos = new Map<string, string>()
        for (const p of propuestas[cat]) { const d = destinoFinal(cat, p); const k = claveCatalogo(d); if (!existentes.has(k) && !nuevos.has(k)) nuevos.set(k, d) }
        for (const nombre of nuevos.values()) {
          const r = await ejecutar('catalogos', { catalogo: cat, accion: 'crear', nombre })
          if (!r.ok && r.status !== 409) throw new Error(`No se pudo agregar «${nombre}» a ${cat}: ${r.mensaje}`)
        }
      }
      await cargarTodo()
      const ids = {} as IdsCatalogo
      for (const { cat } of CATS) {
        const porClave = new Map<string, string>()
        for (const c of catalogos.value[cat]) for (const n of [c.nombre, ...c.alias]) porClave.set(claveCatalogo(n), c.id)
        ids[cat] = {}
        for (const p of propuestas[cat]) ids[cat][claveCatalogo(p.valor)] = porClave.get(claveCatalogo(destinoFinal(cat, p))) ?? ''
      }
      const construidas = construirFilas(registros, ids)
      const errores: Aviso[] = []; let validas = 0, existentes = 0
      const r = await ejecutar<{ validas: number; errores: Aviso[]; existentes: number }>('importar', { filas: construidas, omitirExistentes: true })
      if (!r.ok) throw new Error(r.mensaje)
      errores.push(...r.errores.map((x) => ({ ...x, fila: registros[x.fila - 1]?.fila ?? x.fila }))); validas = r.validas; existentes = r.existentes
      setFilas(construidas); setValidacion({ validas, errores, existentes }); setFase('validado')
    } catch (e) { setMensaje((e as Error).message) }
    finally { setOcupado(false) }
  }

  async function importar() {
    setFase('importando'); setMensaje(''); let creadas = 0, omitidas = 0
    try {
      for (let i = 0; i < filas.length; i += LOTE) {
        setProgreso(`Importando ${Math.min(i + LOTE, filas.length)} de ${filas.length}…`)
        const r = await ejecutar<{ creadas: number; omitidas: number }>('importar', { filas: filas.slice(i, i + LOTE), confirmar: true, omitirExistentes: true })
        if (!r.ok) throw new Error(`${r.mensaje} (se importaron ${creadas} antes del error; puede volver a intentarlo, lo ya importado se omite).`)
        creadas += r.creadas; omitidas += r.omitidas
      }
      await cargarTodo(); setResultado({ creadas, omitidas }); setFase('listo'); avisar('ok', `Se importaron ${creadas} ingresos.`)
    } catch (e) { setMensaje((e as Error).message); setFase('validado'); await cargarTodo() }
  }

  const reiniciar = () => { setFase('archivo'); setRegistros([]); setValidacion(null); setResultado(null); setMensaje(''); setAdvertencias([]); setErroresArchivo([]) }

  return (
    <section>
      <div class="cabecera"><div><h1>Importar Excel</h1><p>Cargue un archivo con las columnas NOMBRE, BASE, AREA, EMPRESA, PUESTO, FECHA DE INGRESO, SUELDO, RECLUTADOR y SUS|REP|NC. Nada se escribe hasta que usted lo confirme.</p></div></div>
      {mensaje && <div class="alerta bad" role="alert" style="margin-bottom:12px">{mensaje}</div>}

      {fase === 'archivo' && (
        <div class="tarjeta" style="padding:24px">
          <div class="campo" style="max-width:420px"><label for="xlsx">Archivo de Excel (.xlsx, máx. 5 MB)</label>
            <input id="xlsx" class="input" type="file" accept=".xlsx" disabled={ocupado} onChange={elegirArchivo} /></div>
          <p class="dim" style="margin-top:12px">Los sueldos menores a $2,000 se tomarán como <b>diarios</b> y los demás como <b>mensuales</b>; podrá corregirlos después en cada ingreso.</p>
        </div>
      )}

      {fase !== 'archivo' && (
        <div class="alerta info" style="margin-bottom:12px"><b>{registros.length}</b> filas leídas.
          {erroresArchivo.length > 0 && <> {erroresArchivo.length} con error (se omiten).</>} {advertencias.length > 0 && <> {advertencias.length} advertencias.</>}</div>
      )}
      {fase !== 'archivo' && (erroresArchivo.length > 0 || advertencias.length > 0) && (
        <details class="tarjeta" style="padding:12px 16px;margin-bottom:12px"><summary>Ver avisos del archivo</summary>
          <ul>{[...erroresArchivo.map((x) => ({ ...x, mal: true })), ...advertencias.map((x) => ({ ...x, mal: false }))].slice(0, 200).map((x, i) => <li key={i}>Fila {x.fila}: {x.mensaje}</li>)}</ul></details>
      )}

      {fase === 'revision' && (
        <>
          <p style="margin-bottom:12px">Revise cómo se unifican los nombres. Lo que ya se parece a un valor existente viene preseleccionado; lo marcado <b>Decidir</b> requiere su respuesta.</p>
          {CATS.map(({ cat, titulo }) => (
            <details key={cat} class="tarjeta" style="padding:12px 16px;margin-bottom:10px" open={propuestas[cat].some((p) => p.estado === 'ambiguo' || p.estado === 'probable')}>
              <summary><b>{titulo}</b> <span class="dim">{propuestas[cat].length} valores</span></summary>
              <div class="tabla-marco" style="margin-top:10px;max-height:340px"><table class="tabla">
                <thead><tr><th scope="col">En el Excel</th><th scope="col" class="num">Filas</th><th scope="col">Estado</th><th scope="col">Se guardará como</th></tr></thead>
                <tbody>{propuestas[cat].map((p) => {
                  const k = claveCatalogo(p.valor)
                  const opciones = [...new Set([...catalogos.value[cat].map((c) => c.nombre), ...propuestas[cat].map((x) => x.destino ?? x.valor)])].sort((a, b) => a.localeCompare(b, 'es'))
                  const valor = decisiones[cat][k] ?? (p.estado === 'ambiguo' ? '' : p.destino ?? p.valor)
                  return (
                    <tr key={k}><td>{p.valor}</td><td class="num">{p.ocurrencias}</td>
                      <td><span class={`etiqueta ${p.estado === 'ambiguo' ? 'bad' : p.estado === 'nuevo' ? 'marino' : 'ok'}`}>{ETIQUETA_ESTADO[p.estado]}</span></td>
                      <td><select class="select" aria-label={`Destino de ${p.valor}`} value={valor} onChange={(e) => setDecisiones({ ...decisiones, [cat]: { ...decisiones[cat], [k]: e.currentTarget.value } })}>
                        {p.estado === 'ambiguo' && <option value="">Elija…</option>}
                        <option value="OTRA">{p.estado === 'nuevo' ? `Agregar «${p.valor}» como nuevo` : `Es distinto: conservar «${p.valor}»`}</option>
                        {opciones.filter((o) => claveCatalogo(o) !== k).map((o) => <option key={o} value={o}>{o}</option>)}
                      </select></td></tr>)
                })}</tbody></table></div>
            </details>
          ))}
          <div class="acciones" style="margin-top:14px">
            <button class="btn" type="button" onClick={reiniciar}>Cambiar archivo</button>
            <button class="btn primario" type="button" disabled={ocupado || pendientes > 0 || !registros.length} onClick={validar}>{ocupado ? 'Validando…' : 'Validar con el servidor'}</button>
            {pendientes > 0 && <span class="dim">Faltan {pendientes} por decidir.</span>}
          </div>
          <p class="dim" style="margin-top:8px">Al validar se agregan a los catálogos los valores nuevos; aún no se importa ningún ingreso.</p>
        </>
      )}

      {(fase === 'validado' || fase === 'importando') && validacion && (
        <div class="tarjeta" style="padding:20px">
          <h2 style="margin:0 0 8px">Resultado de la validación</h2>
          <p><b>{validacion.validas}</b> ingresos listos para importar{validacion.existentes > 0 && <>, <b>{validacion.existentes}</b> ya existían y se omitirán</>}.</p>
          {validacion.errores.length > 0 ? (
            <>
              <div class="alerta bad" role="alert" style="margin:12px 0"><b>{validacion.errores.length}</b> problemas; corrija el Excel y vuelva a cargarlo.</div>
              <ul style="max-height:260px;overflow:auto">{validacion.errores.slice(0, 100).map((x, i) => <li key={i}>Fila {x.fila}: {x.mensaje}</li>)}</ul>
              <div class="acciones" style="margin-top:12px"><button class="btn" type="button" onClick={reiniciar}>Cambiar archivo</button></div>
            </>
          ) : (
            <div class="acciones" style="margin-top:14px">
              <button class="btn" type="button" disabled={fase === 'importando'} onClick={reiniciar}>Cancelar</button>
              <button class="btn acento" type="button" disabled={fase === 'importando' || validacion.validas === 0} onClick={importar}>{fase === 'importando' ? progreso : `Importar ${validacion.validas} ingresos`}</button>
            </div>
          )}
        </div>
      )}

      {fase === 'listo' && resultado && (
        <div class="tarjeta" style="padding:20px"><h2 style="margin:0 0 8px">Importación terminada</h2>
          <p>Se importaron <b>{resultado.creadas}</b> ingresos{resultado.omitidas > 0 && <> y se omitieron {resultado.omitidas} que ya existían</>}. Revíselos en <a href="#/ingresos">Ingresos</a> o en <a href="#/graficas">Gráficas</a>.</p>
          <div class="acciones" style="margin-top:12px"><button class="btn" type="button" onClick={reiniciar}>Importar otro archivo</button></div></div>
      )}
    </section>
  )
}

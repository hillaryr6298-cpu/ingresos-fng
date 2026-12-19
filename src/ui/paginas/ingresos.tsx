import { useMemo, useState } from 'preact/hooks'
import { NOMBRE_MES, normalizarNombre, puedeEditar, puedeVerSueldos } from '../../../shared/dominio'
import { sesion } from '../../lib/auth'
import { descargar } from '../../lib/descarga'
import { exportarIngresos } from '../../lib/excel'
import { ETIQUETA_MOVIMIENTO, etiquetaMes, fmtFecha, fmtMoneda, hoyISO } from '../../lib/formato'
import { semanaISO, mesDeFecha, anioDeFecha } from '../../../shared/dominio'
import { catalogos, cargando, errorCarga, ingresos, sueldos, type NombreCatalogo } from '../../lib/store'
import { Sel } from '../componentes/filtros'
import { Icono } from '../componentes/iconos'
import { avisar } from '../componentes/toast'
import { abrirIngreso } from '../estado'

type Orden = { campo: 'fecha' | 'nombre'; dir: 1 | -1 }
const PASO = 200

export function Ingresos() {
  const s = sesion.value!
  const [q, setQ] = useState('')
  const [anio, setAnio] = useState(String(new Date().getFullYear()))
  const [mes, setMes] = useState('')
  const [empresa, setEmpresa] = useState('')
  const [base, setBase] = useState('')
  const [area, setArea] = useState('')
  const [puesto, setPuesto] = useState('')
  const [rec, setRec] = useState('')
  const [anulados, setAnulados] = useState(false)
  const [orden, setOrden] = useState<Orden>({ campo: 'fecha', dir: -1 })
  const [limite, setLimite] = useState(PASO)
  const verSueldos = puedeVerSueldos(s.rol)

  const nombres = useMemo(() => {
    const m: Record<NombreCatalogo, Map<string, string>> = { bases: new Map(), areas: new Map(), empresas: new Map(), puestos: new Map(), reclutadores: new Map() }
    for (const c of Object.keys(m) as NombreCatalogo[]) for (const x of catalogos.value[c]) m[c].set(x.id, x.nombre)
    return m
  }, [catalogos.value])
  const de = (c: NombreCatalogo, id: string) => nombres[c].get(id) ?? id
  const opts = (c: NombreCatalogo) => catalogos.value[c].map((x) => ({ valor: x.id, etiqueta: x.nombre }))
  const anios = useMemo(() => [...new Set([new Date().getFullYear(), ...ingresos.value.map((i) => anioDeFecha(i.fecha_ingreso))])].sort((a, b) => b - a), [ingresos.value])

  const lista = useMemo(() => {
    const nq = normalizarNombre(q)
    const f = ingresos.value.filter((i) =>
      (anulados || !i.anulado) && (!anio || anioDeFecha(i.fecha_ingreso) === Number(anio)) && (!mes || mesDeFecha(i.fecha_ingreso) === Number(mes)) &&
      (!empresa || i.empresa_id === empresa) && (!base || i.base_id === base) && (!area || i.area_id === area) && (!puesto || i.puesto_id === puesto) && (!rec || i.reclutador_id === rec) &&
      (!nq || normalizarNombre(i.nombre).includes(nq)))
    return f.sort((a, b) => {
      const x = orden.campo === 'fecha' ? a.fecha_ingreso : a.nombre, y = orden.campo === 'fecha' ? b.fecha_ingreso : b.nombre
      return (x < y ? -1 : x > y ? 1 : a.nombre.localeCompare(b.nombre)) * orden.dir
    })
  }, [ingresos.value, q, anio, mes, empresa, base, area, puesto, rec, anulados, orden])

  const ordenar = (campo: Orden['campo']) => setOrden((o) => ({ campo, dir: o.campo === campo ? (-o.dir as 1 | -1) : campo === 'fecha' ? -1 : 1 }))
  const flecha = (campo: Orden['campo']) => (orden.campo === campo ? (orden.dir === 1 ? ' ↑' : ' ↓') : '')
  const hayFiltros = q || mes || empresa || base || area || puesto || rec || anulados
  const limpiar = () => { setQ(''); setMes(''); setEmpresa(''); setBase(''); setArea(''); setPuesto(''); setRec(''); setAnulados(false) }
  const visibles = lista.slice(0, limite)

  async function exportar() {
    if (!lista.length) return avisar('bad', 'No hay ingresos con esos filtros.')
    const buf = await exportarIngresos(lista.map((i) => ({
      nombre: i.nombre, base: de('bases', i.base_id), area: de('areas', i.area_id), empresa: de('empresas', i.empresa_id), puesto: de('puestos', i.puesto_id),
      fecha_ingreso: i.fecha_ingreso, mes: mesDeFecha(i.fecha_ingreso), semana: semanaISO(i.fecha_ingreso), reclutador: de('reclutadores', i.reclutador_id),
      tipo_movimiento: i.tipo_movimiento, nota: i.nota ?? '', sueldo: sueldos.value[i.id] ?? null, anulado: i.anulado,
    })), { sueldos: verSueldos })
    descargar(buf, `ingresos-fng-${hoyISO()}.xlsx`)
    avisar('ok', `Se exportaron ${lista.length} ingresos.`)
  }

  const th = (t: string, extra = '') => <th scope="col" class={extra}>{t}</th>
  return (
    <section class="tabla-pagina">
      <div class="cabecera">
        <div><h1>Ingresos</h1><p>{cargando.value ? 'Cargando…' : `${lista.length} de ${ingresos.value.filter((i) => !i.anulado).length} ingresos`}</p></div>
        <div class="acciones">
          <button class="btn" type="button" onClick={exportar} disabled={cargando.value}><Icono n="descargar" /> Descargar Excel</button>
          {puedeEditar(s.rol) && <button class="btn primario" type="button" onClick={() => abrirIngreso(null)}><Icono n="mas" /> Nuevo ingreso</button>}
        </div>
      </div>

      <div class="barra-filtros" role="search">
        <div class="campo ancho"><label for="q">Buscar</label><input id="q" class="input" type="search" placeholder="Nombre de la persona" value={q} onInput={(e) => { setQ(e.currentTarget.value); setLimite(PASO) }} /></div>
        <Sel id="fa" etiqueta="Año" valor={anio} onCambia={setAnio} opciones={anios.map((a) => ({ valor: String(a), etiqueta: String(a) }))} vacio="Todos" />
        <Sel id="fm" etiqueta="Mes" valor={mes} onCambia={setMes} opciones={NOMBRE_MES.map((_, i) => ({ valor: String(i + 1), etiqueta: etiquetaMes(i + 1) }))} />
        <Sel id="fe" etiqueta="Empresa" valor={empresa} onCambia={setEmpresa} opciones={opts('empresas')} />
        <Sel id="fb" etiqueta="Base" valor={base} onCambia={setBase} opciones={opts('bases')} vacio="Todas" />
        <Sel id="fr" etiqueta="Área" valor={area} onCambia={setArea} opciones={opts('areas')} vacio="Todas" />
        <Sel id="fp" etiqueta="Puesto" valor={puesto} onCambia={setPuesto} opciones={opts('puestos')} vacio="Todos" />
        <Sel id="fc" etiqueta="Reclutador" valor={rec} onCambia={setRec} opciones={opts('reclutadores')} />
        <label style="display:flex;gap:6px;align-items:center;height:34px;font-size:13px"><input type="checkbox" checked={anulados} onChange={(e) => setAnulados(e.currentTarget.checked)} /> Ver anulados</label>
        {hayFiltros && <button class="btn fantasma" type="button" onClick={limpiar}>Limpiar filtros</button>}
      </div>

      {errorCarga.value && <div class="alerta bad" style="margin-bottom:12px" role="alert">{errorCarga.value}</div>}

      <div class="tabla-marco">
        <table class="tabla">
          <thead><tr>
            <th scope="col" class="fija" aria-sort={orden.campo === 'nombre' ? (orden.dir === 1 ? 'ascending' : 'descending') : 'none'}>
              <button class="btn fantasma chico" style="padding:0;height:auto;font:inherit;text-transform:inherit;letter-spacing:inherit" type="button" onClick={() => ordenar('nombre')}>Nombre{flecha('nombre')}</button></th>
            <th scope="col" aria-sort={orden.campo === 'fecha' ? (orden.dir === 1 ? 'ascending' : 'descending') : 'none'}>
              <button class="btn fantasma chico" style="padding:0;height:auto;font:inherit;text-transform:inherit;letter-spacing:inherit" type="button" onClick={() => ordenar('fecha')}>Fecha{flecha('fecha')}</button></th>
            {th('Mes', 'col-mes')}{th('Sem.')}{th('Empresa')}{th('Base')}{th('Área')}{th('Puesto')}{th('Reclutador')}{th('Tipo')}{verSueldos && th('Sueldo', 'num')}
          </tr></thead>
          <tbody>
            {visibles.map((i) => (
              <tr key={i.id} class={i.anulado ? 'anulado' : ''}>
                <td class="fija"><button type="button" class="enlace-nombre" onClick={() => abrirIngreso(i.id)}>{i.nombre}</button></td>
                <td class="mono">{fmtFecha(i.fecha_ingreso)}</td><td class="col-mes">{etiquetaMes(mesDeFecha(i.fecha_ingreso))}</td><td class="mono">{semanaISO(i.fecha_ingreso)}</td>
                <td>{de('empresas', i.empresa_id)}</td><td>{de('bases', i.base_id)}</td><td>{de('areas', i.area_id)}</td><td>{de('puestos', i.puesto_id)}</td><td>{de('reclutadores', i.reclutador_id)}</td>
                <td>{i.tipo_movimiento ? <span class="etiqueta marino">{ETIQUETA_MOVIMIENTO[i.tipo_movimiento]}</span> : ''}{i.anulado && <span class="etiqueta bad sin-tachar" style="margin-left:6px">Anulado</span>}</td>
                {verSueldos && <td class="num">{sueldos.value[i.id] ? <>{fmtMoneda(sueldos.value[i.id].monto)}<span class="dim"> {sueldos.value[i.id].tipo === 'DIARIO' ? '/día' : '/mes'}</span></> : ''}</td>}
              </tr>
            ))}
          </tbody>
        </table>
        {!cargando.value && lista.length === 0 && (
          <div class="vacio">{ingresos.value.length === 0 ? <><b>Aún no hay ingresos</b>{puedeEditar(s.rol) ? 'Capture el primero con «Nuevo ingreso» o importe el Excel.' : 'Todavía no se han capturado ingresos.'}</>
            : <><b>Ningún ingreso coincide</b>Pruebe con otros filtros. <button class="btn chico" type="button" onClick={limpiar}>Limpiar filtros</button></>}</div>
        )}
      </div>
      {lista.length > limite && <div style="display:flex;justify-content:center;margin-top:14px"><button class="btn" type="button" onClick={() => setLimite((l) => l + PASO)}>Mostrar {Math.min(PASO, lista.length - limite)} más</button></div>}
    </section>
  )
}

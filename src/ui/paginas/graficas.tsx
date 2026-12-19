import { useMemo, useState } from 'preact/hooks'
import { anioDeFecha } from '../../../shared/dominio'
import { ingresosPorCampo, ingresosPorMes, ingresosPorReclutador, matrizMesReclutador, type FiltroGraficas } from '../../../shared/graficas'
import { descargar } from '../../lib/descarga'
import { exportarMatriz } from '../../lib/excel'
import { etiquetaMes, hoyISO } from '../../lib/formato'
import { catalogos, cargando, ingresos, type NombreCatalogo } from '../../lib/store'
import { BarrasMes } from '../componentes/barras-mes'
import { BarrasReclutador } from '../componentes/barras-reclutador'
import { Sel } from '../componentes/filtros'
import { Icono } from '../componentes/iconos'
import { avisar } from '../componentes/toast'

const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

export function Graficas() {
  const hoy = new Date()
  const [anio, setAnio] = useState(hoy.getFullYear())
  const [empresa, setEmpresa] = useState('')
  const [base, setBase] = useState('')
  const [area, setArea] = useState('')
  const [puesto, setPuesto] = useState('')

  const anios = useMemo(() => [...new Set([hoy.getFullYear(), ...ingresos.value.map((i) => anioDeFecha(i.fecha_ingreso))])].sort((a, b) => b - a), [ingresos.value])
  const f: FiltroGraficas = { anio, ...(empresa && { empresa_id: empresa }), ...(base && { base_id: base }), ...(area && { area_id: area }), ...(puesto && { puesto_id: puesto }) }
  const nombreRec = (id: string) => catalogos.value.reclutadores.find((r) => r.id === id)?.nombre ?? id
  const opts = (c: NombreCatalogo) => catalogos.value[c].map((x) => ({ valor: x.id, etiqueta: x.nombre }))

  const meses = useMemo(() => ingresosPorMes(ingresos.value, f), [ingresos.value, anio, empresa, base, area, puesto])
  const porRec = useMemo(() => ingresosPorReclutador(ingresos.value, f).map((r) => ({ nombre: nombreRec(r.reclutador_id), total: r.total })), [ingresos.value, catalogos.value, anio, empresa, base, area, puesto])
  const nombreDe = (c: NombreCatalogo, id: string) => catalogos.value[c].find((x) => x.id === id)?.nombre ?? id
  const porEmpresa = useMemo(() => ingresosPorCampo(ingresos.value, f, 'empresa_id').map((r) => ({ nombre: nombreDe('empresas', r.id), total: r.total })), [ingresos.value, catalogos.value, anio, empresa, base, area, puesto])
  const porBase = useMemo(() => ingresosPorCampo(ingresos.value, f, 'base_id').map((r) => ({ nombre: nombreDe('bases', r.id), total: r.total })), [ingresos.value, catalogos.value, anio, empresa, base, area, puesto])
  const matriz = useMemo(() => matrizMesReclutador(ingresos.value, f), [ingresos.value, anio, empresa, base, area, puesto])

  const total = meses.reduce((a, b) => a + b, 0)
  const esAnioActual = anio === hoy.getFullYear()
  const transcurridos = esAnioActual ? hoy.getMonth() + 1 : 12
  const promedio = total ? Math.round((total / transcurridos) * 10) / 10 : 0
  const mejor = Math.max(...meses)
  const mejorMes = mejor > 0 ? meses.indexOf(mejor) + 1 : 0

  async function descargarMatriz() {
    if (!matriz.total) return avisar('bad', 'No hay ingresos con esos filtros.')
    descargar(await exportarMatriz({ filas: matriz.filas.map((x) => ({ nombre: nombreRec(x.reclutador_id), meses: x.meses, total: x.total })), totalesMes: matriz.totalesMes, total: matriz.total }), `reporte-ingresos-${anio}-${hoyISO()}.xlsx`)
    avisar('ok', 'Reporte descargado.')
  }

  return (
    <section>
      <div class="cabecera">
        <div><h1>Gráficas</h1><p>{cargando.value ? 'Cargando…' : `Resultado de ingresos de ${anio}${empresa || base || area || puesto ? ' (con filtros)' : ''}.`}</p></div>
        <div class="acciones">
          <button class="btn" type="button" onClick={() => window.print()}><Icono n="imprimir" /> Imprimir</button>
          <button class="btn primario" type="button" onClick={descargarMatriz} disabled={cargando.value}><Icono n="descargar" /> Descargar Excel</button>
        </div>
      </div>

      <div class="barra-filtros">
        <Sel id="ga" etiqueta="Año" valor={String(anio)} onCambia={(v) => setAnio(Number(v))} opciones={anios.map((a) => ({ valor: String(a), etiqueta: String(a) }))} vacio={null} />
        <Sel id="ge" etiqueta="Empresa" valor={empresa} onCambia={setEmpresa} opciones={opts('empresas')} />
        <Sel id="gb" etiqueta="Base" valor={base} onCambia={setBase} opciones={opts('bases')} vacio="Todas" />
        <Sel id="gr" etiqueta="Área" valor={area} onCambia={setArea} opciones={opts('areas')} vacio="Todas" />
        <Sel id="gp" etiqueta="Puesto" valor={puesto} onCambia={setPuesto} opciones={opts('puestos')} vacio="Todos" />
      </div>

      <div class="kpis">
        <div class="tarjeta kpi acento"><div class="t">Ingresos del año</div><div class="n">{total}</div><div class="s">{porRec.length} reclutadores con ingresos</div></div>
        <div class="tarjeta kpi"><div class="t">Promedio mensual</div><div class="n">{promedio}</div><div class="s">sobre {transcurridos} {transcurridos === 1 ? 'mes' : 'meses'}</div></div>
        <div class="tarjeta kpi"><div class="t">Mes con más ingresos</div><div class="n">{mejorMes ? etiquetaMes(mejorMes) : '—'}</div><div class="s">{mejorMes ? `${mejor} ingresos` : 'sin datos'}</div></div>
      </div>

      <div class="rejilla-2">
        <div class="tarjeta">
          <div class="tarjeta-cab"><h2>Ingresos por mes</h2></div>
          <div class="tarjeta-cuerpo">
            <BarrasMes valores={meses} mesActual={esAnioActual ? hoy.getMonth() + 1 : undefined} />
            <details class="datos"><summary>Ver tabla de datos</summary>
              <table class="tabla" style="margin-top:8px"><thead><tr><th scope="col">Mes</th><th scope="col" class="num">Ingresos</th></tr></thead>
                <tbody>{meses.map((n, i) => <tr key={i}><td>{etiquetaMes(i + 1)}</td><td class="num">{n}</td></tr>)}<tr><td><b>Total</b></td><td class="num"><b>{total}</b></td></tr></tbody></table>
            </details>
          </div>
        </div>
        <div class="tarjeta">
          <div class="tarjeta-cab"><h2>Ingresos por reclutador</h2></div>
          <div class="tarjeta-cuerpo">
            <BarrasReclutador filas={porRec} />
            <details class="datos"><summary>Ver tabla de datos</summary>
              <table class="tabla" style="margin-top:8px"><thead><tr><th scope="col">Reclutador</th><th scope="col" class="num">Ingresos</th></tr></thead>
                <tbody>{porRec.map((r) => <tr key={r.nombre}><td>{r.nombre}</td><td class="num">{r.total}</td></tr>)}</tbody></table>
            </details>
          </div>
        </div>
      </div>

      <div class="rejilla-2" style="margin-top:14px">
        <div class="tarjeta">
          <div class="tarjeta-cab"><h2>Ingresos por empresa</h2></div>
          <div class="tarjeta-cuerpo">
            <BarrasReclutador filas={porEmpresa} />
            <details class="datos"><summary>Ver tabla de datos</summary>
              <table class="tabla" style="margin-top:8px"><thead><tr><th scope="col">Empresa</th><th scope="col" class="num">Ingresos</th></tr></thead>
                <tbody>{porEmpresa.map((r) => <tr key={r.nombre}><td>{r.nombre}</td><td class="num">{r.total}</td></tr>)}</tbody></table>
            </details>
          </div>
        </div>
        <div class="tarjeta">
          <div class="tarjeta-cab"><h2>Ingresos por base</h2></div>
          <div class="tarjeta-cuerpo">
            <BarrasReclutador filas={porBase} />
            <details class="datos"><summary>Ver tabla de datos</summary>
              <table class="tabla" style="margin-top:8px"><thead><tr><th scope="col">Base</th><th scope="col" class="num">Ingresos</th></tr></thead>
                <tbody>{porBase.map((r) => <tr key={r.nombre}><td>{r.nombre}</td><td class="num">{r.total}</td></tr>)}</tbody></table>
            </details>
          </div>
        </div>
      </div>

      <div class="tarjeta" style="margin-top:14px">
        <div class="tarjeta-cab"><h2>Mes por reclutador</h2><span class="dim" style="font-size:12px">Cada celda es el número de ingresos del reclutador en ese mes.</span></div>
        {matriz.filas.length === 0 ? <div class="vacio" style="padding:28px">Sin ingresos para los filtros elegidos.</div> : (
          <div class="tabla-marco" style="border:0;border-radius:0;max-height:none">
            <table class="tabla">
              <thead><tr><th scope="col" class="fija">Reclutador</th>{MESES_CORTOS.map((m) => <th scope="col" class="num" key={m}>{m}</th>)}<th scope="col" class="num">Total</th></tr></thead>
              <tbody>
                {matriz.filas.map((r) => (
                  <tr key={r.reclutador_id}><td class="fija" style="font-weight:500">{nombreRec(r.reclutador_id)}</td>
                    {r.meses.map((n, i) => <td class="num" key={i} style={n ? '' : 'color:var(--line-strong)'}>{n || '·'}</td>)}<td class="num"><b>{r.total}</b></td></tr>))}
                <tr><td class="fija" style="font-weight:600">Total</td>{matriz.totalesMes.map((n, i) => <td class="num" key={i}><b>{n}</b></td>)}<td class="num"><b>{matriz.total}</b></td></tr>
              </tbody>
            </table>
          </div>)}
      </div>
    </section>
  )
}

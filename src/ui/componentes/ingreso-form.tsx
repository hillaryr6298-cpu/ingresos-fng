import { sueldoAEnviar } from '../../lib/sueldo-form'
import { useState } from 'preact/hooks'
import {
  TIPOS_MOVIMIENTO, inferirTipoSueldo, normalizarNombre, parseSueldo, puedeEditar, puedeVerSueldos, validarIngreso,
  type IngresoInput, type TipoMovimiento, type TipoSueldo,
} from '../../../shared/dominio'
import { ejecutar } from '../../lib/api'
import { sesion } from '../../lib/auth'
import type { Catalogo } from '../../lib/datos'
import { ETIQUETA_MOVIMIENTO, fmtFecha, hoyISO, hoyLocal } from '../../lib/formato'
import { catalogos, ingresos, integrarIngreso, sueldos, type NombreCatalogo } from '../../lib/store'
import { Drawer, Modal } from './drawer'
import { Sel } from './filtros'
import { avisar } from './toast'

type Estado = {
  nombre: string; fecha_ingreso: string; empresa_id: string; base_id: string; area_id: string; puesto_id: string; reclutador_id: string
  tipo_movimiento: TipoMovimiento | ''; nota: string; monto: string; tipoSueldo: TipoSueldo
}
const vacio = (): Estado => ({ nombre: '', fecha_ingreso: hoyISO(), empresa_id: '', base_id: '', area_id: '', puesto_id: '', reclutador_id: '', tipo_movimiento: '', nota: '', monto: '', tipoSueldo: 'MENSUAL' })

/** Opciones activas de un catálogo; conserva el valor actual aunque esté desactivado. */
const opciones = (c: NombreCatalogo, actual: string) =>
  catalogos.value[c].filter((x: Catalogo) => x.activo || x.id === actual).map((x) => ({ valor: x.id, etiqueta: x.activo ? x.nombre : `${x.nombre} (inactivo)` }))

export function IngresoForm({ id, onCerrar }: { id: string | null; onCerrar: () => void }) {
  const s = sesion.value!
  const existente = id ? ingresos.value.find((i) => i.id === id) ?? null : null
  const verSueldos = puedeVerSueldos(s.rol)
  const editable = puedeEditar(s.rol)
  const [versionBase, setVersionBase] = useState(existente?.version ?? 0)
  const [f, setF] = useState<Estado>(() => {
    if (!existente) return vacio()
    const sl = sueldos.value[existente.id]
    return { nombre: existente.nombre, fecha_ingreso: existente.fecha_ingreso, empresa_id: existente.empresa_id, base_id: existente.base_id, area_id: existente.area_id,
      puesto_id: existente.puesto_id, reclutador_id: existente.reclutador_id, tipo_movimiento: existente.tipo_movimiento ?? '', nota: existente.nota ?? '',
      monto: sl ? String(sl.monto) : '', tipoSueldo: sl?.tipo ?? 'MENSUAL' }
  })
  const [inicial] = useState(() => (existente ? { monto: f.monto, tipo: f.tipoSueldo } : null))
  const [tocado, setTocado] = useState(false)
  const [srv, setSrv] = useState<Record<string, string>>({})
  const [aviso, setAviso] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [anulando, setAnulando] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [nuevoPendiente, setNuevoPendiente] = useState(false)

  if (id && !existente) return null
  const cambia = (p: Partial<Estado>) => { setTocado(true); setSrv({}); setF((x) => ({ ...x, ...p })) }

  const monto = f.monto.trim() ? parseSueldo(f.monto) : null
  const datos: IngresoInput = {
    nombre: f.nombre, fecha_ingreso: f.fecha_ingreso, empresa_id: f.empresa_id, base_id: f.base_id, area_id: f.area_id, puesto_id: f.puesto_id, reclutador_id: f.reclutador_id,
    tipo_movimiento: f.tipo_movimiento || null, nota: f.nota,
    ...(verSueldos ? { sueldo: sueldoAEnviar(inicial, { monto: f.monto, tipo: f.tipoSueldo }, monto) } : {}),
  }
  const errs = validarIngreso(datos, hoyLocal())
  const err = (campo: string) => srv[campo] ?? (tocado ? errs.find((e) => e.campo === campo)?.mensaje : undefined)
  const repetido = f.nombre.trim() && f.fecha_ingreso
    ? ingresos.value.find((i) => i.id !== id && normalizarNombre(i.nombre) === normalizarNombre(f.nombre) && i.fecha_ingreso === f.fecha_ingreso)
    : undefined

  async function guardar(seguir: boolean) {
    setTocado(true)
    if (errs.length) return
    setGuardando(true); setAviso('')
    const r = await ejecutar<{ doc: any }>('ingresos', existente ? { accion: 'actualizar', id: existente.id, version: versionBase, datos } : { accion: 'crear', datos })
    setGuardando(false)
    if (r.ok) {
      integrarIngreso(r.doc)
      avisar('ok', existente ? 'Cambios guardados.' : `Ingreso de ${r.doc.nombre} registrado.`)
      if (seguir) { setF((x) => ({ ...vacio(), empresa_id: x.empresa_id, base_id: x.base_id, area_id: x.area_id, reclutador_id: x.reclutador_id, fecha_ingreso: x.fecha_ingreso })); setTocado(false); setNuevoPendiente((v) => !v) }
      else onCerrar()
      return
    }
    if (r.status === 409 && r.actual) {
      integrarIngreso(r.actual); setVersionBase(r.actual.version)
      setAviso('Este ingreso fue modificado por otra persona. Sus cambios siguen aquí: revíselos y vuelva a guardar.')
      return
    }
    const m: Record<string, string> = {}
    for (const e of r.errores) if (e.campo) m[e.campo] = e.mensaje
    setSrv(m); setAviso(Object.keys(m).length ? '' : r.mensaje)
  }

  async function mover(accion: 'anular' | 'restaurar') {
    setGuardando(true); setAviso('')
    const r = await ejecutar<{ doc: any }>('ingresos', { accion, id: existente!.id, version: versionBase, motivo })
    setGuardando(false)
    if (r.ok) { integrarIngreso(r.doc); avisar('ok', accion === 'anular' ? 'Ingreso anulado.' : 'Ingreso restaurado.'); setAnulando(false); onCerrar(); return }
    if (r.status === 409 && r.actual) { integrarIngreso(r.actual); setVersionBase(r.actual.version); setAviso('Este ingreso cambió mientras lo revisaba. Verifique y vuelva a intentar.'); setAnulando(false); return }
    setAnulando(false); setAviso(r.errores[0]?.mensaje ?? r.mensaje)
  }

  const anulado = !!existente?.anulado
  const pie = (
    <>
      {existente && editable && (
        <div style="margin-right:auto;display:flex;gap:8px;flex-wrap:wrap">
          {anulado ? <button class="btn" type="button" disabled={guardando} onClick={() => mover('restaurar')}>Restaurar</button>
            : <button class="btn peligro" type="button" onClick={() => { setMotivo(''); setAnulando(true) }}>Anular…</button>}
        </div>
      )}
      <button class="btn" type="button" onClick={onCerrar}>{editable ? 'Cancelar' : 'Cerrar'}</button>
      {editable && !existente && <button class="btn" type="button" disabled={guardando} onClick={() => guardar(true)}>Guardar y nuevo</button>}
      {editable && !anulado && <button class="btn primario" type="button" disabled={guardando} onClick={() => guardar(false)}>{guardando ? 'Guardando…' : existente ? 'Guardar cambios' : 'Guardar'}</button>}
    </>
  )

  return (
    <Drawer key={String(nuevoPendiente)} titulo={existente ? existente.nombre : 'Nuevo ingreso'} onCerrar={onCerrar} pie={pie}
      subtitulo={existente ? <>Ingreso del {fmtFecha(existente.fecha_ingreso)}{anulado && <span class="etiqueta bad" style="margin-left:8px">Anulado</span>}</> : 'Capture los datos del ingreso'}>
      {!editable && <div class="alerta info">Solo lectura: su rol no permite modificar ingresos.</div>}
      {anulado && <div class="alerta bad"><b>Anulado.</b> {existente?.motivo_anulacion}</div>}
      {aviso && <div class="alerta warn" role="alert">{aviso}</div>}
      <form onSubmit={(e) => { e.preventDefault(); void guardar(!existente) }} style="display:grid;gap:16px" id="form-ingreso">
        <div class="campo"><label for="nom">Nombre completo</label>
          <input id="nom" class="input" value={f.nombre} maxLength={150} disabled={!editable || anulado} aria-invalid={err('nombre') ? 'true' : undefined} onInput={(e) => cambia({ nombre: e.currentTarget.value })} />
          {err('nombre') && <span class="error-campo" role="alert">{err('nombre')}</span>}
          {!err('nombre') && repetido && <span class="error-campo" role="status">Ya hay un ingreso de esta persona ese día{repetido.anulado ? ' (anulado: restáurelo)' : ''}.</span>}</div>
        <div class="campo"><label for="fec">Fecha de ingreso</label>
          <div style="display:flex;gap:8px"><input id="fec" class="input mono" type="date" value={f.fecha_ingreso} disabled={!editable || anulado} aria-invalid={err('fecha_ingreso') ? 'true' : undefined} onInput={(e) => cambia({ fecha_ingreso: e.currentTarget.value })} />
            {editable && !anulado && <button class="btn" type="button" onClick={() => cambia({ fecha_ingreso: hoyISO() })}>Hoy</button>}</div>
          {err('fecha_ingreso') && <span class="error-campo" role="alert">{err('fecha_ingreso')}</span>}</div>
        <div class="dos-col">
          <div><Sel id="emp" etiqueta="Empresa" valor={f.empresa_id} onCambia={(v) => cambia({ empresa_id: v })} opciones={opciones('empresas', f.empresa_id)} vacio="Seleccione…" deshabilitado={!editable || anulado} invalido={!!err('empresa_id')} />{err('empresa_id') && <span class="error-campo">{err('empresa_id')}</span>}</div>
          <div><Sel id="bas" etiqueta="Base" valor={f.base_id} onCambia={(v) => cambia({ base_id: v })} opciones={opciones('bases', f.base_id)} vacio="Seleccione…" deshabilitado={!editable || anulado} invalido={!!err('base_id')} />{err('base_id') && <span class="error-campo">{err('base_id')}</span>}</div>
          <div><Sel id="are" etiqueta="Área" valor={f.area_id} onCambia={(v) => cambia({ area_id: v })} opciones={opciones('areas', f.area_id)} vacio="Seleccione…" deshabilitado={!editable || anulado} invalido={!!err('area_id')} />{err('area_id') && <span class="error-campo">{err('area_id')}</span>}</div>
          <div><Sel id="rec" etiqueta="Reclutador" valor={f.reclutador_id} onCambia={(v) => cambia({ reclutador_id: v })} opciones={opciones('reclutadores', f.reclutador_id)} vacio="Seleccione…" deshabilitado={!editable || anulado} invalido={!!err('reclutador_id')} />{err('reclutador_id') && <span class="error-campo">{err('reclutador_id')}</span>}</div>
        </div>
        <div><Sel id="pue" etiqueta="Puesto" valor={f.puesto_id} onCambia={(v) => cambia({ puesto_id: v })} opciones={opciones('puestos', f.puesto_id)} vacio="Seleccione…" deshabilitado={!editable || anulado} invalido={!!err('puesto_id')} />{err('puesto_id') && <span class="error-campo">{err('puesto_id')}</span>}</div>
        <div class="dos-col">
          <Sel id="mov" etiqueta="Tipo de movimiento" valor={f.tipo_movimiento} onCambia={(v) => cambia({ tipo_movimiento: v as TipoMovimiento | '' })}
            opciones={TIPOS_MOVIMIENTO.map((t) => ({ valor: t, etiqueta: ETIQUETA_MOVIMIENTO[t] }))} vacio="Sin especificar" deshabilitado={!editable || anulado} />
          <div class="campo"><label for="not">Nota (p. ej. a quién sustituye)</label><input id="not" class="input" value={f.nota} maxLength={300} disabled={!editable || anulado} onInput={(e) => cambia({ nota: e.currentTarget.value })} />{err('nota') && <span class="error-campo">{err('nota')}</span>}</div>
        </div>
        {verSueldos && (
          <div class="campo"><span class="etq">Sueldo</span>
            <div style="display:grid;grid-template-columns:1fr 150px;gap:8px">
              <input class="input mono" inputMode="decimal" placeholder="0.00" aria-label="Monto del sueldo" value={f.monto} disabled={!editable || anulado} aria-invalid={err('sueldo') ? 'true' : undefined}
                onInput={(e) => { const v = e.currentTarget.value; const n = parseSueldo(v); cambia({ monto: v, ...(n && n > 0 ? { tipoSueldo: inferirTipoSueldo(n) } : {}) }) }} />
              <select class="select" aria-label="Tipo de sueldo" value={f.tipoSueldo} disabled={!editable || anulado} onChange={(e) => cambia({ tipoSueldo: e.currentTarget.value as TipoSueldo })}>
                <option value="MENSUAL">Mensual</option><option value="DIARIO">Diario</option></select></div>
            {err('sueldo') ? <span class="error-campo" role="alert">{err('sueldo')}</span> : <span class="ayuda">Menos de $2,000 se propone como diario. Solo lo ven RH y la auxiliar.</span>}</div>
        )}
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
      {anulando && (
        <Modal titulo="Anular ingreso" onCerrar={() => setAnulando(false)} acciones={<>
          <button class="btn" type="button" onClick={() => setAnulando(false)}>Cancelar</button>
          <button class="btn peligro" type="button" disabled={guardando || !motivo.trim()} onClick={() => mover('anular')}>Anular</button></>}>
          <p class="dim" style="margin-bottom:12px">Un ingreso anulado deja de contar en las gráficas, pero se conserva en la auditoría. Podrá restaurarlo.</p>
          <div class="campo"><label for="mot">Motivo (obligatorio)</label><textarea id="mot" class="textarea" value={motivo} maxLength={300} onInput={(e) => setMotivo(e.currentTarget.value)} /></div>
        </Modal>)}
    </Drawer>
  )
}

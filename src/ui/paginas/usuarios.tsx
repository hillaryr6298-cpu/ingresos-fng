import { useState } from 'preact/hooks'
import { ROLES, type Rol } from '../../../shared/dominio'
import { ejecutar } from '../../lib/api'
import { sesion } from '../../lib/auth'
import { ETIQUETA_ROL } from '../../lib/formato'
import { generarPassword } from '../../lib/password'
import { cargarTodo, perfiles } from '../../lib/store'
import { Modal } from '../componentes/drawer'
import { Sel } from '../componentes/filtros'
import { avisar } from '../componentes/toast'

type Dialogo = { tipo: 'crear' } | { tipo: 'rol' | 'correo' | 'reset'; id: string; nombre: string; email: string; rol: string }
type Entregada = { nombre: string; email: string; password: string }

export function Usuarios() {
  const yo = sesion.value!
  const [dlg, setDlg] = useState<Dialogo | null>(null)
  const [f, setF] = useState({ nombre: '', email: '', rol: 'capturista' as string, correo: '' })
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [entregada, setEntregada] = useState<Entregada | null>(null)

  const abrir = (d: Dialogo) => { setDlg(d); setError(''); setF({ nombre: '', email: '', rol: d.tipo === 'crear' ? 'capturista' : d.rol, correo: d.tipo === 'correo' ? d.email : '' }) }
  async function llamar(cuerpo: Record<string, unknown>) {
    setOcupado(true); setError('')
    const r = await ejecutar('usuarios', cuerpo)
    setOcupado(false)
    if (!r.ok) { setError(r.errores[0]?.mensaje ?? r.mensaje); return false }
    await cargarTodo(); return true
  }
  async function enviar(e: Event) {
    e.preventDefault()
    if (!dlg) return
    if (dlg.tipo === 'crear') {
      const password = generarPassword()
      if (await llamar({ accion: 'crear', nombre: f.nombre, email: f.email, rol: f.rol, passwordTemporal: password })) {
        setDlg(null); setEntregada({ nombre: f.nombre.trim(), email: f.email.trim().toLowerCase(), password })
      }
    } else if (dlg.tipo === 'rol') {
      if (await llamar({ accion: 'cambiar_rol', id: dlg.id, rol: f.rol })) { setDlg(null); avisar('ok', 'Rol actualizado.') }
    } else if (dlg.tipo === 'correo') {
      if (await llamar({ accion: 'cambiar_email', id: dlg.id, email: f.correo })) { setDlg(null); avisar('ok', 'Correo actualizado.') }
    } else {
      const password = generarPassword()
      if (await llamar({ accion: 'reset', id: dlg.id, passwordTemporal: password })) { setDlg(null); setEntregada({ nombre: dlg.nombre, email: dlg.email, password }) }
    }
  }
  const alternar = async (id: string, activo: boolean) => {
    setOcupado(true)
    const r = await ejecutar('usuarios', { accion: activo ? 'desactivar' : 'activar', id })
    setOcupado(false)
    if (!r.ok) return avisar('bad', r.mensaje)
    await cargarTodo(); avisar('ok', activo ? 'Usuario desactivado: ya no puede entrar.' : 'Usuario activado.')
  }
  const copiar = async (t: string) => { try { await navigator.clipboard.writeText(t); avisar('ok', 'Copiado.') } catch { avisar('bad', 'No se pudo copiar; selecciónela a mano.') } }

  const titulo = !dlg ? '' : dlg.tipo === 'crear' ? 'Nuevo usuario' : dlg.tipo === 'rol' ? `Rol de ${dlg.nombre}` : dlg.tipo === 'correo' ? `Correo de ${dlg.nombre}` : `Restablecer contraseña de ${dlg.nombre}`
  return (
    <section>
      <div class="cabecera">
        <div><h1>Usuarios</h1><p>Quién puede entrar y qué puede hacer. Cada persona cambia su contraseña temporal al primer ingreso.</p></div>
        <div class="acciones"><button class="btn primario" type="button" onClick={() => abrir({ tipo: 'crear' })}>Nuevo usuario</button></div>
      </div>
      <div class="tabla-marco">
        <table class="tabla">
          <thead><tr><th scope="col">Nombre</th><th scope="col">Correo</th><th scope="col">Rol</th><th scope="col">Estado</th><th scope="col"><span class="sr-only">Acciones</span></th></tr></thead>
          <tbody>
            {perfiles.value.map((p) => {
              const propio = p.id === yo.id
              return (
                <tr key={p.id}>
                  <td>{p.nombre}{propio && <span class="dim"> (usted)</span>}</td><td>{p.email}</td><td>{ETIQUETA_ROL[p.rol as Rol] ?? p.rol}</td>
                  <td>{p.activo ? <span class="etiqueta ok">Activo</span> : <span class="etiqueta">Inactivo</span>}</td>
                  <td style="text-align:right">
                    {!propio && <button class="btn chico fantasma" type="button" onClick={() => abrir({ tipo: 'rol', id: p.id, nombre: p.nombre, email: p.email, rol: p.rol })}>Rol</button>}
                    <button class="btn chico fantasma" type="button" onClick={() => abrir({ tipo: 'correo', id: p.id, nombre: p.nombre, email: p.email, rol: p.rol })}>Correo</button>
                    {!propio && <button class="btn chico fantasma" type="button" onClick={() => abrir({ tipo: 'reset', id: p.id, nombre: p.nombre, email: p.email, rol: p.rol })}>Contraseña</button>}
                    {!propio && <button class="btn chico fantasma" type="button" disabled={ocupado} onClick={() => alternar(p.id, p.activo)}>{p.activo ? 'Desactivar' : 'Activar'}</button>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {dlg && (
        <Modal titulo={titulo} onCerrar={() => setDlg(null)}
          acciones={<><button class="btn" type="button" onClick={() => setDlg(null)}>Cancelar</button><button class="btn primario" type="submit" form="f-usr" disabled={ocupado}>{dlg.tipo === 'crear' ? 'Crear usuario' : dlg.tipo === 'reset' ? 'Generar contraseña' : 'Guardar'}</button></>}>
          <form id="f-usr" onSubmit={enviar} style="display:grid;gap:12px">
            {dlg.tipo === 'crear' && <>
              <div class="campo"><label for="u-n">Nombre completo</label><input id="u-n" class="input" maxLength={100} value={f.nombre} onInput={(e) => setF({ ...f, nombre: e.currentTarget.value })} /></div>
              <div class="campo"><label for="u-e">Correo</label><input id="u-e" class="input" type="email" value={f.email} onInput={(e) => setF({ ...f, email: e.currentTarget.value })} /></div>
            </>}
            {(dlg.tipo === 'crear' || dlg.tipo === 'rol') && <Sel id="u-r" etiqueta="Rol" valor={f.rol} onCambia={(v) => setF({ ...f, rol: v })} vacio={null} opciones={ROLES.map((r) => ({ valor: r, etiqueta: ETIQUETA_ROL[r] }))} />}
            {dlg.tipo === 'correo' && <div class="campo"><label for="u-c">Nuevo correo</label><input id="u-c" class="input" type="email" value={f.correo} onInput={(e) => setF({ ...f, correo: e.currentTarget.value })} /></div>}
            {dlg.tipo === 'reset' && <p>Se generará una contraseña temporal nueva y se cerrarán sus sesiones. Tendrá que cambiarla al entrar.</p>}
            {dlg.tipo === 'crear' && <p class="dim">Se genera una contraseña temporal que verá una sola vez.</p>}
            {error && <div class="alerta bad" role="alert">{error}</div>}
          </form>
        </Modal>
      )}
      {entregada && (
        <Modal titulo="Contraseña temporal" onCerrar={() => setEntregada(null)} acciones={<button class="btn primario" type="button" onClick={() => setEntregada(null)}>Ya la anoté</button>}>
          <p>Entregue estos datos a <b>{entregada.nombre}</b> por un medio privado. <b>No se volverá a mostrar.</b></p>
          <dl class="cambios" style="margin-top:10px">
            <div><dt>Correo</dt><dd class="mono">{entregada.email}</dd></div>
            <div><dt>Contraseña</dt><dd class="mono" data-pw>{entregada.password}</dd></div>
          </dl>
          <button class="btn chico" style="margin-top:12px" type="button" onClick={() => copiar(entregada.password)}>Copiar contraseña</button>
        </Modal>
      )}
    </section>
  )
}

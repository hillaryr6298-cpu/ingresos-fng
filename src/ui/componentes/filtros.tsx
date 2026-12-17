export type Opcion = { valor: string; etiqueta: string }

/** Lista desplegable con etiqueta, para filtros y formularios. */
export function Sel({ id, etiqueta, valor, onCambia, opciones, vacio = 'Todos', deshabilitado, invalido }: {
  id: string; etiqueta: string; valor: string; onCambia: (v: string) => void; opciones: Opcion[]; vacio?: string | null; deshabilitado?: boolean; invalido?: boolean
}) {
  return (
    <div class="campo">
      <label for={id}>{etiqueta}</label>
      <select id={id} class="select" value={valor} disabled={deshabilitado} aria-invalid={invalido ? 'true' : undefined} onChange={(e) => onCambia(e.currentTarget.value)}>
        {vacio !== null && <option value="">{vacio}</option>}
        {opciones.map((o) => <option key={o.valor} value={o.valor}>{o.etiqueta}</option>)}
      </select>
    </div>
  )
}

const A = 720, FILA = 30, ETQ = 200, VAL = 46

const corto = (s: string) => (s.length > 28 ? s.slice(0, 27) + '…' : s)

/** Ingresos por reclutador: barras horizontales ordenadas (ya vienen de mayor a menor). */
export function BarrasReclutador({ filas }: { filas: { nombre: string; total: number }[] }) {
  if (filas.length === 0) return <div class="vacio" style="padding:28px 0">Sin ingresos para los filtros elegidos.</div>
  const max = Math.max(...filas.map((f) => f.total), 1)
  const largo = A - ETQ - VAL
  const alto = filas.length * FILA + 8
  const total = filas.reduce((a, f) => a + f.total, 0)
  return (
    <svg class="grafica" viewBox={`0 0 ${A} ${alto}`} role="img" aria-label={`Ingresos por reclutador: ${total} en total entre ${filas.length} reclutadores`}>
      {filas.map((f, i) => {
        const y = 4 + i * FILA
        return (
          <g key={f.nombre}>
            <text x={ETQ - 10} y={y + 18} text-anchor="end"><title>{f.nombre}</title>{corto(f.nombre)}</text>
            <rect class="barra-rec" x={ETQ} y={y + 5} width={Math.max((f.total / max) * largo, 2)} height={FILA - 12} rx="2" />
            <text class="valor" x={ETQ + Math.max((f.total / max) * largo, 2) + 8} y={y + 18}>{f.total}</text>
          </g>
        )
      })}
    </svg>
  )
}

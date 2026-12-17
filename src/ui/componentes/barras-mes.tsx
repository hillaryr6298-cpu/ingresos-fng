const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const A = 720, H = 280, M = { izq: 36, der: 12, arr: 26, abj: 30 }

/** Paso "bonito" del eje para que haya ~4 marcas. */
function paso(max: number): number {
  const crudo = Math.max(max, 1) / 4
  const mag = 10 ** Math.floor(Math.log10(crudo))
  return ([1, 2, 2.5, 5, 10].map((m) => m * mag).find((p) => p >= crudo) ?? 10 * mag)
}

/** Ingresos por mes: 12 barras en azul marino; el mes actual (si se indica) en naranja. SVG propio, sin librerías. */
export function BarrasMes({ valores, mesActual }: { valores: number[]; mesActual?: number }) {
  const total = valores.reduce((a, b) => a + b, 0)
  const p = paso(Math.max(...valores, 0))
  const tope = Math.max(p * Math.ceil(Math.max(...valores, 1) / p), p)
  const areaW = A - M.izq - M.der, areaH = H - M.arr - M.abj
  const ranura = areaW / 12
  const y = (v: number) => M.arr + areaH - (v / tope) * areaH
  const marcas = Array.from({ length: Math.round(tope / p) + 1 }, (_, i) => i * p)
  return (
    <svg class="grafica" viewBox={`0 0 ${A} ${H}`} role="img" aria-label={`Ingresos por mes: ${total} en total`}>
      {marcas.map((m) => (
        <g key={m}>
          <line class="eje" x1={M.izq} x2={A - M.der} y1={y(m)} y2={y(m)} />
          <text x={M.izq - 6} y={y(m) + 4} text-anchor="end">{m}</text>
        </g>
      ))}
      {valores.map((v, i) => {
        const x = M.izq + i * ranura + ranura * 0.19, w = ranura * 0.62
        return (
          <g key={i}>
            <rect class={`barra-mes${mesActual === i + 1 ? ' actual' : ''}`} x={x} y={y(v)} width={w} height={Math.max(M.arr + areaH - y(v), 0)} rx="2" />
            <text class="valor" x={x + w / 2} y={y(v) - 6} text-anchor="middle">{v}</text>
            <text x={x + w / 2} y={H - 10} text-anchor="middle">{MESES[i]}</text>
          </g>
        )
      })}
    </svg>
  )
}

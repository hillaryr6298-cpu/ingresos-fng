import { describe, it, expect } from 'vitest'
import { render } from 'preact-render-to-string'
import { BarrasMes } from './barras-mes'
import { BarrasReclutador } from './barras-reclutador'

const MESES = [43, 39, 33, 48, 39, 51, 66, 47, 40, 38, 34, 14]

describe('BarrasMes', () => {
  it('dibuja 12 barras con su valor y su etiqueta de mes', () => {
    const html = render(<BarrasMes valores={MESES} />)
    expect((html.match(/<rect class="barra-mes/g) ?? []).length).toBe(12)
    expect(html).toContain('>66<'); expect(html).toContain('>14<'); expect(html).toContain('>ene<'); expect(html).toContain('>dic<')
  })
  it('resalta en naranja solo el mes actual', () => {
    const html = render(<BarrasMes valores={MESES} mesActual={12} />)
    expect((html.match(/barra-mes actual/g) ?? []).length).toBe(1)
  })
  it('con todo en cero no rompe (sin divisiones por cero)', () => {
    const html = render(<BarrasMes valores={new Array(12).fill(0)} />)
    expect(html).not.toContain('NaN'); expect(html).not.toContain('Infinity')
  })
  it('tiene descripción accesible con el total', () => {
    expect(render(<BarrasMes valores={MESES} />)).toContain('aria-label="Ingresos por mes: 492 en total"')
  })
})

describe('BarrasReclutador', () => {
  it('una barra por reclutador con nombre completo y total', () => {
    const html = render(<BarrasReclutador filas={[{ nombre: 'ELENA RODRIGUEZ', total: 104 }, { nombre: 'DANIELA IBARRA', total: 68 }]} />)
    expect((html.match(/<rect class="barra-rec/g) ?? []).length).toBe(2)
    expect(html).toContain('ELENA RODRIGUEZ'); expect(html).toContain('>104<')
  })
  it('sin datos muestra el estado vacío', () => {
    expect(render(<BarrasReclutador filas={[]} />)).toContain('Sin ingresos')
  })
})

import { describe, it, expect } from 'vitest'
import { fmtFecha, etiquetaMes, fmtMoneda, hoyLocal, hoyISO, ETIQUETA_ROL, ETIQUETA_MOVIMIENTO } from './formato'

describe('formato', () => {
  it('fmtFecha pasa AAAA-MM-DD a dd/mm/aa', () => { expect(fmtFecha('2026-10-05')).toBe('05/10/26'); expect(fmtFecha(null)).toBe('') })
  it('etiquetaMes en español (1..12)', () => { expect(etiquetaMes(1)).toBe('enero'); expect(etiquetaMes(12)).toBe('diciembre') })
  it('fmtMoneda con signo, comas y centavos', () => { expect(fmtMoneda(14000)).toBe('$14,000.00'); expect(fmtMoneda(755.78)).toBe('$755.78') })
  it('hoyLocal usa la fecha local, no la UTC', () => {
    expect(hoyLocal(new Date(2026, 9, 30, 22, 30)).toISOString().slice(0, 10)).toBe('2026-10-30')
    expect(hoyISO(new Date(2026, 9, 30, 22, 30))).toBe('2026-10-30')
  })
  it('etiquetas legibles de rol y movimiento', () => {
    expect(ETIQUETA_ROL.capturista).toBe('Capturista'); expect(ETIQUETA_ROL.admin).toBe('Administrador (RH)')
    expect(ETIQUETA_MOVIMIENTO.NUEVA_CREACION).toBe('Nueva creación'); expect(ETIQUETA_MOVIMIENTO.SUSTITUCION).toBe('Sustitución')
  })
})

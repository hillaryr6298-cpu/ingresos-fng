import readXlsxFile from 'read-excel-file/browser'
import writeXlsxFile from 'write-excel-file/browser'
import { NOMBRE_MES, type TipoMovimiento, type TipoSueldo } from '../../shared/dominio'

/** Lee un .xlsx: cada hoja como matriz de filas (fechas como Date). */
export async function leerLibro(buf: ArrayBuffer): Promise<{ nombre: string; filas: unknown[][] }[]> {
  const hojas = await readXlsxFile(buf)
  return hojas.map((h) => ({ nombre: h.sheet, filas: h.data as unknown[][] }))
}

export type ExportFila = {
  nombre: string; base: string; area: string; empresa: string; puesto: string; fecha_ingreso: string; mes: number; semana: number
  reclutador: string; tipo_movimiento: TipoMovimiento | null; nota: string; sueldo: { monto: number; tipo: TipoSueldo } | null; anulado: boolean
}

const TEXTO_MOV: Record<TipoMovimiento, string> = { NUEVA_CREACION: 'NUEVA CREACION', SUSTITUCION: 'SUSTITUCION', REPOSICION: 'REPOSICION', PROMOCION: 'PROMOCION' }
const ENCABEZADOS = ['NOMBRE', 'BASE', 'AREA', 'EMPRESA', 'PUESTO', 'FECHA DE INGRESO', 'MES', 'SEMANA', 'SUELDO', 'RECLUTADOR', 'SUS|REP|NC']
const negrita = (v: string) => ({ value: v, fontWeight: 'bold' as const })

function fecha(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  return { value: new Date(Date.UTC(y, m - 1, d)), format: 'dd/mm/yyyy' }
}

function filaDatos(f: ExportFila, sueldos: boolean) {
  return [
    f.nombre, f.base, f.area, f.empresa, f.puesto, fecha(f.fecha_ingreso), NOMBRE_MES[f.mes - 1], `SEM ${String(f.semana).padStart(2, '0')}`,
    sueldos && f.sueldo ? { value: f.sueldo.monto, format: '#,##0.00' } : null,
    f.reclutador, [f.tipo_movimiento ? TEXTO_MOV[f.tipo_movimiento] : '', f.nota].filter(Boolean).join(' ') || null,
  ]
}

/** .xlsx con las mismas columnas del Excel original (se puede volver a importar). Los anulados van en otra hoja. */
export async function exportarIngresos(filas: ExportFila[], { sueldos }: { sueldos: boolean }): Promise<ArrayBuffer> {
  const hoja = (nombre: string, f: ExportFila[]) => ({ sheet: nombre, data: [ENCABEZADOS.map(negrita), ...f.map((x) => filaDatos(x, sueldos))] })
  const vivos = filas.filter((f) => !f.anulado), anulados = filas.filter((f) => f.anulado)
  const hojas = [hoja('INGRESOS', vivos), ...(anulados.length ? [hoja('ANULADOS', anulados)] : [])]
  return writeXlsxFile(hojas as any).toArrayBuffer()
}

const MESES_CORTOS = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC']

/** Matriz reclutador × mes (con totales) lista para descargar. */
export async function exportarMatriz(m: { filas: { nombre: string; meses: number[]; total: number }[]; totalesMes: number[]; total: number }): Promise<ArrayBuffer> {
  const data = [
    ['RECLUTADOR', ...MESES_CORTOS, 'TOTAL'].map(negrita),
    ...m.filas.map((f) => [f.nombre, ...f.meses, f.total]),
    [negrita('TOTAL'), ...m.totalesMes.map((v) => ({ value: v, fontWeight: 'bold' as const })), { value: m.total, fontWeight: 'bold' as const }],
  ]
  return writeXlsxFile([{ sheet: 'REPORTE', data }] as any).toArrayBuffer()
}

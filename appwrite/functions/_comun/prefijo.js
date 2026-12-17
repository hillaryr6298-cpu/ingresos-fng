/**
 * Envuelve un cliente TablesDB para anteponer un prefijo a todo `tableId`.
 * El plan gratuito de Appwrite permite una sola base de datos por proyecto: este sistema comparte la base `fng`
 * con tablas propias `ing_*`. Todo el código usa nombres lógicos (`ingresos`, `sueldos`…); el prefijo se aplica aquí.
 */
export function conPrefijo(tdb, prefijo) {
  return new Proxy(tdb, {
    get(destino, prop) {
      const valor = destino[prop]
      if (typeof valor !== 'function') return valor
      return (arg, ...resto) => valor.call(
        destino,
        arg && typeof arg === 'object' && typeof arg.tableId === 'string' ? { ...arg, tableId: prefijo + arg.tableId } : arg,
        ...resto,
      )
    },
  })
}

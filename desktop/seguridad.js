/** Solo https y exactamente el mismo origen (esquema + host + puerto). Todo lo demás se abre fuera de la app. */
export function esUrlPermitida(url, origenesPermitidos) {
  let u
  try { u = new URL(url) } catch { return false }
  if (u.protocol !== 'https:' || u.username || u.password) return false
  return origenesPermitidos.some((o) => { try { return new URL(o).origin === u.origin } catch { return false } })
}

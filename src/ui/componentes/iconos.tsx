const P: Record<string, string> = {
  ingresos: 'M4 5h16v14H4zM4 10h16M9 5v14',
  graficas: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  catalogos: 'M4 6h16M4 12h16M4 18h10',
  importar: 'M12 3v12M7 10l5 5 5-5M4 21h16',
  auditoria: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4',
  usuarios: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2 20c0-3.5 3-5.5 7-5.5s7 2 7 5.5M17 4.5a3.5 3.5 0 0 1 0 6.5M19 15c2 .6 3 2.2 3 5',
  menu: 'M4 6h16M4 12h16M4 18h16', cerrar: 'M6 6l12 12M18 6L6 18', mas: 'M12 5v14M5 12h14',
  buscar: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-4.5-4.5', imprimir: 'M7 8V3h10v5M7 17H5a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2M7 14h10v7H7z',
  descargar: 'M12 3v12M7 10l5 5 5-5M4 21h16',
}
export function Icono({ n }: { n: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={P[n] ?? ''} />
    </svg>
  )
}

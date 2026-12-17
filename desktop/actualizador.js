/**
 * Actualizaciones solo con aprobación: se busca, se pregunta y únicamente si la persona acepta se descarga e instala.
 * `autoUpdater` es el de electron-updater (inyectado para poder probarlo).
 */
export function crearActualizador({ autoUpdater, preguntar, avisar }) {
  autoUpdater.autoDownload = false
  let rechazada = null // versión que ya se rechazó en esta sesión
  let enCurso = false
  return {
    async buscar(manual) {
      if (enCurso) return
      enCurso = true
      try {
        const r = await autoUpdater.checkForUpdates()
        const version = r?.updateInfo?.version
        const actual = autoUpdater.currentVersion?.version
        if (!version || version === actual) { if (manual) avisar('La aplicación ya está actualizada.'); return }
        if (!manual && rechazada === version) return
        if (await preguntar({ version })) {
          await autoUpdater.downloadUpdate()
          autoUpdater.quitAndInstall()
        } else rechazada = version
      } catch {
        if (manual) avisar('No se pudo buscar actualizaciones. Verifique su conexión a internet.')
      } finally { enCurso = false }
    },
  }
}

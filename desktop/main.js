import { app, BrowserWindow, Menu, dialog, shell } from 'electron'
import electronUpdater from 'electron-updater'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { crearActualizador } from './actualizador.js'
import { esUrlPermitida } from './seguridad.js'

const aqui = dirname(fileURLToPath(import.meta.url))
const { urlSitio } = JSON.parse(readFileSync(join(aqui, 'config.json'), 'utf8'))
const origenes = [new URL(urlSitio).origin]
const { autoUpdater } = electronUpdater

if (!app.requestSingleInstanceLock()) app.quit()

let ventana = null
function crearVentana() {
  ventana = new BrowserWindow({
    width: 1280, height: 800, minWidth: 900, minHeight: 600, show: false, autoHideMenuBar: true, backgroundColor: '#F5F3EE', title: 'Ingresos FNG',
    icon: join(aqui, 'build', 'icon.png'),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true },
  })
  ventana.once('ready-to-show', () => ventana.show())
  const web = ventana.webContents
  // Enlaces externos y ventanas nuevas: solo dentro del sitio; lo demás, en el navegador del sistema.
  web.setWindowOpenHandler(({ url }) => {
    if (esUrlPermitida(url, origenes)) return { action: 'allow' }
    if (/^https:/i.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  web.on('will-navigate', (e, url) => {
    if (url.startsWith('file:') && url.includes('sin-conexion.html')) return
    if (!esUrlPermitida(url, origenes)) { e.preventDefault(); if (/^https:/i.test(url)) void shell.openExternal(url) }
  })
  web.on('did-fail-load', (_e, codigo, _desc, url, principal) => {
    if (!principal || codigo === -3) return // -3 = navegación cancelada
    void ventana.loadFile(join(aqui, 'sin-conexion.html'), { search: `u=${encodeURIComponent(urlSitio)}` })
  })
  void ventana.loadURL(urlSitio)
}

const actualizador = crearActualizador({
  autoUpdater,
  preguntar: async ({ version }) => (await dialog.showMessageBox(ventana ?? undefined, {
    type: 'question', buttons: ['Actualizar ahora', 'Más tarde'], defaultId: 0, cancelId: 1, title: 'Actualización disponible',
    message: `Hay una versión nueva de Ingresos FNG (${version}).`, detail: 'Se descargará y la aplicación se reiniciará para instalarla. Sus datos no se tocan.',
  })).response === 0,
  avisar: (mensaje) => dialog.showMessageBox(ventana ?? undefined, { type: 'info', buttons: ['Aceptar'], title: 'Ingresos FNG', message: mensaje }),
})

function menu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Archivo', submenu: [{ label: 'Buscar actualizaciones…', click: () => void actualizador.buscar(true) }, { type: 'separator' }, { label: 'Salir', role: 'quit' }] },
    { label: 'Ver', submenu: [{ label: 'Recargar', role: 'reload' }, { label: 'Pantalla completa', role: 'togglefullscreen' }, { label: 'Acercar', role: 'zoomIn' }, { label: 'Alejar', role: 'zoomOut' }, { label: 'Tamaño normal', role: 'resetZoom' }] },
  ]))
}

app.on('second-instance', () => { if (ventana) { if (ventana.isMinimized()) ventana.restore(); ventana.focus() } })
app.whenReady().then(() => {
  menu(); crearVentana()
  if (app.isPackaged) setTimeout(() => void actualizador.buscar(false), 5000)
})
app.on('window-all-closed', () => app.quit())

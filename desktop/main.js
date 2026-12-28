import { app, BrowserWindow, Menu, dialog, net, protocol, shell } from 'electron'
import electronUpdater from 'electron-updater'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { crearActualizador } from './actualizador.js'
import { archivoDelSitio, esUrlPermitida } from './seguridad.js'

const aqui = dirname(fileURLToPath(import.meta.url))
// Las pantallas viajan dentro de la app (carpeta `sitio`, copia de `dist`) y se sirven desde este origen propio.
// Solo los datos salen a internet: https://fng.proplastic.com.mx (la CSP del sitio no permite otra cosa).
const ORIGEN = 'app://ingresos'
const INICIO = `${ORIGEN}/index.html`
const RAIZ_SITIO = join(aqui, 'sitio')
const origenes = [ORIGEN]
const { autoUpdater } = electronUpdater

// Debe registrarse antes de `ready`: origen estándar y seguro (localStorage, fetch y CORS como un sitio https).
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }])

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
  // Ventanas nuevas: solo dentro de la app; los enlaces https externos, en el navegador del sistema.
  web.setWindowOpenHandler(({ url }) => {
    if (esUrlPermitida(url, origenes)) return { action: 'allow' }
    if (/^https:/i.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  web.on('will-navigate', (e, url) => {
    if (!esUrlPermitida(url, origenes)) { e.preventDefault(); if (/^https:/i.test(url)) void shell.openExternal(url) }
  })
  void ventana.loadURL(INICIO)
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
  protocol.handle('app', (req) => {
    const archivo = archivoDelSitio(RAIZ_SITIO, req.url)
    return archivo ? net.fetch(pathToFileURL(archivo).toString()) : new Response('No encontrado', { status: 404 })
  })
  menu(); crearVentana()
  if (app.isPackaged) setTimeout(() => void actualizador.buscar(false), 5000)
})
app.on('window-all-closed', () => app.quit())

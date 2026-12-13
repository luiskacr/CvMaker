# App de escritorio

CvMaker se instala como una app normal de Mac o Windows, igual que Notion: su propia ventana, su ícono en el Dock o en el menú Inicio, sin terminal ni Node.

## Cómo funciona
- Está hecha con **Electron**. Al abrirla, arranca dentro de la app el mismo servidor de CvMaker (`http://localhost:4310`) y lo muestra en una ventana propia.
- Los **datos** quedan en la carpeta de datos de la app, nunca dentro de la app:
  - Mac: `~/Library/Application Support/CvMaker/data`
  - Windows: `%APPDATA%\CvMaker\data`
  En Ajustes → Sus datos se ve la ruta y hay un botón **Abrir carpeta**. Actualizar o reinstalar la app no toca los datos.
- **En Mac, cerrar la ventana no cierra la app**: sigue en el Dock, con la copia diaria y la revisión de empresas. Para salir: CvMaker → Salir (⌘Q). En Windows, cerrar la ventana cierra la app.
- **Archivo → Abrir en el navegador** abre la misma app en Chrome o Edge, con los mismos datos. Sirve para el simulacro por voz, porque el dictado del navegador no funciona dentro de la app.
- Los enlaces externos se abren en el navegador de la persona. Las descargas usan el diálogo normal de Guardar.
- Una app abierta desde el Dock no recibe el PATH de la terminal. Por eso la app lo lee de la shell de la persona al arrancar: así encuentra `claude`, `codex` y `node`.
- El registro del servidor está en la carpeta de datos de la app, en `logs/server.log`.
- Solo puede haber un CvMaker usando el puerto 4310. Si la versión web está abierta, la app avisa.

## Instalar
**Mac:** abra `CvMaker-…-mac-arm64.dmg` (Apple Silicon: M1 o posterior) o `…-mac-x64.dmg` (Intel) y arrastre CvMaker a Aplicaciones.
La app no está firmada con un certificado de Apple (cuesta USD 99 al año). La primera vez que se abre un .dmg descargado, macOS dice que no puede verificarla:
1. Ciérrelo con **Listo**.
2. Vaya a **Ajustes del Sistema → Privacidad y seguridad**. Abajo aparece "Se bloqueó CvMaker": toque **Abrir de todos modos** y confirme.
Solo se hace una vez.

**Windows:** descomprima `CvMaker-…-windows-portable.zip` en una carpeta, por ejemplo `Documentos\CvMaker`, y abra `CvMaker.exe`. Si aparece "Windows protegió su PC", toque **Más información → Ejecutar de todas formas**. El instalador `.exe` de Windows se genera desde una computadora con Windows (ver [Crear la app desde el código](#crear-la-app-desde-el-código)).

**Requisitos:** Google Chrome o Microsoft Edge, para generar el PDF. Para usar la IA directa, su programa de IA instalado y con la sesión iniciada (por ejemplo, Claude Code).

## Pasar sus datos de la versión web
En la versión web: Ajustes → Exportar todos. En la app: Ajustes → Importar .zip. También puede copiar la carpeta `data/` del proyecto a la carpeta de datos de la app, con la app cerrada.

## Crear la app desde el código
Para generar la app en su computadora a partir de esta carpeta del proyecto.

### Lo que necesita
- **Node 24.** En Mac, con nvm: `nvm install 24` (la carpeta trae `.nvmrc`, así que basta `nvm use`). También sirve el instalador de [nodejs.org](https://nodejs.org).
- **Internet** la primera vez, para descargar las dependencias y Electron (unos 300 MB).
- Unos **2 GB libres**.

### Mac
Desde la terminal, en la carpeta del proyecto:
```bash
cd ~/ruta/a/CvMaker
nvm use                 # Node 24
npm ci                  # dependencias (solo la primera vez o si cambió package-lock.json)
npm run desktop:build   # tarda 2 a 4 minutos
```
Quedan en `dist-desktop/`:
- `CvMaker-<versión>-mac-arm64.dmg`: Mac con chip M1 o posterior
- `CvMaker-<versión>-mac-x64.dmg`: Mac con Intel
- `mac-arm64/CvMaker.app`: la app ya armada, sin el .dmg

**Instalar en esta misma Mac** (no muestra el aviso de seguridad, porque la app no viene de internet):
```bash
osascript -e 'quit app "CvMaker"' 2>/dev/null   # si estaba abierta
ditto dist-desktop/mac-arm64/CvMaker.app /Applications/CvMaker.app
open -a CvMaker
```
O abra el `.dmg` y arrastre CvMaker a Aplicaciones.

Para cambiar algo y verlo sin instalar: `npm run desktop`. Compila y abre la app desde la carpeta, con sus datos de siempre.

### Windows
En PowerShell o en la terminal, en la carpeta del proyecto, con Node 24 instalado:
```powershell
npm ci
npm run desktop:win
```
En Windows se generan los dos: `CvMaker-<versión>-windows-setup.exe` (instalador) y `CvMaker-<versión>-windows-portable.zip`. Desde una Mac solo sale el `.zip`, salvo que tenga Rosetta.

### Actualizar después de un cambio
Repita `npm run desktop:build` e instale encima, igual que arriba. **Los datos no se tocan**, porque viven fuera de la app.

### Primera vez con datos de la versión web
Con la app cerrada, copie la carpeta `data/` del proyecto a la carpeta de datos de la app:
```bash
ditto data ~/Library/Application\ Support/CvMaker/data      # Mac
```
```powershell
xcopy data "%APPDATA%\CvMaker\data" /E /I                    # Windows
```
También puede usar Exportar e Importar en Ajustes. Si en la carpeta de la app ya hay datos, use Importar, que nunca pisa nada.

### Detalles técnicos
- El servidor se compila en modo `standalone` en `.next-desktop/`, sin tocar `.next/` de la versión web.
- `scripts/after-pack.cjs` copia el servidor completo dentro de la app (electron-builder omite `node_modules` en los recursos).
- La configuración del empaquetado está en `electron-builder.yml`, y el código de la ventana en `desktop/`.
- Pesa unos 140 MB comprimido; la mayor parte es Electron.
- Para probar con otros datos y otro puerto, sin tocar los suyos: `CVMAKER_DATA=/ruta CVMAKER_PORT=4312 /Applications/CvMaker.app/Contents/MacOS/CvMaker`.
- Si la app no abre, revise `~/Library/Application Support/CvMaker/logs/server.log` (Windows: `%APPDATA%\CvMaker\logs\server.log`).

## Probado
- Mac Apple Silicon: abre, crea un perfil, guarda los datos en la carpeta de la app, exporta PDF, encuentra y usa Claude Code con el PATH mínimo del Dock, y cierra el servidor al salir.
- Sin probar: Mac Intel, Windows y Linux.

## Pendiente
- Firmar y notarizar (Apple Developer, USD 99 al año) y firmar en Windows, para que no aparezcan los avisos.
- Actualizaciones automáticas. Hoy se descarga e instala la versión nueva encima; los datos se conservan.

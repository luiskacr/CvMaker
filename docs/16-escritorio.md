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

**Windows:** descomprima `CvMaker-…-windows-portable.zip` en una carpeta, por ejemplo `Documentos\CvMaker`, y abra `CvMaker.exe`. Si aparece "Windows protegió su PC", toque **Más información → Ejecutar de todas formas**. El instalador `.exe` de Windows se genera desde una computadora con Windows (ver abajo).

**Requisitos:** Google Chrome o Microsoft Edge, para generar el PDF. Para usar la IA directa, su programa de IA instalado y con la sesión iniciada (por ejemplo, Claude Code).

## Pasar sus datos de la versión web
En la versión web: Ajustes → Exportar todos. En la app: Ajustes → Importar .zip. También puede copiar la carpeta `data/` del proyecto a la carpeta de datos de la app, con la app cerrada.

## Generar los instaladores (desarrollo)
```bash
npm run desktop        # compila y abre la app sin empaquetar
npm run desktop:build  # instaladores de Mac (.dmg Apple Silicon e Intel) en dist-desktop/
npm run desktop:win    # Windows: .zip portátil; también el instalador .exe si se ejecuta en Windows o en un Mac con Rosetta
```
- El servidor se compila en modo `standalone` en `.next-desktop/`, sin tocar `.next/` de la versión web.
- `scripts/after-pack.cjs` copia el servidor completo dentro de la app (electron-builder omite `node_modules` en los recursos).
- Pesa unos 140 MB comprimido; la mayor parte es Electron.
- Para probar con otros datos y otro puerto: `CVMAKER_DATA=/ruta CVMAKER_PORT=4312 /Applications/CvMaker.app/Contents/MacOS/CvMaker`.

## Probado
- Mac Apple Silicon: abre, crea un perfil, guarda los datos en la carpeta de la app, exporta PDF, encuentra y usa Claude Code con el PATH mínimo del Dock, y cierra el servidor al salir.
- Sin probar: Mac Intel, Windows y Linux.

## Pendiente
- Firmar y notarizar (Apple Developer, USD 99 al año) y firmar en Windows, para que no aparezcan los avisos.
- Actualizaciones automáticas. Hoy se descarga e instala la versión nueva encima; los datos se conservan.

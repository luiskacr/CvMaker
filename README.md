# CvMaker

App local en desarrollo para organizar una búsqueda laboral como CRM de oportunidades y postulaciones, con perfil profesional respaldado por evidencia y CV adaptado a cada vacante.

## Abrir

**App de escritorio (recomendada):** instale el `.dmg` (Mac) o abra el `.zip` portátil (Windows). Detalles, avisos de seguridad la primera vez y dónde quedan sus datos en [docs/16-escritorio.md](docs/16-escritorio.md).

Para crearla desde esta carpeta (Node 24):
```bash
npm ci
npm run desktop:build     # Mac: .dmg en dist-desktop/  ·  Windows: npm run desktop:win
ditto dist-desktop/mac-arm64/CvMaker.app /Applications/CvMaker.app && open -a CvMaker
```
Paso a paso, Windows y cómo pasar sus datos: [docs/16-escritorio.md → Crear la app desde el código](docs/16-escritorio.md#crear-la-app-desde-el-código).

**Versión web (desarrollo):**

1. Instale [Node 24](https://nodejs.org) y Google Chrome o Microsoft Edge.
2. Mac: abra `iniciar-mac.command`. Windows: abra `iniciar-windows.bat`.
3. Se abre `http://localhost:4310`. Deje abierta la ventana de la terminal.

La primera vez necesita internet y tarda un poco más.

## Compartir con un amigo

Lo más fácil: pásele el `.dmg` (Mac) o el `.zip` de Windows que quedan en `dist-desktop/`. Si prefiere pasarle el código, entregue la carpeta **sin** `data/` (su información), `node_modules/`, `.next/`, `.next-desktop/` ni `dist-desktop/`.

## Respaldo

En la app de escritorio, sus datos están en la carpeta que muestra Ajustes → Sus datos; en la versión web, en `data/`. Cópiela a un lugar seguro o use Exportar.

## Qué hace hoy

- Perfil importado de su CV o LinkedIn, revisado por usted.
- Análisis de carrera: a qué puede aplicar y qué le falta.
- CV editable como documento, con 10 plantillas y descarga en PDF y Word.
- Vacantes: encaje con evidencia, CV adaptado o traducido y mensajes.
- Seguimiento de postulaciones: proceso que se arma cuando le dicen cómo es, próximo paso, correos, historial, tablero, qué hacer hoy y vacantes canceladas que quedan como historia.
- Preparación de entrevistas con práctica, y análisis de la transcripción después de la entrevista.
- Modo claro, oscuro o según el sistema.
- Biblioteca de CVs y cartas con versiones y ramas al estilo git, comparación y prueba de lectura tipo ATS.
- Buscar: sitios por país, búsquedas guardadas y empresas vigiladas cada día; vacantes por enlace.
- Coach de logros con IA, banco de historias, temas de mejora y simulacro de entrevista por texto o voz.
- Calendario con exportación .ics, métricas, patrones de rechazo, correos y comparación de ofertas.
- Exportar e importar sus datos para cambiar de computadora, con copias diarias.
- Carrera: objetivo, puestos donde encaja (incluidos emergentes), mejora de LinkedIn y salario.
- Cada resultado de IA se puede ajustar pidiendo cambios, y Vacantes tiene un asistente para conversar.
- Bandeja: otros agentes le proponen vacantes por MCP o API local y usted decide.
- Conexión directa, sin claves, con la IA instalada en su computadora: Claude Code, Codex, Gemini/Antigravity, Grok, Ollama o LM Studio. También con cualquier chat, copiando y pegando.

Documentación: [docs/README.md](docs/README.md). Diseño: [docs/12-diseno.md](docs/12-diseno.md).

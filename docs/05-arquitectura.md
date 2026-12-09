# Arquitectura (propuesta)

```text
Navegador (localhost) → App Next.js/TypeScript ─┐
                                                ├→ data/people/<persona>/  (MD, YAML, JSON)
Claude Code, Codex u otro agente en la carpeta ─┘        └→ exportador → PDF, DOCX, MD, TXT
```

La app y el agente trabajan sobre los mismos archivos. **Los archivos son la única fuente de datos.** No se usa base de datos al inicio: un agente no tendría que conocerla y el volumen es pequeño. Se puede agregar SQLite como índice si hace falta.

Requiere Node 22.18 o superior; se recomienda 24. El PDF se crea con el Chrome o Edge instalado.

## Forma de la app

**App web local:** corre en el equipo y se abre en el navegador, en `http://localhost`. El mismo código sirve para Mac y Windows, y no requiere servidor ni hosting. Al inicio se instala Node y se usa un archivo de inicio por sistema (`.command` y `.bat`). Si a los amigos les cuesta, se empaqueta después como app de escritorio.

## Archivos

```text
AGENTS.md / CLAUDE.md          # instrucciones para cualquier agente
scripts/mcp.mjs                # servidor MCP (stdio) de la bandeja
data/agent-token               # clave local de la API de agentes
data/people/<persona>/         # privado, fuera de git
  config.yml                   # idiomas y mercado
  profile.yml                  # hechos, cada uno con ID
  goals.yml  career.json       # objetivos y análisis de carrera
  salary.yml                   # expectativa y referencias con fuente
  salary-advice.json           # guion salarial de la IA (con aviso de cifras nuevas)
  explore.json                 # puestos donde encaja el perfil
  inbox/<id>.json              # vacantes propuestas por agentes y la decisión
  chats/                       # conversaciones del asistente de vacantes
  cv-general.json              # textos + IDs de evidencia
  docs/<doc>/                  # biblioteca: meta.yml (nombre, tipo, rama de), doc.json,
                               #   versions/<fecha>.json (mensaje + foto), exports/
  companies/  searches.yml     # empresas (vigilancia diaria, notas, señales) y búsquedas guardadas
  stories.yml  growth.yml      # banco de historias y temas de mejora
  patterns.json                # último análisis de patrones
  chats/coach-<puesto>.json    # conversaciones del coach de logros
  ../backups/                  # copias diarias (.zip), las últimas 14
  linkedin.json                # recomendaciones
  sources/                     # archivos/textos de origen con metadatos mínimos
  jobs/<job-id>/               # existe: job.md (original), job.yml, analysis.json,
                               #   cv.json (adaptado + cambios), messages.json, exports/
    application.json           # existe: envío, canal, CV usado, pasos, próximo paso,
                               #   cierre, contactos e historial de eventos
    interview.json             # preparación, práctica, notas, salario hablado y análisis de entrevistas
    transcripts/               # transcripciones subidas (texto)
  companies/<empresa>.yml      # existe: espera para volver a aplicar y su fuente
                               # pendiente: fuentes externas fechadas y señales
  trash/                       # vacantes eliminadas
  tasks/  results/             # solicitud al agente y propuesta de salida
  exports/  history/           # archivos generados y copias anteriores
```

Este árbol es el destino propuesto; no todos estos modelos existen todavía. El CRM inicial incluye `jobs/`: oportunidad/snapshot, análisis, postulación, versión del CV, eventos y próximo paso. `companies/` guarda fuentes de verificación con fecha; `inbox/` se agrega cuando agentes externos puedan proponer vacantes. Cada hecho debe guardar fuente, fecha y estado de confirmación; una sugerencia no sobrescribe el hecho original.

## Configuración por persona

```yaml
name: Luis
uiLanguage: es       # es | en
cvLanguage: es       # es | en
market: cr           # cr | us | eu
```

No hay cuentas ni contraseñas: cada amigo puede correr su propia copia (recomendado) o tener un perfil en el mismo equipo. En un equipo compartido los perfiles **no** quedan protegidos entre sí. Nunca se comparte la carpeta `data/` al pasar la app.

## Modos de IA

| Modo | Cómo funciona | Estado |
|---|---|---|
| **Directo** (predeterminado) | La app ejecuta un programa de IA instalado en el equipo, con la sesión que la persona ya inició. Sin claves | Construido |
| **Agente en la carpeta** | Se abre la carpeta con un agente y se le pega la orden de la tarea | Construido |
| **Copiar y pegar** | La app arma las instrucciones; se pegan en cualquier chat y se trae la respuesta | Construido |

Los tres terminan en la misma validación: esquema, IDs de evidencia y cifras sin respaldo.

**Rehacer con indicaciones:** cada tarea acepta `feedback` (lista de pedidos de la persona). El servidor agrega la respuesta anterior (`results/<tarea>.json`) como datos y los pedidos como instrucciones válidas, salvo que pidan inventar.

**Chat** (`src/lib/chat.ts`): `POST /api/people/:id/chat/jobs` o `/chat/job-<id>`. Usa la IA conectada, guarda los últimos 100 mensajes en `chats/` y manda los últimos 20 como contexto.

**Programas del modo directo** (`src/lib/providers.ts`):

| Programa | Cómo se ejecuta | Probado con el programa real |
|---|---|---|
| Claude Code (`claude`) | `-p --output-format json --json-schema … --tools "" --strict-mcp-config --no-session-persistence --safe-mode`; instrucciones por stdin | Sí (8 dic 2026) |
| Codex (`codex`) | `exec - --sandbox read-only --skip-git-repo-check --ephemeral --ignore-user-config -o <archivo>` | No |
| Antigravity CLI (`agy`) | `--input-format stream-json --output-format stream-json --json-schema <archivo> --sandbox` | No (beta) |
| Gemini CLI (`gemini`) | `-p … --output-format json --approval-mode plan`; instrucciones por stdin | No (beta) |
| Grok Build (`grok`) | `-p <texto> --output-format json --no-auto-update` | No (beta) |
| Ollama | `POST /api/chat` con `format` = esquema, en `localhost:11434` | No |
| LM Studio | `POST /v1/chat/completions` con `response_format`, en `localhost:1234` | No |

- Cada ejecución corre en una carpeta temporal vacía que se borra al terminar, sin shell (salvo los atajos `.cmd` de Windows, que no reciben texto de la persona), con límite de 10 minutos y cancelación.
- Claude Code y los demás reciben el esquema sin la clave `$schema`: Claude Code la rechaza.
- **Condiciones de uso:** CvMaker no ve ni guarda credenciales; ejecuta el programa oficial con la sesión de la persona. Anthropic no permite que apps de terceros [ofrezcan el login de Claude.ai ni enruten peticiones con planes de sus usuarios](https://code.claude.com/docs/en/legal-and-compliance). Como uso personal en el propio equipo es una zona gris; si la app se distribuye, cada persona debe revisar las condiciones de su proveedor. La app lo advierte en Ajustes.
- Lo que se envía sale del equipo hacia el proveedor, salvo con Ollama o LM Studio.

## Idiomas

- Los hechos se guardan una vez, en el idioma de la persona. Cada CV se genera en el idioma pedido desde esos hechos.
- Traducir no puede subir el nivel: "apoyé" no pasa a "led". Se muestra original y traducción para aprobar.
- Empresas, productos y certificaciones no se traducen. Un título académico conserva el nombre original y puede llevar equivalente aproximado.
- Un CV en inglés no demuestra inglés: el nivel declarado es el real y la preparación de entrevista se puede hacer en ese idioma.

## Exportación (requisito de la fase 1)

| Formato | Uso |
|---|---|
| PDF | Envío normal, con texto seleccionable |
| DOCX | Editar o cuando el portal lo pida |
| MD / TXT | Formularios y otras IAs |

- Carta para Costa Rica y EE. UU.; A4 para Europa.
- Nombre sugerido: `Nombre-Apellido-Puesto-EN.pdf`.
- Tras exportar se extrae el texto del PDF y DOCX y se ejecutan las [revisiones](04-revisiones-cv.md). Si falla una crítica, se avisa antes de usar el archivo.

## Entrada de vacantes

1. **Pegar texto/archivo o registrar URL.** Es la ruta general; para LinkedIn el usuario aporta archivo oficial, PDF disponible o texto copiado manualmente. La app no toma DOM/cookies.
2. **API de job board público** (incremento posterior): [Greenhouse Job Board API](https://developers.greenhouse.io/job-board.html), [Lever Postings API](https://help.lever.co/s/article/Lever-Career-Site-Options) y [Ashby Public Job Posting API](https://developers.ashbyhq.com/docs/public-job-posting-api). Son interfaces para vacantes que los empleadores publican en sus propios career sites; no son APIs generales para leer ofertas autenticadas de LinkedIn ni otras cuentas. La app conserva enlace y fecha de captura y no envía solicitudes.

3. **API local y MCP** (construido):

| Operación | API | MCP |
|---|---|---|
| Proponer vacante | `POST /api/agent/inbox` | `proponer_vacante` |
| Ver estado de una propuesta | `GET /api/agent/inbox/:id` | `ver_propuesta` |

La API pide `Authorization: Bearer <clave>` (archivo `data/agent-token`, visible y renovable en Ajustes) y rechaza peticiones con origen de otro sitio. Valida el formato (texto de 80 a 50 000 caracteres, enlace http/https), limita la bandeja a 300 propuestas abiertas, marca duplicados por enlace o por puesto y empresa sin fusionarlos, y guarda qué agente la envió. No hay operación para leer perfiles, correos ni postular. El MCP (`scripts/mcp.mjs`, sin dependencias) llama a esa API, así que CvMaker debe estar abierto. Aceptar una propuesta crea la vacante con el texto original; el análisis lo pide la persona. **Límite:** la clave controla la API, no aísla los archivos; un agente con acceso a la carpeta puede leerlos.

Para LinkedIn, ver [07-linkedin.md](07-linkedin.md). **Corrección de alcance:** abrir una pestaña autenticada no da a la app web acceso al DOM ni a cookies. Una extensión sí podría leer el DOM con permiso explícito del navegador, pero LinkedIn prohíbe extensiones y software que copian el servicio. El MVP se limita a archivos oficiales, PDF disponible y texto que la persona pega; no automatiza lectura/copia de LinkedIn.

## Revisor de contratación y scorecard

El agente principal analiza desde la perspectiva de un gerente de contratación, pero no afirma representar al empleador ni predice el resultado. Convierte requisitos explícitos en una rúbrica editable, separa excluyentes/logística de competencias, y para cada criterio enlaza evidencia del perfil. Estados: `evidencia fuerte`, `parcial`, `no encontrada en el material`, `contradictoria`, `no aplica`. La ausencia de una mención no prueba ausencia de capacidad.

En el MVP, mostrar criterios y estados de evidencia; no calcular nota global ni pesos universales. Si en el futuro se añade puntuación por criterio, anclas y límites deben estar visibles; nunca presentarla como “porcentaje de éxito”. Las frases sugeridas para CV o LinkedIn apuntan a evidencia existente y requieren aprobación. No se inventan credenciales, métricas, seniority ni experiencia. Detalle y roadmap en [11-challenge-investigacion.md](11-challenge-investigacion.md).

## Interoperabilidad y permisos de agentes

MCP, API local y adaptadores de CLI deben llamar los mismos casos de uso tipados; el protocolo no sustituye permisos de la app. Por defecto, agentes leen solo datos de la persona elegida y entregan propuestas en `results/` o bandeja. No pueden ejecutar comandos arbitrarios, publicar en LinkedIn, enviar correo o postular. Validar entrada/salida con esquema versionado, mantener auditoría de herramienta/archivos/cambios aprobados y tratar vacantes, perfiles importados y correos como contenido no confiable. No incluir cookies, tokens de sesión ni credenciales en contexto de modelo.

## Seguridad y privacidad

- **App local no significa datos locales:** lo que se manda a una IA sale del equipo y queda sujeto a las condiciones de ese proveedor.
- **Vacantes, perfiles importados y correos no son confiables:** pueden traer instrucciones ocultas para la IA. Tratar todo como dato citado; no darle al agente herramientas externas durante su análisis. `AGENTS.md` ayuda, pero no es una frontera de seguridad.
- La IA escribe en `results/`; la persona aprueba los cambios al perfil y al CV. El contacto solo se incluye al importar, o si está dentro del texto copiado.
- Claves en `.env.local`, nunca en `data/` ni en git.
- Servidor solo en `127.0.0.1`. Los correos nunca se envían solos.

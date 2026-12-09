# Software similar

Revisión de documentación pública y repositorios el 2026-12-08; no se instaló ni evaluó ningún producto con una tarea real. Precios y funciones comerciales se omiten porque cambian con frecuencia y las comparativas de terceros no bastan para decidir.

## Código abierto

| Proyecto | Qué cubre | Tecnología y licencia |
|---|---|---|
| [career-ops](https://github.com/career-ops-hq/career-ops) | Búsqueda y evaluación de puestos, CV adaptado con evidencia, tracker y comandos para asistentes CLI. Su documentación también describe una UI web experimental | Interesante referencia de CRM local y flujo agente; revisar el estado alpha antes de comparar con un producto estable. [Documentación](https://github.com/career-ops-hq/career-ops-docs) |
| [Resume Matcher](https://github.com/srbhr/Resume-Matcher) | CV maestro, adaptación por vacante, exportación y apoyo de entrevista; su README describe modelos locales/remotos y una revisión de ATS implementada en código | Fuerte referencia de flujo perfil→vacante→CV; un puntaje ATS propio no demuestra un estándar del mercado. [README](https://github.com/srbhr/resume-matcher) |
| [JobSync](https://github.com/Gsync/jobsync) | Tracker de postulaciones, búsqueda asistida, tareas y conexión MCP según README/wiki | Referencia cercana al CRM esperado; revisar permisos y alcance del MCP y comparar uso local/privacidad. [README](https://github.com/Gsync/jobsync), [Wiki](https://github.com/Gsync/jobsync/wiki) |
| [Reactive Resume](https://github.com/amruthpillai/reactive-resume) | Editor de CV, plantillas y flujos de creación/exportación | Referencia de editor, no sustituye por sí sola el CRM de búsqueda. Verificar licencia y requisitos vigentes antes de reutilizar código. [Repositorio](https://github.com/amruthpillai/reactive-resume) |

## Comerciales

| Producto | Fuerte en | Precio encontrado |
|---|---|---|
| Teal | Tracker y CV; comparar en su sitio oficial antes de usar como referente |
| Huntr | Tablero y captura de vacantes; confirmar límites y origen de la captura |
| Jobscan | Comparación CV–vacante; tratar su puntuación como producto propio |
| Rezi | Redacción y estructura de CV; revisar política y exportación actual |

## Qué significa para este proyecto

La idea, por partes, **ya existe**. "CV con IA + tablero" no es diferencial. No vimos destacado en las descripciones revisadas, y puede ser nuestro valor:

- Cada frase del CV enlazada a su evidencia.
- Un ciclo rechazo → feedback → propuesta de mejora que distinga hechos de suposiciones.
- Experiencia en español, con CV en español e inglés desde el mismo perfil.
- Interfaz visual sobre archivos que también pueda usar un agente local.

## Usar, extender o construir

| Opción | Conviene si |
|---|---|
| Usar career-ops | La prioridad es buscar trabajo ya y la terminal no molesta |
| Extender Resume Matcher | Se quiere interfaz web pronto y se acepta su arquitectura |
| **Construir propio** | Importan el control, aprender o convertirlo en producto |

**Decisión pendiente:** el hecho de que existan proyectos similares no prueba que CvMaker deba ser comprado, extendido o construido desde cero. El prototipo existe; antes de expandirlo, comparar flujos con datos ficticios según control de evidencia, CRM, exportación, privacidad, facilidad y costo de mantenerlo. Si se reutiliza código, verificar licencia y dependencias en la versión concreta.

## Challenge de la decisión

La lista es un mapa inicial, no un benchmark. Comparar un flujo vertical de extremo a extremo (capturar oportunidad → revisar encaje → crear CV aprobado → registrar postulación/próximo paso) con dos opciones existentes usando la misma tarea ficticia y criterios publicados. No instalar ni importar datos personales sin revisar código, licencias, privacidad y modelos. Ver [11-challenge-investigacion.md](11-challenge-investigacion.md) para prioridades y límites.

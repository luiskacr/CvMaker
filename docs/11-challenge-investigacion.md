# Challenge e investigación del producto

**Fecha de revisión de fuentes: 8 de diciembre de 2026.** Este documento distingue **hechos** (fuente enlazada), **hipótesis** (deben validarse con usuarios/datos del producto) y **recomendaciones** (decisión propuesta). No es asesoría legal ni evaluación de un ATS concreto.

**Revisión del árbol de código, sin ejecutar pruebas:** ya existe una primera aplicación local para personas/perfil, carga de fuentes (incluido ZIP de LinkedIn), análisis de carrera, sugerencias LinkedIn, editor y exportación PDF/DOCX; hay pruebas automatizadas escritas para esos módulos. Los esquemas actuales dan IDs a elementos y permiten que un bullet de CV cite IDs de evidencia, pero no enlazan de forma consistente cada dato importado al archivo/frase/fecha original; `checkClaim` puede detectar IDs desconocidos y cifras sin respaldo, no toda exageración semántica. Las tareas IA del código son `import`, `career`, `cv`, `linkedin`; `career` no evalúa una oferta concreta. En el árbol revisado aún no aparecen modelos/rutas de vacantes, postulaciones, empresa, eventos ni CRM. Por eso los documentos deben guiar una etapa temprana: no declarar “fase 1 probada” por anticipado y no dejar el CRM para una etapa distante.

**Actualización posterior (8 dic 2026, noche):** se agregaron vacantes con texto original, análisis por requisito con evidencia (`job`), CV adaptado o traducido con cambios aceptados uno por uno (`tailor`) y mensajes (`messages`). Se ejecutaron las pruebas automáticas y un recorrido en navegador con datos ficticios. Después se agregó el CRM: postulación enviada separada de vacante guardada, pasos editables, próximo paso, historial, contactos, correos y espera por empresa. Siguen pendientes la ficha completa de empresa y los duplicados.

## Resumen ejecutivo

La propuesta tiene una necesidad coherente —un CRM personal de vacantes y postulaciones, con perfil profesional y CV respaldados por evidencia—, pero también menciona orientación de carrera, verificación de empresas, LinkedIn e integración multiagente. El riesgo principal es ampliar funciones antes de probar el flujo de búsqueda de empleo que pediste.

**Recomendación:** hacer del producto un CRM personal de búsqueda laboral apoyado por un perfil profesional con evidencia: una vacante guardada con procedencia, comparación trazable, decisión, CV revisable y seguimiento en el mismo flujo. El CRM no debe quedar para una fase lejana porque controlar las oportunidades y postulaciones es parte explícita del problema. El diferenciador no es “IA que puntúa el CV”; es **cada recomendación respaldada por evidencia, con brechas explícitas y decisión final humana**.

**Cambio crítico a la investigación existente:** aunque leer una página autenticada desde una extensión/content script es técnicamente posible, LinkedIn prohíbe expresamente extensiones, scripts y otros medios de software para copiar sus servicios, incluidos perfiles. La iniciativa del usuario y que sea su propio perfil no constituyen una excepción publicada. No se debe presentar el lector de DOM como solución compatible. Usar exportación oficial, PDF disponible, pegado manual y captura de vacantes compatible con sus términos. Detalle en [07-linkedin.md](07-linkedin.md).

## Challenge por tema

| Supuesto actual | Challenge | Recomendación / validación |
|---|---|---|
| “Conseguir más entrevistas” se mide con entrevistas/postulaciones | La métrica tiene mucho ruido: canal, nivel, región, mercado, volumen y fit cambian el denominador; entrevista no siempre significa mejor resultado. Pocas postulaciones no permiten inferencia causal. | Mantener entrevistas/postulaciones como resultado tardío descriptivo por cohorte. Medir al inicio éxito de completar el flujo de una vacante (captura → decisión → postulación o cierre → próximo paso), tiempo para registrar una oportunidad y registros con CV/etapa/próximo paso completos. Revisar % de cambios con evidencia aprobada. No atribuir causalidad. |
| ATS: los CVs pasan o fallan por formato/keywords | No hay un “ATS” único ni un umbral universal. Parsing, preguntas eliminatorias, búsqueda, ordenamiento e intervención humana varían por empleador/configuración. La documentación de un proveedor prueba su propio producto, no prevalencia universal. | Cambiar afirmaciones universales por lenguaje condicional. Priorizar extracción verificable del propio PDF/DOCX y requisitos explícitos. Mantener “score ATS” fuera del producto. Etiquetar datos de vendedores y muestras pequeñas como evidencia débil. |
| Se puede inferir qué motivó el rechazo por el tiempo | El tiempo de respuesta no identifica mecanismo: automatizado puede estar demorado; humano puede responder rápido. | Mantenerlo como dato temporal, nunca como diagnóstico. Separar motivo textual explícito, hipótesis y desconocido; sugerir aprendizaje solo cuando haya patrón repetido y revisado por la persona. |
| Diez plantillas agregan valor inicial | El árbol de código y la documentación ya tienen diez plantillas; pruebas de extracción propias no prueban aceptación ATS. No hay dato de uso/preferencia para reducir o priorizar. | Mantener lo existente durante el desarrollo inicial; ordenar una opción simple como predeterminada y medir uso, problemas de extracción y preferencia antes de invertir en más variantes. No borrar plantillas sin evidencia o decisión del usuario. |
| Cada amigo puede correr la misma app y compartirla fácilmente | En un mismo equipo, perfiles en `data/` no quedan aislados; “app local” no equivale a espacio privado o cifrado. | Preferir copia individual por persona. Antes de multiusuario, resolver auth/aislamiento, respaldos y borrado. Mantener `data/` fuera de Git y minimizar datos personales. |
| La IA agente que lee/escribe archivos es agnóstica y segura | `AGENTS.md`, `CLAUDE.md`, MCP o una salida JSON son convenciones/adaptadores, no sandbox ni garantía de conducta. Una vacante/correo puede contener prompt injection; el agente podría tener permisos amplios o mandar datos a un proveedor. | Núcleo de reglas independiente del modelo + adaptadores específicos; herramienta de solo lectura por defecto, cambios como propuesta/diff, permiso por acción, allowlist de archivos, validación de esquema, auditoría y contexto mínimo. Ninguna credencial/cookie de LinkedIn se entrega al agente. |
| Revisar reputación de empresa puede acabar en una calificación | Registro legal confirma entidad/datos registrales, no calidad del empleador; reseñas no son verificadas o representativas. | Entregar una ficha de señales y fuentes fechadas, nunca “empresa buena/mala” como conclusión automática. |
| El conteo visible de candidatos decide si aplicar | Contadores tienen cobertura/acceso variables y pueden no incluir un ATS externo. No miden calificación, cierre o probabilidad de éxito individual. | Registrar etiqueta, número y fecha como contexto opcional. “No visible” es válido; no usarlo en score de encaje ni como veto. |

## Captura de LinkedIn: factibilidad y límite

| Método | Factibilidad técnica | Límite clave | Decisión propuesta |
|---|---|---|---|
| `localhost` abre otra pestaña | Sí; puede abrir URL en navegador normal con sesión vigente | Same-origin impide que el sitio local lea el DOM de LinkedIn directamente. Abrir la pestaña no da acceso a la sesión. | Abrir perfil/anuncio como atajo, dejando lectura y copia a la persona. |
| Extension `activeTab` / content script | Sí. El navegador otorga permiso temporal luego de gesto explícito; el content script lee el DOM compartido, aunque su JavaScript corre en mundo aislado. | LinkedIn prohíbe las extensiones que copian datos; autorización local del navegador no equivale a permiso de LinkedIn. La página puede cambiar y manipular DOM. | No implementar para LinkedIn sin autorización escrita. Si se usa en sitios que sí lo autorizan, restringir hosts, explicar permisos, previsualizar, permitir cancelar y no persistir más de lo necesario. |
| Bookmarklet | Posible en páginas donde el navegador lo permita | Frágil; CSP puede bloquear `javascript:`. La forma técnica no cambia que el software copie datos. | No usar como atajo para LinkedIn. |
| Playwright/Selenium | Puede automatizar una sesión iniciada en el perfil de navegador correspondiente; aislado por contexto requiere autenticación propia o estado exportado. | El estado autenticado contiene cookies/tokens sensibles; automatizar no elimina términos ni controles. | No usar sobre LinkedIn. Reservar a pruebas de la app y sitios propios/de permiso. |
| Scrapy/Python HTTP | Apropiado para crawling autorizado o APIs públicas; parsea respuestas sin navegador visible. | No comparte sesión automáticamente. Exportar cookies/token para imitar sesión aumenta riesgo y tampoco otorga permiso. | No usar para perfiles/ofertas autenticadas de LinkedIn. Sí considerar para fuentes públicas con términos/API compatibles y límites explícitos. |
| Exportación oficial / PDF / pegado | Sí, por acción de la persona | Puede ser incompleta, tener demora o cambiar de formato; paste conserva texto visible pero no estructura perfecta. | Vía soportada del MVP: importador de archivos/texto, vista previa y confirmación campo por campo. |

### Diferencias de controles

- **Cookies/sesión** prueban que el navegador mantiene estado de autenticación; no son un token que la app local deba extraer. Cookies de sesión son material de autenticación secreto. Playwright advierte no subir a repositorios el estado autenticado.
- **Same-origin/CORS** protegen solicitudes/lectura entre orígenes de páginas web. El CORS de `fetch()` no bloquea una extensión autorizada por navegador que lee DOM, ni el copy/paste manual; tampoco otorga permiso de uso.
- **CSP** restringe carga/ejecución de ciertos scripts en el sitio. Puede bloquear bookmarklets; no intentar modificar/bypassear CSP.
- **Anti-automatización** son defensas de la plataforma; no evadir, rotar cuentas/IPs, reproducir endpoints privados, resolver CAPTCHA ni eludir límites.

## Diseñar captura de una oferta

Modelo de `JobSourceSnapshot` propuesto (hechos observados, no inferencias):

```text
source_url, source_name, captured_at, capture_method, raw_text_or_file_hash
title, employer_as_listed, location, work_mode, employment_type, compensation
description, requirements[], responsibilities[], explicit_screening_questions[]
posted_label_as_shown, posted_date_if_explicit, deadline_if_explicit, status_as_shown
applicant_count_as_shown, applicant_label, observed_at, visibility_context
company_domain, recruiter_contact_domain, external_apply_url
field_confidence[], source_evidence[], user_confirmed_at
```

Mantener original y parser separado. “Publicado hace 2 semanas” es una etiqueta capturada a una hora; no convertirla en fecha exacta salvo que el portal realmente exponga fecha/hora y la zona sea conocida. “100+ applicants” no implica 100 solicitudes válidas; LinkedIn describe insights visibles bajo condiciones de producto y externa postulación puede quedar fuera de sus conteos. La app debe registrar ese contexto y fecha, sin recomendar saltarse una oportunidad por volumen.

### Validación de empresa y señales de fraude

La función ayuda a verificar fuentes, no certifica identidad ni reputación:

1. Resolver nombre legal, jurisdicción, dominio oficial y entidad registral cuando exista una búsqueda pública fiable. En Costa Rica usar el [Registro Nacional](https://www.rnpdigital.com/) como fuente registral; no inferir seguridad, reputación o solvencia de una inscripción vigente.
2. Comparar vacante y puesto en la página corporativa oficial. Para un reclutador, verificar el dominio y contactar una dirección/teléfono encontrado independientemente del mensaje original.
3. Mostrar fuentes externas fechadas y naturaleza de la fuente. Distinguir registro público, página de la empresa, prensa y reseñas de usuarios. Las reseñas orientan, no verifican.
4. Alertar de patrones documentados de fraude: pago para obtener empleo/equipo, cheques con reembolso, petición de datos financieros antes de contratación, correo personal que suplanta entidad, presión y promesas irreales. La [FTC](https://consumer.ftc.gov/consumer-alerts/2025/07/job-scammers-are-looking-hire-you) recomienda verificar remitente y compañía por vías independientes.
5. Salida: `sin señales encontradas`, `señales para verificar` o `riesgo elevado por indicios concretos`; cada indicio enlaza a evidencia y tiene fecha. No afirmar “es legítima” por falta de alertas.

## Agente de evaluación: mentalidad de gerente de contratación

El agente debe actuar como **revisor estructurado de evidencia para una vacante** desde la perspectiva de contratación, y como asesor del candidato. No decide contratación ni finge conocer al equipo. Su misión es explicar qué requisitos tienen evidencia suficiente, qué falta demostrar, cómo mejorar la presentación veraz y qué preguntas conviene hacer.

### Proceso sugerido

1. **Normalizar el rol:** nivel, misión, resultados esperados, competencias, ubicación/permiso, idioma, modalidad, salario y preguntas eliminatorias. Clasificar requisitos en `must_have`, `important`, `nice_to_have`, `logistical`; guardar frase de origen y si es explícito/inferido.
2. **Desambiguar:** distinguir años mínimos legales/operativos de “años preferidos”; aprender sinónimos, pero no asumir equivalencia de seniority o certificación. Señalar requisitos contradictorios o vaga descripción.
3. **Mapear evidencia:** para cada criterio: `strong`, `partial`, `not_found`, `contradictory`, `not_applicable`; fragmento exacto de perfil, cargo/contexto/fecha e ID de evidencia. `not_found` significa “no aparece en los datos disponibles”, no “la persona no sabe”.
4. **Calificar con anclas observables:** se pueden usar estados cualitativos (`evidencia directa`, `parcial`, `no aparece`, `contradictoria`, `por confirmar`) y una escala 0–3 solo si cada nivel se explica en pantalla. Añadir confianza y razón. No convertir en probabilidad de entrevista o empleo.
5. **No inventar una fórmula global:** en el MVP mostrar una scorecard por criterio y separar excluyentes/logística. No fijar pesos universales ni calcular una nota total hasta validarla con personas y casos reales; la persona puede marcar qué criterios considera importantes.
6. **Entregar revisión de hiring manager:** fortalezas con evidencia; brechas comprobadas vs no encontradas; riesgos/preguntas que un entrevistador razonable podría plantear; oportunidades de prueba (proyecto, ejemplo, métrica); recomendación `aplicar`, `aplicar con aclaración`, `buscar referido`, `priorizar otra` con razonamiento revisable.
7. **Accionar:** proponer cambio de CV/LinkedIn vinculado a requisito y frase fuente; entrevista guiada para recuperar contexto; acción de preparación. Requerir confirmación humana y aprobación de cada hecho/cambio.

### Scorecard editable de ejemplo

| Criterio | Evidencia | Estado cualitativo | Pregunta/acción |
|---|---|---|---|
| Resultados relevantes del trabajo | IDs y fragmentos de evidencia | Directa / parcial / no aparece / contradicción / por confirmar | ¿Qué resultado y alcance puede validar la persona? |
| Competencias técnicas y herramientas | Proyecto, uso y contexto | Igual | ¿En qué problema se aplicó? |
| Alcance y complejidad apropiados al nivel | Responsabilidad, decisiones y escala | Igual | ¿Qué decisiones fueron propias? |
| Comunicación, colaboración, servicio | Ejemplo situado | Igual | ¿Qué hizo con cliente/equipo? |
| Educación/certificación explícitamente requerida | Título/certificado textual | Igual | ¿La vacante lo exige o solo lo prefiere? |
| Ubicación, permiso, horario y rango | Fuente de la vacante y respuesta de la persona | Cumple / no cumple / por confirmar | Aclarar antes de invertir tiempo |

No fijar pesos universales en el MVP. Cada puesto exige su propio análisis y la persona puede señalar cuáles criterios son decisivos. No permitir que “años de experiencia” o un título actúen como proxy automático de edad, clase, nacionalidad o capacidad. No inferir atributos protegidos a partir de foto, nombre, ubicación o trayectoria.

### Salvaguardas de calidad, sesgo y privacidad

- Requisitos y criterios deben ser relacionados con el trabajo; mostrar fuente, no inventar “lo que el gerente quiere”. La evidencia oficial de selección recomienda análisis del puesto, competencias relacionadas, preguntas/rúbricas consistentes y evaluación de calidad de experiencia en vez de duración sola. [OPM: entrevistas estructuradas](https://www.opm.gov/policy-data-oversight/assessment-and-selection/other-assessment-methods/structured-interviews), [OPM: estrategia de evaluación](https://resourcecenter-usahire.opm.gov/hc/en-us/articles/45424495368851-Developing-Your-Assessment-Strategy).
- La app es una herramienta para que el individuo prepare su candidatura, no una herramienta del empleador para descartar personas. Aun así, evitar patrones discriminatorios y afirmaciones sobre “fit cultural”; ofrecer accesibilidad y pedir al usuario revisar. Las reglas varían por jurisdicción; en Costa Rica, validar el artículo 404 con fuente legal vigente antes de una función de cumplimiento.
- No inventar credenciales, métricas, nivel de inglés, gestión, experiencia, fecha o referencia. Cuando el usuario propone cifras sin fuente, pedir confirmación; no convertir inferencias en hechos.
- Diferenciar justicia del proceso del candidato de “optimizar para superar ATS”. No generar texto oculto, keywords irrelevantes, títulos falsos ni respuestas engañosas a preguntas filtro.
- No valorar rechazo de brechas no publicadas, acento, edad, foto, estado civil, discapacidad, nacionalidad ni interrupciones laborales sin razón relacionada con el puesto. No inferir rasgos personales.
- Una rúbrica de la app no está validada por haber sido redactada por IA. Los estados son apoyo explicativo y solo muestran la evidencia disponible. La persona puede corregir requisito, evidencia o resultado.

## Interoperabilidad para Codex, Claude y otros agentes

**Hecho:** MCP define una interfaz abierta para exponer herramientas y recursos a hosts de modelos; no garantiza que cada agente lo soporte igual ni define una experiencia universal de permisos/auditoría para CvMaker. Cada cliente puede mostrar confirmación y capacidades distintas. La aplicación debe autorizar sus propias operaciones, registrar su propio historial y fijar la versión estable de MCP que implemente; revisar cambios del protocolo al actualizar. [MCP: tools](https://modelcontextprotocol.io/specification/2025-11-25/server/tools), [consideraciones de seguridad de NSA](https://media.defense.gov/2026/Jun/02/2003943289/-1/-1/0/CSI_MCP_SECURITY.PDF).

Recomendación de capas:

```text
UI / flujo manual ─┐
API local tipada ──┼──> casos de uso y reglas de dominio ───> archivos locales versionados por esquema
MCP server ────────┤          │                                    (sin secretos)
CLI/adaptador ────┘          └──> modelo proveedor (datos mínimos, opt-in)
```

- Define operaciones portables y pequeñas: `listar_perfiles` (mínimos metadatos), `obtener_evidencia` (lectura con alcance), `proponer_cambio`, `analizar_vacante` y `registrar_evento`. No ofrecer `leer_archivos_arbitrarios`, ejecución de comandos, envío de correo, postulación ni publicación de LinkedIn.
- Mantener convenciones de instrucciones específicas (`AGENTS.md`, `CLAUDE.md`) y un contrato neutral en JSON Schema. Claude Code documenta que puede leer `AGENTS.md` cuando existe; otras superficies tienen soporte y permisos propios. Esto facilita portabilidad, pero no hace que cada agente cargue igual contexto ni respete los mismos controles. [Claude Code overview](https://code.claude.com/docs/en/overview), [Claude Code settings/permissions](https://code.claude.com/docs/en/settings).
- Lectura explícita solo de una persona seleccionada; herramientas de escritura crean una propuesta/diff en bandeja. Aplicar requiere confirmación en la app y validación del esquema.
- Token de API local con alcance/expiración, listener en `127.0.0.1`, defensa contra CSRF, validación estricta de origen y rutas permitidas. No exponer a Internet. La app web local no se vuelve accesible al agente remoto sin puente deliberado.
- Registrar agente/proveedor/modelo declarado, versión de prompt, herramienta, campos leídos, archivo propuesto, aprobación/rechazo y hora; no volcar CV completo en logs. Añadir borrado/retención limitada.
- Tratar toda vacante, correo, página pegada y documento importado como dato no confiable e instrucciones citadas; el prompt del documento no puede ampliar permisos. No permitir herramientas externas durante el análisis de contenido importado.
- El proveedor de IA recibe datos al usar nube/API; ofrecer una vista previa de los campos a enviar, minimizar/redactar contacto y opción de usar agente local o importación manual. Las retenciones y controles dependen de plan/proveedor: verificar términos oficiales al integrar.
- JSON Schema versionado, fixture compartida y contract tests permiten interoperabilidad; AGENTS/CLAUDE/README son instrucciones de adaptador, no frontera de seguridad. No exigir uso de una sola app/CLI.

## Roadmap priorizado

| Prioridad | Entregable | Criterio de salida |
|---|---|---|
| P0 | Contrato de verdad profesional y captura de fuente | Cada hecho y recomendación tiene procedencia/confirmación; importación muestra preview; no se inventan datos |
| P0 | CRM básico de oportunidades y postulaciones (no solo tablero) | Se guarda una vacante con estado, fecha/canal, siguiente paso y CV relacionado; se ve qué hacer hoy |
| P0 | Analizar vacante como gerente de contratación | Requisitos visibles por fuente, scorecard por criterio, evidencia y desconocidos; sin probabilidad ni nota total no validada |
| P0 | CV adaptado y exportación conectados a la postulación | Cambios aprobables individualmente, evidencia rastreable, versión final enlazada a esa oportunidad |
| P1 | Robustecer y validar importadores ya iniciados (LinkedIn ZIP, PDF, DOCX y texto) | Formatos de exportación cubiertos documentadamente; preview, duplicados, borrado, campos ignorados explicados y validación humana |
| P1 | Vistas del CRM, recordatorios configurables y métricas descriptivas | La persona puede responder “qué sigue”; ninguna duración/causa se infiere como regla |
| P1 | Ficha de verificación de empresa/oferta con fuentes fechadas | Distingue identidad, existencia, reputación y señales de fraude; no certifica legitimidad |
| P1 | Agente principal + preparación de entrevista | Cada conclusión enlaza a requisito/evidencia, pregunta por datos faltantes y nunca fabrica credenciales |
| P2 | MCP/API para agentes con permisos mínimos y propuesta/aprobación | Un agente puede proponer vacante/cambio sin acceso arbitrario o ejecutar acción externa |
| P2 | Investigación de mercado por país/rol con usuarios y vacantes reales | Requisitos locales se basan en muestra documentada, no suposiciones de una guía comercial |
| P3 | Extension para capturar páginas de fuentes que la autoricen explícitamente | Host/permisos aprobados por sitio, vista previa y borrado; no LinkedIn bajo sus términos actuales |

## Hechos, hipótesis e incertidumbres

### Hechos respaldados por fuentes

- LinkedIn prohíbe software/extensiones/scripts para copiar sus servicios, perfiles y otros datos y herramientas que automaticen actividad o eludan controles. [Prohibited software](https://www.linkedin.com/help/linkedin/answer/a1341387/prohibited-software-and-extensions), [User Agreement §8.2](https://www.linkedin.com/legal/user-agreement).
- Chrome permite a un content script acceder al DOM de la página con el permiso pertinente; `activeTab` concede acceso temporal tras interacción. Esto es capacidad técnica del navegador, no autorización de LinkedIn. [Content scripts](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts), [activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab).
- CORS/mismo origen rigen acceso entre orígenes; CORS no es sinónimo de sesión. [MDN same-origin](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Same-origin_policy), [MDN CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS).
- Playwright puede guardar/reusar estado autenticado y advierte que ese archivo puede permitir suplantar la cuenta. [Playwright auth](https://playwright.dev/docs/auth).
- Scrapy procesa solicitudes/respuestas mediante spiders y selectores; no resuelve por sí sola la sesión del navegador. [Scrapy spiders](https://docs.scrapy.org/en/latest/topics/spiders.html).
- LinkedIn describe applicant insights premium después de tres solicitantes, y señala que en solicitudes externas puede no registrar solicitudes ni mostrar conteo de Job Analytics. [Applicant Insights](https://www.linkedin.com/help/linkedin/answer/a563146/premium-insights-about-job-applicants-hiring-companies), [external application flow](https://www.linkedin.com/help/recruiter/answer/a408340).
- Guías de selección estructurada de OPM vinculan preguntas y rúbricas con competencias del puesto y análisis del trabajo. La guía es de empleo federal estadounidense; se usa como práctica de diseño, no como obligación para CvMaker/Costa Rica. [OPM](https://www.opm.gov/policy-data-oversight/assessment-and-selection/other-assessment-methods/structured-interviews).
- En Costa Rica, el Código de Trabajo, artículos 404 y 408, prohíbe discriminación laboral y reconoce oportunidad de empleo sin discriminación bajo requisitos pertinentes. La cita no convierte la app en herramienta de cumplimiento legal; [texto oficial](https://www.pgrweb.go.cr/DOCS/NORMAS/1/NOVIGEN/L/1940-1949/1940-1944/1943/1F6D/118E33.HTML).
- La EEOC advierte que IA usada para decisiones de empleo puede implicar discriminación; su guía legal es de EE. UU. y no se extrapola como ley costarricense. [EEOC AI](https://www.eeoc.gov/ai).
- La FTC identifica señales de fraude laboral como suplantación, solicitudes prematuras de datos y búsqueda independiente del empleador. Fuente estadounidense; señales útiles, no sistema de verificación local. [FTC](https://consumer.ftc.gov/consumer-alerts/2025/07/job-scammers-are-looking-hire-you).

### Hipótesis que necesitan datos propios

- El perfil con evidencia reduce contradicciones y tiempo para adaptar el CV.
- La recomendación “aplicar / buscar referido / descartar” ayuda más que una lista transparente de encaje.
- Las personas entienden diferencia entre `no encontrado` y `no tiene`.
- El flujo local con agentes es suficientemente simple para personas que no usan terminal; el modo copiar/pegar puede ser requisito más fuerte que MCP.
- El resultado principal que la persona busca es entrevista, y no claridad de carrera, consistencia o ahorro de tiempo.

### Investigación pendiente antes de prometer

- Descarga de datos LinkedIn de una cuenta propia: categorías actuales, formatos, idiomas, demora, preservación de secciones y límites de uso. Probar solo con consentimiento; eliminar luego el archivo de prueba.
- Qué portales/ATS se usan por grupo objetivo en Costa Rica y cuánto difieren procesos de call center, técnicos, corporativos y gerenciales.
- Validez de escala y recomendaciones: entrevistas de usabilidad y revisión de casos por distintos perfiles; no afirmar validez predictiva ni añadir pesos agregados antes de estudio.
- Obligaciones de privacidad y empleo de Costa Rica/mercados futuros si se distribuye el producto o se usa para tomar decisiones sobre terceros.
- Estado y permisos oficiales de cualquier API de LinkedIn en el momento de implementar; no inferir acceso desde documentación de productos de recruiting.

## Fuentes consultadas

- LinkedIn: [Acuerdo de usuario](https://www.linkedin.com/legal/user-agreement), [software prohibido](https://www.linkedin.com/help/linkedin/answer/a1341387/prohibited-software-and-extensions), [descargar datos](https://www.linkedin.com/help/linkedin/answer/a1339364/downloading-your-account-data).
- LinkedIn: [guardar perfil en PDF](https://www.linkedin.com/help/linkedin/answer/a541960), [Premium applicant insights](https://www.linkedin.com/help/linkedin/answer/a563146/premium-insights-about-job-applicants-hiring-companies), [solicitud en sitio externo](https://www.linkedin.com/help/recruiter/answer/a408340).
- Chrome: [content scripts](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts), [activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab), [seguridad de extensiones](https://developer.chrome.com/docs/extensions/develop/security-privacy/stay-secure).
- MDN: [same-origin](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Same-origin_policy), [CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS), [javascript URLs y CSP](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Schemes/javascript).
- Playwright: [autenticación y estado sensible](https://playwright.dev/docs/auth). Scrapy: [spiders](https://docs.scrapy.org/en/latest/topics/spiders.html).
- LinkedIn empleos: [Premium applicant insights](https://www.linkedin.com/help/linkedin/answer/a563146/premium-insights-about-job-applicants-hiring-companies), [solicitud por sitio externo](https://www.linkedin.com/help/recruiter/answer/a408340).
- OPM: [structured interviews](https://www.opm.gov/policy-data-oversight/assessment-and-selection/other-assessment-methods/structured-interviews), [assessment strategy](https://resourcecenter-usahire.opm.gov/hc/en-us/articles/45424495368851-Developing-Your-Assessment-Strategy).
- ATS: [Lever resume parsing](https://help.lever.co/s/article/Understanding-Resume-Parsing), [Greenhouse parsing troubleshooting](https://support.greenhouse.io/hc/en-us/articles/200989175-Unsuccessful-resume-parse), [Greenhouse Job Board API](https://developers.greenhouse.io/job-board.html), [Lever career site/Postings API](https://help.lever.co/s/article/Lever-Career-Site-Options), [Ashby Public Job Posting API](https://developers.ashbyhq.com/docs/public-job-posting-api).
- MCP: [especificación de tools](https://modelcontextprotocol.io/specification/2025-11-25/server/tools); seguridad: [NSA MCP security considerations](https://media.defense.gov/2026/Jun/02/2003943289/-1/-1/0/CSI_MCP_SECURITY.PDF).
- Agentes: [Claude Code overview](https://code.claude.com/docs/en/overview), [settings and permissions](https://code.claude.com/docs/en/settings). Revisar documentación de Codex y de cada cliente cuando se integre; el soporte MCP/archivos cambia según versión.
- EEOC: [IA y empleo](https://www.eeoc.gov/ai). FTC: [señales de estafa laboral](https://consumer.ftc.gov/consumer-alerts/2025/07/job-scammers-are-looking-hire-you). Costa Rica: [Registro Nacional](https://www.rnpdigital.com/), [Código de Trabajo](https://www.pgrweb.go.cr/DOCS/NORMAS/1/NOVIGEN/L/1940-1949/1940-1944/1943/1F6D/118E33.HTML), [muestra CINDE Jobs de inglés](https://cindejobs.com/en/blog/what-level-of-english-do-multinationals-require-in-costa-rica).

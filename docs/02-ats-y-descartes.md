# ATS, evaluación de vacantes y descartes

Revisado el **8 de diciembre de 2026**. Las fuentes citadas describen sistemas o muestras concretas; no hay evidencia aquí para estimar qué porcentaje de empresas usa cada práctica en Costa Rica.

## Qué podemos afirmar

Un applicant tracking system (ATS) puede registrar candidatos y vacantes, parsear documentos, guardar formularios y apoyar búsquedas o procesos configurados por el empleador. Hay herramientas con revisión asistida por IA y criterios definidos por el empleador. Las funciones varían por proveedor, configuración, preguntas del formulario y flujo de selección. Las páginas de Ashby, Greenhouse, Workday y Lever son evidencia de las funciones de esos productos, no de su prevalencia en el mercado ni de cómo un empleador concreto decide.

Por eso CvMaker no habla de “pasar el ATS”, no predice un rechazo y no asigna un puntaje universal. Ayuda a guardar respuestas veraces, presentar claramente los requisitos relevantes y comprobar que el archivo generado tiene texto legible.

## Proceso posible, no universal

1. La persona completa campos y preguntas filtro (por ejemplo ubicación, autorización de trabajo o disponibilidad).
2. El empleador puede parsear el archivo y llenar campos del sistema; el parser puede omitir o estructurar mal datos.
3. El equipo puede buscar, filtrar, ordenar o revisar solicitudes en distintas etapas.
4. Una persona reclutadora, gerente u otro miembro evalúa los criterios de esa vacante; el orden y la intervención humana dependen del proceso.

No asumir que todos los CV se puntúan automáticamente ni que todo CV se lee de la misma forma. Un rechazo, incluso inmediato, no revela por sí solo qué paso ocurrió.

## Evidencia útil para el producto

| Afirmación | Fuente / alcance | Cómo se usa en CvMaker |
|---|---|---|
| Parsers pueden extraer campos del CV y soportar varios formatos | [Lever explica su parser y formatos](https://help.lever.co/s/article/Understanding-Resume-Parsing); [Greenhouse documenta fallos de parsing](https://support.greenhouse.io/hc/en-us/articles/200989175-Unsuccessful-resume-parse) | Mantener PDF/DOCX con texto seleccionable; extraer el archivo final y comparar contenido. No afirmar compatibilidad universal. |
| Hay funciones de comparación asistida por IA en productos concretos | [Ashby: AI-assisted application review](https://docs.ashbyhq.com/ai-assisted-application-review) | Tratar matching como función de proveedor, no estándar de ATS ni criterio independiente validado. |
| Equipos pueden usar criterios estructurados relacionados con el trabajo | [OPM: entrevistas estructuradas](https://www.opm.gov/policy-data-oversight/assessment-and-selection/other-assessment-methods/structured-interviews) y [evaluación](https://resourcecenter-usahire.opm.gov/hc/en-us/articles/45424495368851-Developing-Your-Assessment-Strategy) | Inspirar un scorecard transparente por puesto; OPM es guía federal de EE. UU., no norma de CvMaker ni de Costa Rica. |
| Muestras comerciales y estudios antiguos reportan tasas o tiempos de revisión | Fuentes como Enhancv, TheLadders y encuestas de vendedores tienen muestras y métodos limitados | No usar el 75%, 90%, 7,4 segundos, ni cifras de “rechazo ATS” como fundamento de diseño o consejo individual. Se excluyen como dato de producto. |

## Revisión del archivo que sí podemos verificar

El sistema puede revisar el propio resultado exportado: texto extraído, nombre/contacto, cargos, fechas, orden de secciones, citas de evidencia, texto no seleccionable y errores de formato definidos por el proyecto. Esto solo comprueba el archivo creado, no lo prueba contra Workday, Greenhouse, Lever u otro ATS. Una columna y secciones reconocibles son una decisión prudente para lectura, no garantía.

La documentación de proveedores es cambiante. Los límites de tamaño/tipos aceptados deben presentarse con fuente y fecha si alguna vez se muestran en la interfaz; no fijar un único límite como regla de todo ATS. La persona debe seguir las instrucciones del formulario y portal que esté usando.

## Cómo revisar encaje sin inventar un descarte

Para cada vacante, separar requisitos en: obligatorios explícitos, preferidos, responsabilidades, condiciones/logística y puntos ambiguos. Comparar cada uno con el perfil y mostrar evidencia/fragmento, estado y qué dato falta. Usar `no aparece en la información` en vez de `no tiene` cuando no haya evidencia suficiente. Requisitos contradictorios o no publicados se marcan como preguntas.

La recomendación puede ser aplicar, aclarar una condición, investigar/contactar, pedir referido o priorizar otra oportunidad. Debe incluir motivos observables; nunca se presenta como probabilidad de entrevista. El scorecard y la rúbrica están detallados en [04-revisiones-cv.md](04-revisiones-cv.md).

| Motivo posible | Qué puede hacer la persona | Inferencia que no debe hacer la app |
|---|---|---|
| No cumple un requisito excluyente confirmado | Decidir si la oportunidad sigue teniendo sentido y contestar con verdad | Que una palabra clave faltante causó rechazo |
| Tiene experiencia pertinente que no se entiende en el CV | Elegir evidencia y mejorar orden/redacción | Que el ATS descartó el documento |
| Archivo no se parsea correctamente | Usar versión legible y seguir instrucciones del portal | Que todo ATS falla con una columna/diseño concreto |
| Recibe rechazo sin explicación | Guardar etapa, hora y texto; pedir feedback si le conviene | Inferir filtro automático por la velocidad o el tono estándar |
| Recibe feedback específico | Revisarlo con la persona y proponer una mejora | Cambiar el perfil automáticamente por un caso aislado |

Los rechazos y la falta de respuesta son resultados, no diagnóstico del candidato. Las hipótesis pueden anotarse, pero no cambiar el perfil maestro ni los pesos del scorecard sin evidencia repetida y aprobación.

## No engañar filtros ni personas

No generar texto oculto, keywords irrelevantes, cargo inflado, fechas alteradas, respuestas falsas de elegibilidad o credenciales inventadas. La IA puede traducir, reordenar y expresar logros existentes; debe mostrar evidencia y pedir confirmación de cifras ambiguas.

## Límites de la investigación

- No se auditó ningún ATS real con CVs de prueba. Las pruebas del proyecto miden extracción de sus propios PDF/DOCX.
- No hay muestra representativa de empleadores costarricenses ni del uso regional de filtros automáticos.
- No hay fuente suficiente para recomendar aplicar antes por una hora específica, concluir que los referidos multiplican resultados para este usuario o leer motivos de rechazos genéricos.
- Las afirmaciones de mercado y evidencia por país deben consultarse en [08-mercados.md](08-mercados.md); el challenge global está en [11-challenge-investigacion.md](11-challenge-investigacion.md).

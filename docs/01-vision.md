# Visión

**Objetivo:** ayudar a una persona a organizar su búsqueda laboral como un CRM de vacantes y postulaciones, y a presentar su experiencia real con claridad para los puestos que le interesan. El CV es una herramienta del flujo, no el centro aislado del producto.

El resultado a observar es el avance de postulaciones por etapa, canal y tipo de puesto; entrevistas/postulaciones es un indicador descriptivo, no prueba de que CvMaker causó el resultado. Para el producto, primero medir si la persona logra capturar una oportunidad, entender requisitos, decidir qué hacer, guardar la versión usada y encontrar el siguiente paso pendiente. Un puntaje de keywords no es el objetivo.

## Flujo

1. **Perfil maestro.** Se importa un CV, una exportación oficial/archivo/texto de LinkedIn que la persona proporciona, o se usa una entrevista guiada para aclarar logros, cifras y contexto. La app no lee la sesión de LinkedIn.
2. **Revisión general.** La IA señala problemas y propone cambios; la persona aprueba cada uno.
3. **Vacante.** La persona guarda una oportunidad desde URL permitida, texto o archivo. Se conserva fuente y fecha de captura; la IA separa requisitos obligatorios, preferidos, responsabilidades y logística.
4. **Encaje.** Se compara cada criterio con evidencia: hay evidencia, evidencia parcial, no aparece en los datos, contradicción o por confirmar. La persona decide aplicar, investigar, contactar un referido o dejarla.
5. **CV adaptado.** Selecciona, ordena y reformula experiencia real, en el idioma elegido, y exporta el archivo.
6. **Postulación.** La persona la envía fuera de la app. El CRM guarda la vacante, fecha/canal, versión exacta del CV y siguiente paso acordado.
7. **Respuesta.** Se pega el correo; la IA lo clasifica, propone el nuevo estado y redacta la respuesta.
8. **Entrevista.** Preguntas según puesto, nivel técnico, etapa y brechas detectadas.
9. **Aprendizaje.** El feedback genera propuestas para el perfil o el plan de estudio.

## Reglas

1. **No inventar.** Toda afirmación del CV apunta a un dato del perfil. Si falta una habilidad, se muestra como brecha.
2. **La persona decide.** La IA no modifica el perfil, postula ni envía correos por su cuenta.
3. **No engañar al filtro.** Sin texto oculto, instrucciones a la IA del reclutador ni keywords de relleno.
4. **Un rechazo no es un diagnóstico.** Casi nunca se sabe el motivo. La app distingue *motivo declarado* de *hipótesis* y no cambia el perfil por un solo rechazo genérico.

## Estados de una postulación

Los pasos se configuran en cada postulación; ver [especificación](09-especificacion.md#pasos-configurables). Cierres: `aceptada`, `rechazada`, `sin respuesta`, `retirada`, `vacante cerrada`.

Cada cambio guarda fecha y origen. Así se calcula el tiempo por etapa y dónde se cae el proceso:

| Dónde se cae | Qué revisar primero |
|---|---|
| Enviada → contacto | Encaje, requisitos excluyentes, canal, rapidez, CV |
| Contacto → siguiente etapa | Salario, disponibilidad, idioma, forma de contar la experiencia |
| Prueba o entrevista técnica | Brechas técnicas y práctica |
| Entrevista final → oferta | Ejemplos, comunicación, expectativas, competencia |

Son hipótesis para orientar la revisión. Con pocas postulaciones, los porcentajes no prueban nada.

## Fases (propuesta)

Detalle en [09-especificacion.md](09-especificacion.md).

| Fase | Alcance | Está lista cuando |
|---|---|---|
| Núcleo MVP | Perfil con evidencia, captura/importación de vacantes, scorecard explicable, decisión, adaptación de CV y CRM básico de postulaciones | Se completa el ciclo de una oportunidad real y se ve qué hacer después |
| Siguiente | Importadores oficiales y APIs públicas permitidas, vistas del CRM, recordatorios configurables, comparación de perfil/LinkedIn, ficha de empresa | Se gestiona una búsqueda de varias vacantes sin otra hoja de cálculo |
| Después | Preparación de entrevista y salario, bandeja de agentes, MCP/API con permisos mínimos | La persona prepara entrevistas y recibe propuestas de agentes que aprueba en la app |

**Construido (8 dic 2026):** perfil, carrera, CV general, LinkedIn, vacantes con encaje, CV adaptado, mensajes, CRM de postulaciones, preparación de entrevista, salario, exploración de puestos, mejora de LinkedIn y bandeja de vacantes propuestas por agentes (API local y MCP). Las cinco fases están construidas.

Fuera de alcance por ahora: postulación automática, lectura automatizada de LinkedIn con extensión/agente/navegador, modificación de LinkedIn, cuentas de usuario y nube. Consulta el [challenge actualizado](11-challenge-investigacion.md).

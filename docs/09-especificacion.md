# Especificación funcional

Especificación objetivo basada en lo pedido y el challenge actualizado (2026-12-08). El CRM de vacantes y postulaciones es parte del núcleo del producto junto con el perfil y el CV. Recomendaciones temporales y salariales no son reglas del sistema hasta validarlas con la persona o una fuente fiable.

## A. Perfil y carrera (sirve aunque no se esté buscando trabajo)

1. **Crear persona** y elegir idiomas, mercado y disponibilidad.
2. **Cargar datos:** CV actual, archivo ZIP de datos de LinkedIn, texto que la persona pega manualmente o entrevista guiada. El prototipo admite PDF, DOCX, TXT, MD, CSV y ZIP; el lector ZIP selecciona archivos de perfil permitidos y omite mensajes/contactos. La cobertura de exportaciones reales debe validarse. Ver [07-linkedin.md](07-linkedin.md).
3. **Validar:** la app muestra lo que entendió, marca contradicciones y pregunta lo que falta.
4. **Perfil actual:** rol y nivel que la evidencia respalda hoy, por ejemplo "Senior Software Engineer, con evidencia parcial de arquitectura".
5. **Objetivos:** uno o varios, elegidos por la persona, por ejemplo "Engineering Manager".
6. **Mapa de puestos:**

| Grupo | Significado |
|---|---|
| Listo ahora | La evidencia cubre lo esencial |
| Alcanzable | Faltan pocas cosas o hay que demostrarlas mejor |
| Puente | Da la experiencia que falta para el objetivo |
| A futuro | Faltan requisitos importantes |

7. **Explorar puestos** (construido): con el perfil, la IA propone 8 a 12 puestos distintos del título y los objetivos (establecidos, en crecimiento o emergentes), con nombres alternativos, evidencia, brechas, palabras para buscar y una frase de presentación. La persona puede pedir que valide uno concreto y abrir la búsqueda en LinkedIn o Google. Las tendencias vienen de la IA y se confirman con búsquedas reales.
8. **Plan de mejora:** brecha, por qué importa, acción, evidencia que la cerraría y plazo. Distingue *falta experiencia*, *falta título o certificación* y *la tiene, pero no está escrita*. Un título solo se recomienda si aparece en vacantes reales del objetivo, no por costumbre.

Ejemplo, de Senior a Director: no postular masivamente a Director; buscar Tech Lead o Engineering Manager, y empezar hoy con mentoría, entrevistas a candidatos y un presupuesto o proyecto a cargo.

## B. Vacante

**Construido:** 1, 3, 4 y 5; de 2, el aviso de ubicación y los requisitos sin evidencia. **Pendiente:** duplicados, fecha límite, 6 y 7. El análisis usa cuatro estados (`meets`, `partial`, `missing`, `unknown`), que la interfaz muestra como *Con evidencia*, *Parcial*, *No aparece* y *Por confirmar*. Los tipos `responsabilidad`, `logística` y `ambiguo` y la corrección del criterio por la persona quedan pendientes.

1. **Capturar** y guardar el texto original, porque las vacantes desaparecen.
2. **Avisos previos:** duplicado probable, anuncio cerrado/fecha límite explícita, ubicación o permiso por confirmar, requisito obligatorio que no aparece cubierto. Un aviso informa; no bloquea aplicar.
3. **Encaje** con evidencia y recomendación. La persona decide.
4. **CV adaptado, revisable:** vista lado a lado del CV general y el adaptado. Cada cambio muestra motivo, requisito que atiende y evidencia, y se puede aceptar, editar o rechazar. Después se exporta.
5. **Qué escribir:** mensaje para el reclutador, carta y respuestas del formulario.
6. **Entrevista** (construido): además, después de la entrevista se pega o sube la transcripción (.txt, .vtt, .srt, .docx, .pdf) y la IA da resumen, preguntas y cómo se respondieron, qué mejorar con una mejor respuesta, próximos pasos, lo aprendido, lo dicho de salario y un correo de agradecimiento; el resumen se puede agregar a los apuntes. Antes: preguntas probables según etapa y nivel, historias armadas solo con evidencia, práctica con retroalimentación sin puntajes, preguntas para hacerle a la empresa, temas para repasar y notas.
7. **Salario** (sección D).

Ningún CV garantiza pasar el filtro. Se reducen las causas evitables.

Cada captura de vacante conserva URL/fuente, fecha de captura y original. Fechas relativas y conteos de solicitantes se guardan como observaciones tal como se ven, con etiqueta, hora y superficie/plan; no son prueba de vigencia ni de competitividad. Un conteo no se usa como veto. La persona puede abrir ficha de empresa con enlaces a fuentes externas fechadas; la app muestra señales y límites, no certifica que la empresa sea legítima. Ver [07-linkedin.md](07-linkedin.md) y [11-challenge-investigacion.md](11-challenge-investigacion.md).

### Análisis de la vacante

El agente trabaja como un **gerente de contratación que estructura requisitos**, no como representante real del empleador. Para cada criterio almacena: frase original, tipo (`obligatorio`, `preferido`, `responsabilidad`, `logística`, `ambiguo`), si está explícito o inferido, importancia indicada por la persona, estado de evidencia (`directa`, `parcial`, `no aparece`, `contradicción`, `por confirmar`), citas/IDs de evidencia y pregunta sugerida. Mostrar los requisitos y el razonamiento juntos.

La salida resume fortalezas, dudas, brechas, preguntas para el reclutador y acciones para mejorar candidatura. No asigna pesos por defecto, nota global ni probabilidad de entrevista. `No aparece` quiere decir que no está en la información aportada; nunca “no sabe”. No descarta automáticamente y no hace postulaciones. Ver [revisión de CV/scorecard](04-revisiones-cv.md).

**Listo cuando:** la persona puede abrir el criterio, ver dónde aparece en la vacante, seguir la referencia a la evidencia del perfil, corregir el tipo/interpretación y aprobar o descartar una recomendación.

## C. CRM de postulaciones

**Construido:** vistas de lista, tablero y asistente; proceso armable en cualquier momento (plantilla "Aún no lo sé", botones para agregar pasos típicos y armado con IA a partir de lo que le dijeron, sin tocar los pasos ya vividos); cancelar una vacante sin borrarla (queda como Cerrada · Cancelada y se puede reabrir); "Qué hacer hoy" en Inicio, registro de envío (fecha y hora, canal, CV enviado), cuatro plantillas de pasos editables por postulación, próximo paso con fecha, historial, contactos, leer correo y redactar correo con IA, cierre con motivo y reapertura, y espera por empresa. **Pendiente:** calendario, duplicados y avisos con la app cerrada.

**Decisión pendiente de confirmar (8 dic 2026):** la persona pidió que un rechazo muy rápido se pueda leer como probable filtro automático; la revisión externa pide no usar la velocidad como diagnóstico. Se implementó un punto medio: si el rechazo llega en menos de 24 horas, la app lo muestra como **pista** para revisar primero las preguntas del formulario y aclara que no es diagnóstico. La espera para volver a aplicar no tiene valor por defecto: se guarda solo si la indicó la empresa o la decide la persona (con atajos de 3, 6 y 12 meses). El seguimiento sugerido usa los días de Ajustes (7 por defecto, 0 lo apaga) y se presenta como sugerencia.

**Vistas:** tablero, lista, calendario y "Qué hacer hoy".

**Ficha:** vacante original, encaje, CV enviado, cambios, correos, contactos, entrevistas, notas, salario, recordatorios e historial.

La ficha separa `oportunidad guardada` de `postulación enviada`: no registrar como aplicada solo por guardar un anuncio. Cada postulación tiene fecha/canal, estado actual, CV y respuestas efectivamente enviadas (si la persona las guarda), eventos con fecha y próximo paso opcional. Duplicados de título/empresa/URL se marcan para revisión; no fusionar dos anuncios automáticamente.

### Pasos configurables

Cada postulación copia una plantilla y luego se edita sola: agregar, renombrar, ordenar u omitir pasos sin afectar a las demás.

| Plantilla | Pasos |
|---|---|
| General | Enviada → Contacto → Entrevista HR → Entrevista 1 → Oferta |
| Técnica | Enviada → HR → Prueba técnica → Entrevista técnica → Manager → Oferta |
| Call center | Enviada → Prueba de inglés → Entrevista → Oferta |
| Gerencia | Contacto → HR → Panel → Caso de negocio → Dirección → Oferta |

Cada paso pertenece a una categoría fija (`preparación`, `enviada`, `en proceso`, `oferta`, `cerrada`). Así las métricas funcionan aunque los nombres cambien.

### Recordatorios

| Situación | Valor inicial |
|---|---|
| Siguiente paso | Fecha que acuerda la persona o que informó la empresa |
| Seguimiento sugerido | Editable; dejar claro que es una sugerencia, no una norma de contratación |
| Cerrar una oportunidad | Solo si la persona la cierra o la fuente confirma cierre |

Cada recordatorio guarda su fuente y se puede cambiar o borrar. Cada aviso trae el correo redactado para revisar y copiar. Se muestran al abrir la app; avisar con la app cerrada queda para después.

### Volver a aplicar

Solo se registra espera si la comunicó la empresa o la define la persona. Guardar duración/fecha, alcance (puesto o empresa) y fuente; si no hay dato explícito, no inventar una espera.

Es una advertencia con opción de continuar, nunca un bloqueo. No establecer una duración por defecto a partir de anécdotas o políticas de otras empresas.

### Análisis de un rechazo

Se guardan hora y zona horaria cuando se conocen, etapa, fuente y texto del rechazo. El tiempo es un dato para ordenar el historial, **no una señal diagnóstica**. No clasificar un rechazo como automático/humano por su velocidad ni atribuirlo al CV o a una respuesta sin feedback explícito.

**Leer el mensaje:** separar lo que dice literalmente, el significado incierto y lo que no se puede saber. No atribuir un motivo a frases estándar como "elegimos a alguien más alineado".

**Pedir feedback:** redacta el correo según la etapa. Vale más la pena si hubo entrevista; se hace una pregunta concreta y sin discutir la decisión.

**Aprender:** lo que se repite en varias postulaciones genera una sugerencia para el perfil. Un caso aislado solo queda anotado.

## D. Salario

**Ubicación:** Carrera → Salario. Además del guion, la IA dice si el perfil respalda el salario buscado, qué falta para alcanzarlo y 3 a 6 argumentos para venderse, cada uno con evidencia.

**Construido:** página Salario con mínimo, objetivo y cifra inicial (moneda, período y bruto/neto), referencias con fuente, fecha, puesto y lugar, búsquedas que abre la persona, gráfico de rangos que solo compara lo comparable (misma moneda y bruto/neto; convierte mensual y anual) y guion por momento. Cada vacante guarda el rango que dijo la empresa y la oferta.

La persona puede guardar su **mínimo aceptable**, **objetivo** y cifra inicial con moneda, período, bruto/neto, modalidad, jornada, ubicación y fecha. La IA puede comparar ofertas y ayudar a redactar cómo hablar de expectativas, pero no inventa ni promete un rango de mercado. Toda referencia externa requiere enlace, fecha, territorio, puesto/nivel y tipo de compensación; separar salario base de compensación total y empleado de contratista.

| Fuente, en orden | Cómo entra |
|---|---|
| Rango en la vacante o dicho por el reclutador | Se extrae o se anota |
| Datos propios de otros procesos | CRM |
| Encuestas y guías salariales públicas | Enlace y fecha |
| Fuentes públicas o propias | Enlace, fecha, población/puesto, territorio y metodología; la persona anota o importa solo si existe API y permiso adecuados |

No se incluyen cifras estáticas de fuentes secundarias en esta especificación: cambian y sus métodos pueden no coincidir con el caso de la persona. No promediar bases, compensación total, jornadas o modalidades incomparables; si faltan datos, decirlo.

## F. Asistente de vacantes

**Construido:** chat en Vacantes (sobre todas) y en cada vacante (sobre esa). Recibe un resumen de vacantes, postulaciones, análisis, entrevistas y perfil sin datos de contacto; guarda la conversación en `chats/`; solo aconseja. Requiere una IA conectada en modo directo.

## E. Bandeja de vacantes

**Construido:** API local con clave, servidor MCP con `proponer_vacante` y `ver_propuesta`, bandeja con Nuevas, Después y Resueltas, aviso de duplicados y número de nuevas en el menú.

Otros agentes pueden **proponer** vacantes por API local o MCP. Llegan a una bandeja donde la persona elige *me interesa*, *después* o *descartar*. Nada entra al CRM ni se envía sin esa decisión.

## G. Mejorar el perfil (construido)
- **Coach de logros** (Perfil → cada puesto → *Mejorar logros con IA*): conversación de una pregunta a la vez (qué mejoró, para quién, cuánto, antes y después). Ayuda a estimar cifras con honestidad (rangos, "aprox.", cálculos simples) y marca las estimadas. Propone viñetas que se agregan al puesto con un toque. Requiere una IA conectada.
- **Banco de historias** (Perfil): historias en formato situación, tarea, acción y resultado; se guardan también desde la preparación de entrevistas y la IA las usa al preparar la siguiente.
- **Temas de mejora** (Carrera → Objetivo): lo que la persona decide trabajar, guardado desde el análisis de carrera, la práctica de respuestas, el análisis de una entrevista o a mano, con estado pendiente, trabajando o logrado.

## H. Simulacro de entrevista (construido)
En Vacante → Entrevista, después de preparar las preguntas. Configurable para controlar el gasto:
- **Modo:** texto, o voz (el navegador lee la pregunta y transcribe la respuesta con su reconocimiento de voz; en Chrome lo procesa Google). Sin reconocimiento disponible, se ofrece el modo texto.
- **Retroalimentación:** al final (una sola consulta, recomendado), en cada respuesta (una por respuesta) o sin IA.
- **Preguntas:** 3, 5, 8 o todas, tomadas de la preparación (sin costo de IA), en orden aleatorio; cronómetro con aviso pasados 2,5 minutos.
- Cada simulacro queda guardado con respuestas, tiempos y evaluación (general, por pregunta y las 3 cosas a practicar). Sin puntajes.

## I. Calendario (construido)
Página Calendario: vista de mes y agenda con entrevistas (eventos del historial con hora), próximos pasos con fecha, seguimientos sugeridos (días de Ajustes) y fin de esperas por empresa. *Agendar* agrega una entrevista o un próximo paso a una postulación abierta. Se descarga como .ics (todo o un evento) para Google Calendar, Outlook o Apple; es una copia, no una sincronización.

## J. Análisis (construido)
Página Análisis, con cuatro pestañas:
- **Métricas:** cifras principales (enviadas, con respuesta, llegan a entrevista, mediana de días hasta la primera respuesta), embudo de etapas, respuesta por canal, cómo se cerraron y postulaciones por semana. Barras de un solo color con el valor al final y vista de tabla; con menos de 10 postulaciones avisa que los porcentajes describen y no prueban.
- **Patrones:** la IA revisa los procesos (etapa, canal, horas hasta el cierre, requisitos que no aparecen, lo que salió en entrevistas) y separa lo que se repite (con confianza baja, media o alta) de lo que no se puede concluir.
- **Correos:** pegar uno o varios correos; la IA los asocia a cada postulación y propone avanzar, cerrar o solo guardar; la persona confirma. *Buscar en mi correo* (beta, sin probar con un correo real) usa Claude Code con su conector de Gmail u Outlook y permisos solo de lectura.
- **Ofertas:** cada oferta con salario, beneficios, modalidad, fecha para responder, notas y calificación personal de 0 a 5 por criterio (salario, beneficios, crecimiento, modalidad, equipo, estabilidad) con su promedio; la IA agrega pros, contras y preguntas, sin decidir.

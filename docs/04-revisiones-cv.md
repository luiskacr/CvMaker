# Revisiones del CV

El resultado es una lista de problemas con evidencia, no un "92% ATS".

## 1. Verificables por código

**Archivo**
- [ ] El texto se extrae del PDF y DOCX finales en el orden correcto.
- [ ] Nombre, correo, teléfono, empresas, cargos y fechas aparecen en el texto extraído.
- [ ] Una columna, sin tablas, cuadros de texto ni información en imágenes.
- [ ] Contacto en el cuerpo, no en el encabezado del documento.
- [ ] Menos de 2,5 MB, sin contraseña ni texto oculto.

**Contenido**
- [ ] Secciones con nombres habituales: Experiencia, Educación, Habilidades.
- [ ] Fechas con formato consistente y sin contradicciones.
- [ ] Cada frase tiene al menos un ID de evidencia válido.
- [ ] Las cifras, fechas, cargos y tecnologías existen en la evidencia citada.
- [ ] Longitud dentro del límite elegido (inicialmente, 1–2 páginas).

**Vacante**
- [ ] Cobertura de requisitos excluyentes y deseables, por separado.
- [ ] Sinónimos y siglas contemplados (`JS` / `JavaScript`).
- [ ] Idioma igual al de la vacante, salvo indicación contraria.

## 2. Revisadas por IA

- ¿Se entiende en pocos segundos qué rol busca y por qué encaja?
- ¿Lo más relevante está en el primer tercio?
- ¿Cada requisito importante tiene contexto de uso, no solo una mención?
- ¿Los logros muestran alcance y resultado?
- ¿La reformulación exagera la evidencia?
- ¿Hay frases genéricas, repetidas o ajenas a la voz de la persona?
- ¿Qué preguntaría un entrevistador escéptico?

### Revisión de ajuste al puesto (scorecard explicable)

El agente adopta la perspectiva de un gerente de contratación que compara evidencia con requisitos relacionados al rol; no intenta predecir una decisión real. Primero divide los requisitos en excluyentes, importantes y deseables, conserva la frase de origen de la vacante y marca inferencias. Después registra por criterio:

| Campo | Valores / regla |
|---|---|
| Estado de evidencia | `fuerte`, `parcial`, `no encontrada en el material`, `contradictoria`, `no aplica` |
| Ancla opcional | Si se usa 0–3, cada nivel se explica para ese criterio. En MVP no se promedian criterios ni se genera una nota global. |
| Procedencia | ID de hecho, fragmento, contexto/cargo, fecha y confirmación de la persona |
| Confianza | Explicación concreta de ambigüedad, no solo decimal |
| Acción | Editar CV con evidencia, preguntar a la persona, preparar ejemplo o aceptar brecha |

No hay pesos universales. Requisitos logísticos (permiso, ubicación, horario) se muestran aparte de la evaluación profesional. `No encontrada` significa que los datos importados no muestran la capacidad, no que la persona no la tenga. No mostrar probabilidades de entrevista/contratación ni vender el resultado como ATS score. Requisitos y evaluación pueden estar sesgados o mal interpretados; pedir revisión humana. Las propuestas no fabrican títulos, empresas, seniority, cifras, responsabilidades o habilidades.

Para cada criterio importante, el resumen incluye qué evidencia convencería a una persona evaluadora y qué entrevista/proyecto podría aclararla. Esta estructura toma como referencia prácticas de análisis del trabajo y rúbricas consistentes (ver [OPM: entrevistas estructuradas](https://www.opm.gov/policy-data-oversight/assessment-and-selection/other-assessment-methods/structured-interviews)); no afirma que la rúbrica de CvMaker esté validada.

Un ID válido no garantiza que la frase sea fiel. Por eso se muestran juntas la evidencia y la frase.

## 3. Aprobación humana

- [ ] Todo es cierto y puedo explicarlo en una entrevista.
- [ ] Coincide con mi LinkedIn.
- [ ] Revisé las preguntas excluyentes del formulario.
- [ ] Revisé criterios, pesos y evidencia de la recomendación de ajuste; corregí lo que no aplica a mi caso.

## Ejemplo

| | Texto |
|---|---|
| Evidencia `exp-02.b3` | "Pasé los reportes a una cola porque la página se caía. Antes tardaba como 40 s, ahora responde al toque." |
| Aceptable | "Moví la generación de reportes a una cola asíncrona, eliminando esperas de unos 40 s en la interfaz." |
| Rechazada | "Lideré la migración a microservicios, mejorando el rendimiento 95%." Inventa liderazgo, arquitectura y cifra. |

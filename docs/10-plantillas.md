# Plantillas y editor

## Clasificación

No encontramos un ranking confiable de plantillas más usadas ni más aceptadas. Las pruebas publicadas son de vendedores y se contradicen: una de Enhancv da [98% a dos columnas y 95% a una](https://enhancv.com/blog/two-column-resume-ats-test/); otra, con un lector simulado, [solo penaliza dos columnas](https://atsverification.com/blog/ats-parsing-benchmark-2026/). Una columna es la opción prudente.

| Plantilla | Intención visual | Para probar con |
|---|---|---|
| Máxima compatibilidad | Una columna, secciones claras | Portales y envío general |
| Harvard | Académica sobria | Corporativo y consultoría |
| Clásica cronológica | Lectura cronológica | Uso general |
| Tech compacta | Dar espacio a competencias técnicas | Ingeniería y software |
| Moderna | Jerarquía visual actual | Producto, marketing y startups |
| Híbrida | Resaltar competencias junto a experiencia | Cambio de carrera o regreso |
| Ejecutiva | Priorizar alcance y liderazgo | Manager y gerencia |
| Primer empleo | Resaltar estudios, proyectos y prácticas | Prácticas y primera experiencia |
| Europea | Variante de idioma/página | Oportunidades donde la persona elija A4 |
| Dos columnas | Variante visual | Comparar lectura en pantalla y extracción |

Las intenciones son hipótesis de diseño, no recomendación de mercado ni clasificación ATS. Los diseños son propios: "Harvard" se inspira en el estilo de la [plantilla de Harvard](https://careerservices.fas.harvard.edu/resources/bullet-point-resume-template/) y no es archivo oficial; igual con "Tech" y "Europea". Todas conservan la experiencia cronológica.

## Qué se comprueba

La suite de pruebas del repositorio contiene casos que generan PDF y DOCX de las plantillas, extraen el texto y verifican contenido/orden. Esto mide nuestra extracción, **no un ATS real, no tasa de entrevistas y no compatibilidad universal**. El 8 de diciembre de 2026 se ejecutó: las 10 plantillas pasan con un CV ficticio. La misma validación debe ocurrir con cada descarga.

## Confianza de la investigación

No se encontró un ranking independiente y robusto de plantillas por aceptación. Los resultados citados arriba son pruebas o comparativas de proveedores/simuladores con metodologías distintas y no deben convertirse en afirmaciones generales. Una columna y orden cronológico son una opción de compatibilidad prudente, no garantía. El roadmap recomienda empezar con pocas plantillas legibles y medir extracción real del archivo propio; ver [11-challenge-investigacion.md](11-challenge-investigacion.md).

## Editor

- Se escribe directo sobre la hoja. `Enter` crea otra viñeta; `Retroceso` en una vacía la elimina.
- **Vista final** muestra el PDF real, con sus saltos de página.
- La galería muestra cada plantilla con el CV real. La hoja se ajusta al ancho disponible.
- El CV se guarda aparte del perfil: editarlo no cambia el perfil.
- Cada vacante tiene su CV adaptado, aparte del general. Los cambios de la IA aceptados quedan en la pestaña *Cambios* y se pueden revertir.
- En Word, "Dos columnas" se exporta en una sola.

## Biblioteca y versiones
- **CV y cartas** guarda varios documentos (por idioma, rol o empresa). El CV general pasó a ser el documento "General".
- Cada documento tiene historial al estilo git: se guarda solo mientras se edita; *Guardar versión* crea una foto con mensaje (como un commit) y cada descarga crea una automáticamente, así se sabe qué versión se envió.
- **Crear rama** copia un documento con su propio historial y recuerda de dónde salió (ej. "Arquitecto" → "Arquitecto_to_IBM"). El CV adaptado de una vacante puede partir de cualquier CV de la biblioteca y guardarse en ella.
- **Comparar** muestra, fila por fila, qué cambió, qué se agregó y qué se quitó entre dos versiones o dos documentos. **Restaurar** guarda antes lo actual: no se pierde nada.
- **Prueba de lectura (ATS):** genera el PDF, extrae el texto y verifica nombre, correo, teléfono, secciones, rangos de fechas y puestos; muestra el texto tal como lo lee el sistema. Es una simulación propia.

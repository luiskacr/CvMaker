# Decisiones de producto y temas por validar

Revisado el **8 de diciembre de 2026**. Este archivo resume acuerdos/supuestos que deben acompañar el desarrollo; la investigación y sus límites están en [11-challenge-investigacion.md](11-challenge-investigacion.md).

## Objetivo acordado

La app ayuda a manejar la búsqueda de empleo como CRM: oportunidades, análisis, solicitudes, seguimiento y entrevistas. El perfil y el CV son la base de evidencia para decidir y presentar la candidatura. La persona conserva la decisión final y hace la postulación.

| Tema | Dirección actual |
|---|---|
| Uso inicial | Local/personal; posible compartir una copia con amistades, sin perfiles compartidos por defecto |
| Mercado base | Costa Rica; aceptar objetivos y vacantes internacionales, comprobados por país y empresa |
| Tipos de puesto | Call center/servicio, entry level, técnico, corporativo, manager y gerencia; el scorecard depende del anuncio concreto |
| Estado de desarrollo | Fases 1 a 5 construidas; falta validarlas con uso real |
| LinkedIn | Solo datos del perfil propio aportados por el usuario: exportación oficial, PDF si disponible, o selección/copia/pegado manual. No instrumentar página ni sesión |
| IA | Proveedor intercambiable y sin claves: conexión directa con el programa instalado (Claude Code, Codex, Antigravity/Gemini, Grok, Ollama, LM Studio), agente en la carpeta o copiar y pegar. Salida validada y propuesta revisable. MCP/API de bandeja construida |
| Idiomas | UI y CV configurables por persona; traducción no aumenta nivel ni altera hechos |
| Exportación | PDF/DOCX; extraer el resultado para revisar lectura, sin prometer compatibilidad ATS universal |
| CRM | Oportunidades y postulaciones conectadas a evidencia, CV final, etapa, fuente, fecha y siguiente paso |
| Publicación/envío | No enviar CV, correo o mensaje ni editar LinkedIn desde la app |
| Datos | Archivos locales por perfil; no compartir `data/`; nube/API solo tras mostrar qué datos salen y con consentimiento |
| Diseño | Estilo Notion/shadcn con reglas en [12-diseno.md](12-diseno.md) |
| Plantillas | Hay diez opciones en el código actual; mantenerlas mientras se valida uso y lectura, sin asegurar que estén aceptadas por ATS |

## Aún es hipótesis

- Si el uso con agentes en carpeta será simple para personas que no trabajan en tecnología.
- Si una app local de una sola persona es suficiente o amistades necesitan perfiles aislados en la misma instalación.
- Qué vistas/recordatorios del CRM son indispensables para cerrar el ciclo de una oportunidad.
- Qué fuentes salariales son comparables por puesto/modalidad/mercado y qué tan confiables son.
- Qué roles, fuentes de vacantes y mercados se priorizarán después de Costa Rica.
- Si la escala cualitativa por criterio mejora decisiones; no fijar pesos ni puntuación agregada hasta validarla.

## Decisiones técnicas que requieren revisión al implementar

1. Modelos versionados para hechos/evidencia, snapshot de vacante, empresa, postulación y eventos.
2. Cómo conservar el original del anuncio con privacidad y tamaño razonable; guardar fuente/hash/fecha y permitir borrar.
3. Importación de exportación LinkedIn: archivos aceptados exactos, preview, duplicados y eliminación. El código actual allowlistea algunos CSV; revisar contra exportaciones reales antes de declarar cobertura completa.
4. Qué operaciones externas se expondrán por API/MCP y cómo se autoriza cada perfil/acción.
5. Política de retención de CVs, exportaciones, prompts y logs sin guardar el contenido personal en registros técnicos.

## Validación con usuarios

Usar perfiles y vacantes ficticios o anonimizados. Probar si la persona puede:

1. importar y corregir su perfil sin perder procedencia;
2. capturar una vacante y localizar requisitos/fechas inciertas;
3. entender por qué hay ajuste, brecha o dato desconocido;
4. guardar la postulación, el CV exacto y el siguiente paso;
5. identificar qué recomendación es de IA y qué hecho confirmó ella.

Registrar confusiones y tareas fallidas, no solo si la persona “le gusta” el diseño. No usar rechazos reales como prueba causal de calidad.

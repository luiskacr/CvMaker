# CvMaker: documentación

App local para mantener un perfil profesional, adaptar el CV a cada vacante, controlar postulaciones y preparar entrevistas con ayuda de IA.

**Estado (2026-12-08, noche):** construidos perfil, carrera, CV general, LinkedIn y vacantes (encaje con evidencia, CV adaptado o traducido y mensajes), con la interfaz de [12-diseno.md](12-diseno.md). También está el CRM: registro de la postulación enviada, pasos editables, próximo paso, historial, contactos, lectura y redacción de correos, cierre con motivo, espera por empresa, tablero y "Qué hacer hoy". Y la fase 4: preparación de entrevista por vacante (preguntas según etapa y nivel, historias con evidencia, práctica con retroalimentación, preguntas para la empresa) y página de salario (expectativa, referencias con fuente, gráfico de rangos comparables y guion). Carrera reúne objetivo, **exploración de puestos** (otros títulos donde encaja el perfil, incluidos los emergentes) y **mejora de LinkedIn**. La fase 5 agrega la **Bandeja**: otros agentes proponen vacantes por API local o MCP y la persona decide. Las tareas de IA corren directo con el programa instalado (sin claves), todo resultado se puede ajustar con indicaciones, Vacantes tiene un asistente de chat y Salario está dentro de Carrera. Pasan 24 pruebas automáticas, seis recorridos en Chrome, una prueba del servidor MCP y una prueba real con Claude Code; los otros programas no se probaron con el programa real. El [challenge e investigación](11-challenge-investigacion.md) y la [especificación funcional](09-especificacion.md) orientan los siguientes desarrollos.

| Documento | Contenido |
|---|---|
| [01-vision.md](01-vision.md) | Qué hace el producto, reglas y fases |
| [02-ats-y-descartes.md](02-ats-y-descartes.md) | Cómo funciona un ATS, por qué descartan y cómo responder |
| [03-software-similar.md](03-software-similar.md) | Herramientas existentes: usar, extender o construir |
| [04-revisiones-cv.md](04-revisiones-cv.md) | Revisiones que la app hará a cada CV |
| [05-arquitectura.md](05-arquitectura.md) | Propuesta técnica, datos, IA y seguridad |
| [06-preguntas-abiertas.md](06-preguntas-abiertas.md) | Decisiones tomadas y pendientes |
| [07-linkedin.md](07-linkedin.md) | Importar y mejorar el perfil propio |
| [08-mercados.md](08-mercados.md) | Costa Rica, EE. UU., Europa y niveles de puesto |
| [09-especificacion.md](09-especificacion.md) | Funciones: carrera, vacantes, CRM, rechazos, salario y bandeja |
| [10-plantillas.md](10-plantillas.md) | Plantillas, editor y pruebas de lectura |
| [11-challenge-investigacion.md](11-challenge-investigacion.md) | Challenge de producto, investigación actualizada, límites de captura, scorecard, riesgos y roadmap |
| [12-diseno.md](12-diseno.md) | Reglas de interfaz, componentes, patrones y gráficos para nuevas funciones |
| [13-plan-siguiente.md](13-plan-siguiente.md) | Plan del paso en curso |
| [14-futuro.md](14-futuro.md) | Ideas aprobadas para después (reputación de empresas, contactos, seguridad antes de 1.0) |
| [15-donde-buscar.md](15-donde-buscar.md) | Sitios por país, páginas de empleo de empresas y cómo se leen |
| [16-escritorio.md](16-escritorio.md) | App de escritorio: instalar, datos, avisos, generar instaladores |

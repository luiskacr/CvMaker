# LinkedIn: captura, importación y perfil

Revisado el **8 de diciembre de 2026**. Este documento diferencia posibilidad técnica, reglas publicadas por LinkedIn y recomendación de producto. No es asesoría legal.

## Decisión de producto

La captura de una página de LinkedIn mediante una extensión, bookmarklet, script o agente que lea el DOM es técnicamente viable después de una acción del usuario, pero LinkedIn prohíbe expresamente usar software (incluidos plugins, extensiones y scripts) para copiar o raspar sus servicios, perfiles y otros datos, y prohíbe eludir controles. La documentación pública no ofrece una excepción clara para copiar el perfil propio ni para una captura única. Por eso CvMaker **no debe automatizar ni instrumentar LinkedIn** mientras no exista autorización escrita/API aplicable. Abrir una pestaña con la sesión normal no cambia esa regla.

La vía de producto recomendada hoy es importación que la persona inicia y controla: descarga oficial de sus propios datos; subir el PDF de perfil disponible; o pegar texto seleccionado manualmente. La app no lee la otra pestaña, no recibe cookies y no accede a la sesión. El uso interno personal puede tener riesgos legales/contractuales distintos; esta recomendación evita prometer compatibilidad que las fuentes no respaldan.

## Qué permite cada técnica

| Técnica | Capacidad real | Límites y recomendación |
|---|---|---|
| Pestaña abierta por la app + pegado manual | Abre una URL; la persona navega, selecciona y copia | La app web no puede leer el DOM de LinkedIn desde su origen local. Mantener como fallback, pero el texto copiado puede estar incompleto; abrir secciones expandidas y revisar el resultado. Sigue siendo reutilización de contenido sujeto a los términos de LinkedIn. |
| Extensión con `activeTab` + content script | Tras pulsar la extensión, puede leer el DOM visible de la pestaña otorgada temporalmente; no necesita transferir la contraseña | Buena UX/viabilidad técnica, pero LinkedIn incluye explícitamente extensiones/plugins usados para copiar en su prohibición publicada. No implementar para LinkedIn sin permiso escrito. En otros sitios compatibles, pedir acceso solo al host activo, mostrar vista previa y transmitir únicamente tras aprobación. [Chrome: activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab), [content scripts](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts). |
| Bookmarklet | JavaScript ejecutado en la pestaña actual, normalmente con acceso al DOM de esa página | Frágil ante rediseños, páginas dinámicas y límites de CSP; LinkedIn puede bloquear `javascript:` por `script-src`. Sigue siendo software que copia el servicio, así que no es una alternativa compatible por cambiar su forma. [MDN: javascript URLs/CSP](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Schemes/javascript). |
| Playwright/Selenium con navegador controlado | Abre Chromium/Chrome, navega, automatiza DOM y puede conservar estado autenticado en un perfil/contexto | Reutilizar estado implica cookies/tokens capaces de suplantar la sesión; no compartirlos, subirlos a IA ni versionarlos. Un navegador automatizado sigue siendo automatización y no debe usarse para LinkedIn. Playwright documenta el riesgo de los archivos de estado. [Playwright: authentication](https://playwright.dev/docs/auth). |
| Python/Scrapy/HTTP | Descarga URLs mediante solicitudes y parsea respuestas; funciona bien en sitios públicos cuya reutilización está permitida | No hereda mágicamente la sesión del navegador. Replicar la sesión requeriría exportar/usar cookies o tokens, con riesgo de cuenta y seguridad; no hacerlo. Scrapy está pensado para crawling, no para capturar una vista autenticada interactiva. [Scrapy: spiders](https://docs.scrapy.org/en/latest/topics/spiders.html). |
| Exportación oficial de datos | Archivo entregado por LinkedIn desde los controles de cuenta | Preferida para el perfil propio. Solicitar solo categorías necesarias; excluir mensajes/contactos ajenos si no son necesarios. La disponibilidad, formato y demora pueden cambiar. [Ayuda: descargar datos](https://www.linkedin.com/help/linkedin/answer/a1339364/downloading-your-account-data). |

### Sesión, cookies, CORS y CSP

- **Sesión autenticada:** normalmente el navegador mantiene cookies y otros tokens asociados al perfil del navegador. Una pestaña nueva del mismo navegador puede ya tener sesión; una instancia nueva de Playwright/Selenium o Python no la tiene salvo que se transfiera estado sensible. No extraer ni copiar cookies.
- **CORS / mismo origen:** bloquea que el JavaScript normal de `http://localhost` lea respuestas o documentos de otro origen como LinkedIn. No es una protección contra lectura local del DOM: un content script con permiso del navegador puede leer el DOM, y una persona puede copiar/pegar. CORS no hace legal o autorizada esa lectura. [MDN: same-origin](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Same-origin_policy), [CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS).
- **CSP:** política publicada por el sitio que puede bloquear scripts inline/bookmarklets y recursos; no es el mismo control que CORS ni una barrera que deba intentarse evadir. La compatibilidad cambia según la página. [MDN: javascript URLs](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Schemes/javascript).
- **Controles anti-automatización:** LinkedIn declara que mejora sus defensas frente a scraping y automatización; una solución que depende de selectores internos, endpoints privados o cookies puede romperse y arriesgar restricciones de cuenta. No diseñar evasión de CAPTCHA, límites, acceso o detección.

## Perfil propio: flujo de importación

1. La persona puede solicitar el archivo oficial de LinkedIn, guardar su propio perfil como PDF si la opción está disponible, o abrir el perfil y copiar manualmente una sección. La app explica qué datos son necesarios y cuáles no.
2. Importa un archivo o pega el contenido en CvMaker. El prototipo existente tiene un lector ZIP que solo selecciona los archivos con nombre base `Profile.csv`, `Positions.csv`, `Education.csv`, `Skills.csv`, `Certifications.csv`, `Languages.csv` y `Projects.csv`, y no lee `Messages.csv` ni `Connections.csv`. Esta allowlist es una protección de minimización, pero el mapeo y cobertura de cada exportación deben validarse antes de prometer importación completa. El original se guarda localmente con su fecha/procedencia; la persona puede excluir o borrar campos.
3. El parser estructura titular, Acerca de, experiencia, educación, aptitudes, licencias, proyectos e idiomas. Cada campo queda como `confirmado`, `no confirmado`, `contradictorio` o `ausente`; conserva fragmento de origen y no completa huecos por inferencia.
4. La persona valida los campos. La IA compara después con el perfil maestro y prepara sugerencias lado a lado, cada una vinculada a evidencia y lista para copiar.
5. La persona edita LinkedIn manualmente. No se publican cambios ni se envían mensajes desde CvMaker.

### Flujo que ya está en el prototipo

La pantalla **Datos** abre `https://www.linkedin.com/in/me/`, indica expandir “Ver más” y seleccionar/copiar, y ofrece el botón **Pegar**. El botón usa la Clipboard API del navegador después del clic del usuario para leer el portapapeles; no ve ni inspecciona la pestaña LinkedIn, no accede a DOM/cookies y no opera la cuenta. Si el navegador bloquea lectura, debe quedar disponible el pegado manual en el campo de texto. La lectura del portapapeles exige contexto seguro y puede depender de gesto/permisos del navegador; [MDN Clipboard API](https://developer.mozilla.org/en-US/docs/Web/API/Clipboard_API). Esto mejora el flujo respecto a copiar/pegar entre ventanas, pero no significa que la app reciba necesariamente el perfil completo ni elimina la ambigüedad de los términos respecto a copiar contenido del servicio.

LinkedIn permite solicitar un archivo desde **Settings & Privacy → Data privacy → Get a copy of your data**. Su ayuda enumera muchas categorías, incluidas mensajes/contactos; CvMaker debe seguir tomando solo los campos de perfil que necesita. La exportación no necesariamente reproduce la presentación pública completa ni todos los datos visibles. LinkedIn dice que la opción **Save to PDF** está solo en escritorio, puede no estar disponible para todos y requiere que perfil e idioma estén en inglés; hay límites para descargas de perfiles de otras personas, por lo que CvMaker solo instruirá sobre el propio perfil. Verificar estos pasos en el momento de implementación. [LinkedIn: descargar datos](https://www.linkedin.com/help/linkedin/answer/a1339364/downloading-your-account-data), [guardar perfil en PDF](https://www.linkedin.com/help/linkedin/answer/a541960).

## Oferta de empleo

La persona puede pegar la descripción completa, URL, fecha de captura y empresa. La app conserva el texto tal como se recibió, lo separa de análisis y lo convierte en requisitos, responsabilidades, ubicación, modalidad, idioma, rango salarial y preguntas de selección. Cada campo lleva fuente y nivel de certeza. Se recomienda guardar también captura/PDF si la persona tiene derecho a conservarlos y una URL directa al anuncio.

**Antigüedad:** guardar `posted_at` solo si aparece explícitamente, más `captured_at`; distinguir “publicada hace X días” de “capturada hace X días”. Un número relativo visible es una observación de ese momento, no prueba de vigencia ni de fecha original. Registrar la fecha límite/estado solo cuando la fuente lo muestre. Evitar calcular probabilidad de contratación con esos datos.

**Solicitantes:** registrar el número tal cual fue observado, fecha, plan/superficie en que apareció y su etiqueta exacta. LinkedIn anuncia Applicant Insights para Premium tras al menos tres solicitantes; es una señal de escala aproximada, no la cantidad de candidatos calificados, postulaciones completas en ATS externos, calidad del proceso o probabilidad individual. LinkedIn indica que para postulaciones dirigidas a un ATS/sitio externo no conserva el registro de quién postuló ni el conteo en Job Analytics. Mostrar “no visible/no comparable” como resultado válido y no recomendar descartar solo por el conteo. [Premium applicant insights](https://www.linkedin.com/help/linkedin/answer/a563146/premium-insights-about-job-applicants-hiring-companies), [flujo de aplicación externo](https://www.linkedin.com/help/recruiter/answer/a408340).

**Empresa y riesgo de fraude:** la app puede preparar una ficha de verificación con enlaces para que la persona consulte:

- sitio oficial y página de carreras; dominio del correo del reclutador y coincidencia del anuncio;
- registro mercantil/razón social cuando sea accesible (en Costa Rica, [Registro Nacional](https://www.rnpdigital.com/)); existencia legal no demuestra solvencia, cultura ni que quien escribe represente a la entidad;
- comunicados corporativos y fuentes periodísticas fiables, y reseñas con fecha/contexto. Las reseñas son anecdóticas, pueden ser manipuladas y no equivalen a reputación verificada;
- señales de fraude: pago anticipado, cheque/equipo con reembolso, pedido prematuro de datos bancarios o documentos, correo personal que suplanta a una empresa, presión extrema, salario desproporcionado o entrevista exclusivamente por mensajería. [FTC: job scams](https://consumer.ftc.gov/consumer-alerts/2025/07/job-scammers-are-looking-hire-you).

No producir un “score de empresa legítima” opaco. Presentar señales por fuente, fecha, concordancia y limitación; si hay indicio grave, recomendar verificar por el canal oficial obtenido independientemente del mensaje.

## Fuentes oficiales y límites

- LinkedIn [prohíbe herramientas de terceros, extensiones y automatización que raspen, copien o modifiquen su servicio](https://www.linkedin.com/help/linkedin/answer/a1341387/prohibited-software-and-extensions) y el [acuerdo de usuario §8.2](https://www.linkedin.com/legal/user-agreement) prohíbe software/scripts para copiar perfiles y datos, así como evadir controles. El texto es amplio: esta documentación no interpreta que copiar manualmente esté expresamente autorizado.
- El acuerdo también limita los deep links a LinkedIn para usos distintos de promover un perfil o grupo. La pantalla actual enlaza directamente a `/in/me/`; aunque es navegación común y no lectura de página, su encaje exacto con esa cláusula no está confirmado. Revisarlo antes de distribuir; alternativa es abrir LinkedIn.com y pedir a la persona que navegue a su perfil.
- La API de LinkedIn no es una API general para importar el perfil personal o las vacantes de cualquier miembro; los productos y permisos están sujetos a aprobación. No prometer acceso API ni inferir que exista un MCP oficial para el caso de uso.
- No se propone extracción de terceros, crawling, uso de endpoints privados, rotación de cuentas/IPs, evasión de CAPTCHA o controles, ni compartición de credenciales.

## Salida de la revisión de perfil

1. Diferencias entre perfil importado y perfil maestro, con evidencia y severidad.
2. Recomendaciones de titular, Acerca de, experiencia y aptitudes adaptadas al objetivo profesional.
3. Para cada propuesta: texto actual, propuesta, requisito/objetivo, evidencia exacta, incertidumbre y acción manual sugerida.
4. Preguntas de seguimiento para completar datos sin inventarlos. Aprobación humana antes de usar cualquier redacción.

## En la app (8 dic 2026)

Está en **Carrera → Mejorar LinkedIn**, en tres pasos:
1. Elegir la copia de LinkedIn (opcional). La app propone la que parece LinkedIn, aunque se haya importado como CV (por ejemplo, el PDF "Guardar en PDF"). Sin copia, los textos se proponen desde el perfil.
2. Pedir las sugerencias: titular, Acerca de, cada experiencia, aptitudes, destacados y una lista de ajustes que no son texto.
3. Copiar cada texto en LinkedIn y marcarlo como hecho; el avance se guarda.

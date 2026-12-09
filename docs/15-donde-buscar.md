# Dónde buscar por país

Investigado el 2026-12-09. La lista vive en `src/lib/markets.ts` y se muestra en **Buscar → Dónde buscar**. Una persona puede elegir varios países o regiones; el primero es el principal (define papel y plantilla del CV).

| País o región | Sitios | Fuentes |
|---|---|---|
| Costa Rica | LinkedIn, Computrabajo, elempleo, TopTrabajos, CINDE Jobs | [TopTrabajos](https://www.toptrabajos.com/cr/empleos?modality=remote), [elempleo](https://www.elempleo.com/cr/ofertas-empleo/), [Expat.com](https://www.expat.com/es/guia/america-central/costa-rica/20444-trabajo-en-costa-rica.html), [CINDE Jobs](https://cindejobs.com/en) |
| Estados Unidos | LinkedIn, Indeed, Dice, Built In, Wellfound, USAJOBS | [Money.com](https://money.com/best-job-search-sites/), [Workable](https://resources.workable.com/tutorial/job-sites-in-usa), [AutoApplyMax](https://www.autoapplymax.com/blog/best-job-search-sites-usa-canada-2026) |
| Canadá | Job Bank, LinkedIn, Indeed, Wellfound | [Robert Half](https://www.roberthalf.com/ca/en/insights/research/best-job-sites-in-canada) |
| Alemania | StepStone, WeAreDevelopers, XING, LinkedIn | [JOIN](https://join.com/en/blog/german-job-sites), [WeAreDevelopers](https://www.wearedevelopers.com/magazine/368-top-best-job-search-websites.md) |
| España | InfoJobs, Tecnoempleo, LinkedIn | [Jobrise](https://jobrise.io/en/blog/best-job-boards-european-job-seekers-2026/) |
| Reino Unido | Reed, Totaljobs, CWJobs, LinkedIn | [Jobrise](https://jobrise.io/en/blog/best-job-boards-european-job-seekers-2026/) |
| Países Bajos | Nationale Vacaturebank, Werk.nl, LinkedIn (las fuentes no coinciden en cuál es la mayor) | [JOIN](https://join.com/en/job-boards/guides/best-job-sites-in-netherlands), [Manatal](https://www.manatal.com/blog/job-posting-site-netherlands) |
| Remoto | We Work Remotely, Remote OK, Wellfound; Torre y Get on Board para Latinoamérica | [Built In](https://builtin.com/articles/platforms-for-hiring-remote-international-talent), [Ryz Labs](https://learn.ryzlabs.com/tech-hiring/best-job-boards-for-finding-latam-tech-talent) |

**Sin verificar** en esta investigación (conocidos, marcados así en la app): México y Colombia (OCC Mundial, Computrabajo, elempleo), Indeed en España y México, EURES, Remotive, Himalayas, Torre, Get on Board.

**Límites:** casi todas las fuentes son guías comerciales; no hay un ranking independiente. Los botones "Buscar" abren LinkedIn con las palabras y el país, y para los demás sitios una búsqueda de Google limitada a ese sitio (`site:`), que funciona aunque cambien sus enlaces.

## Páginas de empleo de empresas
Muchas empresas publican en su propia página (por ejemplo, [Walmart en SmartRecruiters](https://careers.smartrecruiters.com/WalmartInc/walmart-technology)). **Buscar → Empresas** las revisa cada día:

| Plataforma | Cómo se lee |
|---|---|
| SmartRecruiters | API pública de publicaciones, filtrada por país (verificado el 2026-12-09 con Walmart: 33 vacantes en Costa Rica) |
| Greenhouse, Lever, Ashby | APIs públicas de cada una |
| Otras páginas | Enlaces que parecen vacantes (detección simple) |
| LinkedIn, Indeed, Glassdoor | No se leen: sus condiciones lo prohíben |

Una vacante individual también se puede traer por enlace (Vacantes → Agregar → Traer desde el enlace): API pública si existe; si no, los datos estructurados `JobPosting` de la página; si no, su texto. No se leen direcciones locales.

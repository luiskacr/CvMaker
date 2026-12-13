# Diseño

Reglas para toda pantalla nueva. Aplicadas en la versión del 8 de diciembre de 2026. Estilo: **ordenado como Notion, con componentes al estilo de shadcn/ui**. Si una función no cabe en estas reglas, se actualiza este documento antes de programarla.

## 1. Revisión de la primera versión (2026-12-08)

| Problema | Efecto | Cambio |
|---|---|---|
| Pestañas sin orden ni progreso | No se sabe qué sigue | Barra lateral y página **Inicio** con pasos y siguiente acción |
| "Datos" separado de "Perfil" | Dos lugares para lo mismo | Importar se hace desde Perfil, en un panel |
| Formularios del perfil abiertos | Muros de campos | Una tarjeta plegable por puesto, con resumen visible |
| Guardado manual en unas partes y automático en otras | Se pierden cambios | Todo se guarda solo y se muestra el estado |
| Mensajes arriba de la página | No se ven junto a la acción | Avisos flotantes y errores junto al campo |
| Selector de archivo nativo y nombres técnicos | Parece inacabado | Zona para soltar archivos y nombres legibles |
| 10 plantillas solo con texto | Se elige sin ver | Galería con miniaturas del CV real |
| Flujo de IA con mucho texto a la vez | Confunde | Elegir agente o chat, y luego pasos numerados |
| Botones sin íconos y deshabilitados sin explicación | Duda sobre qué hacer | Íconos y motivo visible |
| `confirm()` del navegador | Brusco | Diálogo propio |
| Resultados de carrera solo en texto | Cuesta compararlos | Columnas por grupo y barras de cobertura |
| Pantalla angosta: navegación rota | Inusable | Menú plegable y hoja del CV con zoom |

## 2. Principios

1. **Una tarea principal por pantalla**, con un solo botón primario.
2. **Siempre visible lo siguiente:** vacíos, avisos y progreso dicen qué hacer.
3. **La persona decide:** la IA propone y se acepta cambio por cambio.
4. **Nada se pierde:** guardado automático, deshacer y copias en `history/`.
5. **Mostrar, no explicar:** vista previa real, miniaturas y diferencias.
6. **Tranquilo:** fondo claro, poco color y color solo con significado.

## 3. Bases visuales

Los valores viven en `src/app/globals.css` como variables. No se escriben colores sueltos en los componentes.

**Color**

| Variable | Valor | Uso |
|---|---|---|
| `--bg` | `#ffffff` | Página |
| `--sidebar` | `#f7f7f5` | Barra lateral |
| `--muted` | `#f4f4f5` | Fondos suaves, hover |
| `--border` | `#e4e4e7` | Bordes y divisiones |
| `--fg` | `#18181b` | Texto principal |
| `--fg-muted` | `#71717a` | Texto secundario |
| `--primary` | `#17634d` | Acción principal, foco, selección |
| `--primary-soft` | `#e8f3ee` | Selección suave |
| `--success` / `--warning` / `--danger` / `--info` | `#15803d` / `#a16207` / `#b91c1c` / `#1d4ed8` | Texto e íconos de estado; fondos en la versión `-soft` |

**Modo oscuro** (construido): valores propios para cada variable, no colores invertidos. Sigue al sistema salvo que la persona elija Claro u Oscuro en Ajustes → Apariencia (se guarda en el equipo en `localStorage` y se aplica antes de pintar, sin parpadeo). Texto sobre el color primario usa `--on-primary`. El CV y las miniaturas siempre se ven en papel blanco. Todo color nuevo debe tener su versión oscura.

**Tipografía:** fuente del sistema (San Francisco en Mac, Segoe UI en Windows). El CV usa las fuentes de su plantilla.

| Uso | Tamaño / peso |
|---|---|
| Título de página | 24 / 600 |
| Título de sección | 16 / 600 |
| Texto | 14 / 400, interlineado 1.5 |
| Etiquetas, ayuda | 13 / 500 y 13 / 400 |
| Insignias | 12 / 500 |

**Espacio y forma:** escala de 4 px (4, 8, 12, 16, 24, 32, 48). Radio de 8 px en controles y 12 px en tarjetas. Sombra solo en lo que flota: menús, diálogos y avisos.

**Íconos:** [Lucide](https://lucide.dev), de 16 px y trazo 2. Un ícono acompaña al texto; solo lo reemplaza con `aria-label`.

## 4. Estructura

```text
┌───────────┬──────────────────────────────────────────┐
│ Persona ▾ │ Título de la página        [Acción]      │
│           │ Descripción breve                        │
│ Inicio    │──────────────────────────────────────────│
│ Perfil    │                                          │
│ Carrera   │  Contenido (máx. 1440 px)                │
│ CV        │                                          │
│ Vacantes  │                                          │
│ LinkedIn  │                                          │
│ ───────── │                                          │
│ Ajustes   │                                          │
└───────────┴──────────────────────────────────────────┘
```

- Barra lateral de 240 px; en pantallas de menos de 900 px se abre con un botón.
- Cada página: título, una línea de descripción y, a la derecha, su acción principal.
- Pantallas de trabajo (CV, vacante) usan todo el ancho y paneles laterales.
- Las rutas son reales (`/p/ana/cv`), así funcionan el botón Atrás y los enlaces.

## 5. Componentes

Todos están en `src/ui/kit.tsx`. No se crea uno nuevo si existe uno que sirva.

| Componente | Reglas |
|---|---|
| `Button` | `primary` (uno por pantalla), `secondary`, `ghost`, `danger`; tamaños `sm` y `md`; ícono opcional; `loading` cambia el texto |
| `IconButton` | Siempre con `aria-label` y `title` |
| `Card` | Agrupa un tema; título opcional y acción a la derecha |
| `Field` | Etiqueta arriba, ayuda debajo, error en rojo con ícono |
| `Badge` | Estado corto; color de estado con texto, nunca solo color |
| `Tabs` | Vistas hermanas dentro de una página; nunca para pasos |
| `Steps` | Procesos con orden: número, título y estado |
| `Dialog` | Confirmar, elegir o formularios cortos; `Esc` cierra |
| `Toast` | Confirmaciones breves; los errores quedan junto a la acción |
| `Callout` | Avisos dentro de la página: info, éxito, advertencia o peligro |
| `Empty` | Ícono, una frase y la acción que lo resuelve |
| `Fold` | Tarjeta plegable con resumen cuando está cerrada |
| `Meter`, `SplitBar` | Gráficos; ver sección 8 |
| Pasos (`.stepper`) | Avance de un proceso con orden: hecho, actual y pendiente, con fecha |
| Línea de tiempo (`.timeline`) | Historial con ícono por tipo y fecha; lo más reciente arriba |
| Tablero (`.board`) | Una columna por etapa fija; tarjetas que abren el detalle. Siempre hay una vista de lista equivalente |

## 6. Patrones

**Guardado:** cada cambio se guarda solo, unos 600 ms después de escribir. La cabecera muestra *Guardando…*, *Guardado* o el error con *Reintentar*. Al salir con cambios pendientes, se avisa.

**Propuestas de la IA:** se ven como diferencia: lo actual tachado en gris y lo propuesto en verde, con motivo, requisito y evidencia. Las acciones son *Aceptar*, *Editar* y *Descartar*. *Aceptar todo* solo incluye las propuestas sin advertencias. Lo aceptado queda en un historial de cambios.

**Pedir a la IA (`AiTask`):**
1. Un botón con lo que se obtendrá: "Analizar vacante".
2. Por defecto corre **Directo** con el programa instalado (se ve cuál al lado del botón). Al lado se puede cambiar a **Agente** o **Chat**. Se recuerda la última opción.
3. Pasos numerados con botón de copiar.
4. Estados: trabajando (con tiempo y botón Cancelar), error con el motivo y resultado.
5. Recordar siempre que el texto sale del equipo.

**Ajustar un resultado:** todo resultado de IA tiene debajo una caja "¿No va por donde quiere?". La persona escribe qué cambiar y la IA rehace la respuesta a partir de la anterior. Los pedidos quedan listados, se acumulan en orden y se pueden borrar con *Empezar de cero*.

**Chat:** para preguntas abiertas sobre datos que ya existen (vacantes y postulaciones). Burbujas de la persona a la derecha (color primario) y de la IA a la izquierda (gris), preguntas de ejemplo cuando está vacío, Enter envía y Shift+Enter hace salto de línea, botón para detener y para borrar la conversación. El chat solo aconseja: nunca cambia datos. Sin IA conectada, muestra cómo conectarla.

**Estados de cada pantalla:**

| Estado | Cómo se ve |
|---|---|
| Vacío | `Empty` con la siguiente acción |
| Cargando | Esqueletos grises con la forma final; nunca pantalla en blanco |
| Error | `Callout` de peligro, qué pasó y cómo seguir |
| Sin conexión con la app | Aviso fijo: "Abra CvMaker de nuevo" |

**Acciones destructivas:** diálogo con el nombre de lo que se borra y botón `danger`. Si se puede, se mueve a una papelera y se ofrece deshacer.

**Atajos:** `Enter` agrega viñeta, `Retroceso` en vacía la quita, `Cmd/Ctrl+Z` deshace y `Esc` cierra.

## 7. Redacción

- Se trata de **usted**. Botones con verbo: "Crear CV", no "CV nuevo".
- Mayúscula solo al inicio. Sin dos puntos en títulos.
- Una idea por frase y sin jerga. Si aparece "ATS", se explica la primera vez.
- Los errores dicen qué pasó y qué hacer, sin culpar.
- Todo texto existe en español e inglés con `t('es', 'en')`.
- Fechas cortas y locales: "8 dic 2026", "Dec 8, 2026".

## 8. Gráficos

Primero se elige la forma; el color va al final.

| Dato | Forma | Ejemplo |
|---|---|---|
| Un número actual | Cifra con etiqueta | Vacantes activas: 4 |
| Varias cifras principales | Fila de cifras | Enviadas, en proceso, entrevistas |
| Avance contra un total | `Meter` | Perfil: 4 de 6 pasos |
| Un total repartido en estados | `SplitBar` + leyenda | Requisitos: cumple, parcial, falta, sin dato |
| Comparar cantidades | Barras horizontales ordenadas | Rechazos por etapa |
| Cambio en el tiempo | Línea | Postulaciones por semana |
| Rangos contra valores propios | Barras de rango en un eje común, con líneas etiquetadas para los valores de la persona | Salario: referencias vs. mínimo, objetivo e inicial |
| Muchas categorías | Tabla | Vacantes |

Reglas:
- Sin anillos, pasteles, medidores circulares, 3D ni dos ejes.
- Barras de 8 px de alto, puntas redondeadas y 2 px de separación entre partes.
- El color nunca va solo: lleva ícono o etiqueta, y la leyenda usa texto normal.
- Las cifras van en el texto o en la leyenda, no encima de cada parte.
- Cada gráfico tiene título y un texto alternativo con las cifras; si es complejo, también una tabla.
- Colores de estado para gráficos:

| Estado | Color | Ícono |
|---|---|---|
| Cumple / bien | `#0aac23` | ✓ |
| Parcial / atención | `#fbb315` | ◐ |
| Falta / mal | `#dc3c3d` | ✕ |
| Sin dato | `#a1a1aa` | ? |

- Para series que no son estados, se usa una secuencia fija: azul `#257de0`, naranja `#f47230`, aqua `#00b894`. Nunca se repiten ni se generan colores. Con más de tres series, se agrupan en "Otros" o se usa tabla.

## 9. Accesibilidad

- Contraste AA: 4,5:1 en texto y 3:1 en íconos y bordes de controles.
- Todo se usa con teclado y tiene foco visible (anillo de 2 px `--primary`).
- Áreas táctiles de al menos 32 px.
- Avisos en `aria-live`; los diálogos atrapan el foco y lo devuelven al cerrar.
- Sin animaciones si el sistema pide reducir movimiento.
- Los íconos decorativos llevan `aria-hidden`.

## 10. Pantallas de ancho variable

Se diseña para escritorio (desde 1280 px) y se prueba en 1024 px. Desde 900 px la barra lateral se pliega. En el editor de CV la hoja se reduce para caber; con menos de 1100 px, el panel lateral pasa debajo de la hoja.

## 11. Antes de terminar una función

- [ ] Usa `kit.tsx` y las variables; no hay colores sueltos.
- [ ] Tiene título, descripción y una sola acción primaria.
- [ ] Están los estados vacío, cargando, error y listo.
- [ ] Guarda solo o lo dice claramente.
- [ ] Funciona con teclado y tiene etiquetas.
- [ ] Textos en español e inglés.
- [ ] Revisado en captura a 1440 y 1024 px.

# Auditoría de compra móvil — 14-12-2026

Alcance: rama `claude/web-cloudflare-pruebas` compilada en local (vinext +
workerd, `vite preview`), catálogo incluido (el ERP no es alcanzable desde la
sesión). Chromium con perfil iPhone: 390×844 (DPR 3) y 375×667, más 320/360/430
para el encabezado. Herramientas: Playwright, axe-core 4.x, PerformanceObserver.

Limitaciones de este entorno (no son errores de la web):
- Google Fonts está bloqueado en la red de la sesión: la tipografía se ve con la
  fuente de respaldo (los títulos serif no son los reales).
- Las fotos `/_img/...` las publica Workers Builds como archivos estáticos;
  en `vite preview` dan 404 (se ven marcos vacíos en las capturas). Las fotos
  reales se verifican en producción (ver feed de Merchant, docs/MERCHANT-CENTER.md).
- Velocidad: LCP local 150–270 ms (sin red real): solo sirve para comparar.

## Flujo de compra probado (390×844)

Ficha Amarilla Botón → +2 → «Agregar al carrito» («Agregado ✓») → ficha
Angélica → +2 → Agregar → /carrito: 2 × 3 arbustivas = 6 → ambas a $5.200 c/u
«Promoción Navidad» (tachado $7.000), subtotal $31.200. Bajar a 5 → vuelve a
$7.000 c/u. → «Enviar pedido por WhatsApp» → paso «Tus datos» → completar →
«Continuar» → se abre wa.me/56923652575 (interceptado, no enviado) con
referencia, datos, líneas a $5.200, total $31.200 y nota de la oferta; la copia
para la bandeja «Por revisar» se envía (beacon POST). Compra rápida desde el
listado: diálogo con aria-modal, foco en el diálogo, se cierra con Escape.
Menú móvil: abre/cierra, enlaces de 45 px, Escape lo cierra.

## ERRORES corregidos en este parche (verificados)

| # | Error | Impacto en ventas | Archivo | Verificación |
|---|---|---|---|---|
| E1 | Campos del formulario de datos del carrito y de Contacto con letra de 14 px: en iPhone Safari hace ZOOM automático al tocar cada campo (la página se desplaza y descuadra en pleno checkout) | Alto | DatosClienteForm.tsx (solo la constante CAMPO), ContactoForm.tsx | Antes 14 px; después 16 px en móvil (320/375/390) y 14 px en escritorio (sin cambio visual en computador) |
| E2 | Encabezado a 320 px: el nombre «Vivero Las Colonias» quedaba encima del botón del carrito | Medio (iPhone SE/pantallas chicas) | Header.tsx | Solape medido: antes −26 px; después 9 px de separación a 320 px; 360/375/390/430 sin cambios visibles (16 px) |
| E3 | Botones carrito/menú de 40×40 (mínimo recomendado 44×44); el botón de menú decía «Abrir menú» también abierto y no informaba su estado; el carrito no anunciaba la cantidad | Medio (toques fallidos, lector de pantalla) | Header.tsx | 44×44; «Cerrar menú» + aria-expanded=true al abrir; «Ver carrito (2 productos)» |
| E4 | Filtros de Plantas: `aria-pressed` en enlaces (axe: crítico) | Bajo | app/plantas/page.tsx | → `aria-current`; axe sin «aria-allowed-attr» |
| E5 | Logo: nombre accesible distinto del texto visible y alt redundante (axe: serio) | Bajo | Header.tsx, Footer.tsx | Logo decorativo (alt=""), el enlace se nombra con su texto visible; axe sin esos 2 avisos en las 20 vistas |
| E6 | H1 de Paisajismo se leía «PaisajismoDiseñamos…» (sin espacio) para Google y lectores | Bajo (SEO) | app/paisajismo/page.tsx | H1 = «Paisajismo Diseñamos espacios que cobran vida»; diseño idéntico (captura) |

Resultado axe después del parche (20 vistas): sin errores críticos; quedan
contraste (20) y orden de encabezados (12), ver mejoras.

## ERRORES detectados NO corregidos (zona del carrito, la integra la sesión principal)

| # | Hallazgo | Impacto | Archivo | Propuesta |
|---|---|---|---|---|
| C1 | En el paso 1 el botón dice «Enviar pedido por WhatsApp» pero lleva al formulario de datos (no envía nada): confunde y genera abandono | Alto | app/carrito/page.tsx | Texto «Continuar con mis datos» (o «Completar datos de entrega»); dejar «Enviar pedido por WhatsApp» solo en el paso final |
| C2 | Formulario sin `autocomplete` (name, tel, email, address-level2, street-address): iPhone no ofrece autocompletar | Alto | DatosClienteForm.tsx | Agregar autocomplete + `inputMode="tel"` ya existe en teléfono |
| C3 | Región es texto libre (aceptó «x») | Medio | DatosClienteForm.tsx | Lista de las 16 regiones o completar desde la comuna |
| C4 | Botones −/+ del carrito 32×36 y «Quitar» pequeño; aria-label «Restar cantidad» sin el nombre del producto (ambiguo con 2+ productos) | Medio | app/carrito/page.tsx | 44×44 y `aria-label={"Restar cantidad de " + nombre}` |
| C5 | Insignia «Promoción Navidad» se parte en dos líneas en la línea del carrito | Bajo | app/carrito/page.tsx | `whitespace-nowrap` |
| C6 | /carrito tiene canonical a la portada (es noindex: inofensivo pero incoherente) | Bajo | app/carrito/layout.tsx | `alternates: { canonical: null }` |

### Hallazgo para «Protección de ventas» (a verificar en producción)

En local, las páginas prerenderizadas al compilar (`x-vinext-cache: HIT`,
`s-maxage=31536000`) guardaron el catálogo que había en el KV en el momento de
compilar (un catálogo de prueba): el carrito de /carrito usaba esa lista de
«solicitables» y QUITÓ en silencio un producto disponible. Tras recompilar con
el estado limpio, desapareció. En producción la documentación indica que un
cambio del ERP se ve en 1–5 min (caché por versión del catálogo en
`entrada-worker.js`), pero conviene comprobarlo explícitamente: tras cambiar un
estado en el ERP, cargar /carrito con ese producto en el carrito y confirmar
que no se quita/agrega según un catálogo viejo, y que la compilación de Workers
Builds no prerenderiza con un KV desactualizado.

## MEJORAS propuestas (top 10 por impacto en ventas)

1. (C1) Botón del paso 1 del carrito con texto real del siguiente paso. Esfuerzo: mínimo.
2. (C2/C3) Autocompletar del formulario + lista de regiones. Esfuerzo: bajo.
3. Buscador de texto en el catálogo (hoy no existe; 70 productos entre rosales y
   plantas): campo único arriba de /rosales y /plantas que filtre por nombre,
   color y forma en el navegador (sin servidor). Esfuerzo: medio.
4. Contraste del color «tierra» (#92735c) en textos pequeños (rótulos en
   mayúsculas, 0.68 rem): 4,14:1 sobre crema (mínimo 4,5:1). Propuesta sin
   cambiar la identidad: usar #80634c SOLO en texto pequeño (5,25:1 / 4,82:1 /
   4,38:1 sobre crema 50/100/200) o subir el tamaño a 12 px. Requiere visto
   bueno de diseño.
5. (C4) Controles del carrito a 44×44. Esfuerzo: bajo.
6. Zonas táctiles: chips de filtros (38 px), migas de pan (16 px) y enlaces del
   pie (17 px) bajo 44 px: más relleno vertical. Esfuerzo: bajo.
7. JavaScript ~555–570 KB sin comprimir por página (igual en todas): revisar
   dependencias del cliente; la mayor parte es React/vinext. Esfuerzo: medio.
8. H1 de la ficha solo con la variedad («Freedom»); el título SEO sí incluye la
   forma. Proponer «Freedom» + subtítulo visible «Rosal medio pie» dentro del H1
   o justo debajo. Esfuerzo: bajo.
9. Meta descripciones: /guias (83 car.) y /paisajismo (88) cortas; /rosales
   (166) se corta en Google. Esfuerzo: mínimo (textos a aprobar).
10. Accesibilidad: títulos de tarjetas en h3 sin h2 previo (12 vistas) y
    galería deslizable no enfocable con teclado (ficha de planta). Esfuerzo: bajo.

## Métricas (390×844, local)

| Página | HTML | JS | CSS | Tocables <44 px | axe (después) |
|---|---|---|---|---|---|
| / | 94 KB | 563 KB | 42 KB | 12 | contraste |
| /rosales | 261 KB | 563 KB | 42 KB | 17 | contraste, orden h |
| /rosales/arbustivos | 207 KB | 563 KB | 42 KB | 18 | contraste, orden h |
| /plantas | 187 KB | 561 KB | 42 KB | 27 | contraste, orden h |
| /rosales/freedom-medio-pie | 66 KB | 564 KB | 42 KB | 20 | contraste |
| /carrito | 35 KB | 570 KB | 42 KB | 11 | contraste, orden h |
| /contacto | 48 KB | 553 KB | 42 KB | 15 | contraste |

(Tamaños sin comprimir. HTML grande en /rosales por el listado completo con
datos para el carrito.) Sin desbordamiento horizontal en ninguna vista (320–430).
SEO por página: title, description, canonical y un solo H1 presentes en todas;
JSON-LD válido (GardenStore, Product con Offer, BreadcrumbList,
CollectionPage, FAQPage, Service); todas las imágenes con alt.

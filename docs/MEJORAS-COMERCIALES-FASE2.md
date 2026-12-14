# Mejoras comerciales — Fase 2 (14-12-2026)

Rama `claude/web-cloudflare-pruebas`. NO publicado en producción
(`despliegue/produccion.txt` sin cambios). Identidad visual intacta (logo,
paleta, tipografías y estilo); solo ajustes puntuales.

## Qué cambió

| # | Mejora | Archivos |
|---|---|---|
| 1 | Buscador tolerante a errores y tildes (nombre, variedad, color, tipo de floración, forma, categoría, nombre común/científico). Damerau-Levenshtein (1 error ≤6 letras, 2 errores ≥7), prefijos, sinónimos (rosa→rosal, trepador→trepadora…). Si no hay coincidencia total, «resultados aproximados». 100 % en el navegador, sin servicios externos. Página `/buscar?q=` (noindex) + buscador en cada catálogo + ícono en el encabezado (≥430 px) y «Buscar productos» en el menú | `lib/busqueda.ts`, `app/components/catalogo/CatalogoBuscable.tsx`, `app/buscar/page.tsx`, `Header.tsx` |
| 2 | Filtros combinables en la URL (`?q=&color=&precio=&forma=&disponibilidad=disponibles`): color por familias (el color del ERP es texto libre: un producto entra en cada familia nombrada en su color), precio (hasta $7.000 / $7.001–$10.000 / más de $10.000, precio de 1 unidad del ERP), forma (en /buscar; en /rosales siguen las rutas propias por forma, mejores para SEO) y «Solo disponibles». La página servida a Google es la lista completa | `CatalogoBuscable.tsx`, `CategoriaRosalSeccion.tsx`, `plantas/page.tsx` |
| 3 | Autocompletado iPhone: `autocomplete` name / tel / email / address-level1 / address-level2 / street-address, `inputMode`, `enterKeyHint`, `type=tel/email` | `DatosClienteForm.tsx` |
| 4 | Región y comuna con selectores: 16 regiones de norte a sur y 346 comunas (verificado: 4+7+9+9+15+38+52+33+30+21+33+32+12+30+10+11, sin duplicados). Datos guardados de compras anteriores se ajustan a la lista oficial | `lib/comunas.ts`, `DatosClienteForm.tsx` |
| 5 | Carrito: −/+ de 44×44, «Quitar» de 44 px de alto, etiquetas con el nombre y la forma del producto, cantidad anunciada a lectores de pantalla, − desactivado en 1 | `app/carrito/page.tsx` |
| 6 | Velocidad: `ipaddr.js` fuera del JS del navegador (solo se usaba para fotos remotas; la web usa fotos propias; el servidor conserva la verificación original); foto principal de la ficha y primeras 2 tarjetas con prioridad (LCP); enlace de foto duplicado fuera del orden de tabulación | `vite.config.ts`, `FotoProducto.tsx`, `GaleriaProducto.tsx`, `CarruselFotos.tsx`, `ProductoCard.tsx` |
| 7 | SEO con datos reales: H1 de la ficha incluye la forma («Freedom / Rosal arbustiva baja») o la presentación; meta description de fichas = atributos del ERP (forma, floración, color, aroma) + descripción del ERP (≤155); títulos de plantas con presentación; descripciones de /guias (143), /paisajismo (151) y /rosales (153) solo con contenido existente | `FichaProducto.tsx`, `lib/seo.ts`, páginas |
| 8 | Ficha AGOTADA: «Disponibles y parecidas» (hasta 4) por atributos reales: misma variedad en otra forma o misma especie (ficha botánica), mismo color (familia), misma forma, tipo de floración, aroma, características botánicas. Exige parecido real (variedad/especie, color o características compartidas); cada una dice por qué se recomienda; enlace «Ver N alternativas disponibles» bajo el botón | `lib/busqueda.ts`, `FichaProducto.tsx` |
| 9 | Contraste AA: `--color-earth-text: #7a5e48` (mismo tono tierra, solo para texto; ≥4,65:1 en todos los cremas) reemplaza al tierra en textos; enlaces subrayados y botón secundario en verde oscuro; chips de formas/categorías/características y menú ≥44 px; títulos de tarjetas como h2 (orden de encabezados); flechas de la galería 44×44 y contador anunciado | `globals.css` y componentes |

## Resultados de las pruebas (local, vinext + workerd, ERP simulado con el estado real de producción del 14-12: 70 productos, precios y estados reales, 84 fotos)

- Compilación `npm run build:vinext`: OK. Lint: 0 errores nuevos (9 previos sin cambios).
- Flujo completo en 390×844 y 375×667 — 28/28 OK (`scripts/pruebas-fase2/flujo.mjs`):
  buscador «roza amarila» → Amarilla Botón (11 resultados), «sevilana» → Sevillana (3),
  «lavanda frances» → Lavanda francesa, «frezdom» → Freedom; filtro Amarillo + Solo
  disponibles (7, guardado en la URL); precio desde URL; alternativas en ficha agotada
  (Freedom arbustiva → Freedom medio pie, Cocktail, Fresia, Whisky); H1 con forma;
  botones del carrito 44×44; 6 arbustivas a $5.200 y con 5 vuelve a $7.000; autocompletado;
  16 regiones / 52 comunas RM; WhatsApp abierto con el pedido (interceptado, NO enviado).
- axe-core en 8 páginas: contraste 79 avisos → 0; 0 críticos y 0 serios.
- JS (sin comprimir) por página: inicio 563 → 552 KB, ficha 565 → 556 KB, carrito
  572 → 562 KB, catálogos 563 → 561 KB (ya incluyen buscador y filtros). ~87 % del JS
  es React + el motor de vinext (no reducible sin cambiar de framework).
- LCP local 130–300 ms (no representa producción).

## Capturas (390×844, `/home/claude/capturas-fase2/`, también se pueden regenerar con `scripts/pruebas-fase2/capturas.mjs`)

ANTES/DESPUÉS: 01 inicio, 02 catálogo arbustivos, 05 ficha disponible, 06 ficha
agotada, 08 carrito, 09 formulario. Solo DESPUÉS: 03 catálogo con filtros, 04
buscador «roza amarila», 07 alternativas de la ficha agotada.

## Pendiente / a verificar al publicar

- Velocidad real y fotos en producción (Workers Builds genera las fotos estáticas).
- Las fuentes de Google no cargan en la red de la sesión: capturas con fuente de respaldo.
- Ícono de búsqueda en el encabezado solo desde 430 px (en pantallas menores no cabe
  sin tapar el nombre): en iPhone el acceso es el buscador de cada catálogo y el menú.

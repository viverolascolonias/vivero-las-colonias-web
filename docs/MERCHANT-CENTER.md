# Google Merchant Center — feed automático (14-12-2026)

Estado: DESARROLLADO Y PROBADO en local; NO publicado en producción (requiere
aprobación de la dueña: escribir el commit en `despliegue/produccion.txt`).

## Dirección del feed

- Definitiva (tras migrar el dominio): `https://viverolascolonias.cl/feed/google.xml`
- Diagnóstico: `https://viverolascolonias.cl/feed/google.xml?diagnostico=1`
  (totales, disponibles/agotados y productos omitidos con su motivo).

Se genera en cada solicitud desde el MISMO catálogo que muestra la web
(catálogo público del ERP → copia KV → respaldo incluido). Un cambio de precio o
estado en el ERP llega al feed en ≤ ~6 min, igual que a las fichas.

## Atributos

| Atributo Google | Origen | Nota |
|---|---|---|
| `g:id` | id del producto en el ERP | Estable aunque cambie el nombre/slug |
| `title` | Igual al título de la ficha web | Rosal: «Rosa X — Rosal <forma>»; planta: «Nombre — <presentación>» |
| `description` | Descripción del ERP (rosal: variedad; planta: ficha botánica) | Máx. 5.000 |
| `link` | `https://viverolascolonias.cl/<rosales|plantas>/<slug>` | Igual al canonical |
| `g:image_link` / `g:additional_image_link` | Fotos reales del ERP (portada + galería, máx. 10) | Sin foto → se omite el producto |
| `g:availability` | Estado comercial del ERP | Disponible → in_stock; Agotado → out_of_stock |
| `g:price` | Precio público del ERP | «10500 CLP» (CLP sin decimales) |
| `g:brand` | «Vivero Las Colonias» | Productor de las plantas (igual que el JSON-LD de las fichas) |
| `g:identifier_exists` | `no` | No hay GTIN/MPN reales: no se inventan |
| `g:google_product_category` | 985 (Casa y jardín > Plantas) | |
| `g:product_type` | «Rosales > Medio pie», «Plantas > Ornamentales»… | |
| `g:custom_label_0` | Rosal / Planta | Para separar campañas |

NO se incluyen (no inventar condiciones comerciales): `condition` (opcional para
productos nuevos), `shipping`, políticas de devolución, `sale_price`. La
Promoción Navidad ($5.200 desde 6 arbustivas) es por volumen, no un precio de
oferta por unidad, así que no corresponde a `sale_price`. Envíos y devoluciones
se configuran en la CUENTA de Merchant Center con los datos reales que indique
la dueña.

Oculto, Inactivo y Descontinuado nunca aparecen (el ERP no los publica).
Productos sin precio, sin foto o sin descripción se omiten (y se listan en el
diagnóstico) para que Google no rechace el feed.

## Validación

    node scripts/nube/validar-feed-google.mjs <url-o-archivo-del-feed> [url-catalogo-publico-ERP]

Comprueba: XML/RSS 2.0 con espacio g:, atributos obligatorios, ids únicos
(≤50), título ≤150, descripción ≤5.000, URLs https del dominio oficial,
availability y price válidos, sin GTIN/MPN ni condiciones no autorizadas, y —
si se le da el catálogo del ERP — mismo precio y disponibilidad que el ERP.

Pruebas 14-12-2026 (local, vite preview + workerd):
- Catálogo incluido: 70 productos, XML válido (xmllint), validador OK.
- ERP simulado con casos límite (sin foto, sin precio, & < > " y caracteres de
  control, ids repetidos, descripción de 12.000 caracteres): XML válido, los
  inválidos se omiten con motivo, textos recortados, validador OK y precios /
  disponibilidad idénticos al ERP simulado.
- Con el ERP caído, el feed sigue respondiendo con la última copia válida.

## Por qué registrarlo DESPUÉS de migrar el dominio

Google compara el precio y la disponibilidad del feed con la página de destino.
Hoy www.viverolascolonias.cl (Vercel) es una copia fija del 02-12-2026: si el
ERP cambia, el feed (en vivo) y la página (fija) diferirían y Google rechazaría
productos. Tras la migración, ambos salen del mismo catálogo.

## Pasos para la dueña (cuando se autorice)

1. Publicar la web con el feed (aprobación de la versión).
2. Migrar el dominio (docs/MIGRACION-DOMINIO.md).
3. Merchant Center (merchants.google.com, cuenta Google del vivero, gratis):
   verificar y reclamar el sitio (usa la misma verificación de Search Console),
   configurar envíos y devoluciones con datos reales, y agregar fuente de
   productos → «Archivo en URL» → la dirección del feed, descarga diaria.

## Verificaciones adicionales (14-12-2026, segunda pasada)

- Categoría: 985 = «Home & Garden > Plants» (Casa y jardín > Plantas), válida.
  Google recomienda la más específica; las subcategorías (p. ej. 6762 «Indoor
  & Outdoor Plants») no se usaron porque no se pudo leer el archivo oficial de
  taxonomía desde la sesión. Ajustable en `CATEGORIA_GOOGLE` (lib/feedGoogle.ts).
- Atributos para Chile (fichas gratuitas): id, title, description, link,
  image_link, availability, price (CLP), brand → incluidos. `condition` solo es
  obligatorio en usados/reacondicionados. GTIN/MPN: no existen →
  identifier_exists=no. Envíos y devoluciones: Google los pide para mostrar esa
  información; se configuran en la cuenta (o en Search Console) con datos
  reales de la dueña — NO se inventaron.
- Correspondencia feed ↔ ficha: el feed usa exactamente los mismos datos que la
  ficha (mismo catálogo, mismo título, mismo enlace canonical, mismo JSON-LD
  Offer con precio y availability). Validador con `[catalogo-ERP]` compara
  precio/disponibilidad/id contra el ERP.
- RIESGO durante promociones: la ficha de arbustivas muestra el precio
  promocional ($5.200 desde 6 unidades) en grande junto al habitual tachado,
  mientras feed y JSON-LD informan el precio de 1 unidad ($7.000–$8.000). Google
  podría ver un «precio distinto». Por eso el feed se registra después de la
  promoción de Navidad o se acepta revisar advertencias.
- Fotos: `?diagnostico=fotos` lista cada foto del feed, si el ERP la publica y si
  la web tiene copia (se sirve aunque el ERP esté caído). Con el sitio publicado:
  `node scripts/nube/validar-feed-google.mjs <feed> --fotos` (HEAD 200 image/*).
  Desde las sesiones de Claude *.workers.dev está bloqueado: la comprobación
  HTTP de fotos queda para el momento de la publicación/migración.
- ERP desconectado (probado en local con ERP simulado):
  - < 6 h: el feed sigue entregando la última copia válida (200).
  - > 6 h, o si solo queda el catálogo de respaldo del código: 503 + Retry-After
    (Google conserva su última descarga correcta y reintenta; no recibe datos
    posiblemente viejos). `?diagnostico=1` → `feedEntregado`, `frescura`.

# Fase 3 — web (15-12-2026)

Rama `claude/web-cloudflare-pruebas`. Producción sin cambios (`despliegue/produccion.txt` = acd078a).
Pruebas en local: vista previa (vinext + workerd) en :4400 + ERP simulado con el
estado real de producción del 14-12 (`scripts/pruebas-fase3/erp-simulado.mjs`, :8791).

## Cambios

| Área | Qué | Dónde |
|---|---|---|
| Embalaje | Tarifa desde el ERP (`embalaje` opcional del catálogo público); por defecto $5.000 por grupo de hasta 5 plantas solo en Bluexpress; retiro y despacho particular $0; transporte siempre aparte; textos generados con la tarifa vigente | lib/entrega.ts, lib/catalogo.ts, carrito, mensaje, /api/pedidos-web |
| Políticas | /politicas y /politicas/<slug> desde contenido/politicas/*.md (Markdown propio seguro en servidor, notas `<!-- -->` nunca visibles, sin JS ni texto en el navegador). Mientras `POLITICAS_APROBADAS=false`: noindex, fuera del sitemap, franja «Borrador», y SOLO en pruebas: la compilación de producción (`VLC_ENTORNO_COMPILACION=produccion`, construir-produccion.sh) no las enlaza y responden 404 (+ 404 si el Worker tiene ENTORNO=produccion) | lib/politicas.ts, lib/politicasConfig.ts, lib/markdown.ts, app/politicas |
| Correo | `CORREO_DOMINIO_ACTIVO=false` → se muestra viverolascoloniaspaine@gmail.com (pie, contacto, inicio, JSON-LD); WhatsApp destacado como canal principal. Al activar Email Routing (27-12) pasar a true | lib/seo.ts |
| Impuestos | `TEXTO_IMPUESTOS=null` (preparado, desactivado; no cambia precios) | lib/config.ts |
| Pago | «Medios de pago: transferencia bancaria (o efectivo al retirar). Pago dentro de 48 h desde la confirmación.» en carrito y WhatsApp | lib/config.ts |
| Formulario | Teléfono chileno (9 dígitos, ±56) y correo validados con aviso en línea; lista «Para continuar, completa…»; teléfono con formato uniforme; servidor rechaza copias sin nombre/teléfono válido | DatosClienteForm, lib/pedidoWeb.ts, /api/pedidos-web |
| Duplicados | Un solo envío por pedido (doble toque) | app/carrito/page.tsx |
| Seguridad | Toda respuesta del Worker: nosniff, Referrer-Policy, X-Frame-Options + CSP frame-ancestors, Permissions-Policy; HSTS en producción | scripts/nube/entrada-worker.js |
| Accesibilidad | Botones −/+ de la ficha 44×44 | SelectorCompra.tsx |

## Resultados

| Prueba | Resultado |
|---|---|
| Flujo integral Playwright 390×844 (`scripts/pruebas-fase3/flujo.mjs`) | 29/29 OK |
| 1 producto retiro (embalaje $0, WhatsApp interceptado, copia «Por revisar», confirmación con referencia) | OK |
| Varios productos Bluexpress 6 plantas → $10.000 (2 grupos), embalaje y transporte separados | OK |
| Promoción 6 arbustivas $5.200 c/u | OK |
| Embalaje 1/5/6/10/11/17 plantas Bluexpress = 5.000/5.000/10.000/10.000/15.000/20.000; despacho = $0 | OK |
| Unitarias 0,1,5,6,10,11,15,16,17,100 × 3 modalidades; config 6000/4; inválidas rechazadas | OK |
| Cambio de tarifa en el ERP → carrito sin recompilar (6000/4: 17 plantas = $30.000); ERP sin `embalaje` → por defecto | OK |
| Despacho sin dirección bloqueado; teléfono inválido bloqueado | OK |
| Doble/triple envío → 1 copia y 1 WhatsApp | OK |
| Agotado sin botón de compra + alternativas reales | OK |
| ERP caído > 20 min: catálogo visible, aviso en carrito y mensaje, `avisoCatalogo` en la copia (`aviso-desactualizado.mjs`) | OK |
| Rastreo de enlaces internos (`rastreo.mjs`): 157 rutas | 157×200, 0 rotas |
| JSON-LD (`datos-estructurados.mjs`): Product/Offer (CLP, InStock/OutOfStock), BreadcrumbList, GardenStore con correo provisional; sitemap 86 URLs sin políticas | OK |
| Compilación de producción: /politicas 404, 0 enlaces a políticas, correo Gmail visible, 0 textos de políticas en assets del navegador | OK |
| Cabeceras de seguridad (wrangler dev local con la entrada real del Worker) | OK |

Capturas (390×844): /home/claude/capturas-fase3/ — carrito_bluexpress_6_plantas,
carrito_retiro, formulario_validacion, carrito_aviso_catalogo_desactualizado,
politicas_indice, politica_envios, pie_enlaces.

## Pendiente / bloqueado

- Velocidad y fotos reales: solo medibles en Cloudflare (la sesión no llega a *.workers.dev ni a api.cloudflare.com).
- Políticas: aprobación de la dueña (interruptor `POLITICAS_APROBADAS`).
- Correo del dominio: Email Routing tras migrar (interruptor `CORREO_DOMINIO_ACTIVO`).
- Leyenda de impuestos: definición del contador (`TEXTO_IMPUESTOS`).
- ERP: debe exponer `embalaje` en /api/catalogo-publico (contrato documentado); mientras no, la web usa la tarifa por defecto nueva.

- 15-12-2026: Workers Builds conectado en `vivero-web-prueba` (rama claude/web-cloudflare-pruebas, scripts/nube/construir-pruebas.sh, Static Assets).

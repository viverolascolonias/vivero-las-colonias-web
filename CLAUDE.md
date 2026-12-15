@AGENTS.md

# Vivero Las Colonias — página web (guía para sesiones futuras)

Sitio público www.viverolascolonias.cl (Next.js 16, App Router). El dueño trabaja
solo desde iPhone: respuestas en UN bloque de texto plano copiable, precisas, sin
contraseñas ni credenciales. Separar lo verificado, lo ejecutado y lo propuesto.

## Reglas permanentes (no negociables sin autorización explícita)

- $0 mensual: solo planes gratuitos, sin tarjetas.
- NO tocar `main`, el dominio, el DNS ni la página de producción (hoy en Vercel,
  proyecto `vivero-las-colonias-web-2026`, dueño del dominio). La migración
  definitiva a Cloudflare NO está autorizada todavía.
- No alterar datos reales del ERP. No borrar ni sobrescribir información original.
- La web NUNCA accede a clientes, ventas, costos, márgenes, credenciales, precios
  especiales privados ni cantidades de inventario.
- Web y ERP son proyectos independientes; solo los une el catálogo público.
- Nada de datos de clientes ni secretos en Git, logs de GitHub Actions o páginas.
- Vercel Hobby prohíbe uso comercial → el destino previsto es Cloudflare Workers
  Free (uso comercial permitido).

## Ramas

- `main`: código antiguo (GitHub quedó atrás de lo publicado). No modificar.
- `respaldo/vercel-2026-11-04`: copia EXACTA del despliegue de Vercel del
  04-11-2026 (194 archivos, SHA-1 verificados; 89/89 páginas y 95/95 archivos
  públicos idénticos a producción). No modificar: es la referencia.
- `claude/web-cloudflare-pruebas`: versión para Cloudflare (pruebas). Al hacer
  push, Vercel crea una vista previa (el dueño aceptó conservarla).

## Arquitectura en Cloudflare (rama claude/web-cloudflare-pruebas)

- Worker `vivero-web-prueba` → https://vivero-web-prueba.viverolascolonias.workers.dev
  (noindex: cabecera X-Robots-Tag + robots.txt Disallow cuando ENTORNO≠"produccion").
- vinext (Vite) en vez de `next build`: `npm run build:vinext`.
- Despliegue: `node scripts/nube/publicar-pruebas.mjs` (necesita
  CLOUDFLARE_ACCOUNT_ID y token de la API; en la nube de Claude el proxy lo
  inyecta: usar CLOUDFLARE_API_TOKEN=proxy-injected). Los archivos estáticos van
  DENTRO del Worker (el proxy rompe la subida de Static Assets). Opción
  `--solo-preparar` genera `.cloudflare/despliegue/wrangler.jsonc` sin publicar.
- Bindings (definidos en publicar-pruebas.mjs; cloudflare.config.ts es referencia):
  - `ARCHIVOS` (KV 391a96db53354ff4b4eba3a677b1e4e4): imágenes del sitio
    (`img/images/...`), copia de fotos del ERP, `catalogo/ultimo-valido`
    (metadata {revisado, huella}) y `fotos/copiadas`.
  - `ERP`: service binding a `vivero-erp-prueba`. OBLIGATORIO: un Worker no
    puede llamar por HTTP a otro Worker de la misma cuenta en workers.dev (1042).
  - `IMAGES`: Cloudflare Images para /_next/image (5.000 transformaciones
    únicas/mes gratis; si falla o se agota, se entrega la foto original).
  - Vars: `ENTORNO`, `CATALOGO_URL`. Cron `*/5 * * * *`.
- Imágenes del sitio: carpeta `imagenes-sitio/` (antes public/images). Se suben a
  KV con `node scripts/nube/subir-imagenes.mjs` (solo nuevas/cambiadas) y
  `scripts/nube/manifiesto-imagenes.mjs` genera `lib/manifiesto-imagenes.json`
  (lo corre build:vinext). Se sirven por `app/images/[...ruta]/route.ts`.
- `/_next/image` lo atiende `optimizarImagen` en el `__entrada.js` generado por
  publicar-pruebas.mjs (el optimizador de vinext solo lee archivos estáticos).
- `next.config.ts` → `htmlLimitedBots: /.*/` para que title/description/canonical
  vayan en el <head> como en Vercel (si no, vinext los envía en el <body>).

## Sincronización ERP → web (opción A, solo lectura)

- ERP: `GET /api/catalogo-publico` (lista blanca, sin stock; replica exactamente
  `scripts/sync-erp-catalog.mjs` del Mac salvo `stock`; con ETag → 304 si no
  cambió) y `/api/catalogo-publico/imagen/(rosales|plantas)/<archivo>`.
- Web: `lib/catalogo.ts`. La TAREA PROGRAMADA (cada 5 min; el Worker llama a
  `/api/estado-catalogo` con host "interno") ejecuta `sincronizarConErp()`:
  If-None-Match → 304 = nada que hacer; si cambió, VALIDA (`validarCatalogo`:
  tipos, slugs únicos, categorías, precios, rutas de fotos, sin campos
  privados) y, si desaparece >50 % de los productos, lo RETIENE hasta 3
  revisiones seguidas iguales (`catalogo/pendiente`). Solo entonces reemplaza
  `catalogo/ultimo-valido`. Escrituras KV solo con cambios (catálogo, fotos,
  y `catalogo/estado-sync` solo al pasar de OK a error o viceversa).
- Visitas: leen la copia de KV (memoria 2 min). Sin copia → ERP directo →
  catálogo incluido `data/*.json`. Diagnóstico: `/api/estado-catalogo`.
- Medido: cambio de precio/estado visible en ~1–5 min (todas las instancias
  en ≤ ~5 min por memoria + consistencia eventual de KV).
- `stock` siempre 0 en la web; disponibilidad = campo `disponible` del ERP.
- 14-12-2026: si el ERP no responde en 4 s o da 5xx se reintenta UNA vez en la
  misma ejecución con 8 s (arranque en frío Worker+D1). `catalogo/estado-sync`
  guarda ahora `fallosSeguidos`, `ultimoError` (desde/hasta/causa, se conserva
  tras recuperarse) e `historial` (10 cambios); durante un corte escribe solo
  los primeros 6 fallos y luego 1 de cada 12 (cupo KV). Cada fallo y cada
  recuperación quedan en Workers Logs como `[sync-erp] ...`. Todo visible en
  `/api/estado-catalogo` → `ultimaSincronizacion`.

## Protección de ventas — frescura del catálogo (14-12-2026)

- `frescuraCatalogo()` (lib/catalogo.ts): desactualizado si el ERP falla hace
  > 20 min, si no hay revisión exitosa hace > 90 min (latido
  `catalogo/revisado`, ≤1 escritura/h) o si solo hay catálogo incluido.
- El catálogo SIEMPRE sigue visible (última copia válida). /api/carrito entrega
  `frescura`; el carrito muestra aviso y el mensaje de WhatsApp agrega
  «Precios y disponibilidad en actualización…». /api/pedidos-web agrega
  `avisoCatalogo` (lo decide el servidor) y el ERP lo muestra en rojo en la
  bandeja. La web nunca confirma ventas: el ERP recalcula con sus precios al
  importar. Feed de Google: 503 tras 6 h desactualizado.
- Promoción: `desde` opcional (inicio) y fechas con hora de Chile real
  (America/Santiago, horario de verano) en lib/precios.ts y en el ERP.
  Textos de la etiqueta de oferta y de la nota del pedido salen del ERP
  (titulo/nombre), no del código.

## Fase 3 (15-12-2026) — ver docs/FASE3-WEB.md

- Embalaje: `embalaje` opcional del catálogo público ({precioPorGrupo, plantasPorGrupo,
  modalidadesConCobro}); por defecto 5000/5 solo "transporte" (lib/entrega.ts).
- Políticas: contenido/politicas/*.md → /politicas. `POLITICAS_APROBADAS` (lib/politicasConfig.ts).
  Compilación de producción: VLC_ENTORNO_COMPILACION=produccion (construir-produccion.sh,
  `define` en vite.config.ts) → sin enlaces y 404 mientras no estén aprobadas.
  NUNCA importar lib/politicas.ts desde componentes cliente (llevaría los .md al navegador).
- Interruptores únicos: CORREO_DOMINIO_ACTIVO (lib/seo.ts), TEXTO_IMPUESTOS y
  TEXTO_MEDIOS_PAGO (lib/config.ts).
- Pruebas: scripts/pruebas-fase3/ (ERP simulado :8791, flujo.mjs, rastreo.mjs,
  datos-estructurados.mjs, aviso-desactualizado.mjs).

## Google Merchant Center (14-12-2026)

- `/feed/google.xml` (lib/feedGoogle.ts + app/feed/google.xml/route.ts), desde el
  catálogo vigente; `?diagnostico=1` lista omitidos. Sin GTIN, condición,
  envíos, devoluciones ni sale_price (no inventar). Validar con
  `node scripts/nube/validar-feed-google.mjs`. Detalle: docs/MERCHANT-CENTER.md.

## Estados comerciales (los decide el ERP, tabla `web_estado_producto`)

- Disponible: visible y se puede pedir. Agotado: visible (fotos, ficha), sin
  carrito (`disponible: false`). Descontinuado: fuera del catálogo y del
  sitemap; su URL responde 301 (`lib/redirecciones.ts`: ruta elegida en el
  ERP → misma variedad en otra forma → categoría).
- Sin clasificar: Activo = Disponible; Inactivo = no se publica (404).
- Oculto: fuera de la web temporalmente (404, sin redirección).
- UNA sola fuente: con catálogo del ERP manda solo el ERP. Las listas manuales
  `SLUGS_AGOTADOS` / `SLUGS_NO_PUBLICADOS` de lib/config.ts se trasladaron al
  ERP (30-11-2026) y solo se aplican al catálogo incluido de respaldo.
- El dueño administra todo desde el ERP → "Catálogo web" (no requiere código).

## Carrito y pedido por WhatsApp

- Antes de pedir los datos se llama a `/api/carrito` (precios y disponibilidad
  vigentes) y `revalidar()` ajusta el carrito; si algo cambió se muestra un
  aviso y el cliente debe revisar y volver a presionar. Al enviar, si pasaron
  >2 min se revalida otra vez y se abre WhatsApp en la misma pestaña (Safari
  bloquea ventanas nuevas tras una espera).

## Caché y CPU (plan Free)

- `scripts/nube/entrada-worker.js` (entrada real del Worker): caché LRU en
  memoria (32 MB) de HTML/RSC con clave = versión del catálogo + URL +
  cabeceras Vary de vinext, y de /_next/image optimizadas. Cabecera `X-Cache`.
  Un cambio de catálogo cambia la versión: nunca se sirven páginas viejas.
- ERP: el listado de fotos de KV (1.000/día gratis) solo se repite cuando
  cambia la firma de la BD (`catalogo-publico/versiones-fotos`).

## No indexación de pruebas

- El Worker agrega `X-Robots-Tag: noindex, nofollow, noarchive, noimageindex`
  a TODA respuesta y `<meta name="robots">` a cada página (HTMLRewriter)
  cuando ENTORNO≠"produccion". robots.txt de pruebas PERMITE rastrear (si se
  bloqueara, Google no vería el noindex y podría indexar la URL enlazada).

## Registros técnicos

- `scripts/nube/registro-tecnico.js` (copiado como `__registro.js`): web
  registra solo errores, 5xx, lentas y arranques en frío, con ruta normalizada
  y texto saneado (sin datos privados). Workers Logs, `invocation_logs: false`.

## Web definitiva en workers.dev (paso 2, autorizado 30-11-2026)

- Worker `vivero-web` → https://vivero-web.viverolascolonias.workers.dev,
  ENTORNO=produccion, KV 423e96f412e64eea9f83c6975b884e1e, binding `ERP` →
  `vivero-erp` (ERP de producción). robots/sitemap de producción y HSTS, pero
  noindex mientras se sirva en *.workers.dev (se quita solo en el dominio propio).
- Publicar: `AUTORIZADO_PRODUCCION=1 KV_PRODUCCION=<id> node
  scripts/nube/publicar-pruebas.mjs --produccion` (compilar antes con
  `npm run build:vinext`: el script NO compila).
- Verificado 30-11-2026: 86/86 URLs del sitemap oficial responden 200; 55
  idénticas y 31 difieren solo por «Agotado» (estados aprobados); +1 URL
  (/rosales/freedom-trepadora, Agotado). 0 imágenes ni enlaces rotos.
- Dominio y DNS: NO autorizados todavía.

## Workers Builds + Static Assets (cupo de solicitudes)

- Cupo Workers Free: 100.000 solicitudes/día para TODA la cuenta (también el ERP).
  Antes: ~25–78 solicitudes por página. Ahora solo HTML/RSC pasan por el Worker
  (1 por página); JS/CSS/fuentes y fotos son Static Assets (gratis, ilimitados).
- vite.config.ts (plugin `ahorroDeSolicitudes`) parchea vinext al compilar:
  next/image → `/_img/<ancho>/<calidad>/<v...|->/<ruta>.webp`
  (scripts/nube/ruta-imagen.mjs) y `<Link>` sin prefetch salvo `prefetch` explícito.
  Si vinext cambia ese código, la compilación falla a propósito.
- `scripts/nube/generar-fotos.mjs`: genera todas las variantes (16 anchos, webp q75)
  de imágenes del sitio, public/ y catálogo del ERP + `lib/fotos-estaticas.json`.
- El Worker atiende `/_img/...` si el archivo aún no existe (foto recién cambiada)
  y `pedirReconstruccionSiFaltanFotos` (cron) llama al Deploy Hook
  (secreto `DEPLOY_HOOK_URL` de vivero-web; ≤1 vez/15 min y por conjunto).
- Producción `vivero-web` la publica Workers Builds: comando de compilación
  `bash scripts/nube/construir-produccion.sh`, despliegue
  `npx wrangler deploy -c .cloudflare/despliegue/wrangler.jsonc`, ruta vigilada
  `despliegue/produccion.txt` (commit APROBADO; ver despliegue/LEEME.md).
  NO publicar producción desde la sesión con publicar-pruebas.mjs (sobrescribiría
  la versión con Static Assets; además el proxy impide subir assets).
- Pruebas `vivero-web-prueba` sigue publicándose desde la sesión (modo incluido).
- `_headers` de los assets: noindex solo para el host workers.dev de producción.
- Límite gratuito: 5 programaciones (cron) por cuenta: hoy 4 (2 webs */5, 2 ERP */20).

## Pedidos web «Por revisar»

- `app/api/pedidos-web/route.ts`: copia del pedido (sendBeacon desde el
  carrito) → ERP por service binding (`https://interno/api/pedidos-web/recibir`).
  Solo con `PEDIDOS_WEB=1` (pruebas y, desde el 01-12-2026, producción). WhatsApp se mantiene siempre.

## Cupo D1 compartido

- 100.000 filas escritas/día para toda la cuenta (pruebas + producción). Las
  pruebas pesadas del ERP lo agotaron el 30-11-2026: ver docs/NUBE.md del ERP y
  `scripts/nube/consumo-d1.mjs` antes de pruebas que escriban mucho.

## Migración de dominio

- Plan completo (DNS en Vercel DNS → zona Cloudflare Free, correo, TLS, SEO,
  reversión): `docs/MIGRACION-DOMINIO.md`. NO autorizada todavía.
- `publicar-pruebas.mjs --produccion --solo-preparar` genera el Worker
  `vivero-web` (publicar exige AUTORIZADO_PRODUCCION=1 y KV_PRODUCCION).
- `scripts/nube/verificar-antes-de-migrar.mjs <url>`: bloquea si alguna URL
  del sitemap actual daría 404/5xx o si hay noindex en producción.
- Producción (ENTORNO=produccion) fuerza HTTPS (301) y envía HSTS de 2 años
  como Vercel. Orden definitivo, NIC Chile, HTTPS y Email Routing: secciones
  11–14 de docs/MIGRACION-DOMINIO.md. El ERP va primero (repo ERP:
  docs/MIGRACION-PRODUCCION.md).

## Portadas y pendientes

- Las 5 portadas de categorías de Plantas (`images/plantas/{ornamental,arbol,
  arbusto,interior,otra}.*`) las sube el dueño desde ERP → Catálogo web →
  "Portadas de categorías"; llegan en `imagenes` del catálogo del ERP y la web
  las prefiere (lib/images.ts, app/images/[...ruta]). Sin portada → archivo del
  sitio si existiera → placeholder de marca. No inventarlas.
- Los 23 inactivos fueron clasificados por el dueño el 30-11-2026 (19 Agotado,
  4 Disponible) en el ERP de pruebas; copia aprobada en el repo del ERP:
  `datos/estados-web-aprobados-2026-11-30.json` (se aplica a producción al
  migrar). Web de pruebas: 71 productos, 47 disponibles, 24 agotados.
- DNS (consulta pública 30-11-2026): sin MX/SPF/DKIM/DMARC → contacto@ no
  recibe correo hoy. Zona a importar: `docs/zona-cloudflare-viverolascolonias.cl.txt`.

## Pruebas útiles

- Comparación con producción (texto visible, SEO, enlaces WhatsApp) y prueba
  móvil iPhone con carrito/WhatsApp interceptado: ver informe de la sesión del
  30-11-2026; repetir antes de cualquier migración.
- Modo "ERP caído": desplegar con `--solo-preparar`, quitar `services` y poner
  CATALOGO_URL inválida en una copia del wrangler.jsonc; luego volver a publicar
  la configuración normal.
- Workers Free: 10 ms CPU nominal. Con caché de páginas, los aciertos no
  renderizan (ver informe 30-11-2026 para cifras).

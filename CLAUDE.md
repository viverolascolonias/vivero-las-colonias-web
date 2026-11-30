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
  `scripts/sync-erp-catalog.mjs` del Mac salvo `stock`) y
  `/api/catalogo-publico/imagen/(rosales|plantas)/<archivo>` (solo fotos publicadas).
- Web: `lib/catalogo.ts`. La TAREA PROGRAMADA (cada 5 min, llama internamente a
  `/api/estado-catalogo` con host "interno") consulta el ERP, guarda la copia en
  KV y copia fotos nuevas/cambiadas (máx. 15 por ejecución). Las visitas leen la
  copia de KV (caché en memoria 2 min), así el tráfico no carga al ERP.
  Orden: copia revisada <15 min ("erp") → ERP directo → copia vieja
  ("copia-kv") → catálogo incluido `data/*.json` ("incluido").
- Diagnóstico público sin datos privados: `/api/estado-catalogo`.
- Medido: un cambio en el ERP de pruebas se vio en la web en 4 min 19 s.
- `stock` siempre 0 en la web; disponibilidad = campo `disponible` del ERP.
- El ERP decide qué se publica: productos Inactivos desaparecen (sus URLs dan 404).

## Portadas y pendientes

- Las 5 portadas de categorías de Plantas son
  `imagenes-sitio/plantas/{ornamental,arbol,arbusto,interior,otra}.(jpg|png|webp)`
  (ver IMAGENES.md). No existen en ninguna copia recuperada; mientras falten se
  muestra el placeholder de marca. `esFotoDeCatalogo()` las trata como imágenes
  del sitio (no del ERP). No inventarlas: las entrega el dueño.
- 23 productos publicados el 04-11 hoy están Inactivos en el ERP (22 rosales
  desactivados el 17-11 y la hortensia blanca el 25-11): en modo ERP no aparecen.

## Pruebas útiles

- Comparación con producción (texto visible, SEO, enlaces WhatsApp) y prueba
  móvil iPhone con carrito/WhatsApp interceptado: ver informe de la sesión del
  30-11-2026; repetir antes de cualquier migración.
- Modo "ERP caído": desplegar con `--solo-preparar`, quitar `services` y poner
  CATALOGO_URL inválida en una copia del wrangler.jsonc; luego volver a publicar
  la configuración normal.
- Workers Free: 10 ms CPU nominal. Medido (instancias calientes): P50 5 ms,
  P90 30 ms, 0 errores. Si aparecen errores 1102, cachear el HTML renderizado.

# Plan de migración definitiva de www.viverolascolonias.cl a Cloudflare

Estado: PROPUESTA. Nada de esto está autorizado ni ejecutado. No se ha tocado
el dominio, el DNS, `main` ni la página de producción.

## 1. Situación actual (verificada el 30-11-2026)

| Elemento | Estado |
|---|---|
| Registro del dominio | NIC Chile (.cl) — dueño del dominio: el vivero |
| DNS autoritativo | **Vercel DNS** (`ns1.vercel-dns.com`, `ns2.vercel-dns.com`) |
| DNSSEC | Desactivado |
| Hosting | Vercel Hobby, proyecto `vivero-las-colonias-web-2026` (uso comercial NO permitido) |
| Apex y www | Ambos responden 200 (sin redirección entre ellos); canonical = `https://viverolascolonias.cl` |
| HSTS | `max-age=63072000` (2 años): el sitio DEBE responder por HTTPS sin interrupción |
| Correo | `contacto@viverolascolonias.cl` publicado en la web. Los registros MX/SPF/DKIM/DMARC **no se pudieron leer** con el token disponible → hay que exportarlos (paso 0.1) |

## 2. Estrategia recomendada ($0)

Mover el **DNS** a una zona **Cloudflare Free** (cambiando los servidores de
nombre en NIC Chile) y servir la web con el Worker `vivero-web` (Workers Free)
como *Custom Domain*. Es la única vía gratuita: un Worker solo puede tomar un
dominio propio si la zona DNS está en Cloudflare. Certificados TLS: Universal
SSL de Cloudflare, automático y gratis. El dominio sigue registrado en NIC
Chile (sin costo nuevo; la renovación anual es la misma de siempre).

## 3. Fase 0 — Preparación (sin impacto en producción)

1. **Inventario DNS completo**: en Vercel → Domains → viverolascolonias.cl →
   DNS Records, copiar TODOS los registros (A, AAAA, CNAME, MX, TXT, CAA, SRV).
   Identificar el proveedor de correo por los MX (Google Workspace, Zoho,
   reenvío, etc.) y anotar SPF (`v=spf1 …`), DKIM (`…._domainkey`), DMARC
   (`_dmarc`) y verificaciones (`google-site-verification`, etc.).
2. **Zona en Cloudflare** (Free): "Add a site" → viverolascolonias.cl. Cloudflare
   importa registros; compararlos 1:1 con el inventario y completar los que
   falten. **Registros de correo en modo "DNS only" (nube gris).** Aún NO se
   cambian los servidores de nombre: no hay ningún efecto.
3. **CAA**: si existen registros CAA, agregar las autoridades que usa
   Cloudflare (letsencrypt.org, pki.goog, ssl.com) para que pueda emitir el
   certificado.
4. **Worker de producción** `vivero-web` (separado del de pruebas):
   `ENTORNO=produccion` (sin noindex, robots.txt y sitemap reales),
   catálogo del ERP de producción (requiere la migración del ERP real, o
   iniciar con la última copia válida / catálogo incluido).
5. **Ensayo general en workers.dev**: comparar página por página contra el
   sitio actual (texto, SEO, WhatsApp, sitemap; hoy 91/92 idénticas en modo
   incluido; la diferencia era solo robots.txt de pruebas), prueba en iPhone,
   carrito, imágenes, CPU.
6. **Cero 404**: toda URL del sitemap actual debe responder 200 o 301
   (clasificar los 23 productos inactivos: Disponible / Agotado /
   Descontinuado con redirección).
7. **Search Console**: confirmar acceso a la propiedad (si es de dominio, su
   TXT debe estar en la zona nueva).

## 4. Fase 1 — Cambio (ventana de bajo tráfico, ~1 hora de trabajo)

1. En la zona Cloudflare: Workers → `vivero-web` → *Custom Domains* →
   agregar `viverolascolonias.cl` y `www.viverolascolonias.cl` (mismo
   comportamiento actual: ambos 200, canonical al apex).
2. En NIC Chile: reemplazar los servidores de nombre por los 2 que asigna
   Cloudflare. (Requiere al dueño: acceso a NIC Chile.)
3. Durante la propagación (minutos a ~24 h) unos visitantes llegan a Vercel y
   otros a Cloudflare: **ambos deben estar operativos** (no borrar nada en
   Vercel). El correo no se interrumpe porque los MX son idénticos.
4. Verificar: certificado válido en apex y www, 200 en páginas clave, 301 de
   descontinuados, robots.txt/sitemap de producción, sin `X-Robots-Tag:
   noindex`, pedido por WhatsApp, envío y recepción de un correo de prueba.

## 5. Fase 2 — Seguimiento (30 días)

- Search Console: reenviar sitemap, revisar cobertura y errores 404/5xx.
- Cloudflare: errores y CPU del Worker (límite Free 10 ms; hoy P50 ~5 ms y
  caché de páginas activa), solicitudes/día (límite 100.000).
- Mantener el proyecto de Vercel intacto 30 días como respaldo; recién después
  decidir si se retira.

## 6. Reversión (si algo falla)

| Momento | Acción | Tiempo |
|---|---|---|
| Antes del paso 1.2 | Nada que revertir (producción intacta) | — |
| Después, problema en la web | En la zona Cloudflare quitar el Custom Domain y apuntar apex/www a Vercel (A `76.76.21.21` o los valores que indique Vercel, nube gris). Vercel sigue teniendo el dominio asignado | 5–10 min |
| Problema grave de DNS/correo | En NIC Chile volver a `ns1.vercel-dns.com` / `ns2.vercel-dns.com` (la zona de Vercel no se borra) | 1–24 h de propagación |

## 7. SEO: qué se conserva y cómo se verifica

- Mismo dominio, mismas URLs, mismo canonical, mismo sitemap, mismos títulos,
  descripciones, Open Graph y datos estructurados (verificado: 91/92 páginas
  idénticas; metadatos en `<head>` como en Vercel).
- HTTPS continuo (HSTS 2 años): certificado listo antes del cambio de NS.
- Productos retirados: 301 a la misma variedad u otra categoría, nunca 404.
- Producción sin `noindex` (prueba automática antes del cambio).
- Rendimiento igual o mejor (imágenes WebP con Cloudflare Images, caché de páginas).

## 8. Costos

$0 mensual: Cloudflare Free (DNS, Universal SSL, Workers Free, KV, Images
5.000 transformaciones/mes). La renovación del dominio en NIC Chile no cambia.
Sin tarjetas ni servicios pagados.

## 9. Lo que necesita el dueño

- Autorización explícita para cada fase.
- Acceso a NIC Chile (cambio de servidores de nombre) y a Vercel (exportar DNS).
- Confirmar proveedor de correo.

## 10. Herramientas ya preparadas (30-11-2026)

| Paso | Herramienta | Estado |
|---|---|---|
| Configuración del Worker de producción | `node scripts/nube/publicar-pruebas.mjs --produccion --solo-preparar` (genera `vivero-web`, ENTORNO=produccion, ERP real, sin noindex) | Lista; publicar exige `AUTORIZADO_PRODUCCION=1` y `KV_PRODUCCION` |
| Imágenes del sitio en el KV de producción | `scripts/nube/subir-imagenes.mjs` (con el id del KV nuevo) | Lista |
| Estados comerciales en la base real | `node scripts/nube/migrar-listas-web.mjs vivero-erp` (ERP; muestra el plan; `--aplicar` exige `AUTORIZADO_PRODUCCION=1`) | Lista; probada en pruebas |
| Verificación previa al cambio de DNS | `NODE_USE_ENV_PROXY=1 node scripts/nube/verificar-antes-de-migrar.mjs <url-candidata>` | Lista. Hoy (pruebas) bloquea: 23 URLs darían 404 hasta clasificar los productos inactivos, y el noindex propio de pruebas |
| Registros técnicos | Workers Logs sin datos privados (`registro-tecnico.js`), visibles en el panel de Cloudflare → Workers → Logs | Activos en pruebas |

Orden sugerido el día de la migración: (1) migrar el ERP real (kit
`scripts/migracion` del ERP, autorización aparte); (2) `migrar-listas-web.mjs
vivero-erp --aplicar`; (3) crear KV de producción, subir imágenes, publicar
`vivero-web`; (4) `verificar-antes-de-migrar.mjs` sin bloqueos; (5) Fase 1.

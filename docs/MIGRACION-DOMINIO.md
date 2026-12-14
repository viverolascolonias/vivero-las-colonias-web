# Plan de migración definitiva de www.viverolascolonias.cl a Cloudflare

Estado: PREPARADA, NO AUTORIZADA (actualizado 02-12-2026, ver sección 15).
No se ha tocado el dominio, el DNS, NIC Chile, `main` ni la web oficial (Vercel).

## 1. Situación actual (verificada el 30-11-2026)

| Elemento | Estado |
|---|---|
| Registro del dominio | NIC Chile (.cl) |
| DNS autoritativo | **Vercel DNS** (`ns1.vercel-dns.com`, `ns2.vercel-dns.com`), TTL de NS 6 h (21600 s) |
| DNSSEC | Desactivado (sin registro DS): nada que coordinar |
| Hosting | Vercel Hobby, proyecto `vivero-las-colonias-web-2026` (uso comercial NO permitido) |
| Apex y www | Ambos responden 200 (sin redirección entre ellos); canonical = `https://viverolascolonias.cl` |
| HSTS | `max-age=63072000` (2 años): el sitio DEBE responder por HTTPS sin interrupción |

### 1.1 Inventario DNS (consulta pública DNS-over-HTTPS; la API de Vercel no permite listar la zona con el token disponible)

| Nombre | Tipo | Valor | TTL | ¿Copiar a Cloudflare? |
|---|---|---|---|---|
| viverolascolonias.cl | A | 216.198.79.65 · 216.198.79.1 · 64.29.17.1 (Vercel) | 1800 | No: lo reemplaza el Custom Domain del Worker |
| www | A | IPs de Vercel | 1800 | No: Custom Domain del Worker |
| `*` (comodín) | A | IPs de Vercel (por eso `mail.` y `webmail.` "existen") | 1800 | No (opcional) |
| viverolascolonias.cl | TXT | `google-site-verification=…` (Search Console) | 60 | **Sí, idéntico** |
| viverolascolonias.cl | CAA | `0 issue "pki.goog"` · `"letsencrypt.org"` · `"sectigo.com"` | 60 | **Sí** (+ `ssl.com`, que también usa Cloudflare) |
| MX / SPF / DKIM / DMARC / MTA-STS / autodiscover | — | **No existen** | — | — |

### 1.2 Correo: hallazgo importante

**El dominio no tiene registros MX**: hoy `contacto@viverolascolonias.cl`
(publicado en la web) **no puede recibir correos**; los mensajes enviados a esa
dirección rebotan o se pierden. No hay proveedor de correo configurado (sin
SPF, DKIM ni DMARC). Consecuencia para la migración: **no hay correo que
interrumpir**. Propuesta opcional y gratuita una vez que el DNS esté en
Cloudflare: **Cloudflare Email Routing** ($0) para que `contacto@` reenvíe a
la casilla Gmail del vivero (crea MX + SPF automáticamente; se agrega DMARC
`p=none`). Enviar *como* `contacto@` desde Gmail requiere un servidor SMTP del
dominio (no incluido gratis): se seguiría respondiendo desde Gmail.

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

## 4. Fase 1 — Cambio con mínima interrupción

Por qué la interrupción esperada es prácticamente nula:
- Durante la propagación (los resolvers guardan los NS de Vercel hasta 6 h)
  Vercel sigue sirviendo el sitio sin cambios; quienes ya ven Cloudflare
  reciben el Worker con contenido equivalente (verificado URL por URL).
- No hay correo que pueda cortarse (sin MX).
- Sin DNSSEC: no hay que coordinar registros DS.

Pasos (ventana de bajo tráfico, p. ej. domingo 23:00):
1. (Días antes) Zona en Cloudflare Free creada con: TXT de Search Console,
   CAA (pki.goog, letsencrypt.org, sectigo.com, ssl.com). Worker `vivero-web`
   publicado en workers.dev y `verificar-antes-de-migrar.mjs` SIN bloqueos.
2. En Cloudflare: Workers → `vivero-web` → Custom Domains → agregar
   `viverolascolonias.cl` y `www.viverolascolonias.cl`.
3. En NIC Chile: reemplazar `ns1/ns2.vercel-dns.com` por los 2 NS que asigna
   Cloudflare. **No borrar nada en Vercel** (proyecto ni zona).
4. Cloudflare activa la zona (minutos a pocas horas) y emite el certificado
   Universal SSL (normalmente < 15 min). Riesgo residual: un visitante que
   resuelva ya a Cloudflare antes de emitirse el certificado vería un error
   TLS durante esos minutos (por HSTS no hay respaldo HTTP). Por eso se hace
   en horario de bajo tráfico y se verifica el certificado de inmediato.
5. Verificar: certificado válido (apex y www), 200 en páginas clave, 301 de
   descontinuados, robots.txt/sitemap de producción, sin `noindex`, carrito y
   pedido por WhatsApp, imágenes. Search Console sigue verificada (TXT).
6. (Opcional, $0) Email Routing para `contacto@` → Gmail, y enviar un correo
   de prueba.

## 5. Fase 2 — Seguimiento (30 días)

- Search Console: reenviar sitemap, revisar cobertura y errores 404/5xx.
- Cloudflare: errores y CPU del Worker (límite Free 10 ms; hoy P50 ~5 ms y
  caché de páginas activa), solicitudes/día (límite 100.000).
- Mantener el proyecto de Vercel intacto 30 días como respaldo; recién después
  decidir si se retira.

## 6. Reversión (si algo falla)

| Momento | Acción | Efecto |
|---|---|---|
| Antes del paso 1.3 | Nada que revertir | Producción intacta |
| Problema en la web, zona Cloudflare activa | Quitar los Custom Domains y crear en Cloudflare `A @ 76.76.21.21` y `CNAME www cname.vercel-dns.com` (nube gris, TTL 300). Vercel conserva el dominio asignado y vuelve a servir | 5–10 min |
| Problema grave de DNS | En NIC Chile volver a `ns1.vercel-dns.com` / `ns2.vercel-dns.com` (la zona de Vercel se conservó intacta) | hasta ~6 h (TTL de NS) |
| Correo | No aplica hoy (sin MX). Si se activó Email Routing y falla, se desactiva en Cloudflare | inmediato |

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

## 11. Orden definitivo (aprobado como plan; cada paso requiere autorización)

1. **ERP de producción** (repositorio del ERP, `docs/MIGRACION-PRODUCCION.md`):
   promover pruebas → `vivero-erp`, Face ID, Gmail/OpenFactura.
2. **Web de producción en workers.dev** (sin dominio todavía):
   crear KV de la web, `subir-imagenes.mjs`, `publicar-pruebas.mjs --produccion`
   con `AUTORIZADO_PRODUCCION=1 KV_PRODUCCION=<id>` → `vivero-web`, conectado
   por service binding a `vivero-erp`. Esperar la primera sincronización
   (≤ 5 min) y comprobar 71 fichas.
3. **Verificación sin bloqueos**: `verificar-antes-de-migrar.mjs
   https://vivero-web.viverolascolonias.workers.dev` (0 URLs con 404, sin
   noindex, sitemap/robots de producción, HTTPS).
4. **Zona Cloudflare Free** con el archivo `docs/zona-cloudflare-viverolascolonias.cl.txt`
   (TXT de Search Console + CAA). Sin MX que copiar.
5. **Cambio de servidores DNS en NIC Chile** (sección 12) + Custom Domains
   del Worker (sección 13).
6. **Email Routing** para contacto@ (sección 14), opcional y gratis.

## 12. Instrucciones para NIC Chile (las realiza el dueño)

1. Al crear la zona, Cloudflare muestra **dos servidores de nombre** con forma
   `nombre.ns.cloudflare.com` (anotarlos exactamente; son propios de la cuenta).
2. Entrar a https://www.nic.cl con la cuenta del titular del dominio →
   **Mis dominios** → `viverolascolonias.cl` → opción para **modificar los
   servidores de nombre (DNS)**.
3. Reemplazar `ns1.vercel-dns.com` y `ns2.vercel-dns.com` por los dos de
   Cloudflare. Dejar vacíos los campos de dirección IP (no se usan "glue").
   No activar DNSSEC por ahora (hoy está desactivado).
4. Guardar. NIC Chile publica el cambio normalmente en minutos u horas; los
   resolvers del mundo pueden seguir usando Vercel hasta ~6 h (TTL actual de
   los NS). Durante ese tiempo ambos sitios responden con el mismo contenido.
5. En Cloudflare la zona pasa a **Active** cuando detecta el cambio.

## 13. Activación de HTTPS sin interrupción

- Los **Custom Domains** del Worker (`viverolascolonias.cl` y
  `www.viverolascolonias.cl`) se agregan en Workers → `vivero-web` →
  Settings → Domains & Routes, ANTES o justo después del cambio en NIC Chile.
  Cloudflare emite el certificado automáticamente (Universal SSL, gratis,
  autoridades permitidas por el CAA) en cuanto la zona está activa.
- El Worker de producción ya fuerza HTTPS (http → https 301) y envía
  `Strict-Transport-Security: max-age=63072000`, igual que Vercel hoy
  (probado en local: http → 301, https → HSTS, pruebas sin HSTS).
- Verificación inmediata tras activar: `curl -I https://viverolascolonias.cl`
  y `https://www.viverolascolonias.cl` → 200 con certificado válido;
  `verificar-antes-de-migrar.mjs https://www.viverolascolonias.cl` sin bloqueos.
- Riesgo residual: quien llegue a Cloudflare en los minutos previos a la
  emisión del certificado vería un error HTTPS (no hay respaldo HTTP por
  HSTS). Mitigación: horario de bajo tráfico y comprobar el certificado de
  inmediato; si demora, aplicar la reversión rápida (sección 6).

## 14. Correo contacto@viverolascolonias.cl con Cloudflare Email Routing ($0)

Hoy el dominio NO recibe correos (sin MX). Con la zona activa en Cloudflare:
1. Email → Email Routing → **Enable**. Cloudflare agrega solo los registros
   necesarios (MX `route1/2/3.mx.cloudflare.net` y SPF
   `v=spf1 include:_spf.mx.cloudflare.net ~all`).
2. **Destination addresses** → agregar la casilla Gmail del vivero →
   confirmar el correo de verificación que llega a Gmail (paso del dueño).
3. **Routing rules** → `contacto@viverolascolonias.cl` → enviar a esa casilla.
4. Agregar DMARC informativo: TXT `_dmarc` = `v=DMARC1; p=none;`.
5. Probar: enviar un correo desde otra cuenta a contacto@ y verificar que
   llega a Gmail. Las respuestas salen desde Gmail (enviar *como* contacto@
   necesita un servidor SMTP del dominio, que no es gratis).
Reversión: desactivar Email Routing (vuelve a no recibir, como hoy).

## 15. Estado al 02-12-2026 y autorizaciones mínimas pendientes

### 15.1 Ya hecho (sin tocar dominio ni DNS)
- ERP de producción `vivero-erp` en Cloudflare (D1 + KV), Face ID de la dueña
  registrado (01-12-2026), respaldo diario cifrado, alertas de consumo
  (activas al conectar el token de solo lectura CF_ANALYTICS_TOKEN).
- Web definitiva `vivero-web` en https://vivero-web.viverolascolonias.workers.dev,
  publicada por Workers Builds desde la versión aprobada
  (`despliegue/produccion.txt`), con Static Assets (1 solicitud de Worker por
  página), noindex SOLO en *.workers.dev, HSTS y http→https.
- Bandeja de pedidos web «Por revisar» activa (sin ventas, pagos, boletas ni
  stock antes de la confirmación de la dueña).
- Promoción de arbustivas administrable desde el ERP (franja + carrito + ERP).

### 15.2 Requisitos técnicos antes de migrar (los resuelve Claude)
1. Sincronización automática ERP → web: verificada el 02-12-2026 (la tarea
   programada cada 5 min responde 200 y aplica los cambios; el ERP guarda el
   catálogo 60 s en memoria, por lo que un cambio llega a la web en ≤ ~6 min).
2. Repetir `verificar-antes-de-migrar.mjs` (0 bloqueos) y la prueba iPhone
   (carrito + WhatsApp interceptado) justo antes del cambio.
3. Confirmar que al servir en el dominio propio desaparece el noindex
   (Worker: `noIndexar`; assets: regla `_headers` solo para el host workers.dev).

### 15.3 Autorizaciones e intervenciones mínimas de la dueña (en orden)
| # | Qué | Quién | Tiempo |
|---|---|---|---|
| 1 | Autorizar por escrito la migración del dominio (fecha y hora de bajo tráfico) | Dueña | — |
| 2 | Crear la zona `viverolascolonias.cl` en Cloudflare (plan Free) — el token actual NO tiene permiso de zonas | Dueña (Claude guía paso a paso) | 2 min |
| 3 | Claude carga los registros (TXT de Search Console + CAA) y comprueba la zona | Claude | — |
| 4 | Cambiar los 2 servidores DNS en NIC Chile por los de Cloudflare (sección 12) | Dueña (Claude guía) | 5 min |
| 5 | Agregar los Custom Domains `viverolascolonias.cl` y `www` al Worker `vivero-web` (si el token no lo permite, lo hace la dueña con guía) | Claude / Dueña | 2 min |
| 6 | Email Routing: confirmar el correo de verificación que llega al Gmail | Dueña | 1 min |
| 7 | 30 días después: autorizar (o no) dar de baja el proyecto de Vercel (se recomienda mantenerlo como respaldo sin costo) | Dueña | — |

Reversión en cualquier momento: volver a poner `ns1/ns2.vercel-dns.com` en NIC
Chile (sección 6); Vercel sigue intacto mientras dure el seguimiento.

### 15.4 Verificación previa repetida el 02-12-2026 (solo lectura)
- DNS público (DoH): NS `ns1/ns2.vercel-dns.com` (TTL 6 h); A apex/www a Vercel;
  TXT `google-site-verification=…` (copiar idéntico); CAA `letsencrypt.org`,
  `sectigo.com`, `pki.goog` (agregar `ssl.com` para Cloudflare); comodín `*`
  a Vercel; SIN MX/SPF/DKIM/DMARC (no hay correo que interrumpir); sin DNSSEC.
- Certificados actuales: Let's Encrypt (apex y www), vencen 20-01-2027. En
  Cloudflare, Universal SSL emite el suyo al activar la zona (CAA lo permite).
- Redirecciones actuales: `http://` → `https://` con 308 (Vercel); apex y www
  responden 200 sin redirigir entre sí; canonical = `https://viverolascolonias.cl`.
  El Worker replica: http → https (301, equivalente para SEO) y sirve ambos.
- HSTS: `max-age=63072000` en ambos sitios (el Worker de producción lo envía igual).
- SEO: `verificar-antes-de-migrar.mjs` → 86/86 URLs del sitemap oficial
  responden 200; 78 idénticas (texto, title, description, canonical, Open
  Graph, enlaces de WhatsApp); 8 difieren solo por la ficha "Freedom
  Trepadora" (Agotado, visible en la web nueva por decisión de la dueña);
  0 bloqueos. noindex solo en workers.dev.
- Zona a importar: `docs/zona-cloudflare-viverolascolonias.cl.txt` (TXT + CAA).

### 15.5 Costos y límites gratuitos después de migrar (verificado 02-12-2026)

Costo adicional de la migración: **$0**. La cuenta Cloudflare no tiene medio de
pago: ningún servicio puede cobrar; al llegar a un límite Cloudflare rechaza
(no factura). NIC Chile: solo la renovación anual del dominio que ya se paga hoy
(no cambia). Vercel Hobby: gratis (se mantiene como respaldo).

| Servicio usado | Plan | Costo | Límite gratuito | Uso real (01-12-2026, día completo) |
|---|---|---|---|---|
| Zona DNS `viverolascolonias.cl` | Cloudflare Free | $0 | consultas DNS ilimitadas | — (hoy en Vercel DNS) |
| Certificados SSL (Universal SSL, apex + www) | Free | $0 | incluido | — |
| Custom Domains del Worker `vivero-web` | Workers Free | $0 | incluido | — |
| Solicitudes a Workers (web + ERP, toda la cuenta) | Workers Free | $0 | 100.000/día | 1.614 (1,6 %) |
| Archivos estáticos de la web (JS, CSS, fotos) | Static Assets | $0 | ilimitados, no cuentan | — |
| Base D1 (ERP) | D1 Free | $0 | 100.000 escrituras · 5.000.000 lecturas/día · 5 GB | 77 escrituras · 410.856 lecturas (8 %) · 0,8 MB |
| KV (fotos, catálogo, respaldos) | KV Free | $0 | 100.000 lecturas · 1.000 escrituras/día · 1 GB | 4.473 lecturas · 2 escrituras |
| Workers Builds (publicación desde GitHub) | Free | $0 | 3.000 min/mes | ≤ ~300 min/mes previstos (tope automático de 40 recompilaciones por fotos) |
| Tareas programadas | Workers Free | $0 | 5 por cuenta | 4 |
| Email Routing (contacto@ → Gmail) | Free | $0 | incluido | — |
| Cloudflare Images (respaldo de /_next/image) | Free | $0 | 5.000 transformaciones únicas/mes | casi 0 (fotos ya optimizadas al compilar) |

Capacidad (MEDIDA el 02-12-2026, no supuesta; documentación oficial: 100.000
solicitudes/día por cuenta, se reinicia 00:00 UTC, Error 1027 al superarlo;
los archivos estáticos no cuentan salvo con `run_worker_first`, que NO se usa):
- Web, visita con compra (portada → Rosales → ficha → carrito → enviar):
  5 solicitudes de Worker + 1 de la copia a la bandeja (≈ 6; 83 archivos
  estáticos gratis). Visita de solo mirar 3 páginas: ≈ 3.
- Además cuentan: buscadores y bots (1 por página que piden), rutas
  inexistentes que prueban los bots (404), robots.txt, sitemap.xml y vistas
  previas de enlaces (/images/...). Una llamada de la web al ERP por service
  binding puede contar también (se calcula como si contara).
- Fijo diario: tareas programadas ≈ 720 (+ ≈ 576 llamadas web→ERP).
- ERP (sirve sus propios archivos desde el Worker): sesión con ingreso + 5
  pantallas = 152 solicitudes; un día de uso intenso ≈ 2.000–6.000.
- Disponible para la web: ≈ 90.000/día → del orden de 15.000–30.000 visitas
  diarias (según páginas por visita y tráfico de bots). Uso real 01-12: 1.614.
- Al 100 % se bloquean TODOS los Workers de la cuenta (web y ERP) hasta las
  00:00 UTC: por eso las alertas al 50/75/90 % (requieren el token de solo
  lectura).
NO activar en el panel nada que
pida plan pago (Workers Paid, Argo, Load Balancing, Images Paid, etc.).

## 16. Preparación Fase 1 (14-12-2026) — lista para ejecutar, NO ejecutada

Autorización recibida: preparar todo sin cambiar DNS. Verificación repetida hoy
(solo lectura, DNS público por DoH y páginas públicas):

| Punto | Resultado 14-12-2026 | Acción el día del cambio |
|---|---|---|
| NS | `ns1/ns2.vercel-dns.com`, TTL 21600 s (6 h) | Reemplazar en NIC Chile por los 2 NS de Cloudflare |
| Apex A | 216.198.79.65 · 64.29.17.1 (Vercel), TTL 1800 | No se copian: Custom Domain del Worker |
| www A | 64.29.17.65 · 216.198.79.1 (Vercel), TTL 1800 | Ídem |
| AAAA | No existen | — |
| TXT | `google-site-verification=Ial7xbd1IZJ2XnOtwg6iBX_ePuT8BIEgKx6UwF8CFHQ`, TTL 60 | Copiar idéntico (ya en `docs/zona-cloudflare-viverolascolonias.cl.txt`) |
| CAA | letsencrypt.org · pki.goog · sectigo.com | Copiar + agregar `ssl.com` |
| MX / SPF / DMARC | No existen (contacto@ no recibe correo) | Opcional: Email Routing |
| DNSSEC (DS en .cl) | No hay DS | Nada que coordinar |
| robots.txt actual | Allow /, Disallow /carrito, Sitemap apex | Idéntico en `app/robots.ts` (ENTORNO=produccion) |
| Canonical | `https://viverolascolonias.cl/...` (apex) | Mismo SITE_URL |
| Sitemap | 86 URLs (48 rosales, 22 plantas, categorías, guías) | Mismas URLs: el ERP publica los mismos 70 productos |
| Search Console | Propiedad verificada por TXT en el DNS | Al copiar el TXT sigue verificada sin pasos extra |
| Carrito y WhatsApp | Funcionan en vivero-web (fichas y revalidación /api/carrito) | Repetir la prueba iPhone justo antes |
| Sincronización ERP | OK; reforzada hoy (reintento + causa del último corte) | Ver CLAUDE.md "Sincronización" |
| Merchant Center | Feed listo (docs/MERCHANT-CENTER.md) | Registrar después del cambio |

Bloqueos técnicos conocidos: ninguno nuevo. `verificar-antes-de-migrar.mjs`
debe repetirse desde un entorno que llegue a *.workers.dev (el proxy de las
sesiones lo bloquea): se ejecuta en la compilación de Workers Builds o lo
reemplaza la comparación por WebFetch (14-12: fichas Freedom AB/MP/Trepadora,
robots y sitemap coinciden).

Riesgo a vigilar: HSTS de 2 años → el certificado de Cloudflare debe estar
activo antes de que los visitantes resuelvan a Cloudflare. Por eso el orden
es: zona creada y Custom Domains agregados → cambio de NS en horario de bajo
tráfico (domingo 23:00) → verificar certificado apex y www en minutos.

Reversión: sección 6 (sin cambios). Vercel y su zona DNS NO se tocan durante
30 días.

Intervenciones de la dueña (todas desde Safari, con guía paso a paso):
1) autorizar fecha/hora; 2) crear la zona Free en Cloudflare (2 min);
3) cambiar los 2 NS en NIC Chile (5 min); 4) si el token no alcanza, agregar
los 2 Custom Domains (2 min).

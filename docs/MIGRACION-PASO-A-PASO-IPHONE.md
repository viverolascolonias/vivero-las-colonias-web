# Migración de www.viverolascolonias.cl a Cloudflare — guía para el iPhone

Estado: LISTA, NO AUTORIZADA (14-12-2026). Nada de esto se ha ejecutado.
Plan técnico completo y reversión detallada: `docs/MIGRACION-DOMINIO.md`.

Tiempo total de la dueña: ~10 minutos, en 3 momentos. Todo desde Safari.
Claude hace las verificaciones antes y después de cada paso.

## Antes (Claude, sin intervención)

1. Publicar en `vivero-web` la versión aprobada (feed, protección de ventas,
   mejoras móviles) — requiere la aprobación de la versión.
2. Comprobar en `vivero-web.viverolascolonias.workers.dev`: 86/86 URLs del
   sitemap oficial responden 200 (o 301 si un producto se descontinuó), fichas
   con mismo precio/estado que el ERP, carrito y WhatsApp, `/feed/google.xml`.
3. Confirmar que la sincronización está al día (`/api/estado-catalogo` →
   `frescura.alDia = true`).

## Momento 1 — Crear la zona en Cloudflare (dueña, 3 min, cualquier día)

No cambia nada para los clientes: la web sigue en Vercel hasta el momento 2.

1. Abrir https://dash.cloudflare.com e iniciar sesión.
2. Tocar «Agregar un dominio» (Add a domain / Onboard a domain).
3. Escribir `viverolascolonias.cl` → elegir «Importar registros DNS
   automáticamente» (Quick scan) → Continuar.
4. Plan: **Free ($0)**. No ingresar tarjeta. Continuar.
5. En la lista de registros DNS que aparece, NO tocar nada y tocar
   «Continuar»/«Continue to activation». (Claude los revisa y corrige después.)
6. Cloudflare muestra **2 servidores de nombre** (algo como
   `xxxx.ns.cloudflare.com` y `yyyy.ns.cloudflare.com`). Hacer una captura de
   pantalla y enviarla a Claude. NO cambiar todavía nada en NIC Chile.

Claude entonces deja la zona exactamente así (y lo verifica):

| Tipo | Nombre | Valor | Proxy | Motivo |
|---|---|---|---|---|
| TXT | `@` | `google-site-verification=Ial7xbd1IZJ2XnOtwg6iBX_ePuT8BIEgKx6UwF8CFHQ` | — | Mantiene verificado Search Console y Merchant Center |
| CAA | `@` | `0 issue "letsencrypt.org"` | — | Certificados (igual que hoy) |
| CAA | `@` | `0 issue "pki.goog"` | — | Certificados (Google Trust Services, usado por Cloudflare) |
| CAA | `@` | `0 issue "sectigo.com"` | — | Igual que hoy |
| CAA | `@` | `0 issue "ssl.com"` | — | Nuevo: autoridad que también usa Cloudflare |
| A/CNAME de `@`, `www` y `*` | — | (los importados que apuntan a Vercel) | — | Se ELIMINAN de la zona nueva: los reemplazan los dominios personalizados del Worker |

No hay MX, SPF, DKIM ni DMARC que copiar (hoy no existen) ni DNSSEC.

## Momento 2 — Dominios del Worker + NIC Chile (dueña, 7 min, domingo ~23:00)

Orden pensado para que no haya ni un minuto sin HTTPS (el sitio tiene HSTS de
2 años: sin certificado válido el navegador no abre la página).

1. (Claude) Confirmar «listo para cambiar» con todas las verificaciones verdes.
2. (Dueña) En Cloudflare → Workers y Pages → `vivero-web` → Configuración →
   Dominios y rutas → «Agregar» → «Dominio personalizado» →
   `viverolascolonias.cl` → Agregar. Repetir con `www.viverolascolonias.cl`.
   (Cloudflare acepta agregarlos aunque la zona aún esté «Pendiente».)
3. (Dueña) Entrar a https://www.nic.cl → «Mis dominios» →
   `viverolascolonias.cl` → «Modificar servidores de nombre (DNS)».
   Reemplazar `ns1.vercel-dns.com` y `ns2.vercel-dns.com` por los 2 de la
   captura. Dejar vacíos los campos de IP. No activar DNSSEC. Guardar.
4. Listo para la dueña. Desde aquí todo lo hace Claude.

## Después (Claude, mismas horas)

Cada 10–15 min hasta completar:
- Zona «Activa» en Cloudflare; certificados válidos para apex y www
  (emisor Google Trust Services o Let's Encrypt, vigencia > 60 días).
- `http://` → `https://` (301) y HSTS presente; apex y www responden 200
  con canonical `https://viverolascolonias.cl/...` (igual que hoy).
- robots.txt de producción (Allow /, Disallow /carrito, Sitemap) y SIN
  `noindex` en el dominio (el noindex queda solo en *.workers.dev).
- 86/86 URLs del sitemap: 200 (o 301 hacia la misma variedad/categoría).
- Fichas: precio y estado = ERP; carrito → WhatsApp con el mensaje correcto.
- `/feed/google.xml`: XML válido; `?diagnostico=fotos`: todas las fotos con
  copia.
- Search Console sigue verificada (mismo TXT) → reenviar sitemap.
Durante ~6 h algunos visitantes aún verán Vercel (caché de DNS): ambos
sitios muestran el mismo catálogo, así que no hay ventas afectadas.

## Reversión (si algo sale mal)

| Problema | Qué hace Claude / la dueña | Tiempo |
|---|---|---|
| Antes del paso 3 del momento 2 | Nada que revertir (Vercel sigue sirviendo) | — |
| La web nueva falla con la zona activa | Quitar los dominios personalizados y crear `A @ 76.76.21.21` y `CNAME www cname.vercel-dns.com` sin proxy (vuelve Vercel) | 5–10 min |
| Problema grave de DNS | Dueña: en NIC Chile volver a `ns1.vercel-dns.com` / `ns2.vercel-dns.com` | hasta ~6 h |
| Certificado demora | La web nueva no se muestra hasta tenerlo; si pasa de 30 min, reversión anterior | — |

Vercel (proyecto y zona) NO se toca durante 30 días.

## Por qué no afecta ventas ni posicionamiento

- Mismas URLs, títulos, descripciones, canonical, datos estructurados,
  sitemap y robots (verificado URL por URL antes del cambio).
- HTTPS continuo; sin correo que cortar; Search Console sigue verificada.
- El carrito y WhatsApp funcionan igual; la web nueva además refleja el ERP en
  minutos (hoy www es una copia fija del 02-12).
- Si el ERP fallara, la web sigue mostrando la última copia válida y avisa en
  el carrito que el vivero confirmará precio y disponibilidad.

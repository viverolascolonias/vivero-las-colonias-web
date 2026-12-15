# Verificaciones 15-12-2026 (sesión principal, solo lectura)

## Sincronización ERP ↔ webs (WebFetch, 15-12 ~10:40 Chile)
- ERP producción: 70 productos (47 disponibles, 23 agotados), generado 13:40 UTC.
- Precio y estado, producto por producto, ERP = vivero-web = www (Vercel):
  35 arbustivas, 7 medio pie, 6 trepadoras, 22 plantas → 70/70 iguales.
- vivero-web: origen erp, versión 8d45… (sin cambios comerciales desde 02-12).
- Promoción: activa, $5.200 desde 6, hasta 2026-12-20; mayoristas 4.200/3.800.
- Embalaje: aún no existe en el ERP de producción (se desarrolla en pruebas).

## Fin automático de la Promoción Navidad
- ERP: promocionVigente() deja de aplicarla el 21-12 00:00 Chile (probado
  14-12, también la hora real de Chile en la versión nueva).
- Web Cloudflare: oculta franja/precio por fecha (servidor y navegador).
- www (Vercel, main aa57433): fin fijo en el código 2026-12-21T03:00Z;
  FranjaOfertaNavidad y PrecioOferta recalculan en el navegador. El HTML
  generado al compilar puede seguir mostrando $5.200 hasta que el navegador lo
  corrige (Google podría verlo en el HTML). Verificación real programada para
  el 21-12 00:15 Chile.

## Acceso a Cloudflare desde las sesiones
- Causa: la red de la sesión bloquea api.cloudflare.com y *.workers.dev
  (proxy: «this session's network settings don't allow this host»), y el token
  de permisos mínimos (creado 29-11, vence 28-02-2027) estaba guardado en el
  entorno de una sesión anterior, no en esta.
- Publicar NO lo necesita: Workers Builds publica desde GitHub con su propio
  token (sin claves en sesiones ni en GitHub).
- Para que Claude verifique en vivo (workers.dev) y opere D1/KV de pruebas:
  la dueña permite esos dominios en claude.ai (navegador) → Configuración →
  Capacidades (dominios permitidos de la red). El token NO se pega en el chat.
- Alternativa sin token para datos: Conector Vivero (OAuth + Face ID).

## Correo contacto@viverolascolonias.cl
- Causa verificada (DNS público): el dominio no tiene registros MX (ni SPF /
  DMARC); su DNS está en Vercel. Ningún servidor acepta correo para @dominio.
- Solución gratis recomendada: Cloudflare Email Routing (reenvío a Gmail) al
  migrar los DNS (27-12): MX + SPF automáticos, verificación del Gmail destino.
- Antes del 27-12 solo se podría con un cambio en Vercel DNS (no autorizado) o
  mostrando provisionalmente otro correo (requiere publicar www en Vercel).

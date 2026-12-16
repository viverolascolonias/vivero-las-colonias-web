# Publicación y migración — domingo 27-12-2026, 23:00 (Chile) — PROCEDIMIENTO DEFINITIVO

Estado (16-12-2026): PLANIFICADO. La autorización definitiva la da la dueña
el mismo 27-12, después de ver los respaldos y la lista previa en verde.
Este documento manda; el detalle técnico está en:
- ERP: `docs/PUBLICACION-COORDINADA.md` (repo ERP)
- Dominio: `docs/MIGRACION-DOMINIO.md` y `docs/MIGRACION-PASO-A-PASO-IPHONE.md`

Sin claves en el chat: Claude publica solo con `git push` (Workers Builds) y
verifica por páginas públicas y el Conector. Todo lo que exige entrar al panel
de Cloudflare, a NIC Chile o al ERP con Face ID lo hace la dueña desde su iPhone.
No se traslada ningún dato real al ambiente de pruebas.

## 1. Registro de versiones candidatas (congeladas)

| Sistema | Producción hoy (vuelta atrás) | Candidata aprobada | Rama |
|---|---|---|---|
| ERP `vivero-erp` | `5f78325` | `4ffa2d9` | `claude/erp-cloudflare` |
| Web `vivero-web` | `acd078a` | `4108850` | `claude/web-cloudflare-pruebas` |
| www (dominio) | Vercel, copia estática del 02-12 (`main` aa57433) | Worker `vivero-web` | — |

Después de los candidatos solo hay commits de documentación (verificable con
`git diff --stat <candidato> HEAD -- . ':!docs'` → vacío). Lo que se publica es
exactamente el commit candidato escrito en `despliegue/produccion.txt`.
Si apareciera un error que obligue a cambiar código, se informa a la dueña y
el candidato nuevo se vuelve a probar en pruebas antes del 27-12.

## 2. Lista previa (27-12)

Claude — tarea programada el 27-12 a las 20:00 (envía «LISTO / NO LISTO»):
- [ ] Web de PRUEBAS con los candidatos: flujo de compra completo (`scripts/pruebas-en-vivo/flujo-vivo.mjs`, 37/37). Las pruebas internas del ERP (cancelación, reservas, respaldos, importador) quedaron verdes el 16-12 con los mismos candidatos y no se repiten (requerirían un nuevo acceso temporal).
- [ ] `vivero-web.workers.dev` (producción actual): 86/86 URLs del sitemap oficial 200/301; sincronización al día.
- [ ] Candidatos sin cambios de código (`git diff --stat`).
- [ ] Promoción Navidad terminada en las 4 plataformas (§7).
- [ ] Workers sin errores; consumo bajo los límites gratuitos.
- [ ] Zona de Cloudflare revisada (capturas del Momento 1).

Dueña (iPhone, ~6 min, 22:00–22:45) — funciones que YA existen en el ERP de producción actual (5f78325), verificado en su código:
1. ERP de producción → «Respaldos» → «Respaldar ahora».
2. En «Descargar un respaldo a este dispositivo»: escribir una frase (12+ caracteres, guardarla aparte) en «Frase de respaldo» y en «Repetir frase» → marcar «Incluir fotografías» → «Descargar respaldo completo» → guardar en Archivos.
3. En «Restaurar desde un archivo»: elegir ese archivo → escribir la misma frase → «Revisar archivo». Enviar captura del resumen (tablas, registros, fotos). **NO tocar «Restaurar estos datos».**
4. Nadie registra pedidos entre 23:00 y 23:45.
5. Escribir «AUTORIZO PUBLICACIÓN Y MIGRACIÓN» (o «POSTERGAR»).

«NO LISTO» (se posterga sin costo): prueba en rojo, respaldo no verificado, URL ≠ 200/301, noindex en producción, sincronización atrasada.

## 3. Orden técnico (verificado con la documentación de Cloudflare, 16-12)

Cloudflare exige que la zona esté **activa** para agregar un dominio
personalizado a un Worker. Por eso el orden que evita cortes es:

1. **Zona preparada con los mismos registros de Vercel** («Solo DNS»): al cambiar
   los servidores en NIC Chile, Cloudflare responde exactamente lo mismo que
   Vercel DNS → los visitantes siguen viendo el sitio de Vercel. Sin corte.
2. **Publicar ERP y web** en sus direcciones workers.dev (no afecta al dominio).
3. **NIC Chile → servidores de Cloudflare.** Sin corte (mismos registros).
4. Esperar zona «Activa» y certificado Universal «Activo» (minutos a horas).
5. **Cambio a la web nueva**: agregar los dominios personalizados del Worker
   (si Cloudflare indica que ya existe un registro, borrar ese registro y
   agregarlo de inmediato). El certificado Universal ya cubre apex y www, así
   que HTTPS funciona desde el primer momento (importante: el sitio tiene HSTS).
6. Email Routing (requiere zona activa).

| Hora | Paso | Quién | Comprobación |
|---|---|---|---|
| 23:00 | ERP: `4ffa2d9` → `produccion.txt` (repo ERP) | Claude | Workers Builds: respaldo + Time Travel + verificación; si falla, vuelve solo a `5f78325` |
| 23:10 | Revisar ERP | Claude + dueña | /acceso 200; privadas → /acceso; MCP 401 sin token; Conector 19 herramientas; catálogo con mismos productos/precios/estados + embalaje 5.000/5; la dueña abre el panel con Face ID |
| 23:15 | Web: `4108850` → `produccion.txt` (repo web) | Claude | 86/86 URLs, fichas = ERP, carrito, WhatsApp (interceptado), feed, políticas ocultas |
| 23:30 | Momento 2: NIC Chile | Dueña | el sitio sigue respondiendo (Vercel) |
| Zona activa (normalmente 28-12) | Momento 3: dominios del Worker + correo | Dueña | §5 |

## 4. Intervenciones de la dueña en el iPhone (Safari) — 3 momentos, ~15 min en total

### Momento 1 — entre el 21 y el 23-12 (5 min). Los clientes no notan nada.
1. dash.cloudflare.com → «Agregar un dominio» → `viverolascolonias.cl` → «Importar registros automáticamente» → Continuar.
2. Plan **Free ($0)**. No ingresar tarjeta.
3. En la lista de registros: NO borrar nada. En los registros A o CNAME de `viverolascolonias.cl`, `www` y `*`, si la nube está naranja («Redirigido mediante proxy»), tocarla para dejarla gris («Solo DNS»).
4. Captura de TODA la lista de registros (es además la copia de seguridad del DNS) y de los **2 servidores de nombre** → enviarlas a Claude. NO tocar NIC Chile todavía.

### Momento 2 — domingo 27-12, cuando Claude diga «ADELANTE» (3 min)
1. nic.cl → Mis dominios → `viverolascolonias.cl` → Modificar servidores de nombre.
2. Reemplazar `ns1.vercel-dns.com` y `ns2.vercel-dns.com` por los 2 de Cloudflare. Sin IP, sin DNSSEC. Guardar.
3. Escribir «LISTO» a Claude. Nada más esa noche.

### Momento 3 — cuando Cloudflare envíe el correo de zona activa (8 min; Claude avisa)
1. Cloudflare → `viverolascolonias.cl` → SSL/TLS → Certificados perimetrales: el certificado «Universal» debe decir «Activo». Si no, esperar y avisar a Claude.
2. Workers y Pages → `vivero-web` → Configuración → Dominios y rutas → Agregar → Dominio personalizado → `viverolascolonias.cl` → Agregar.
   Si aparece un aviso de que ya existe un registro DNS: ir a DNS → Registros, borrar el registro A de `viverolascolonias.cl` y volver de inmediato a agregar el dominio.
3. Repetir el paso 2 con `www.viverolascolonias.cl`.
4. Escribir «DOMINIOS LISTOS» a Claude.
5. Correo: Email → Email Routing → Habilitar → destino `viverolascoloniaspaine@gmail.com` (confirmar el correo que llega a Gmail) → regla `contacto@viverolascolonias.cl` → esa casilla. Desde otra cuenta enviar un correo de prueba a contacto@ y avisar si llegó.

Solo después de esa prueba Claude activa `CORREO_DOMINIO_ACTIVO` en la web (cambio de 1 línea, con su autorización). Hasta entonces la web muestra Gmail + WhatsApp.

## 5. Comprobaciones posteriores

Tras el Momento 3 (Claude, páginas públicas, cada 10–15 min durante 2 h):
- apex y www: 200 desde Cloudflare; `http://` → `https://` 301; HSTS; certificado válido.
- 86/86 URLs del sitemap con el mismo canonical, título y descripción que hoy (o 301 a la misma variedad/categoría si se descontinuó).
- robots.txt de producción (Allow /, Sitemap) y SIN noindex en el dominio (noindex solo en *.workers.dev).
- Fichas: precio y estado = ERP; carrito → WhatsApp; copia «Por revisar» en el ERP.
- `/feed/google.xml` válido con todas las fotos.
24 h: respaldo automático (04:20) presente y cifrado; sincronización al día; sin errores; reservas con 48 h; ninguna liberación de pagados o con acuerdo especial.
7 días: Search Console sin errores nuevos; la dueña revisa la facturación de Cloudflare: $0 y sin medio de pago.

## 6. Recuperación y reversión

| Problema | Acción | Quién | Tiempo |
|---|---|---|---|
| Falla la verificación del ERP | Rollback automático | Workers Builds | 1–2 min |
| Error del ERP después | `5f78325` → `produccion.txt` (ERP). Tablas nuevas quedan sin uso | Claude | 3–5 min |
| Datos dañados | Restaurar el respaldo previo (Time Travel 7 días / copia cifrada / copia del iPhone) | Claude con autorización; la dueña confirma con Face ID | 10–20 min |
| Error de la web | `acd078a` → `produccion.txt` (web) | Claude | 3–5 min |
| Problema tras el Momento 2 (antes del 3) | Nada: el sitio sigue siendo Vercel. Si se quiere deshacer: NIC Chile → `ns1/ns2.vercel-dns.com` | Dueña | — |
| Problema tras el Momento 3 | Quitar los 2 dominios personalizados del Worker y volver a crear los registros A/CNAME de la captura del Momento 1 («Solo DNS») → vuelve Vercel | Dueña, con Claude dictando | 5–10 min |
| Problema grave de DNS | NIC Chile → `ns1.vercel-dns.com` / `ns2.vercel-dns.com` (zona de Vercel intacta 30 días) | Dueña | minutos a ~6 h |
| Correo no llega | Desactivar Email Routing (vuelve a como hoy) | Dueña | inmediato |

Copia de los registros DNS de Vercel: `docs/dns-vercel-copia-2026-12.txt` (consulta pública) + capturas del Momento 1. La zona original en Vercel no se toca.

## 7. Interrupciones evitables: verificación

- **Correo**: hoy `contacto@` no recibe nada (el dominio no tiene MX). La migración no puede cortar un correo que no existe; Gmail y WhatsApp siguen igual. Email Routing se habilita después, con prueba real.
- **Dominio y HTTPS**: con el orden del §3 no hay corte al cambiar NIC Chile (mismos registros) ni al pasar a la web nueva (certificado Universal ya activo). Riesgo residual: si en el Momento 3 hay que borrar el registro A antes de agregar el dominio, quienes consulten en ese minuto podrían no ver el sitio hasta ~30 min (caché). Por eso se hace en un horario de poco tráfico.
- **Google**: mismas URLs (86/86), canonical, títulos, descripciones y datos estructurados; mismo TXT de verificación (lo importa Cloudflare); productos descontinuados con 301. Para Google solo cambia el servidor.
- **Promoción Navidad (mínimo 6, termina 20-12 23:59 Chile)**, verificado 16-12:
  - ERP y web de Cloudflare: la vigencia se calcula en el servidor con hora de Chile (pruebas automáticas: activa 23:59:59, inactiva 00:00).
  - www (Vercel): el carrito y la franja se calculan en el navegador. Con el reloj simulado: 20-12 23:59 → franja visible y 6 rosales $31.200; 21-12 00:00 → franja oculta y precio normal. El HTML inicial aún contiene la franja (se oculta al cargar); desaparece del todo con la migración.
  - Revisión programada en producción: 21-12 00:15.
  - La producción sigue con mínimo 6 (decisión del 16-12). La configuración del mínimo queda en el ERP para futuras campañas. (El ERP de pruebas quedó con mínimo 5 por la prueba; no afecta a producción.)

## 8. Costo: $0 y límites gratuitos

En el plan Free de Workers, al superar un límite la operación FALLA con error
(se reanuda a las 00:00 UTC); no se cobra. Para pagar habría que pasar al plan
Workers Paid (mínimo US$5/mes) y registrar un medio de pago: nada de este
procedimiento lo hace ni lo pide.

| Servicio | Límite gratuito (cuenta completa) | Si se supera |
|---|---|---|
| Workers (ERP + web, prod + pruebas) | 100.000 solicitudes/día; 10 ms CPU por solicitud | Error 1027 hasta las 00:00 UTC |
| Static Assets (JS, CSS, fotos) | Gratis, no cuentan como solicitudes | — |
| D1 | 5 millones de filas leídas y 100.000 escritas por día; 5 GB | Las consultas fallan hasta las 00:00 UTC |
| KV | 100.000 lecturas y 1.000 escrituras por día | La operación falla |
| Cron | 5 programaciones por cuenta (hoy 4) | No se puede crear otra |
| Workers Builds | 3.000 min de compilación/mes (uso previsto ≤ ~300) | La compilación no corre |
| Images (/_next/image) | 5.000 transformaciones únicas/mes | La web entrega la foto original |
| Zona DNS Free, Universal SSL, dominios de Worker, Email Routing | Gratis | — |
| Time Travel D1 | 7 días en Free | — |
| NIC Chile | Cambiar servidores no tiene costo | — |

Vigilancia: panel «Consumo» del ERP y aviso automático por correo al acercarse a los límites.

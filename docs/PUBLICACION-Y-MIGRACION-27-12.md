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

## 2. Lista previa (27-12, 20:00–22:45)

Claude (sin intervención, informa «LISTO / NO LISTO» a las 21:00):
- [ ] Web de PRUEBAS con los candidatos: flujo de compra completo (`scripts/pruebas-en-vivo/flujo-vivo.mjs`, 37/37). Las pruebas internas del ERP (cancelación, reservas, respaldos, importador) ya quedaron verdes el 16-12 con los mismos candidatos y no se repiten (requerirían un nuevo acceso temporal).
- [ ] `vivero-web.workers.dev` (producción actual): 86/86 URLs del sitemap oficial 200/301; sincronización al día.
- [ ] Promoción Navidad terminada en las 4 plataformas (ver §7).
- [ ] Workers sin errores; consumo D1/KV/Workers bajo los límites gratuitos.
- [ ] Zona de Cloudflare creada y revisada (§4, Momento 1) — por captura de la dueña.

Dueña (iPhone, ~5 min, 22:00–22:45):
- [ ] ERP de producción → Respaldos → «Respaldar ahora».
- [ ] «Descargar copia cifrada con fotos» → se guarda en Archivos.
- [ ] «Revisar archivo» con su frase: tablas, registros y fotos iguales a la ficha del respaldo → enviar captura.
- [ ] Nadie registra pedidos entre 23:00 y 23:45.
- [ ] Escribir «AUTORIZO PUBLICACIÓN Y MIGRACIÓN» (o «POSTERGAR»).

«NO LISTO» (se posterga sin costo): cualquier prueba en rojo, respaldo no
verificado, URL ≠ 200/301, noindex en producción, sincronización atrasada.

## 3. Orden de ejecución (tras la autorización)

| Hora | Paso | Quién | Comprobación |
|---|---|---|---|
| 23:00 | ERP: `4ffa2d9` → `produccion.txt` (repo ERP) | Claude | Workers Builds: respaldo + Time Travel + verificación; si falla, vuelve solo a `5f78325` |
| 23:10 | Revisar ERP | Claude + dueña | /acceso 200; privadas → /acceso; MCP 401 sin token; Conector 19 herramientas; catálogo: mismos productos/precios/estados (huella) + embalaje 5.000/5; dueña abre el panel con Face ID |
| 23:15 | Web: `4108850` → `produccion.txt` (repo web) | Claude | 86/86 URLs, fichas = ERP, carrito, WhatsApp (interceptado), feed, políticas ocultas (404) |
| 23:25 | Momento 2: dominios del Worker + NIC Chile | Dueña | §4 |
| 23:30 → 05:00 | Verificación continua cada 10–15 min | Claude | §5 |

## 4. Intervenciones de la dueña en el iPhone (Safari)

### Momento 1 — entre el 21 y el 23-12 (6 min). No cambia nada para los clientes.
1. dash.cloudflare.com → «Agregar un dominio» → `viverolascolonias.cl` → «Importar registros automáticamente» → Continuar.
2. Plan **Free ($0)**. No ingresar tarjeta.
3. En la lista de registros DNS importados:
   - BORRAR los registros A y CNAME de `viverolascolonias.cl`, `www` y `*` (los que apuntan a Vercel). Solo en Cloudflare; Vercel no se toca.
   - CONSERVAR el TXT `google-site-verification=…` y los CAA. Si falta el TXT, agregarlo copiando el valor de Search Console (Configuración → Verificación de propiedad).
4. Continuar hasta ver los **2 servidores de nombre** de Cloudflare. Captura de la lista de registros y de los 2 servidores → enviarlas a Claude. NO tocar NIC Chile todavía.
Claude revisa las capturas y responde «zona correcta» o qué corregir.

### Momento 2 — domingo 27-12, cuando Claude diga «ADELANTE» (7 min)
1. Cloudflare → Workers y Pages → `vivero-web` → Configuración → Dominios y rutas → Agregar → Dominio personalizado → `viverolascolonias.cl` → Agregar. Repetir con `www.viverolascolonias.cl`.
2. nic.cl → Mis dominios → `viverolascolonias.cl` → Modificar servidores de nombre: reemplazar `ns1.vercel-dns.com` y `ns2.vercel-dns.com` por los 2 de Cloudflare. Sin IP, sin DNSSEC. Guardar.
3. Avisar «LISTO» a Claude.

### Momento 3 — lunes 28-12 (5 min), con la zona «Activa»
1. Cloudflare → `viverolascolonias.cl` → Email → Email Routing → Habilitar (agrega solo MX y SPF).
2. Direcciones de destino → `viverolascoloniaspaine@gmail.com` → abrir en Gmail el correo de Cloudflare y confirmar.
3. Reglas → `contacto@viverolascolonias.cl` → enviar a esa casilla.
4. Desde otra cuenta, enviar un correo a contacto@ y confirmar que llega a Gmail → avisar a Claude.
Solo entonces Claude activa `CORREO_DOMINIO_ACTIVO` en la web (cambio de 1 línea, con su autorización). Hasta ese momento la web muestra Gmail + WhatsApp.
5. (Opcional) Search Console → Sitemaps → reenviar `https://viverolascolonias.cl/sitemap.xml`.

## 5. Comprobaciones posteriores

Primeras horas (Claude, desde páginas públicas):
- apex y www: 200 servidos por Cloudflare; `http://` → `https://` 301; HSTS presente; certificado válido.
- 86/86 URLs del sitemap con el mismo canonical, título y descripción que hoy (o 301 a la misma variedad/categoría si se descontinuó).
- robots.txt de producción (Allow /, Sitemap) y SIN noindex en el dominio (noindex solo en *.workers.dev).
- Fichas: precio y estado = ERP; carrito → WhatsApp; copia «Por revisar» en el ERP.
- `/feed/google.xml` válido con todas las fotos.
24 h: respaldo automático (04:20) presente y cifrado; sincronización al día; sin errores; consumo gratuito; reservas con 48 h; ninguna liberación de pagados o con acuerdo especial.
7 días: Search Console sin errores nuevos de cobertura; tráfico normal; la dueña revisa la facturación de Cloudflare: $0 y sin medio de pago.

## 6. Recuperación y reversión

| Problema | Acción | Quién | Tiempo |
|---|---|---|---|
| Falla la verificación del ERP | Rollback automático | Workers Builds | 1–2 min |
| Error del ERP después | `5f78325` → `produccion.txt` (ERP). Tablas nuevas quedan sin uso | Claude | 3–5 min |
| Datos dañados | Restaurar el respaldo previo (Time Travel 7 días / copia cifrada / copia del iPhone) | Claude con autorización; la dueña confirma con Face ID | 10–20 min |
| Error de la web | `acd078a` → `produccion.txt` (web) | Claude | 3–5 min |
| Falla con el dominio en Cloudflare, antes de propagar | Quitar los 2 dominios personalizados del Worker | Dueña (Momento 2, paso 1 al revés) | 2 min |
| Falla con el dominio ya propagado | NIC Chile: volver a `ns1.vercel-dns.com` / `ns2.vercel-dns.com` (Vercel sigue intacto 30 días) | Dueña | minutos a ~6 h (caché DNS) |
| Correo no llega | Desactivar Email Routing (vuelve a como hoy: sin correo en el dominio) | Dueña | inmediato |

## 7. Interrupciones evitables: verificación

- **Correo**: hoy `contacto@` no recibe nada (el dominio no tiene MX). La migración no puede interrumpir un correo que no existe; Gmail y WhatsApp siguen igual. Email Routing lo habilita después, con prueba real.
- **Dominio y HTTPS**: Vercel sigue sirviendo hasta que NIC Chile cambie los servidores; los dominios del Worker se agregan antes para que el certificado se emita al activarse la zona. Riesgo residual: algunos minutos de error de certificado para parte de los visitantes durante la activación (por eso domingo 23:00). Si supera 30 min → reversión.
- **Google**: mismas URLs (86/86), canonical, títulos, descripciones y datos estructurados; mismo TXT de verificación; productos descontinuados con 301. Para Google solo cambia el servidor.
- **Promoción Navidad (mínimo 6, termina 20-12 23:59 Chile)**, verificado 16-12:
  - ERP y web de Cloudflare: la vigencia se calcula en el servidor con hora de Chile (pruebas automáticas: activa 23:59:59, inactiva 00:00).
  - www (Vercel): el carrito y la franja se calculan en el navegador. Con el reloj simulado: 20-12 23:59 → franja visible y 6 rosales $31.200; 21-12 00:00 → franja oculta y precio normal. El HTML inicial de Vercel aún contiene la franja (se oculta al cargar la página); desaparece del todo con la migración del 27-12.
  - Revisión programada en producción: 21-12 00:15 (informe a la dueña).
  - La producción sigue con mínimo 6 (decisión del 16-12). La configuración del mínimo queda disponible en el ERP para futuras campañas. (El ERP de pruebas quedó con mínimo 5 por la prueba; no afecta a producción.)

## 8. Costo: $0

Workers Free, Static Assets, D1, KV, Workers Builds, zona DNS Free, Universal SSL, dominios personalizados de Workers y Email Routing son gratuitos. Cloudflare Images: 5.000 transformaciones/mes gratis; si se agotan, la web entrega la foto original (no cobra). No se ingresa tarjeta ni medio de pago en ningún paso; nada de este procedimiento activa un servicio de pago. NIC Chile: solo se cambian servidores (sin costo).

# Pruebas en vivo — ambientes de pruebas de Cloudflare (15-12-2026)

Web https://vivero-web-prueba.viverolascolonias.workers.dev (Workers Builds, 0119678)
ERP https://vivero-erp-prueba.viverolascolonias.workers.dev (Workers Builds, 184282b)
Datos ficticios («Prueba Claude», +56 9 0000 0000); WhatsApp interceptado.

| Prueba | Resultado |
|---|---|
| Flujo de compra 390×844 (scripts/pruebas-en-vivo/flujo-vivo.mjs) | 35/35 (1 falla inicial del propio test, corregida) |
| Flujo de compra 375×667 | 35/35 |
| Embalaje real del ERP: Bluexpress 1/5/6/10/11/17 = 5/5/10/10/15/20 mil; despacho y retiro $0 | OK |
| Promoción 6 arbustivas $5.200 c/u; 5 → $7.000 | OK |
| Copia «Por revisar» aceptada por el ERP de pruebas; doble envío → 1 copia | OK |
| Agotado sin compra + alternativas; buscador con errores; filtros en URL | OK |
| Sincronización: origen erp, frescura alDia, 71 productos | OK |
| Feed: XML válido, 70 ítems (47/23), precios y estados = ERP de pruebas; omitido freedom-trepadora (sin foto) | OK |
| Fotos del feed: 84/84 200 image/* en pruebas y en www | OK |
| Rastreo de enlaces internos | 158/158 2xx, 0 rotas |
| 86 URLs del sitemap oficial en pruebas | 86/86 200 |
| Accesibilidad axe (8 páginas) | 0 críticos/serios (2 avisos moderados de orden de títulos) |
| LCP (Chromium móvil, caché fría) | 244–620 ms |
| TTFB servidor | 0,19–0,50 s |
| Cabeceras de seguridad + noindex de pruebas | OK |
| Políticas: 7 páginas, franja de borrador, noindex, sin notas internas | OK |

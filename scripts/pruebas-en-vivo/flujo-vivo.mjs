// Pruebas de compra EN VIVO contra la web de PRUEBAS de Cloudflare (ERP de pruebas real).
// No envía WhatsApp (se intercepta). Las copias «Por revisar» llegan al ERP de PRUEBAS
// con datos ficticios evidentes («Prueba Claude»).
// Uso: node scripts/pruebas-en-vivo/flujo-vivo.mjs [url] [ancho] [alto] [carpeta-capturas]
import { chromium } from "/opt/npm-tools/node_modules/playwright/index.mjs";
const BASE = process.argv[2] ?? "https://vivero-web-prueba.viverolascolonias.workers.dev";
const W = +(process.argv[3] ?? 390), H = +(process.argv[4] ?? 844);
const CAP = process.argv[5] ?? "/home/claude/capturas-finales";
const cap = (n) => (W === 390 ? `${CAP}/${n}.png` : null);
const res = [];
const ok = (n, c, x = "") => res.push(`${c ? "OK   " : "FALLA"} ${n}${x ? " — " + x : ""}`);
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1" });
await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
const page = await ctx.newPage();
const abiertos = [];
await ctx.route(/wa\.me|api\.whatsapp\.com/, (r) => { abiertos.push(decodeURIComponent(r.request().url())); r.abort(); });
await page.addInitScript(() => { window.open = (u) => { (window.__wa ??= []).push(String(u)); return null; }; });
const copias = [];
page.on("response", (r) => { if (r.url().includes("/api/pedidos-web")) copias.push(r.status()); });
const mensajes = async () => [...abiertos, ...((await page.evaluate(() => window.__wa ?? []).catch(() => [])).map((u) => decodeURIComponent(u)))];
const reintentos = [];
const malos = [];
page.on("response", (r) => { if (r.request().resourceType() === "document" && r.status() >= 400) malos.push(`${r.status()} ${r.url()}`); });
const sp = (s) => s.replace(/\s+/g, " ");

async function vaciar() { await page.goto(`${BASE}/`); await page.evaluate(() => localStorage.clear()); }
async function agregar(slug, n) {
  const carpeta = /bolsa/.test(slug) ? "plantas" : "rosales";
  for (let intento = 1; intento <= 3; intento++) {
    await page.goto(`${BASE}/${carpeta}/${slug}`, { waitUntil: "networkidle" }).catch(() => {});
    const boton = page.getByRole("button", { name: /agregar al carrito/i }).first();
    if (!(await boton.waitFor({ timeout: 15000 }).then(() => true).catch(() => false))) {
      reintentos.push(`${slug} intento ${intento}: sin botón (HTTP/red)`);
      await page.screenshot({ path: `/tmp/vivo/fallo-${slug}-${intento}.png` }).catch(() => {});
      continue;
    }
    for (let i = 1; i < n; i++) await page.getByRole("button", { name: /^Sumar cantidad de/ }).first().click();
    await boton.click();
    await page.waitForTimeout(400);
    return;
  }
  throw new Error(`No se pudo agregar ${slug}`);
}

async function aDatos() {
  for (let intento = 1; intento <= 3; intento++) {
    await page.goto(`${BASE}/carrito`, { waitUntil: "networkidle" }).catch(() => {});
    const b = page.getByRole("button", { name: /Continuar con mis datos/ });
    if (await b.waitFor({ timeout: 15000 }).then(() => true).catch(() => false)) { await b.click(); break; }
    const txt = (await page.locator("body").innerText().catch(() => "")).slice(0, 160).replace(/\s+/g, " ");
    reintentos.push(`carrito intento ${intento}: ${txt}`);
    await page.screenshot({ path: `/tmp/vivo/fallo-carrito-${intento}.png` }).catch(() => {});
    if (intento === 3) throw new Error("carrito sin botón Continuar");
  }
  await page.waitForSelector("#nombre");
}
async function llenar(tipo, extra = {}) {
  await page.fill("#nombre", "Prueba Claude");
  await page.fill("#telefono", extra.telefono ?? "+56 9 0000 0000");
  await page.selectOption("#region", "Región Metropolitana");
  await page.selectOption("#comuna", "Providencia");
  await page.selectOption("#tipoEntrega", tipo);
  if (tipo === "transporte" && extra.sucursal !== false) await page.fill("#sucursalTransporte", "Sucursal ficticia de prueba");
  if (tipo === "despacho" && extra.direccion !== false) await page.fill("#direccion", "Calle Ficticia 123");
}
const textoEmbalaje = async () => sp(await page.locator("dl div", { hasText: "Embalaje" }).first().innerText());
const enviar = async () => { await page.getByRole("button", { name: /^Continuar$/ }).click(); await page.waitForTimeout(2500); };

// Configuración real de embalaje que publica el ERP de pruebas
const erp = await (await fetch("https://vivero-erp-prueba.viverolascolonias.workers.dev/api/catalogo-publico")).json();
const emb = erp.embalaje ?? { precioPorGrupo: 5000, plantasPorGrupo: 5 };
const fmt = (n) => "$" + n.toLocaleString("es-CL").replace(/,/g, ".");
ok("ERP de pruebas publica la configuración de embalaje", !!erp.embalaje, JSON.stringify(erp.embalaje));

// 1) Un producto · retiro
await vaciar(); abiertos.length = 0;
await agregar("lavanda-francesa-bolsa-diametro-18-cm", 1);
await aDatos(); await llenar("retiro");
ok("1 producto · retiro · embalaje $0", /\$0$/.test(await textoEmbalaje()), await textoEmbalaje());
if (cap("carrito-retiro")) await page.screenshot({ path: cap("carrito-retiro"), fullPage: true });
const c0 = copias.length;
await enviar();
let m = (await mensajes()).at(-1) ?? "";
const ref1 = /Referencia: #(\S+)/.exec(m)?.[1];
ok("1 producto · WhatsApp (interceptado): precio, embalaje $0, medios de pago, 48 h", /1 x \$5\.350 = \$5\.350/.test(m) && /Embalaje: \$0/.test(m) && /transferencia/i.test(m) && /48/.test(m), `ref ${ref1}`);
ok("1 producto · copia «Por revisar» aceptada por el ERP de pruebas", copias.length - c0 === 1 && copias.at(-1) === 200, `estados ${copias.slice(c0).join(",")}`);
ok("pantalla de confirmación con referencia", (await page.locator("text=Tu pedido fue enviado por WhatsApp").count()) > 0);

// 2) Varios productos · Bluexpress · 6 plantas
await vaciar(); abiertos.length = 0;
await agregar("sevillana-arbustiva-baja", 3);
await agregar("freedom-medio-pie", 2);
await agregar("lavanda-francesa-bolsa-diametro-18-cm", 1);
await aDatos(); await llenar("transporte");
const e6 = await textoEmbalaje();
const g6 = Math.ceil(6 / emb.plantasPorGrupo) * emb.precioPorGrupo;
ok(`varios · Bluexpress 6 plantas → ${fmt(g6)}`, e6.endsWith(fmt(g6)), e6);
if (cap("carrito-bluexpress-6-plantas")) await page.screenshot({ path: cap("carrito-bluexpress-6-plantas"), fullPage: true });
await enviar();
m = (await mensajes()).at(-1) ?? "";
const ref2 = /Referencia: #(\S+)/.exec(m)?.[1];
ok("varios · mensaje con embalaje y transporte por separado", new RegExp(`Embalaje: \\${fmt(g6)}`).test(m) && /transporte/i.test(m) && /3 x \$7\.000/.test(m) && /2 x \$10\.500/.test(m));
ok("referencias únicas", ref1 && ref2 && ref1 !== ref2, `${ref1} ≠ ${ref2}`);
// Mensaje WhatsApp renderizado para captura
if (cap("mensaje-whatsapp")) {
  const p2 = await ctx.newPage();
  const txt = m.replace(/^https?:\/\/[^?]+\?(phone=\d+&)?text=/, "").replace(/^.*?text=/, "");
  await p2.setContent(`<meta name=viewport content="width=device-width"><body style="font:15px -apple-system,sans-serif;background:#e5ddd5;margin:0;padding:16px"><p style="font-size:12px;color:#555">Mensaje que se abriría en WhatsApp (interceptado, no enviado)</p><div style="background:#dcf8c6;border-radius:10px;padding:12px;white-space:pre-wrap">${txt.replace(/</g, "&lt;")}</div></body>`);
  await p2.screenshot({ path: cap("mensaje-whatsapp"), fullPage: true }); await p2.close();
}

// 3) Promoción: mínimo y precio leídos del ERP de pruebas (no fijos en la prueba)
{
  const pr = erp.promocion ?? {}; const min = pr.cantidadMinima ?? 6; const pp = pr.precio ?? 5200;
  const promoVig = Date.now() < Date.parse("2026-12-21T03:00:00Z");
  await vaciar();
  await agregar("sevillana-arbustiva-baja", min);
  await page.goto(`${BASE}/carrito`, { waitUntil: "networkidle" });
  ok(`promoción: ${min} arbustivas ${promoVig ? `a ${fmt(pp)} c/u (${fmt(min * pp)})` : "a precio habitual (vencida)"}`, (await page.locator(`text=${promoVig ? fmt(min * pp) : fmt(min * 7000)}`).count()) > 0);
  await aDatos(); await llenar("retiro"); await enviar();
  const mp = (await mensajes()).at(-1) ?? "";
  ok(`promoción: mensaje WhatsApp «${min} x ${fmt(pp)}» y «desde ${min} unidades»`, mp.includes(`${min} x ${fmt(pp)}`) && mp.includes(`desde ${min} unidades`), (mp.match(/[^\n]*aplicada[^\n]*/) ?? [""])[0].slice(0, 160));
  if (cap("mensaje-whatsapp-promo")) {
    const p2 = await ctx.newPage(); const txt = mp.replace(/^.*?text=/, "");
    await p2.setContent(`<meta name=viewport content="width=device-width"><body style="font:15px -apple-system,sans-serif;background:#e5ddd5;margin:0;padding:16px"><p style="font-size:12px;color:#555">Mensaje que se abriría en WhatsApp (interceptado, no enviado)</p><div style="background:#dcf8c6;border-radius:10px;padding:12px;white-space:pre-wrap">${txt.replace(/</g, "&lt;")}</div></body>`);
    await p2.screenshot({ path: cap("mensaje-whatsapp-promo"), fullPage: true }); await p2.close();
  }
  await vaciar();
  await agregar("sevillana-arbustiva-baja", min - 1);
  await page.goto(`${BASE}/carrito`, { waitUntil: "networkidle" });
  ok(`promoción: con ${min - 1} arbustivas precio habitual $7.000 c/u (${fmt((min - 1) * 7000)})`, (await page.locator(`text=${fmt((min - 1) * 7000)}`).count()) > 0);
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  ok("promoción: franja de la web con el texto del ERP", (await page.locator("body").innerText()).includes(pr.textoPrincipal ?? "§"), pr.textoPrincipal);
}

// 4) Embalaje Bluexpress 1,5,6,10,11,17 y despacho $0
for (const n of [1, 5, 6, 10, 11, 17]) {
  await vaciar();
  await agregar("lavanda-francesa-bolsa-diametro-18-cm", n);
  await aDatos(); await llenar("transporte");
  const esp = fmt(Math.ceil(n / emb.plantasPorGrupo) * emb.precioPorGrupo);
  const t = await textoEmbalaje();
  ok(`embalaje Bluexpress ${n} plantas = ${esp}`, t.endsWith(esp), t);
  await page.selectOption("#tipoEntrega", "despacho");
  const d = await textoEmbalaje();
  ok(`embalaje despacho particular ${n} plantas = $0`, /\$0$/.test(d), d);
}

// 5) Validaciones
await vaciar();
await agregar("lavanda-francesa-bolsa-diametro-18-cm", 2);
await aDatos(); await llenar("despacho", { direccion: false });
ok("despacho sin dirección: no permite continuar", await page.getByRole("button", { name: /^Continuar$/ }).isDisabled());
await page.fill("#direccion", "Calle Ficticia 123");
ok("despacho con dirección: permite continuar", !(await page.getByRole("button", { name: /^Continuar$/ }).isDisabled()));
await page.selectOption("#tipoEntrega", "transporte");
await page.fill("#sucursalTransporte", "");
ok("Bluexpress sin sucursal: no permite continuar", await page.getByRole("button", { name: /^Continuar$/ }).isDisabled());
await page.fill("#sucursalTransporte", "Sucursal ficticia de prueba");
await page.fill("#telefono", "12345"); await page.locator("#telefono").blur(); await page.waitForTimeout(200);
ok("teléfono inválido: aviso y botón bloqueado", (await page.locator("#telefono-error").count()) === 1 && (await page.getByRole("button", { name: /^Continuar$/ }).isDisabled()));
await page.fill("#telefono", "+56 9 0000 0000"); await page.locator("#telefono").blur();
if (cap("formulario-region-comuna")) { await page.locator("#region").scrollIntoViewIfNeeded(); await page.screenshot({ path: cap("formulario-region-comuna"), fullPage: true }); }

// 6) Doble/triple envío
const c7 = copias.length; abiertos.length = 0; await page.evaluate(() => { window.__wa = []; });
await page.evaluate(() => { const f = document.querySelector("form"); f.requestSubmit(); f.requestSubmit(); f.requestSubmit(); });
await page.waitForTimeout(3000);
ok("doble/triple envío → una sola copia y un solo WhatsApp", copias.length - c7 === 1 && (await mensajes()).length === 1, `${copias.length - c7} copia(s), ${(await mensajes()).length} WhatsApp`);

// 7) Agotado
await page.goto(`${BASE}/rosales/freedom-arbustiva-baja`, { waitUntil: "networkidle" });
const btn = await page.getByRole("button", { name: /agregar al carrito/i }).count();
const alt = await page.locator("#alternativas li h2").allInnerTexts();
ok("agotado: sin botón de compra y con alternativas disponibles", btn === 0 && alt.length > 0, alt.join(", "));
if (cap("ficha-agotada-alternativas")) await page.screenshot({ path: cap("ficha-agotada-alternativas"), fullPage: true });

// 8) Ficha disponible, inicio, catálogo con filtros, buscador
await page.goto(`${BASE}/rosales/freedom-medio-pie`, { waitUntil: "networkidle" });
ok("ficha disponible: botón de compra y precio $10.500", (await page.getByRole("button", { name: /agregar al carrito/i }).count()) > 0 && (await page.locator("text=$10.500").count()) > 0);
if (cap("ficha-disponible")) await page.screenshot({ path: cap("ficha-disponible"), fullPage: false });
await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
if (cap("inicio")) await page.screenshot({ path: cap("inicio"), fullPage: false });
await page.goto(`${BASE}/rosales/arbustivos?color=amarillo&disponibles=1`, { waitUntil: "networkidle" });
const tarjetas = await page.locator("a[href^='/rosales/']").count();
ok("catálogo arbustivos con filtros en la URL (amarillo + disponibles)", tarjetas > 0, `${tarjetas} enlaces`);
if (cap("catalogo-arbustivos-filtros")) await page.screenshot({ path: cap("catalogo-arbustivos-filtros"), fullPage: false });
await page.goto(`${BASE}/buscar?q=${encodeURIComponent("roza amarila")}`, { waitUntil: "networkidle" });
await page.waitForTimeout(800);
const enc = sp(await page.locator("body").innerText());
ok("buscador tolera errores: «roza amarila» → Amarilla Botón", /Amarilla Botón/.test(enc));
if (cap("buscador-error-tipografico")) await page.screenshot({ path: cap("buscador-error-tipografico"), fullPage: false });
await page.goto(`${BASE}/buscar?q=${encodeURIComponent("sevilana")}`, { waitUntil: "networkidle" }); await page.waitForTimeout(500);
ok("buscador: «sevilana» → Sevillana", /Sevillana/.test(await page.locator("body").innerText()));

// 9) Políticas en pruebas
await page.goto(`${BASE}/politicas`, { waitUntil: "networkidle" });
ok("/politicas: 7 documentos + franja de borrador", new Set(await page.locator("a[href^='/politicas/']").evaluateAll((as) => as.map((a) => a.getAttribute("href")))).size === 7 && (await page.locator("text=Borrador en revisión").count()) >= 1);
if (cap("politicas")) await page.screenshot({ path: cap("politicas"), fullPage: true });
const r = await page.goto(`${BASE}/politicas/garantias-cambios-devoluciones`, { waitUntil: "networkidle" });
const art = await page.locator("article").innerText();
ok("política de garantías: retracto y 6 meses, sin notas internas", /Derecho a retracto/.test(art) && /6 meses/.test(art) && !/PENDIENTE|<!--|BORRADOR 15/.test(art));
ok("política: noindex (cabecera o meta)", /noindex/.test(r.headers()["x-robots-tag"] ?? "") || (await page.locator("meta[name=robots][content*=noindex]").count()) > 0);
if (cap("aviso-borrador")) await page.screenshot({ path: cap("aviso-borrador"), fullPage: false });

await browser.close();
console.log(`Viewport ${W}×${H} — ${BASE}`);
console.log(res.join("\n"));
if (reintentos.length) console.log("Reintentos:", reintentos.join(" | "));
if (malos.length) console.log("Documentos con error:", malos.join(" | "));
console.log(`\n${res.filter((x) => x.startsWith("OK")).length}/${res.length} OK`);

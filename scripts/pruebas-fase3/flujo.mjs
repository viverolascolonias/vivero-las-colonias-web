// Pruebas integrales lado web (fase 3) en 390×844 contra vista previa local + ERP simulado (8791).
// Uso: node scripts/pruebas-fase3/flujo.mjs [http://localhost:4400]
import { abrir } from "../pruebas-fase2/medir.mjs";
const BASE = process.argv[2] ?? "http://localhost:4400";
const ERP = "http://localhost:8791";
const CAP = "/home/claude/capturas-fase3";
const res = [];
const ok = (n, c, x = "") => res.push(`${c ? "OK   " : "FALLA"} ${n}${x ? " — " + x : ""}`);
const { browser, ctx } = await abrir({ width: 390, height: 844 });
const page = await ctx.newPage();
const abiertos = [];
await ctx.route(/wa\.me|api\.whatsapp\.com/, (r) => { abiertos.push(decodeURIComponent(r.request().url())); r.abort(); });
await page.addInitScript(() => { window.open = (u) => { (window.__wa ??= []).push(String(u)); return null; }; });
const mensajes = async () => [...abiertos, ...((await page.evaluate(() => window.__wa ?? []).catch(() => [])).map((u) => decodeURIComponent(u)))];
const pedidosErp = async () => (await (await fetch(`${ERP}/control/pedidos`)).json());

async function vaciar() { await page.goto(`${BASE}/`); await page.evaluate(() => localStorage.clear()); }
async function agregar(slug, n) {
  const carpeta = /bolsa/.test(slug) ? "plantas" : "rosales";
  await page.goto(`${BASE}/${carpeta}/${slug}`, { waitUntil: "networkidle" });
  for (let i = 1; i < n; i++) await page.getByRole("button", { name: /^Sumar cantidad de/ }).first().click();
  await page.getByRole("button", { name: /agregar al carrito/i }).first().click();
  await page.waitForTimeout(300);
}
async function aDatos() {
  await page.goto(`${BASE}/carrito`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /Continuar con mis datos/ }).click();
  await page.waitForSelector("#nombre");
}
async function llenar(tipo, extra = {}) {
  await page.fill("#nombre", "Prueba Ficticia");
  await page.fill("#telefono", extra.telefono ?? "+56 9 1111 2222");
  await page.selectOption("#region", "Región Metropolitana");
  await page.selectOption("#comuna", "Providencia");
  await page.selectOption("#tipoEntrega", tipo);
  if (tipo === "transporte" && extra.sucursal !== false) await page.fill("#sucursalTransporte", "Santiago, sucursal ficticia");
  if (tipo === "despacho" && extra.direccion !== false) await page.fill("#direccion", "Calle Ficticia 123");
}
const textoEmbalaje = async () => (await page.locator("dl div", { hasText: "Embalaje" }).first().innerText()).replace(/\s+/g, " ");
const enviar = async () => { await page.getByRole("button", { name: /^Continuar$/ }).click(); await page.waitForTimeout(1500); };

// 1) Compra de un producto, retiro
await vaciar(); abiertos.length = 0;
await agregar("lavanda-francesa-bolsa-diametro-18-cm", 1);
await aDatos(); await llenar("retiro");
ok("1 producto · retiro · embalaje $0", /\$0/.test(await textoEmbalaje()), await textoEmbalaje());
await page.screenshot({ path: `${CAP}/carrito_retiro.png`, fullPage: true });
const antes1 = (await pedidosErp()).length;
await enviar();
let m = (await mensajes()).at(-1) ?? "";
const ref1 = /Referencia: #(\S+)/.exec(m)?.[1];
ok("1 producto · WhatsApp abierto (interceptado)", /1 x \$5\.350 = \$5\.350/.test(m) && /Embalaje: \$0/.test(m) && /Medios de pago: transferencia/.test(m), `ref ${ref1}`);
await page.waitForTimeout(800);
const p1 = await pedidosErp();
ok("1 producto · copia «Por revisar» al ERP simulado", p1.length === antes1 + 1 && p1.at(-1).referencia === `#${ref1}`, `${p1.length - antes1} copia(s)`);
ok("pantalla de confirmación con referencia", (await page.locator("text=Tu pedido fue enviado por WhatsApp").count()) > 0);

// 2) Múltiples productos · Bluexpress · 6 plantas
await vaciar(); abiertos.length = 0;
await agregar("sevillana-arbustiva-baja", 3);
await agregar("freedom-medio-pie", 2);
await agregar("lavanda-francesa-bolsa-diametro-18-cm", 1);
await aDatos(); await llenar("transporte");
const e6 = await textoEmbalaje();
ok("múltiples · Bluexpress 6 plantas → $10.000 (2 grupos)", /2 × \$5\.000/.test(e6) && /\$10\.000/.test(e6), e6);
await page.screenshot({ path: `${CAP}/carrito_bluexpress_6_plantas.png`, fullPage: true });
await enviar();
m = (await mensajes()).at(-1) ?? "";
const ref2 = /Referencia: #(\S+)/.exec(m)?.[1];
ok("múltiples · mensaje con embalaje y transporte separados", /Embalaje: \$10\.000 \(2 grupos\)/.test(m) && /transporte/i.test(m) && /3 x \$7\.000/.test(m) && /2 x \$10\.500/.test(m), "");
ok("referencias de pedido únicas", ref1 && ref2 && ref1 !== ref2, `${ref1} ≠ ${ref2}`);

// 3) Promoción (6 arbustivas)
await vaciar();
await agregar("sevillana-arbustiva-baja", 6);
await page.goto(`${BASE}/carrito`, { waitUntil: "networkidle" });
ok("promoción: 6 arbustivas a $5.200 c/u", (await page.locator("text=$31.200").count()) > 0);

// 4) Embalaje Bluexpress para 1,5,6,10,11,17 plantas (lavanda en cantidad)
for (const [n, esp] of [[1, "$5.000"], [5, "$5.000"], [6, "$10.000"], [10, "$10.000"], [11, "$15.000"], [17, "$20.000"]]) {
  await vaciar();
  await agregar("lavanda-francesa-bolsa-diametro-18-cm", n);
  await aDatos(); await llenar("transporte");
  const t = await textoEmbalaje();
  ok(`embalaje Bluexpress ${n} plantas = ${esp}`, t.endsWith(esp), t);
  await page.selectOption("#tipoEntrega", "despacho");
  const d = await textoEmbalaje();
  ok(`embalaje despacho particular ${n} plantas = $0`, /\$0$/.test(d), d);
}

// 5) Despacho particular: exige dirección
await vaciar();
await agregar("lavanda-francesa-bolsa-diametro-18-cm", 2);
await aDatos(); await llenar("despacho", { direccion: false });
const bloq = await page.getByRole("button", { name: /^Continuar$/ }).isDisabled();
const falta = await page.locator("text=Para continuar, completa").innerText().catch(() => "");
ok("despacho sin dirección: no permite continuar", bloq && /dirección de entrega/.test(falta), falta);
await page.fill("#direccion", "Calle Ficticia 123");
ok("despacho con dirección: permite continuar", !(await page.getByRole("button", { name: /^Continuar$/ }).isDisabled()));

// 6) Validación del teléfono (captura del formulario con error)
await page.fill("#telefono", "12345");
await page.locator("#telefono").blur();
await page.waitForTimeout(200);
ok("teléfono inválido: aviso en línea y botón bloqueado", (await page.locator("#telefono-error").count()) === 1 && (await page.getByRole("button", { name: /^Continuar$/ }).isDisabled()));
await page.locator("#telefono").scrollIntoViewIfNeeded();
await page.screenshot({ path: `${CAP}/formulario_validacion.png`, fullPage: true });

// 7) Doble toque: un solo pedido
await page.fill("#telefono", "+56 9 3333 4444");
const antes7 = (await pedidosErp()).length; abiertos.length = 0; await page.evaluate(() => { window.__wa = []; });
await page.evaluate(() => { const f = document.querySelector("form"); f.requestSubmit(); f.requestSubmit(); f.requestSubmit(); });
await page.waitForTimeout(1500);
const despues7 = (await pedidosErp()).length;
ok("doble/triple envío → un solo pedido y un solo WhatsApp", despues7 - antes7 === 1 && (await mensajes()).length === 1, `${despues7 - antes7} copia(s), ${(await mensajes()).length} WhatsApp`);

// 8) Producto agotado
await page.goto(`${BASE}/rosales/freedom-arbustiva-baja`, { waitUntil: "networkidle" });
const btnAgotado = await page.getByRole("button", { name: /agregar al carrito/i }).count();
const alt = await page.locator("#alternativas li h2").allInnerTexts();
ok("agotado: sin botón de compra y con alternativas disponibles", btnAgotado === 0 && alt.length > 0, alt.join(", "));

// 9) Políticas (pruebas) + pie
await page.goto(`${BASE}/politicas`, { waitUntil: "networkidle" });
ok("/politicas en pruebas: 7 documentos + franja de borrador", (await page.locator("main a[href^='/politicas/']").count()) === 7 && (await page.locator("text=Borrador en revisión").count()) === 1);
await page.screenshot({ path: `${CAP}/politicas_indice.png`, fullPage: true });
await page.goto(`${BASE}/politicas/envios-embalaje-entregas`, { waitUntil: "networkidle" });
const cuerpo = await page.locator("article").innerText();
ok("política renderizada sin notas internas", /\$5\.000 por cada grupo de hasta 5 plantas/.test(cuerpo) && !/BORRADOR|PENDIENTE|<!--/.test(cuerpo));
await page.screenshot({ path: `${CAP}/politica_envios.png`, fullPage: true });
await page.locator("footer").scrollIntoViewIfNeeded();
await page.locator("footer").screenshot({ path: `${CAP}/pie_enlaces.png` });
ok("pie con enlaces a políticas y correo provisional", (await page.locator("footer a[href^='/politicas/']").count()) === 5 && (await page.locator("footer", { hasText: "viverolascoloniaspaine@gmail.com" }).count()) === 1);

// 10) Embalaje desde el ERP sin recompilar: 6000/4 → 17 plantas = 5 grupos = $30.000
await fetch(`${ERP}/control/embalaje?precio=6000&grupo=4`);
await fetch(`${BASE}/api/estado-catalogo?sincronizar=1`);
await vaciar();
await agregar("lavanda-francesa-bolsa-diametro-18-cm", 17);
await aDatos(); await llenar("transporte");
const cfg = await textoEmbalaje();
ok("cambio de tarifa en el ERP llega al carrito sin recompilar (6000/4 → 17 plantas $30.000)", /5 × \$6\.000/.test(cfg) && /\$30\.000$/.test(cfg), cfg);
await fetch(`${ERP}/control/embalaje?precio=5000&grupo=5`);
await fetch(`${BASE}/api/estado-catalogo?sincronizar=1`);

await browser.close();
console.log(res.join("\n"));
console.log(`\n${res.filter((r) => r.startsWith("OK")).length}/${res.length} OK`);

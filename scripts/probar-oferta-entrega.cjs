// Prueba en navegador (iPhone) de la Oferta navideña y las modalidades de entrega.
// Sirve para la web oficial y la de Cloudflare. NO envía nada: WhatsApp se
// intercepta y la copia a la bandeja del ERP se bloquea.
// Uso: node scripts/probar-oferta-entrega.cjs <url-base>
const { chromium, devices } = require("playwright");
const BASE = process.argv[2].replace(/\/$/, "");
let fallas = 0;
const ok = (c, m) => {
  console.log((c ? "OK    " : "FALLA ") + m);
  if (!c) fallas++;
};
const P = {
  whisky: { productoId: "caeeebd106f5de811607b1217", slug: "whisky-arbustiva-baja", nombre: "Whisky", subcategoria: "Arbustiva baja", precio: 7500, stock: 0 },
  black: { productoId: "c33df33194958fe5793f2838d", slug: "black-magic-arbustiva-baja", nombre: "Black Magic", subcategoria: "Arbustiva baja", precio: 7000, stock: 0 },
  angelica: { productoId: "cmsnvmm1t001e9e7qzp6bmbp7", slug: "angelica-arbustiva-baja", nombre: "Angélica", subcategoria: "Arbustiva baja", precio: 7000, stock: 0 },
  iceMP: { productoId: "ce45c37cd16705737e83485d4", slug: "iceberg-medio-pie", nombre: "Iceberg", subcategoria: "Medio pie", precio: 10500, stock: 0 },
  lavanda: { productoId: "cmvy18q6z000eukskttai1juw", slug: "lavanda-francesa-bolsa-diametro-18-cm", nombre: "Lavanda Francesa", subcategoria: "Bolsa diámetro 18 cm", precio: 5350, stock: 0 },
};
const it = (p, cantidad) => ({ ...p, cantidad });
const $ = (n) => "$" + n.toLocaleString("es-CL").replace(/,/g, ".");
const casos = [
  { n: "5 plantas · Bluexpress", tipo: "transporte", items: [it(P.whisky, 3), it(P.black, 2)], sub: 36500, emb: 5000 },
  { n: "6 plantas · Bluexpress (promo)", tipo: "transporte", items: [it(P.whisky, 3), it(P.black, 3)], sub: 31200, emb: 5000 },
  { n: "7 plantas mixtas · Bluexpress", tipo: "transporte", items: [it(P.whisky, 3), it(P.angelica, 3), it(P.lavanda, 1)], sub: 36550, emb: 10000 },
  { n: "12 plantas mixtas · Bluexpress", tipo: "transporte", items: [it(P.whisky, 4), it(P.black, 4), it(P.iceMP, 2), it(P.lavanda, 2)], sub: 73300, emb: 10000 },
  { n: "13 plantas mixtas · Bluexpress", tipo: "transporte", items: [it(P.whisky, 5), it(P.black, 4), it(P.iceMP, 2), it(P.lavanda, 2)], sub: 78500, emb: 15000 },
  { n: "6 arbustivas · Retiro presencial", tipo: "retiro", items: [it(P.whisky, 2), it(P.black, 2), it(P.angelica, 2)], sub: 31200, emb: 0 },
  { n: "7 plantas · Despacho particular", tipo: "despacho", items: [it(P.whisky, 6), it(P.iceMP, 1)], sub: 41700, emb: 0 },
];

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices["iPhone 13"] });
  await ctx.route("**/api/pedidos-web", (r) => r.abort());
  const p = await ctx.newPage();
  const errores = [];
  p.on("pageerror", (e) => errores.push(e.message.slice(0, 160)));

  // Catálogo y fichas
  await p.goto(BASE + "/rosales", { waitUntil: "networkidle" });
  const card = async (slug) =>
    (await p.locator(`a[href="/rosales/${slug}"]`).filter({ hasText: /\$/ }).first().innerText().catch(() => "")).replace(/\s+/g, " ");
  const cw = await card("whisky-arbustiva-baja");
  ok(/\$7\.500/.test(cw) && /\$5\.200 c\/u/.test(cw) && /Oferta navideña/i.test(cw) && /Desde 6/.test(cw), `catálogo · Whisky (disponible): tachado $7.500, $5.200 c/u, etiqueta y condición`);
  const cbp = await card("big-purple-arbustiva-baja");
  ok(cbp !== "" && !/5\.200/.test(cbp) && /Agotado/i.test(cbp), "catálogo · Big Purple (agotado): sin oferta, sigue «Agotado»");
  const tachados = await p.locator("main s").count();
  ok(tachados > 0, `catálogo: ${tachados} precios tachados`);
  await p.goto(BASE + "/", { waitUntil: "networkidle" });
  ok((await p.locator("main s").count()) > 0, "portada: precios tachados en los rosales destacados");
  await p.goto(BASE + "/rosales/whisky-arbustiva-baja", { waitUntil: "networkidle" });
  const fw = (await p.locator("main").innerText()).replace(/\s+/g, " ");
  ok(/\$7\.500/.test(fw) && /\$5\.200 c\/u/.test(fw) && /Desde 6 rosales arbustivos bajos/.test(fw), "ficha Whisky: tachado, $5.200 c/u y condición");
  await p.goto(BASE + "/rosales/iceberg-medio-pie", { waitUntil: "networkidle" });
  ok((await p.locator("main s").count()) === 0, "ficha Iceberg Medio pie: sin oferta (no aplica)");
  const oculto = await p.goto(BASE + "/rosales/iceberg-trepadora");
  ok(oculto.status() === 404, `Iceberg Trepadora (oculto) sigue oculto: ${oculto.status()}`);

  // Carrito → datos → WhatsApp (interceptado)
  for (const c of casos) {
    await p.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    await p.evaluate((items) => localStorage.setItem("vlc-carrito", JSON.stringify(items)), c.items);
    await p.goto(BASE + "/carrito", { waitUntil: "networkidle" });
    const carrito = (await p.locator("main").innerText()).replace(/\s+/g, " ");
    await p.evaluate(() => {
      window.__wa = null;
      window.open = (u) => ((window.__wa = u), null);
    });
    await p.locator("main button").filter({ hasText: /pedido por whatsapp/i }).first().click();
    await p.locator("#nombre").waitFor({ timeout: 15000 });
    await p.fill("#nombre", "Prueba Automática");
    await p.fill("#telefono", "+56 9 0000 0000");
    await p.fill("#comuna", "Paine");
    await p.keyboard.press("Tab");
    await p.selectOption("#tipoEntrega", c.tipo);
    if (c.tipo === "despacho") await p.fill("#direccion", "Calle Prueba 123");
    if (c.tipo === "transporte") await p.fill("#sucursalTransporte", "Bluexpress Temuco");
    const resumen = (await p.locator("form").innerText()).replace(/\s+/g, " ");
    await p.getByRole("button", { name: "Continuar" }).click();
    await p.waitForTimeout(1500);
    const wa = decodeURIComponent((await p.evaluate(() => window.__wa)) || (p.url().includes("wa.me") ? p.url() : ""));
    const total = c.sub + c.emb;
    ok(
      resumen.includes(`Subtotal de productos ${$(c.sub)}`) && resumen.includes(`${$(c.emb)}`) && resumen.includes($(total)),
      `${c.n}: formulario → productos ${$(c.sub)} + embalaje ${$(c.emb)} = ${$(total)}`
    );
    ok(
      wa.includes(`Subtotal de productos: ${$(c.sub)}`) && wa.includes(`Embalaje: ${$(c.emb)}`) && wa.includes(`Total a pagar: ${$(total)}`),
      `${c.n}: WhatsApp con los mismos montos`
    );
    if (c.n.startsWith("6 plantas")) ok(/\$7\.500/.test(carrito) && /\$5\.200 c\/u/.test(carrito), `${c.n}: carrito con precio tachado y $5.200 c/u`);
  }
  ok(errores.length === 0, `sin errores en la página${errores.length ? ": " + errores.join(" | ") : ""}`);
  console.log(fallas ? `\n${fallas} FALLAS` : "\nOferta y entregas: todo correcto.");
  await b.close();
  process.exit(fallas ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

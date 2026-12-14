import { abrir } from "./medir.mjs";
const BASE = "http://localhost:4400";
const resultados = [];
const ok = (nombre, cond, extra = "") => { resultados.push(`${cond ? "OK " : "FALLA"} ${nombre}${extra ? " — " + extra : ""}`); };
for (const vp of [{ width: 390, height: 844 }, { width: 375, height: 667 }]) {
  const { browser, ctx } = await abrir(vp);
  const t = `[${vp.width}]`;
  let wa = null;
  await ctx.route(/wa\.me|api\.whatsapp\.com|whatsapp:\/\//, (r) => { wa = r.request().url(); r.abort(); });
  const page = await ctx.newPage();
  await page.addInitScript(() => { window.open = (u) => { window.__wa = String(u); return null; }; });
  // Buscador con errores
  for (const [q, esperado] of [["roza amarila", "Amarilla Botón"], ["sevilana", "Sevillana"], ["lavanda frances", "Lavanda francesa"]]) {
    await page.goto(`${BASE}/buscar?q=${encodeURIComponent(q)}`, { waitUntil: "networkidle" });
    const nombres = await page.locator("#catalogo li h2").allInnerTexts();
    ok(`${t} buscar "${q}"`, nombres.some((n) => n.toLowerCase().includes(esperado.toLowerCase())), `${nombres.length} resultados: ${nombres.slice(0, 3).join(", ")}`);
  }
  // Buscar escribiendo en el catálogo + filtros combinados en URL
  await page.goto(`${BASE}/rosales`, { waitUntil: "networkidle" });
  await page.fill("#buscar-catalogo", "frezdom");
  await page.waitForTimeout(500);
  const fr = await page.locator("#catalogo li h2").allInnerTexts();
  ok(`${t} escribir "frezdom" en /rosales`, fr.length > 0 && fr.every((n) => n.includes("Freedom")), fr.join(", "));
  await page.fill("#buscar-catalogo", "");
  await page.selectOption("#filtro-color", "Amarillo");
  await page.check("text=Solo disponibles");
  await page.waitForTimeout(300);
  const url = page.url();
  const amar = await page.locator("#catalogo li h2").allInnerTexts();
  ok(`${t} filtro color Amarillo + solo disponibles`, amar.length > 0 && /color=Amarillo/.test(url) && /disponibilidad=disponibles/.test(url), `${amar.length}: ${amar.join(", ")} | ${url.replace(BASE, "")}`);
  await page.goto(`${BASE}/rosales?precio=mas-10000`, { waitUntil: "networkidle" });
  await page.waitForTimeout(300);
  const caros = await page.locator("#catalogo li").count();
  ok(`${t} filtro precio desde URL (más de $10.000)`, caros > 0, `${caros} productos`);
  // Ficha agotada con alternativas
  await page.goto(`${BASE}/rosales/freedom-arbustiva-baja`, { waitUntil: "networkidle" });
  const alt = await page.locator("#alternativas li h2").allInnerTexts();
  ok(`${t} alternativas en ficha agotada`, alt.length > 0, alt.join(", "));
  const h1 = await page.locator("h1").innerText();
  ok(`${t} H1 con forma`, /Rosal arbustiva baja/i.test(h1), h1.replace(/\n/g, " / "));
  // Flujo de compra
  await page.goto(`${BASE}/rosales/sevillana-arbustiva-baja`, { waitUntil: "networkidle" });
  const mas = page.getByRole("button", { name: /aumentar|sumar|\+/i }).first();
  for (let i = 0; i < 5; i++) await mas.click();
  await page.getByRole("button", { name: /agregar al carrito/i }).first().click();
  await page.waitForTimeout(400);
  await page.goto(`${BASE}/carrito`, { waitUntil: "networkidle" });
  const botones = page.locator("li button");
  const tam = await botones.evaluateAll((bs) => bs.map((b) => [b.getAttribute("aria-label"), Math.round(b.getBoundingClientRect().width), Math.round(b.getBoundingClientRect().height)]));
  ok(`${t} botones del carrito ≥44×44`, tam.every(([, w, h]) => w >= 44 && h >= 44), tam.map(([l, w, h]) => `${l} ${w}×${h}`).join(" | "));
  const total6 = await page.locator("text=$31.200").count();
  ok(`${t} promoción 6 arbustivas ($5.200 c/u)`, total6 > 0);
  await page.getByRole("button", { name: /Restar una unidad/ }).click();
  await page.waitForTimeout(200);
  ok(`${t} con 5 vuelve a $7.000`, (await page.locator("text=$35.000").count()) > 0);
  await page.getByRole("button", { name: /Sumar una unidad/ }).click();
  await page.getByRole("button", { name: /Continuar con mis datos/ }).click();
  await page.waitForSelector("#nombre");
  const ac = await page.evaluate(() => ["nombre", "telefono", "email", "region", "comuna"].map((id) => `${id}:${document.getElementById(id)?.getAttribute("autocomplete")}`));
  ok(`${t} autocompletado iPhone`, ac.join(",") === "nombre:name,telefono:tel,email:email,region:address-level1,comuna:address-level2", ac.join(" "));
  const nReg = await page.locator("#region option").count();
  await page.fill("#nombre", "Prueba Ficticia");
  await page.fill("#telefono", "+56 9 0000 0000");
  await page.selectOption("#region", "Región Metropolitana");
  const nCom = await page.locator("#comuna option").count();
  await page.selectOption("#comuna", "Providencia");
  ok(`${t} selector región/comuna`, nReg === 17 && nCom === 53, `${nReg - 1} regiones, ${nCom - 1} comunas RM`);
  await page.getByRole("button", { name: /^Continuar$/ }).click();
  await page.waitForTimeout(1500);
  const destino = wa ?? (await page.evaluate(() => window.__wa ?? null));
  const texto = destino ? decodeURIComponent(destino) : "";
  ok(`${t} WhatsApp con el pedido`, /Sevillana/.test(texto) && /6 x \$5\.200 = \$31\.200/.test(texto) && /Comuna: Providencia/.test(texto), texto.slice(0, 0) + (destino ? "mensaje abierto (interceptado, no enviado)" : "no se abrió"));
  await browser.close();
}
console.log(resultados.join("\n"));

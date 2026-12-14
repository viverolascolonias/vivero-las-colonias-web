// Uso: node capturas.mjs ANTES|DESPUES
import { abrir } from "./medir.mjs";
const fase = process.argv[2];
const BASE = "http://localhost:4400";
const DIR = "/home/claude/capturas-fase2";
const { browser, ctx } = await abrir();
const page = await ctx.newPage();
await page.addInitScript(() => { window.__wa = []; const o = window.open; window.open = (u) => { window.__wa.push(String(u)); return null; }; });
async function foto(nombre, opts = {}) { await page.waitForTimeout(500); await page.screenshot({ path: `${DIR}/${fase}_${nombre}.png`, ...opts }); }
await page.goto(BASE + "/", { waitUntil: "networkidle" }); await foto("01_inicio");
await page.goto(BASE + "/rosales/arbustivos", { waitUntil: "networkidle" });
const grid = page.locator(".grid").first(); await grid.scrollIntoViewIfNeeded().catch(() => {});
await page.evaluate(() => window.scrollBy(0, -260)); await foto("02_catalogo_arbustivos");
if (fase === "DESPUES") {
  await page.goto(BASE + "/rosales?color=Amarillo&disponibilidad=disponibles", { waitUntil: "networkidle" });
  await page.locator("#catalogo").scrollIntoViewIfNeeded().catch(() => {}); await foto("03_catalogo_filtros_color_disponibles");
  await page.goto(BASE + "/buscar?q=roza%20amarila", { waitUntil: "networkidle" }); await foto("04_buscador_roza_amarila");
}
await page.goto(BASE + "/rosales/sevillana-arbustiva-baja", { waitUntil: "networkidle" }); await foto("05_ficha_disponible");
await page.goto(BASE + "/rosales/freedom-arbustiva-baja", { waitUntil: "networkidle" }); await foto("06_ficha_agotada");
if (fase === "DESPUES") { const r = page.locator("#alternativas"); if (await r.count()) { await r.scrollIntoViewIfNeeded(); await foto("07_ficha_agotada_alternativas"); } }
// carrito: agregar 6 arbustivas desde ficha
await page.goto(BASE + "/rosales/sevillana-arbustiva-baja", { waitUntil: "networkidle" });
const mas = page.getByRole("button", { name: /aumentar|sumar|\+/i }).first();
for (let i = 0; i < 5; i++) await mas.click().catch(() => {});
await page.getByRole("button", { name: /agregar al carrito/i }).first().click();
await page.waitForTimeout(500);
await page.goto(BASE + "/carrito", { waitUntil: "networkidle" }); await foto("08_carrito");
await page.getByRole("button", { name: /continuar con mis datos|enviar pedido por whatsapp/i }).first().click();
await page.waitForTimeout(1200);
if (fase === "DESPUES") { await page.fill("#nombre", "Prueba Ficticia"); await page.fill("#telefono", "+56 9 0000 0000"); await page.selectOption("#region", "Región Metropolitana"); await page.selectOption("#comuna", "Providencia"); }
await page.locator("#region, #comuna").first().scrollIntoViewIfNeeded(); await page.evaluate(() => window.scrollBy(0, -200)); await foto("09_formulario_datos");
console.log("ok", fase);
await browser.close();

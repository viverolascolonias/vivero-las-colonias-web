// Uso: node medir.mjs <etiqueta> [baseURL]
import { chromium } from "/opt/npm-tools/node_modules/playwright/index.mjs";
import { readFileSync, existsSync, writeFileSync } from "node:fs";
const REPO = "/home/claude/vivero-las-colonias-web";
const AXE = readFileSync("/home/claude/web-auditoria/node_modules/axe-core/axe.min.js", "utf8");
const etiqueta = process.argv[2] ?? "x";
const BASE = process.argv[3] ?? "http://localhost:4400";
const PAGINAS = ["/", "/rosales", "/rosales/arbustivos", "/rosales/freedom-medio-pie", "/rosales/freedom-arbustiva-baja", "/plantas", "/carrito", "/buscar?q=roza%20amarila"];
function archivoImagen(pathname) {
  const m = /^\/_img\/\d+\/\d+\/[^/]+(\/.+)\.webp$/.exec(pathname);
  const src = m ? m[1] : pathname;
  const rel = src.replace(/^\/images\//, "/");
  for (const f of [`${REPO}/imagenes-sitio${rel}`, `${REPO}/public${src}`]) if (existsSync(f)) return f;
  return null;
}
export async function abrir(viewport = { width: 390, height: 844 }) {
  const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1" });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await ctx.route(/\/_img\/|\/images\/|logo-vivero|og-image/, async (r) => {
    const u = new URL(r.request().url());
    const f = archivoImagen(u.pathname);
    if (!f) return r.continue();
    await r.fulfill({ body: readFileSync(f), contentType: f.endsWith(".png") ? "image/png" : "image/jpeg" });
  });
  return { browser, ctx };
}
if (process.argv[1].endsWith("medir.mjs")) {
  const { browser, ctx } = await abrir();
  const out = [];
  for (const ruta of PAGINAS) {
    const page = await ctx.newPage();
    let js = 0, jsN = 0;
    page.on("response", async (resp) => {
      if (resp.request().resourceType() === "script") { try { const b = await resp.body(); js += b.length; jsN++; } catch {} }
    });
    const resp = await page.goto(BASE + ruta, { waitUntil: "networkidle" }).catch(() => null);
    await page.waitForTimeout(800);
    const lcp = await page.evaluate(() => new Promise((res) => { let v = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) v = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true }); setTimeout(() => res(Math.round(v)), 300); }));
    await page.addScriptTag({ content: AXE });
    const axe = await page.evaluate(async () => { const r = await window.axe.run(document, { resultTypes: ["violations"] }); return r.violations.map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length })); });
    out.push({ ruta, status: resp?.status(), jsKB: Math.round(js / 1024), jsArchivos: jsN, lcpMs: lcp, axeCriticos: axe.filter((a) => a.impact === "critical").map((a) => `${a.id}(${a.n})`), axeSerios: axe.filter((a) => a.impact === "serious").map((a) => `${a.id}(${a.n})`) });
    await page.close();
  }
  writeFileSync(`/home/claude/f2/medicion-${etiqueta}.json`, JSON.stringify(out, null, 1));
  console.table(out.map((o) => ({ ...o, axeCriticos: o.axeCriticos.join(" "), axeSerios: o.axeSerios.join(" ") })));
  await browser.close();
}

// Rastreo de enlaces internos: sitemap + /politicas + todo enlace <a href="/..."> encontrado.
// Uso: node scripts/pruebas-fase3/rastreo.mjs http://localhost:4400
const BASE = process.argv[2] ?? "http://localhost:4400";
const xml = await (await fetch(`${BASE}/sitemap.xml`)).text();
const pendientes = new Set([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname));
for (const extra of ["/", "/politicas", "/carrito", "/buscar?q=rosa", "/contacto", "/feed/google.xml"]) pendientes.add(extra);
const vistos = new Map(); // ruta -> status
const origen = new Map(); // ruta -> página donde apareció
while (pendientes.size) {
  const ruta = pendientes.values().next().value;
  pendientes.delete(ruta);
  if (vistos.has(ruta)) continue;
  const r = await fetch(BASE + ruta, { redirect: "manual" }).catch(() => null);
  vistos.set(ruta, r ? r.status : 0);
  if (!r || !(r.headers.get("content-type") ?? "").includes("text/html")) continue;
  const html = await r.text();
  for (const m of html.matchAll(/href="(\/[^"#]*)(#[^"]*)?"/g)) {
    const u = m[1].replace(/&amp;/g, "&");
    if (/^\/(_next|_img|images|icon|apple-icon|favicon)/.test(u)) continue;
    if (!vistos.has(u)) { pendientes.add(u); if (!origen.has(u)) origen.set(u, ruta); }
  }
}
const malos = [...vistos].filter(([, s]) => s >= 400 || s === 0);
const redirecciones = [...vistos].filter(([, s]) => s >= 300 && s < 400);
console.log(`Rutas revisadas: ${vistos.size} · 2xx: ${[...vistos].filter(([, s]) => s < 300).length} · 3xx: ${redirecciones.length} · rotas: ${malos.length}`);
for (const [u, s] of redirecciones) console.log(`  ${s} ${u}`);
for (const [u, s] of malos) console.log(`  ROTA ${s} ${u} (enlazada desde ${origen.get(u) ?? "sitemap"})`);
process.exit(malos.length ? 1 : 0);

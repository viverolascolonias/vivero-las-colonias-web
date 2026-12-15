// Verifica JSON-LD (Product/Offer, Organization/LocalBusiness, BreadcrumbList), robots y sitemap.
const BASE = process.argv[2] ?? "http://localhost:4400";
const res = [];
const ok = (n, c, x = "") => res.push(`${c ? "OK   " : "FALLA"} ${n}${x ? " — " + x : ""}`);
const ld = async (ruta) => {
  const html = await (await fetch(BASE + ruta)).text();
  return [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap((m) => {
    const j = JSON.parse(m[1]); return Array.isArray(j) ? j : j["@graph"] ?? [j];
  });
};
for (const ruta of ["/rosales/freedom-medio-pie", "/rosales/freedom-arbustiva-baja", "/plantas/lavanda-francesa-bolsa-diametro-18-cm"]) {
  const nodos = await ld(ruta);
  const p = nodos.find((n) => n["@type"] === "Product");
  const o = p && (Array.isArray(p.offers) ? p.offers[0] : p.offers);
  ok(`Product ${ruta}`, p && p.name && p.image && o && o.priceCurrency === "CLP" && Number(o.price) > 0 && /schema\.org\/(InStock|OutOfStock)/.test(o.availability) && o.url, p ? `${p.name} · ${o?.price} ${o?.priceCurrency} · ${o?.availability?.split("/").pop()}` : "sin Product");
  const b = nodos.find((n) => n["@type"] === "BreadcrumbList");
  ok(`BreadcrumbList ${ruta}`, b && b.itemListElement.every((e, i) => e.position === i + 1 && e.name), b ? b.itemListElement.map((e) => e.name).join(" › ") : "sin breadcrumb");
}
const home = await ld("/");
const org = home.find((n) => /Organization|LocalBusiness|Store/.test([].concat(n["@type"]).join(",")));
ok("Organization/LocalBusiness en inicio", org && org.name && org.url && org.email === "viverolascoloniaspaine@gmail.com" && org.address, org ? `${[].concat(org["@type"]).join("/")} · ${org.email}` : "no");
const robots = await (await fetch(`${BASE}/robots.txt`)).text();
// Pruebas: robots permite rastrear SIN sitemap (todo lleva noindex). Producción
// (app/robots.ts con ENTORNO=produccion): Allow /, Disallow /carrito, Sitemap.
ok("robots.txt (pruebas: sin sitemap a propósito; producción: con sitemap)", /Sitemap:/i.test(robots) || /Allow: \//.test(robots), robots.replace(/\n/g, " | "));
const sm = await (await fetch(`${BASE}/sitemap.xml`)).text();
const n = (sm.match(/<loc>/g) ?? []).length;
ok("sitemap sin políticas (no aprobadas) ni carrito/buscar", n > 0 && !/politicas|carrito|buscar/.test(sm), `${n} URLs`);
console.log(res.join("\n"));

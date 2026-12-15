// Fase 3: + embalaje configurable (/control/embalaje?precio=&grupo=, /control/sin-embalaje),
// modo caído (/control/caido, /control/ok) y registro de pedidos web (/control/pedidos).
// ERP simulado con el estado REAL de producción al 14-12-2026 (precios y estados
// leídos del catálogo público), sirviendo fotos del repo. Solo para pruebas locales.
import http from "node:http";
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
const REPO = "/home/claude/vivero-las-colonias-web";
const base = JSON.parse(readFileSync(`${REPO}/data/productos.json`, "utf8"));
const AGOTADOS = "big-purple-arbustiva-baja charles-de-gaulle-arbustiva-baja chicago-pieces-arbustiva-baja choking-blue-arbustiva-baja clavel-arbustiva-baja confeti-medio-pie corazon-purpura-arbustiva-baja da-vinci-medio-pie da-vinci-trepadora diva-de-divas-arbustiva-baja fire-arbustiva-baja flaming-pieces-arbustiva-baja flaming-pieces-trepadora freedom-arbustiva-baja grand-gala-arbustiva-baja hortensia-blanca-bolsa-diametro-26-cm oklahoma-arbustiva-baja payaso-arbustiva-baja rock-and-roll-arbustiva-baja rock-and-roll-medio-pie rock-and-roll-trepadora santa-fe-arbustiva-baja texas-trepadora".split(" ");
const OCULTOS = ["freedom-trepadora", "iceberg-trepadora"];
const P7500 = ["fresia", "oklahoma", "whisky"], P8000 = ["charles-de-gaulle", "choking-blue", "clavel", "da-vinci", "diva-de-divas", "fire", "payaso", "perla-negra", "red-panther", "tigre"];
const PLANTAS = { "aeonium-rojo-bolsa-diametro-26-cm":5950,"aeonium-verde-bolsa-diametro-26-cm":5950,"agapanto-azul-bolsa-diametro-26-cm":5350,"agatea-azul-bolsa-diametro-18-cm":5950,"allium-tuberosum-bolsa-diametro-18-cm":7750,"cotoneaster-horizontal-bolsa-diametro-26-cm":6550,"dimorfoteca-bolsa-diametro-26-cm":5350,"festuca-azul-bolsa-diametro-18-cm":5350,"gaura-rosada-bolsa-diametro-18-cm":6550,"incienso-variegado-bolsa-diametro-18-cm":7150,"lavanda-francesa-bolsa-diametro-18-cm":5350,"nandina-bolsa-diametro-26-cm":7750,"nepeta-bolsa-diametro-18-cm":2400,"paqueret-californiano-bolsa-diametro-26-cm":5350,"rhus-crenata-bolsa-diametro-26-cm":4750,"romero-toscani-bolsa-diametro-26-cm":7750,"salvia-rosa-bolsa-diametro-18-cm":4150,"solano-bolsa-diametro-26-cm":9500,"stenocarpus-bolsa-diametro-26-cm":11900,"tulbaghia-bolsa-diametro-26-cm":5350,"hortensia-rosada-bolsa-diametro-26-cm":9500 };
const precio = (p) => {
  if (p.categoria !== "Rosal") return PLANTAS[p.slug] ?? p.precio;
  if (p.subcategoria === "Medio pie") return 10500;
  if (p.subcategoria === "Trepadora") return 15000;
  const v = p.slug.replace(/-arbustiva-baja$/, "");
  return P8000.includes(v) ? 8000 : P7500.includes(v) ? 7500 : 7000;
};
const productos = base.filter((p) => !OCULTOS.includes(p.slug)).map((p) => ({ ...p, stock: 0, precio: precio(p), disponible: !AGOTADOS.includes(p.slug) }));
const imagenes = {};
for (const p of productos) {
  const c = p.categoria === "Rosal" ? "rosales" : "plantas";
  for (const suf of ["", "__2", "__3"]) for (const ext of [".jpg", ".png", ".webp", ".jpeg"]) if (existsSync(`${REPO}/imagenes-sitio/${c}/${p.slug}${suf}${ext}`)) imagenes[`images/${c}/${p.slug}${suf}${ext}`] = { version: 1 };
}
const promocion = { activa: true, nombre: "Promoción Navidad", precio: 5200, cantidadMinima: 6, hasta: "2026-12-20", titulo: "Oferta navideña", textoPrincipal: "Rosales arbustivos bajos a $5.200 c/u en compras superiores a 5 unidades.", textoSecundario: "Combina tus variedades favoritas · Hasta el 20 de diciembre o hasta agotar stock.", textoPie: "Somos productores · Envíos a todo Chile" };
const cat = { version: 1, generado: new Date().toISOString(), productos, categoriasBotanicas: JSON.parse(readFileSync(`${REPO}/data/categorias-botanicas.json`, "utf8")), imagenes, preciosMayoristas: { mayorista50: 4200, mayorista100: 3800, promocion }, promocion };
cat.embalaje = { precioPorGrupo: 5000, plantasPorGrupo: 5, modalidadesConCobro: ["transporte"] };
let caido = false;
const pedidos = [];
http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://x");
  if (u.pathname === "/control/embalaje") { cat.embalaje = { precioPorGrupo: Number(u.searchParams.get("precio")), plantasPorGrupo: Number(u.searchParams.get("grupo")), modalidadesConCobro: ["transporte"] }; return res.end("ok"); }
  if (u.pathname === "/control/sin-embalaje") { delete cat.embalaje; return res.end("ok"); }
  if (u.pathname === "/control/caido") { caido = true; return res.end("ok"); }
  if (u.pathname === "/control/ok") { caido = false; return res.end("ok"); }
  if (u.pathname === "/control/pedidos") { res.setHeader("Content-Type", "application/json"); return res.end(JSON.stringify(pedidos)); }
  if (u.pathname === "/api/pedidos-web/recibir") { let b = ""; for await (const c of req) b += c; pedidos.push(JSON.parse(b)); res.setHeader("Content-Type", "application/json"); return res.end('{"ok":true}'); }
  if (caido && u.pathname.startsWith("/api/catalogo-publico")) { res.statusCode = 503; return res.end("caido"); }
  const m = /^\/api\/catalogo-publico\/imagen\/(rosales|plantas)\/([A-Za-z0-9_.-]+)$/.exec(u.pathname);
  if (m) { const f = `${REPO}/imagenes-sitio/${m[1]}/${m[2]}`; if (!existsSync(f)) { res.statusCode = 404; return res.end(); } res.setHeader("Content-Type", m[2].endsWith(".png") ? "image/png" : "image/jpeg"); return res.end(readFileSync(f)); }
  if (u.pathname === "/api/catalogo-publico") {
    const cuerpo = JSON.stringify(cat);
    const etag = `"${createHash("sha256").update(cuerpo.replace(/"generado":"[^"]*"/, "")).digest("hex").slice(0, 16)}"`;
    if (req.headers["if-none-match"] === etag) { res.statusCode = 304; return res.end(); }
    res.setHeader("Content-Type", "application/json"); res.setHeader("ETag", etag); return res.end(cuerpo);
  }
  res.statusCode = 404; res.end();
}).listen(8791, () => console.log(`mock fase3 8791: ${productos.length} productos, ${Object.keys(imagenes).length} fotos`));

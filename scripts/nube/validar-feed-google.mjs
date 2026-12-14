// Valida el feed de Google Merchant Center contra los requisitos de Google
// (atributos obligatorios, formatos, límites) y contra el catálogo publicado.
// Uso: node scripts/nube/validar-feed-google.mjs <url-o-archivo-del-feed> [url-del-catalogo-publico-del-erp]
// Sale con código 1 si hay errores. No escribe nada.
import { readFileSync } from "node:fs";

const args = process.argv.slice(2);
const conFotos = args.includes("--fotos");
const [origen, catalogoUrl] = args.filter((a) => a !== "--fotos");
if (!origen) {
  console.error("Uso: node scripts/nube/validar-feed-google.mjs <feed> [catalogo-erp]");
  process.exit(2);
}
const leer = async (o) => (/^https?:/.test(o) ? (await fetch(o)).text() : readFileSync(o, "utf8"));
const xml = await leer(origen);
const errores = [];
const avisos = [];

if (!xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')) errores.push("falta la declaración XML UTF-8");
if (!/<rss version="2.0" xmlns:g="http:\/\/base.google.com\/ns\/1.0">/.test(xml)) errores.push("falta <rss> 2.0 con el espacio g:");
const des = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
  const campos = {};
  for (const c of m[1].matchAll(/<((?:g:)?[a-z_]+)>([\s\S]*?)<\/\1>/g)) (campos[c[1]] ??= []).push(des(c[2]));
  return campos;
});
if (items.length === 0) errores.push("el feed no tiene productos");

const ids = new Set();
const enlaces = new Set();
for (const i of items) {
  const id = i["g:id"]?.[0];
  const ref = id ?? "(sin id)";
  for (const req of ["g:id", "title", "description", "link", "g:image_link", "g:availability", "g:price", "g:brand", "g:identifier_exists"]) {
    if (!i[req]?.[0]?.trim()) errores.push(`${ref}: falta ${req}`);
  }
  if (id && (id.length > 50 || ids.has(id))) errores.push(`${ref}: id repetido o > 50 caracteres`);
  ids.add(id);
  const t = i.title?.[0] ?? "";
  if (t.length > 150) errores.push(`${ref}: título > 150`);
  if (t === t.toUpperCase() && /[A-Z]/.test(t)) avisos.push(`${ref}: título en mayúsculas`);
  if ((i.description?.[0] ?? "").length > 5000) errores.push(`${ref}: descripción > 5000`);
  for (const u of [i.link?.[0], ...(i["g:image_link"] ?? []), ...(i["g:additional_image_link"] ?? [])]) {
    if (u && !/^https:\/\/(www\.)?viverolascolonias\.cl\//.test(u)) errores.push(`${ref}: URL fuera del dominio oficial o sin https: ${u}`);
  }
  if (enlaces.has(i.link?.[0])) errores.push(`${ref}: enlace repetido`);
  enlaces.add(i.link?.[0]);
  if ((i["g:additional_image_link"] ?? []).length > 10) errores.push(`${ref}: más de 10 imágenes adicionales`);
  if (!["in_stock", "out_of_stock", "preorder", "backorder"].includes(i["g:availability"]?.[0])) errores.push(`${ref}: availability inválida`);
  if (!/^\d+(\.\d{1,2})? CLP$/.test(i["g:price"]?.[0] ?? "") || /^0(\.0+)? /.test(i["g:price"]?.[0] ?? "")) errores.push(`${ref}: precio inválido (${i["g:price"]?.[0]})`);
  if (i["g:gtin"] || i["g:mpn"]) errores.push(`${ref}: no debe haber GTIN/MPN (no existen datos reales)`);
  if (i["g:identifier_exists"]?.[0] !== "no") errores.push(`${ref}: identifier_exists debe ser "no" (sin GTIN/MPN)`);
  for (const prohibido of ["g:sale_price", "g:shipping", "g:condition", "g:return_policy_label"]) {
    if (i[prohibido]) errores.push(`${ref}: ${prohibido} no autorizado (no inventar condiciones comerciales)`);
  }
}

// Coherencia con el ERP: mismo precio y disponibilidad que el catálogo público.
if (catalogoUrl) {
  const cat = JSON.parse(await leer(catalogoUrl));
  const porId = new Map(cat.productos.map((p) => [p.id, p]));
  for (const i of items) {
    const p = porId.get(i["g:id"]?.[0]);
    if (!p) {
      errores.push(`${i["g:id"]?.[0]}: no existe en el catálogo público del ERP`);
      continue;
    }
    if (i["g:price"]?.[0] !== `${p.precio} CLP`) errores.push(`${p.slug}: precio feed ${i["g:price"]?.[0]} ≠ ERP ${p.precio}`);
    if ((i["g:availability"]?.[0] === "in_stock") !== p.disponible) errores.push(`${p.slug}: disponibilidad feed ≠ ERP`);
  }
  const faltan = cat.productos.filter((p) => !ids.has(p.id)).map((p) => p.slug);
  if (faltan.length) avisos.push(`productos del ERP fuera del feed (ver ?diagnostico=1): ${faltan.join(", ")}`);
}

// --fotos: descarga la cabecera de cada foto (200 + image/*). Usar contra el
// sitio publicado; desde las sesiones de Claude *.workers.dev está bloqueado
// (usar entonces /feed/google.xml?diagnostico=fotos).
if (conFotos) {
  const urls = [...new Set(items.flatMap((i) => [...(i["g:image_link"] ?? []), ...(i["g:additional_image_link"] ?? [])]))];
  let malas = 0;
  for (const u of urls) {
    const r = await fetch(u, { method: "HEAD" }).catch(() => null);
    if (!r || r.status !== 200 || !/^image\//.test(r.headers.get("content-type") ?? "")) {
      malas++;
      errores.push(`foto no accesible (${r ? r.status : "sin respuesta"}): ${u}`);
    }
  }
  console.log(`Fotos revisadas: ${urls.length}, accesibles: ${urls.length - malas}`);
}

const disp = items.filter((i) => i["g:availability"]?.[0] === "in_stock").length;
console.log(`Productos en el feed: ${items.length} (${disp} in_stock, ${items.length - disp} out_of_stock)`);
for (const a of avisos) console.log(`AVISO: ${a}`);
for (const e of errores) console.log(`ERROR: ${e}`);
console.log(errores.length ? `RESULTADO: ${errores.length} error(es)` : "RESULTADO: OK, cumple los requisitos verificados");
process.exit(errores.length ? 1 : 0);

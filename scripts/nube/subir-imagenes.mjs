#!/usr/bin/env node
// Sube al KV de la web (entorno de pruebas) las imágenes del sitio
// (imagenes-sitio/ → clave "img/images/..."), solo las nuevas o cambiadas
// según la versión del manifiesto. KV gratis: 1.000 escrituras/día.
//
// Uso: NODE_USE_ENV_PROXY=1 CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_API_TOKEN=... node scripts/nube/subir-imagenes.mjs
import { readFileSync } from "node:fs";

// KV de destino: pruebas por defecto; producción con KV_ID=<id>.
const KV = process.env.KV_ID || "391a96db53354ff4b4eba3a677b1e4e4";
const API = `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/storage/kv/namespaces/${KV}`;
const H = { Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}` };
const TIPOS = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
const manifiesto = JSON.parse(readFileSync("lib/manifiesto-imagenes.json", "utf8"));

const existentes = new Map();
let cursor = "";
do {
  const r = await (await fetch(`${API}/keys?prefix=img/&limit=1000${cursor ? `&cursor=${cursor}` : ""}`, { headers: H })).json();
  for (const k of r.result) existentes.set(k.name, k.metadata?.version);
  cursor = r.result_info?.cursor ?? "";
} while (cursor);

let subidas = 0;
for (const [ruta, version] of Object.entries(manifiesto)) {
  const clave = `img/${ruta}`;
  if (existentes.get(clave) === version) continue;
  const tipo = TIPOS[ruta.split(".").pop().toLowerCase()];
  const form = new FormData();
  form.append("value", new Blob([readFileSync(ruta.replace(/^images\//, "imagenes-sitio/"))], { type: tipo }));
  form.append("metadata", JSON.stringify({ tipo, version }));
  const r = await (await fetch(`${API}/values/${encodeURIComponent(clave)}`, { method: "PUT", headers: H, body: form })).json();
  if (!r.success) throw new Error(`${ruta}: ${JSON.stringify(r.errors)}`);
  subidas++;
}
console.log(`Imágenes del sitio: ${Object.keys(manifiesto).length} en total, ${subidas} subidas/actualizadas.`);

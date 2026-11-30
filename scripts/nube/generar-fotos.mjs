#!/usr/bin/env node
// Genera, AL COMPILAR, todas las fotos optimizadas que usa la web como archivos
// estáticos (/_img/<ancho>/75/<versión>/<ruta>.webp). Cloudflare los entrega
// gratis y sin contar en el cupo de solicitudes del Worker.
//
// Fuentes (solo datos públicos):
//   - imágenes propias del sitio (imagenes-sitio/ + lib/manifiesto-imagenes.json),
//   - archivos de public/ (logo, imagen para redes),
//   - fotos y portadas del catálogo público del ERP (CATALOGO_URL).
// También escribe lib/fotos-estaticas.json con las fotos del ERP incluidas
// ("ruta@versión"): la web compara eso con el catálogo vigente y, si el dueño
// cambió una foto en el ERP, pide reconstruirse sola (lib/catalogo.ts).
//
// Uso: CATALOGO_URL=https://vivero-erp.<cuenta>.workers.dev node scripts/nube/generar-fotos.mjs [salida]
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import sharp from "sharp";
import { ANCHOS_IMAGEN, ANCHO_MAXIMO_ESTATICO, rutaImagenEstatica } from "./ruta-imagen.mjs";

const SALIDA = process.argv[2] ?? ".cloudflare/fotos";
const CALIDAD = 75;
const ANCHOS = ANCHOS_IMAGEN.filter((a) => a <= ANCHO_MAXIMO_ESTATICO);
const CATALOGO_URL = (process.env.CATALOGO_URL ?? "").replace(/\/$/, "");

async function traer(url, intentos = 3) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (r.ok) return r;
      if (i >= intentos || r.status < 500) throw new Error(`${r.status} ${url}`);
    } catch (e) {
      if (i >= intentos) throw e;
    }
    await new Promise((r) => setTimeout(r, 1500 * i));
  }
}

const fuentes = []; // { src, datos: () => Promise<Buffer> }
// 1. Sitio
const manifiesto = JSON.parse(readFileSync("lib/manifiesto-imagenes.json", "utf8"));
for (const [ruta, version] of Object.entries(manifiesto)) {
  const archivo = join("imagenes-sitio", ruta.replace(/^images\//, ""));
  if (existsSync(archivo)) fuentes.push({ src: `/${ruta}?v=${version}`, datos: async () => readFileSync(archivo) });
}
// 2. public/
for (const n of readdirSync("public")) {
  if (/\.(png|jpe?g|webp)$/i.test(n)) fuentes.push({ src: `/${n}`, datos: async () => readFileSync(join("public", n)) });
}
// 3. ERP (fotos y portadas)
const incluidas = [];
if (CATALOGO_URL) {
  const catalogo = await (await traer(`${CATALOGO_URL}/api/catalogo-publico`)).json();
  for (const [ruta, info] of Object.entries(catalogo.imagenes ?? {})) {
    const [, carpeta, archivo] = ruta.split("/");
    if (!/^(rosales|plantas)$/.test(carpeta) || !/^[A-Za-z0-9_.-]+$/.test(archivo ?? "")) continue;
    fuentes.push({
      src: `/${ruta}?v=${info.version}`,
      erp: `${ruta}@${info.version}`,
      datos: async () => Buffer.from(await (await traer(`${CATALOGO_URL}/api/catalogo-publico/imagen/${carpeta}/${archivo}`)).arrayBuffer()),
    });
  }
} else {
  console.warn("Sin CATALOGO_URL: solo imágenes del sitio (las fotos del ERP las servirá el Worker).");
}

let archivos = 0;
let bytes = 0;
const fallidas = [];
for (const f of fuentes) {
  let original;
  try {
    original = await f.datos();
  } catch (e) {
    fallidas.push(`${f.src}: ${e.message}`);
    continue;
  }
  for (const ancho of ANCHOS) {
    const ruta = rutaImagenEstatica(f.src, ancho, CALIDAD);
    if (!ruta) continue;
    const destino = join(SALIDA, ruta);
    mkdirSync(dirname(destino), { recursive: true });
    const salida = await sharp(original, { failOn: "none" }).rotate().resize({ width: ancho, withoutEnlargement: true }).webp({ quality: CALIDAD }).toBuffer();
    writeFileSync(destino, salida);
    archivos++;
    bytes += salida.length;
  }
  if (f.erp) incluidas.push(f.erp);
}
writeFileSync("lib/fotos-estaticas.json", JSON.stringify(incluidas.sort()) + "\n");
console.log(`Fotos estáticas: ${fuentes.length - fallidas.length} imágenes × ${ANCHOS.length} anchos = ${archivos} archivos (${(bytes / 1048576).toFixed(1)} MB); del ERP: ${incluidas.length}.`);
if (fallidas.length) {
  // No se detiene la publicación: esas fotos las sirve el Worker hasta la próxima reconstrucción.
  console.warn(`No se pudieron generar ${fallidas.length}:\n  ${fallidas.join("\n  ")}`);
}

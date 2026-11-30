#!/usr/bin/env node
// Genera lib/manifiesto-imagenes.json: las imágenes del sitio (carpeta
// imagenes-sitio/, que en Vercel era public/images/) con una versión por
// contenido, para que lib/images.ts sepa qué existe sin leer el disco.
// Se ejecuta antes de cada compilación (npm run build:vinext).
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const RAIZ = "imagenes-sitio";
const manifiesto = {};
(function recorrer(dir) {
  for (const n of readdirSync(dir).sort()) {
    const ruta = join(dir, n);
    if (statSync(ruta).isDirectory()) recorrer(ruta);
    else if (/\.(jpe?g|png|webp)$/i.test(n)) {
      const publica = "images/" + relative(RAIZ, ruta).split("\\").join("/");
      manifiesto[publica] = createHash("sha1").update(readFileSync(ruta)).digest("hex").slice(0, 10);
    }
  }
})(RAIZ);
writeFileSync("lib/manifiesto-imagenes.json", JSON.stringify(manifiesto, null, 2) + "\n");
console.log(`Manifiesto de imágenes: ${Object.keys(manifiesto).length} archivos`);

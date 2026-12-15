#!/usr/bin/env node
// Publica la WEB en el entorno de PRUEBAS de Cloudflare con los archivos
// estáticos INCLUIDOS dentro del Worker (sin el servicio "Static Assets").
//
// Por qué: la sesión de trabajo usa un token de API que el proxy inyecta en
// cada solicitud, y la subida de Static Assets exige otro token temporal
// (JWT) que ese mecanismo reemplaza. Incluyendo los estáticos (~0,5 MB
// comprimidos) en el Worker, se publica con el MISMO token y permisos mínimos
// (Workers + D1 + KV), sin crear otro token ni guardar secretos en GitHub.
//
// - Las imágenes del sitio NO se incluyen: se suben al KV de la web (scripts/nube/subir-imagenes.mjs).
// - La web no usa secretos.
//
// Uso (después de `npm run build:vinext`):
//   CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_API_TOKEN=... node scripts/nube/publicar-pruebas.mjs [--solo-preparar]
//
// PRODUCCIÓN (preparado para la migración, NO autorizado todavía):
//   node scripts/nube/publicar-pruebas.mjs --produccion --solo-preparar
// genera la configuración del Worker `vivero-web` (ENTORNO=produccion, sin
// noindex, catálogo del ERP real `vivero-erp`, KV propio). Publicarlo exige
// AUTORIZADO_PRODUCCION=1 y KV_PRODUCCION=<id>. Ni así toca el dominio: el
// dominio se conecta a mano en la Fase 1 de docs/MIGRACION-DOMINIO.md.

import { execFileSync } from "node:child_process";
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const PRODUCCION = process.argv.includes("--produccion");
// --estaticos: los archivos estáticos (JS/CSS/fuentes/fotos optimizadas) van al
// servicio Static Assets de Cloudflare (gratis, NO cuentan en el cupo de
// solicitudes). Lo usa Workers Builds (scripts/nube/construir-produccion.sh):
// desde la sesión de trabajo el proxy impide subirlos.
const ESTATICOS = process.argv.includes("--estaticos");
const FOTOS = process.env.FOTOS_DIR || ".cloudflare/fotos";
const SOLO_PREPARAR = process.argv.includes("--solo-preparar");
if (PRODUCCION && !SOLO_PREPARAR && process.env.AUTORIZADO_PRODUCCION !== "1") {
  console.error("Producción NO autorizada: usa --solo-preparar, o AUTORIZADO_PRODUCCION=1 con autorización explícita del dueño.");
  process.exit(1);
}
const CONFIG = PRODUCCION
  ? {
      nombre: "vivero-web",
      vars: { ENTORNO: "produccion", CATALOGO_URL: "https://vivero-erp.viverolascolonias.workers.dev", PEDIDOS_WEB: "1" },
      kv: process.env.KV_PRODUCCION || "CREAR-KV-DE-PRODUCCION",
      erp: "vivero-erp",
    }
  : {
      nombre: "vivero-web-prueba",
      vars: { ENTORNO: "pruebas", CATALOGO_URL: "https://vivero-erp-prueba.viverolascolonias.workers.dev", PEDIDOS_WEB: "1" },
      kv: "391a96db53354ff4b4eba3a677b1e4e4",
      erp: "vivero-erp-prueba",
    };
if (PRODUCCION && !SOLO_PREPARAR && CONFIG.kv === "CREAR-KV-DE-PRODUCCION") {
  console.error("Falta KV_PRODUCCION (crear un namespace KV propio para producción).");
  process.exit(1);
}
const SALIDA = ".cloudflare/output/v1/workers/default";
const DESTINO = ".cloudflare/despliegue";
const TIPOS = {
  js: "text/javascript; charset=utf-8", mjs: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8",
  json: "application/json", map: "application/json", svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg",
  jpeg: "image/jpeg", webp: "image/webp", ico: "image/x-icon", woff2: "font/woff2", woff: "font/woff", txt: "text/plain; charset=utf-8",
};

if (!existsSync(join(SALIDA, "bundle/index.js"))) {
  console.error("Primero compila: npm run build:vinext");
  process.exit(1);
}
rmSync(DESTINO, { recursive: true, force: true });
mkdirSync(DESTINO, { recursive: true });
cpSync(join(SALIDA, "bundle"), join(DESTINO, "bundle"), { recursive: true });

// Archivos estáticos → módulos de datos (.bin) dentro del Worker, o (con
// --estaticos) carpeta para Static Assets.
const activos = [];
function recorrer(dir) {
  for (const n of readdirSync(dir)) {
    const ruta = join(dir, n);
    if (statSync(ruta).isDirectory()) recorrer(ruta);
    else activos.push(ruta);
  }
}
recorrer(join(SALIDA, "assets"));
const importes = [];
const mapa = [];
let total = 0;
activos.forEach((ruta, i) => {
  const rel = "/" + relative(join(SALIDA, "assets"), ruta).split("\\").join("/");
  if (rel.startsWith("/uploads/") || rel.endsWith(".map") || rel.startsWith("/.vite/")) return;
  if (ESTATICOS) {
    mkdirSync(join(DESTINO, "estaticos", rel, ".."), { recursive: true });
    cpSync(ruta, join(DESTINO, "estaticos", rel));
    total += statSync(ruta).size;
    mapa.push(rel);
    return;
  }
  const destino = join(DESTINO, "bundle/__activos", `${i}.bin`);
  mkdirSync(join(DESTINO, "bundle/__activos"), { recursive: true });
  cpSync(ruta, destino);
  total += statSync(ruta).size;
  importes.push(`import a${i} from "./__activos/${i}.bin";`);
  const ext = rel.split(".").pop().toLowerCase();
  mapa.push(`  ${JSON.stringify(rel)}: { datos: a${i}, tipo: ${JSON.stringify(TIPOS[ext] ?? "application/octet-stream")} },`);
});
if (ESTATICOS) {
  writeFileSync(join(DESTINO, "bundle/__activos.js"), "export default {};\n");
  // Fotos optimizadas generadas por scripts/nube/generar-fotos.mjs.
  if (existsSync(join(FOTOS, "_img"))) cpSync(join(FOTOS, "_img"), join(DESTINO, "estaticos/_img"), { recursive: true });
  // Cabeceras de los archivos estáticos (no pasan por el Worker). En
  // *.workers.dev nunca indexables (la web oficial sigue siendo la de Vercel).
  const host = `https://${CONFIG.nombre}.viverolascolonias.workers.dev/*`;
  writeFileSync(
    join(DESTINO, "estaticos/_headers"),
    [
      "/*",
      "  X-Content-Type-Options: nosniff",
      "  Referrer-Policy: strict-origin-when-cross-origin",
      ...(PRODUCCION ? ["  Strict-Transport-Security: max-age=63072000"] : ["  X-Robots-Tag: noindex, nofollow, noarchive, noimageindex"]),
      "/_next/static/*",
      "  Cache-Control: public, max-age=31536000, immutable",
      "/_img/*",
      "  Cache-Control: public, max-age=604800",
      ...(PRODUCCION ? [host, "  X-Robots-Tag: noindex, nofollow, noarchive, noimageindex"] : []),
      "",
    ].join("\n")
  );
} else {
  writeFileSync(
    join(DESTINO, "bundle/__activos.js"),
    `${importes.join("\n")}\nexport default {\n${mapa.join("\n")}\n};\n`
  );
}

// Punto de entrada: archivos estáticos, /_next/image, caché de páginas,
// no indexación en pruebas y tarea programada (ver scripts/nube/entrada-worker.js).
copyFileSync("scripts/nube/entrada-worker.js", join(DESTINO, "bundle/__entrada.js"));
copyFileSync("scripts/nube/registro-tecnico.js", join(DESTINO, "bundle/__registro.js"));
copyFileSync("scripts/nube/ruta-imagen.mjs", join(DESTINO, "bundle/__ruta_imagen.js"));

writeFileSync(
  join(DESTINO, "wrangler.jsonc"),
  JSON.stringify(
    {
      name: CONFIG.nombre,
      main: "bundle/__entrada.js",
      base_dir: "bundle",
      no_bundle: true,
      find_additional_modules: true,
      rules: [
        { type: "ESModule", globs: ["**/*.js"], fallthrough: false },
        { type: "CompiledWasm", globs: ["**/*.wasm"], fallthrough: false },
        { type: "Data", globs: ["**/*.bin"], fallthrough: false },
      ],
      compatibility_date: "2026-11-29",
      compatibility_flags: ["nodejs_compat"],
      workers_dev: true,
      // Workers Logs (gratis): SOLO las líneas saneadas de registro-tecnico.js;
      // los registros automáticos de invocación (con la URL completa) apagados.
      observability: { enabled: true, head_sampling_rate: 1, logs: { enabled: true, invocation_logs: false } },
      vars: CONFIG.vars,
      kv_namespaces: [{ binding: "ARCHIVOS", id: CONFIG.kv }],
      // Catálogo del ERP de pruebas por "service binding" (gratis; un Worker no
      // puede llamar por HTTP a otro Worker de la misma cuenta en workers.dev).
      services: [{ binding: "ERP", service: CONFIG.erp }],
      images: { binding: "IMAGES" },
      triggers: { crons: ["*/5 * * * *"] },
      // Static Assets: se sirven SIN invocar el Worker (gratis, fuera del cupo);
      // lo que no es archivo estático lo atiende el Worker.
      ...(ESTATICOS ? { assets: { directory: "estaticos", binding: "ESTATICOS" } } : {}),
    },
    null,
    2
  )
);
console.log(
  ESTATICOS
    ? `Paquete listo: ${mapa.length} archivos de la app + fotos optimizadas como Static Assets (${(total / 1048576).toFixed(2)} MB de la app).`
    : `Paquete listo: ${mapa.length} archivos estáticos (${(total / 1048576).toFixed(2)} MB) incluidos en el Worker.`
);

if (!SOLO_PREPARAR) {
  execFileSync("npx", ["--yes", "wrangler@4", "deploy", "-c", join(DESTINO, "wrangler.jsonc")], {
    stdio: "inherit",
    env: { ...process.env, WRANGLER_SEND_METRICS: "false", CI: "1" },
  });
}

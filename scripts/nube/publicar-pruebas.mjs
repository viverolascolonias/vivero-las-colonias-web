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

import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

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

// Archivos estáticos → módulos de datos (.bin) dentro del Worker.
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
  const destino = join(DESTINO, "bundle/__activos", `${i}.bin`);
  mkdirSync(join(DESTINO, "bundle/__activos"), { recursive: true });
  cpSync(ruta, destino);
  total += statSync(ruta).size;
  importes.push(`import a${i} from "./__activos/${i}.bin";`);
  const ext = rel.split(".").pop().toLowerCase();
  mapa.push(`  ${JSON.stringify(rel)}: { datos: a${i}, tipo: ${JSON.stringify(TIPOS[ext] ?? "application/octet-stream")} },`);
});
writeFileSync(
  join(DESTINO, "bundle/__activos.js"),
  `${importes.join("\n")}\nexport default {\n${mapa.join("\n")}\n};\n`
);

writeFileSync(
  join(DESTINO, "bundle/__entrada.js"),
  `// Generado por scripts/nube/publicar-pruebas.mjs: web + archivos estáticos incluidos.
import erp from "./index.js";
import activos from "./__activos.js";

function servir(ruta) {
  const a = activos[ruta];
  if (!a) return null;
  const inmutable = ruta.startsWith("/_next/static/");
  return new Response(a.datos, {
    headers: {
      "Content-Type": a.tipo,
      "Cache-Control": inmutable ? "public, max-age=31536000, immutable" : "public, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
// Sustituto del binding ASSETS (archivos de public/).
const ASSETS = { fetch: async (req) => servir(new URL(typeof req === "string" ? req : req.url).pathname) ?? new Response("No encontrado", { status: 404 }) };
globalThis.__vlcActivos = ASSETS;

// /_next/image: el optimizador de vinext solo lee archivos estáticos, pero las
// fotos (/images/...) las sirve la propia web desde KV / ERP. Se obtienen
// internamente y se redimensionan con Cloudflare Images (binding IMAGES, plan
// gratuito: 5.000 transformaciones únicas/mes). Si falla o se agota el cupo,
// se entrega la foto original: la web nunca queda sin imágenes.
const ANCHOS = new Set([16, 32, 48, 64, 96, 128, 256, 384, 640, 750, 828, 1080, 1200, 1920, 2048, 3840]);
async function optimizarImagen(req, env, ctx) {
  const u = new URL(req.url);
  const src = u.searchParams.get("url") ?? "";
  const w = Number(u.searchParams.get("w"));
  const q = Math.min(100, Math.max(1, Number(u.searchParams.get("q")) || 75));
  if (!src.startsWith("/") || src.startsWith("//") || !ANCHOS.has(w)) return new Response("Solicitud no válida", { status: 400 });
  const origen = new URL(src, u.origin);
  const fuente = servir(origen.pathname) ?? (await erp.fetch(new Request(origen, { headers: { Accept: "image/*" } }), { ...env, ASSETS }, ctx));
  const tipo = fuente.headers.get("content-type") ?? "";
  if (!fuente.ok || !fuente.body || !/^image\\/(jpeg|png|webp|gif|avif)/.test(tipo)) return new Response("No es una imagen válida", { status: 400 });
  const comun = { "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "script-src 'none'; frame-src 'none'; sandbox;", Vary: "Accept" };
  const datos = await fuente.arrayBuffer();
  if (env.IMAGES && tipo !== "image/gif") {
    try {
      const formato = /image\\/webp/.test(req.headers.get("accept") ?? "") ? "image/webp" : "image/jpeg";
      const r = (await env.IMAGES.input(new Blob([datos]).stream()).transform({ width: w, fit: "scale-down" }).output({ format: formato, quality: q })).response();
      if (r.ok) return new Response(r.body, { headers: { ...comun, "Content-Type": formato } });
    } catch (e) {
      console.error("Imagen sin optimizar:", e?.message ?? e);
    }
  }
  return new Response(datos, { headers: { ...comun, "Content-Type": tipo } });
}

export default {
  ...erp,
  async fetch(req, env, ctx) {
    const ruta = new URL(req.url).pathname;
    if (req.method === "GET" || req.method === "HEAD") {
      const r = servir(ruta);
      if (r) return r;
      if (ruta === "/_next/image") return optimizarImagen(req, env, ctx);
    }
    return erp.fetch(req, { ...env, ASSETS }, ctx);
  },
  // Cada 5 minutos: refresca el catálogo del ERP, guarda la copia "último
  // válido" y completa la copia de fotos en KV (aunque nadie visite la web).
  async scheduled(_evento, env, ctx) {
    const r = await erp.fetch(new Request("https://interno/api/estado-catalogo"), { ...env, ASSETS }, ctx);
    console.log("Sincronización programada:", r.status, await r.text());
  },
};
`
);

writeFileSync(
  join(DESTINO, "wrangler.jsonc"),
  JSON.stringify(
    {
      name: "vivero-web-prueba",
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
      observability: { enabled: false },
      vars: { ENTORNO: "pruebas", CATALOGO_URL: "https://vivero-erp-prueba.viverolascolonias.workers.dev" },
      kv_namespaces: [{ binding: "ARCHIVOS", id: "391a96db53354ff4b4eba3a677b1e4e4" }],
      // Catálogo del ERP de pruebas por "service binding" (gratis; un Worker no
      // puede llamar por HTTP a otro Worker de la misma cuenta en workers.dev).
      services: [{ binding: "ERP", service: "vivero-erp-prueba" }],
      images: { binding: "IMAGES" },
      triggers: { crons: ["*/5 * * * *"] },
    },
    null,
    2
  )
);
console.log(`Paquete listo: ${mapa.length} archivos estáticos (${(total / 1048576).toFixed(2)} MB) incluidos en el Worker.`);

if (!process.argv.includes("--solo-preparar")) {
  execFileSync("npx", ["--yes", "wrangler@4", "deploy", "-c", join(DESTINO, "wrangler.jsonc")], {
    stdio: "inherit",
    env: { ...process.env, WRANGLER_SEND_METRICS: "false", CI: "1" },
  });
}

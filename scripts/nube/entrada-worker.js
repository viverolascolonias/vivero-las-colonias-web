// Punto de entrada del Worker de la web (lo copia scripts/nube/publicar-pruebas.mjs
// junto a la compilación de vinext). Agrega, alrededor de la aplicación:
//  1. Archivos estáticos incluidos en el Worker (sin Static Assets).
//  2. /_next/image con Cloudflare Images (binding IMAGES) y respaldo a la foto original.
//  3. Caché de páginas en memoria (plan Free, sin servicios extra): el HTML y
//     las respuestas RSC se guardan por URL + versión del catálogo. Cuando el
//     catálogo cambia (sincronización con el ERP), la versión cambia y las
//     páginas se vuelven a generar: la caché nunca muestra datos viejos.
//  4. Entorno de pruebas: X-Robots-Tag noindex en TODAS las respuestas y
//     <meta name="robots" content="noindex"> en cada página, para que nada se
//     indexe aunque alguien comparta un enlace.
//  5. Tarea programada (cada 5 min): sincroniza el catálogo con el ERP.
import app from "./index.js";
import activos from "./__activos.js";
import { conRegistro, instalarSaneado } from "./__registro.js";
import { leerRutaImagenEstatica } from "./__ruta_imagen.js";

instalarSaneado();

const NO_INDEXAR = "noindex, nofollow, noarchive, noimageindex";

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
// Con Static Assets (--estaticos) los archivos no están incluidos: se piden al
// binding ESTATICOS (sin costo de solicitudes).
const ASSETS = {
  fetch: async (req) =>
    servir(new URL(typeof req === "string" ? req : req.url).pathname) ??
    (globalThis.__vlcEstaticos ? await globalThis.__vlcEstaticos.fetch(req) : new Response("No encontrado", { status: 404 })),
};
globalThis.__vlcActivos = ASSETS;

// --- Caché en memoria (LRU) -------------------------------------------------
// Vive en cada instancia del Worker (se vacía al publicar o al reciclarse la
// instancia). Límite total 32 MB (el Worker tiene 128 MB).
const MAX_TOTAL = 32 * 1024 * 1024;
const MAX_ENTRADA = 1536 * 1024;
const cache = new Map();
let ocupados = 0;
function cacheLeer(clave) {
  const v = cache.get(clave);
  if (!v) return null;
  cache.delete(clave);
  cache.set(clave, v); // más reciente al final
  return v;
}
function cacheGuardar(clave, v) {
  if (v.cuerpo.byteLength > MAX_ENTRADA) return;
  const previo = cache.get(clave);
  if (previo) {
    ocupados -= previo.cuerpo.byteLength;
    cache.delete(clave);
  }
  cache.set(clave, v);
  ocupados += v.cuerpo.byteLength;
  for (const [k, e] of cache) {
    if (ocupados <= MAX_TOTAL) break;
    cache.delete(k);
    ocupados -= e.cuerpo.byteLength;
  }
}
function desdeCache(v, estado) {
  const h = new Headers(v.cabeceras);
  h.set("X-Cache", estado);
  return new Response(v.cuerpo, { status: v.estado, headers: h });
}

// --- /_next/image ------------------------------------------------------------
// El optimizador de vinext solo lee archivos estáticos, pero las fotos
// (/images/...) las sirve la propia web desde KV / ERP. Se obtienen
// internamente y se redimensionan con Cloudflare Images (plan gratuito: 5.000
// transformaciones únicas/mes). Si falla o se agota el cupo, se entrega la
// foto original: la web nunca queda sin imágenes.
const ANCHOS = new Set([16, 32, 48, 64, 96, 128, 256, 384, 640, 750, 828, 1080, 1200, 1920, 2048, 3840]);
async function optimizarImagen(req, env, ctx) {
  const u = new URL(req.url);
  const src = u.searchParams.get("url") ?? "";
  const w = Number(u.searchParams.get("w"));
  const q = Math.min(100, Math.max(1, Number(u.searchParams.get("q")) || 75));
  const webp = /image\/webp/.test(req.headers.get("accept") ?? "");
  return imagenOptimizada(src, w, q, webp, `img|${u.search}|${webp ? 1 : 0}`, u.origin, env, ctx);
}

// /_img/<ancho>/<calidad>/<versión>/<ruta>.webp: normalmente lo entrega
// Cloudflare como archivo estático (gratis). Llega aquí solo si ese archivo
// aún no existe (foto recién cambiada en el ERP, antes de reconstruir la web).
async function imagenEstatica(req, env, ctx, ruta) {
  const d = leerRutaImagenEstatica(ruta);
  if (!d) return new Response("Solicitud no válida", { status: 400 });
  return imagenOptimizada(d.src, d.ancho, d.calidad, true, `imgest|${ruta}`, new URL(req.url).origin, env, ctx);
}

async function imagenOptimizada(src, w, q, webp, clave, base, env, ctx) {
  if (!src.startsWith("/") || src.startsWith("//") || !ANCHOS.has(w)) return new Response("Solicitud no válida", { status: 400 });
  const guardada = cacheLeer(clave);
  if (guardada) return desdeCache(guardada, "HIT");

  const origen = new URL(src, base);
  const deEstaticos = !servir(origen.pathname) && env.ESTATICOS ? await env.ESTATICOS.fetch(new Request(origen)).catch(() => null) : null;
  const fuente = servir(origen.pathname) ?? (deEstaticos?.ok ? deEstaticos : null) ?? (await app.fetch(new Request(origen, { headers: { Accept: "image/*" } }), { ...env, ASSETS }, ctx));
  const tipo = fuente.headers.get("content-type") ?? "";
  if (!fuente.ok || !fuente.body || !/^image\/(jpeg|png|webp|gif|avif)/.test(tipo)) return new Response("No es una imagen válida", { status: 400 });
  const comun = { "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "script-src 'none'; frame-src 'none'; sandbox;", Vary: "Accept" };
  const datos = await fuente.arrayBuffer();
  let cuerpo = datos;
  let formato = tipo;
  if (env.IMAGES && tipo !== "image/gif") {
    try {
      const salida = webp ? "image/webp" : "image/jpeg";
      const r = (await env.IMAGES.input(new Blob([datos]).stream()).transform({ width: w, fit: "scale-down" }).output({ format: salida, quality: q })).response();
      if (r.ok) {
        cuerpo = await r.arrayBuffer();
        formato = salida;
      }
    } catch (e) {
      console.error("Imagen sin optimizar:", e?.message ?? e);
    }
  }
  const v = { estado: 200, cabeceras: [...Object.entries(comun), ["Content-Type", formato]], cuerpo };
  // Solo se guardan las optimizadas (si falló Images, se reintenta la próxima vez).
  if (formato !== tipo || !env.IMAGES) cacheGuardar(clave, v);
  return desdeCache(v, "MISS");
}

// --- Caché de páginas --------------------------------------------------------
// Cabeceras por las que vinext varía la respuesta (cabecera Vary): forman parte
// de la clave. Si una respuesta varía por otra cabecera, no se guarda.
const CABECERAS_RSC = [
  "rsc",
  "next-router-state-tree",
  "next-router-prefetch",
  "next-router-segment-prefetch",
  "next-url",
  "x-vinext-interception-context",
  "x-vinext-interception-id",
  "x-vinext-mounted-slots",
  "x-vinext-rsc-render-mode",
  "x-vinext-rsc-state-fingerprint",
];
function esCacheable(req, ruta) {
  return (
    req.method === "GET" &&
    !ruta.startsWith("/api/") &&
    !ruta.startsWith("/images/") &&
    !ruta.startsWith("/_next/") &&
    !ruta.startsWith("/_img/") &&
    !req.headers.has("authorization")
  );
}

async function pagina(req, env, ctx, ruta) {
  const catalogo = globalThis.__vlcCatalogo; // lo publica lib/catalogo.ts
  if (!esCacheable(req, ruta) || !catalogo) return [await app.fetch(req, { ...env, ASSETS }, ctx), "BYPASS"];
  const version = await catalogo.cargar();
  const u = new URL(req.url);
  // + fecha de Chile: las páginas se regeneran cada día (p. ej. al terminar una
  // promoción por fecha, sin esperar un cambio del catálogo).
  const dia = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
  const clave = `pag|${version}|${dia}|${u.pathname}${u.search}|${CABECERAS_RSC.map((h) => req.headers.get(h) ?? "").join("|")}`;
  const guardada = cacheLeer(clave);
  if (guardada) return [desdeCache(guardada, "HIT"), "HIT"];

  const r = await app.fetch(req, { ...env, ASSETS }, ctx);
  const tipo = r.headers.get("content-type") ?? "";
  const vary = (r.headers.get("vary") ?? "").toLowerCase();
  const variaPorOtra = vary.split(",").map((s) => s.trim()).some((h) => h && h !== "accept-encoding" && !CABECERAS_RSC.includes(h));
  if (
    r.status !== 200 ||
    r.headers.has("set-cookie") ||
    !/^(text\/html|text\/x-component)/.test(tipo) ||
    variaPorOtra
  ) {
    return [r, "BYPASS"];
  }
  const cuerpo = await r.arrayBuffer();
  const v = { estado: 200, cabeceras: [...r.headers], cuerpo };
  // Solo se guarda si el catálogo no cambió mientras se generaba la página.
  if (catalogo.version() === version) cacheGuardar(clave, v);
  return [desdeCache(v, "MISS"), "MISS"];
}

// Producción: igual que en Vercel, HSTS de 2 años en toda respuesta HTTPS.
// Cabeceras de seguridad para TODA respuesta del Worker (15-12-2026). HSTS
// solo en producción (como Vercel). Sin Content-Security-Policy completa (vinext
// inyecta scripts en línea); se limita a frame-ancestors (anti-clickjacking).
const CABECERAS_SEGURIDAD = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "SAMEORIGIN",
  "Content-Security-Policy": "frame-ancestors 'self'",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
};
function seguridad(r, produccion) {
  const res = new Response(r.body, r);
  for (const [k, v] of Object.entries(CABECERAS_SEGURIDAD)) if (!res.headers.has(k)) res.headers.set(k, v);
  if (produccion) res.headers.set("Strict-Transport-Security", "max-age=63072000");
  return res;
}

// Indexable SOLO en producción y en el dominio propio: la versión definitiva
// en *.workers.dev (antes del cambio de dominio) no debe competir en Google
// con la web oficial.
function noIndexar(r, env, url) {
  if (env.ENTORNO === "produccion" && !url.hostname.endsWith(".workers.dev")) return seguridad(r, true);
  r = seguridad(r, env.ENTORNO === "produccion");
  const res = new Response(r.body, r);
  res.headers.set("X-Robots-Tag", NO_INDEXAR);
  if (!/^text\/html/.test(res.headers.get("content-type") ?? "")) return res;
  return new HTMLRewriter()
    .on("head", {
      element(e) {
        e.prepend(`<meta name="robots" content="${NO_INDEXAR}"/>`, { html: true });
      },
    })
    .transform(res);
}

// Registros técnicos saneados (registro-tecnico.js): web con más tráfico →
// solo errores, respuestas 5xx, solicitudes lentas y arranques en frío.
const manejar = conRegistro(
  async (req, env, ctx) => {
    const u = new URL(req.url);
    if (env.ESTATICOS) globalThis.__vlcEstaticos = env.ESTATICOS;
    // Producción: todo por HTTPS (http:// → https:// permanente, misma ruta).
    if (env.ENTORNO === "produccion" && u.protocol === "http:") {
      u.protocol = "https:";
      return new Response(null, { status: 301, headers: { Location: u.toString() } });
    }
    const ruta = u.pathname;
    let r;
    if (req.method === "GET" || req.method === "HEAD") r = servir(ruta);
    if (!r && req.method === "GET" && ruta === "/_next/image") r = await optimizarImagen(req, env, ctx);
    if (!r && req.method === "GET" && ruta.startsWith("/_img/")) r = await imagenEstatica(req, env, ctx, ruta);
    if (!r) [r] = await pagina(req, env, ctx, ruta);
    return noIndexar(r, env, u);
  },
  { servicio: "web" }
);

export default {
  ...app,
  fetch: manejar,
  // Cada 5 minutos: sincroniza el catálogo con el ERP (solo escribe en KV lo
  // que cambió) y completa la copia de fotos, aunque nadie visite la web.
  async scheduled(_evento, env, ctx) {
    const r = await app.fetch(new Request("https://interno/api/estado-catalogo"), { ...env, ASSETS }, ctx);
    const texto = await r.text();
    console.log("Sincronización programada:", r.status, texto);
  },
};

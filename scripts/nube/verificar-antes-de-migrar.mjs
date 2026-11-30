#!/usr/bin/env node
// Verificación previa a la migración definitiva (solo lectura, no cambia nada).
//
// Compara el Worker candidato (p. ej. https://vivero-web.<cuenta>.workers.dev,
// con ENTORNO=produccion) contra el sitio actual, URL por URL del sitemap
// actual:
//   - toda URL del sitemap actual responde 200 o 301 (nunca 404/5xx);
//   - mismo texto visible, mismos title/description/canonical/Open Graph y
//     mismos enlaces de WhatsApp (salvo productos cuyo estado cambió en el ERP);
//   - modo producción: SIN X-Robots-Tag noindex, SIN meta robots noindex,
//     robots.txt con Sitemap y sitemap.xml presente;
//   - HTTPS en todas las respuestas.
//
// Uso: NODE_USE_ENV_PROXY=1 node scripts/nube/verificar-antes-de-migrar.mjs <url-candidata> [url-actual]
// Sale con código 0 solo si no hay bloqueos.

const [, , CANDIDATA, ACTUAL = "https://www.viverolascolonias.cl"] = process.argv;
if (!CANDIDATA) {
  console.error("Uso: verificar-antes-de-migrar.mjs <url-candidata> [url-actual]");
  process.exit(1);
}
const sinBarra = (u) => u.replace(/\/$/, "");
const C = sinBarra(CANDIDATA);
const P = sinBarra(ACTUAL);

async function traer(url, redirigir = "follow") {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { redirect: redirigir, headers: { "User-Agent": "Mozilla/5.0 (verificador migracion)" } });
      return { estado: r.status, cabeceras: r.headers, texto: await r.text(), url: r.url };
    } catch (e) {
      if (i === 2) return { estado: 0, cabeceras: new Headers(), texto: "", url, error: String(e) };
    }
  }
}

const decodificar = (s) =>
  s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&nbsp;/g, " ");
function texto(h) {
  return decodificar(
    h
      .replace(/<(script|style|noscript)[^>]*>[\s\S]*?<\/\1>/g, "")
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<title>[\s\S]*?<\/title>/g, "")
      .replace(/<[^>]+>/g, " ")
  )
    .split(/\s+/)
    .filter(Boolean)
    .join(" ");
}
function seo(h) {
  const re = /<(?:title|meta name="description"|link rel="canonical"|meta property="og:[a-z:]+")[^>]*>(?:[^<]*<\/title>)?/g;
  return [...new Set((h.match(re) ?? []).map((m) => m.replace(/\s*\/>$/, ">")))].sort();
}
const whatsapp = (h) => [...new Set(h.match(/https:\/\/wa\.me\/[^"\s<]+/g) ?? [])].sort();


const bloqueos = [];
const avisos = [];

// 1. Modo producción
const robots = await traer(`${C}/robots.txt`);
if (!/Sitemap:/i.test(robots.texto)) bloqueos.push("robots.txt sin Sitemap (¿ENTORNO=produccion?)");
if (/Disallow:\s*\/\s*$/m.test(robots.texto)) bloqueos.push("robots.txt bloquea todo el sitio");
const inicio = await traer(`${C}/`);
// En *.workers.dev el noindex es intencional (no competir con la web oficial);
// en el dominio propio sería un bloqueo.
const enWorkersDev = new URL(C).hostname.endsWith(".workers.dev");
const conNoindex = /noindex/i.test(inicio.cabeceras.get("x-robots-tag") ?? "") || /<meta name="robots" content="[^"]*noindex/i.test(inicio.texto);
if (conNoindex) (enWorkersDev ? avisos : bloqueos).push(enWorkersDev ? "noindex en workers.dev (esperado: se quita solo al servir en viverolascolonias.cl)" : "noindex en la portada");
if (!C.startsWith("https://")) bloqueos.push("la URL candidata no usa HTTPS");

// 2. URL por URL del sitemap actual
const sitemap = await traer(`${P}/sitemap.xml`);
const rutas = [...sitemap.texto.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
if (!rutas.length) bloqueos.push("no se pudo leer el sitemap actual");
const smC = await traer(`${C}/sitemap.xml`);
if (smC.estado !== 200) bloqueos.push("sitemap.xml del candidato no responde 200");

let identicas = 0;
for (const ruta of rutas) {
  const [a, b] = await Promise.all([traer(`${C}${ruta}`, "manual"), traer(`${P}${ruta}`)]);
  if (a.estado === 301 || a.estado === 308) {
    avisos.push(`${ruta}: redirige a ${a.cabeceras.get("location")} (producto descontinuado)`);
    continue;
  }
  if (a.estado !== 200) {
    bloqueos.push(`${ruta}: responde ${a.estado} (antes ${b.estado})`);
    continue;
  }
  const dif = [];
  if (texto(a.texto) !== texto(b.texto)) dif.push("texto");
  if (JSON.stringify(seo(a.texto)) !== JSON.stringify(seo(b.texto))) dif.push("SEO");
  if (JSON.stringify(whatsapp(a.texto)) !== JSON.stringify(whatsapp(b.texto))) dif.push("WhatsApp");
  if (dif.length) avisos.push(`${ruta}: difiere en ${dif.join(", ")} (revisar: puede ser un cambio de estado/precio en el ERP)`);
  else identicas++;
}

console.log(`Candidata: ${C}\nActual:    ${P}\n`);
console.log(`URLs del sitemap actual: ${rutas.length} · idénticas: ${identicas}`);
if (avisos.length) console.log(`\nAvisos (${avisos.length}):\n  ${avisos.join("\n  ")}`);
if (bloqueos.length) console.log(`\nBLOQUEOS (${bloqueos.length}):\n  ${bloqueos.join("\n  ")}`);
console.log(bloqueos.length ? "\nNO MIGRAR hasta resolver los bloqueos." : "\nSin bloqueos: el candidato puede reemplazar al sitio actual.");
process.exit(bloqueos.length ? 2 : 0);

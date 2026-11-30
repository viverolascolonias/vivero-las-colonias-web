// Registros técnicos SIN datos privados (Workers Logs, plan Free: incluido).
// Se comparte entre el ERP y la web (copiado junto al Worker al publicar).
//
// - Nunca se registran: query strings, cabeceras, cookies, cuerpos, IP.
// - Las rutas se normalizan: identificadores, números y nombres de archivo
//   se reemplazan por ":id" (p. ej. /clientes/:id).
// - Todo texto que pase por console.* se sanea: correos, RUT, teléfonos,
//   números largos y literales SQL entre comillas simples se ocultan.
// - Los registros de invocación automáticos de Cloudflare están DESACTIVADOS
//   (incluirían la URL completa); solo quedan estas líneas.

const RE_EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const RE_RUT = /\b\d{1,2}\.?\d{3}\.?\d{3}-[\dkK]\b/g;
const RE_TEL = /\+?\d[\d\s-]{7,}\d/g;
const RE_SQL_LITERAL = /'(?:[^']|'')*'/g;
const RE_BEARER = /(bearer|token|clave|password|secret)[=:\s]+\S+/gi;

export function sanear(texto) {
  return String(texto)
    .replace(RE_BEARER, "$1=[oculto]")
    .replace(RE_EMAIL, "[correo]")
    .replace(RE_RUT, "[rut]")
    .replace(RE_SQL_LITERAL, "'?'")
    .replace(RE_TEL, "[número]")
    .slice(0, 600);
}

export function rutaSegura(pathname) {
  return (
    pathname
      .split("/")
      .map((s) => {
        if (!s) return s;
        if (/^[a-z0-9]{20,}$/i.test(s) || /^\d+$/.test(s) || /^[0-9a-f-]{24,}$/i.test(s)) return ":id";
        if (/\.[a-z0-9]{2,5}$/i.test(s) && !s.startsWith("_")) return ":archivo";
        if (s.length > 40) return ":largo";
        return s;
      })
      .join("/") || "/"
  );
}

function aTexto(a) {
  if (a instanceof Error) return `${a.name}: ${a.message}${a.stack ? " | " + a.stack.split("\n").slice(1, 4).map((l) => l.trim()).join(" < ") : ""}`;
  if (typeof a === "object") {
    try {
      return JSON.stringify(a);
    } catch {
      return "[objeto]";
    }
  }
  return String(a);
}

let instalado = false;
/** Sanea todo lo que la aplicación escriba con console.* (una vez por instancia). */
export function instalarSaneado() {
  if (instalado) return;
  instalado = true;
  for (const nivel of ["log", "info", "warn", "error", "debug"]) {
    const original = console[nivel].bind(console);
    console[nivel] = (...args) => original(sanear(args.map(aTexto).join(" ")));
  }
}

let arranqueEnFrio = true;
/**
 * Envuelve el fetch del Worker: registra errores, respuestas 5xx, solicitudes
 * lentas y arranques en frío (relevantes para los picos de CPU), con la ruta
 * normalizada. `todas`: registrar también las solicitudes normales.
 */
export function conRegistro(manejar, { servicio, todas = false, lentoMs = 1500 } = {}) {
  return async (req, env, ctx) => {
    const t0 = Date.now();
    const frio = arranqueEnFrio;
    arranqueEnFrio = false;
    const ruta = rutaSegura(new URL(req.url).pathname);
    try {
      const r = await manejar(req, env, ctx);
      const ms = Date.now() - t0;
      if (todas || frio || r.status >= 500 || ms >= lentoMs) {
        console.log(JSON.stringify({ s: servicio, t: "solicitud", m: req.method, ruta, estado: r.status, ms, frio }));
      }
      return r;
    } catch (e) {
      console.error(JSON.stringify({ s: servicio, t: "error", m: req.method, ruta, ms: Date.now() - t0, frio, error: sanear(aTexto(e)) }));
      return new Response("Error interno. Intenta de nuevo en unos segundos.", {
        status: 500,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
      });
    }
  };
}

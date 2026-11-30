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

/** Errores que ocurren DESPUÉS de empezar a enviar la respuesta (streaming):
 * se registran con su ruta y el flujo se corta igual que antes. */
function vigilarCuerpo(r, info) {
  if (!r.body || r.status === 101) return r;
  const lector = r.body.getReader();
  const cuerpo = new ReadableStream({
    async pull(c) {
      try {
        const { done, value } = await lector.read();
        if (done) c.close();
        else c.enqueue(value);
      } catch (e) {
        console.error(JSON.stringify({ ...info, t: "error-durante-respuesta", estado: r.status, error: sanear(aTexto(e)) }));
        c.error(e);
      }
    },
    cancel(motivo) {
      return lector.cancel(motivo);
    },
  });
  return new Response(cuerpo, { status: r.status, statusText: r.statusText, headers: r.headers });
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
    const info = { s: servicio, m: req.method, ruta };
    // Errores en tareas de fondo (waitUntil): se registran en vez de perderse.
    const ctxVigilado = {
      waitUntil: (p) =>
        ctx.waitUntil(
          Promise.resolve(p).catch((e) => console.error(JSON.stringify({ ...info, t: "error-segundo-plano", error: sanear(aTexto(e)) })))
        ),
      passThroughOnException: () => ctx.passThroughOnException?.(),
      props: ctx.props,
    };
    try {
      const r = await manejar(req, env, ctxVigilado);
      const ms = Date.now() - t0;
      if (todas || frio || r.status >= 500 || ms >= lentoMs) {
        console.log(JSON.stringify({ ...info, t: "solicitud", estado: r.status, ms, frio }));
      }
      return vigilarCuerpo(r, info);
    } catch (e) {
      console.error(JSON.stringify({ s: servicio, t: "error", m: req.method, ruta, ms: Date.now() - t0, frio, error: sanear(aTexto(e)) }));
      return new Response("Error interno. Intenta de nuevo en unos segundos.", {
        status: 500,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
      });
    }
  };
}

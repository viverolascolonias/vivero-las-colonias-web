// Ruta ESTÁTICA de una imagen optimizada (una sola fuente de verdad).
//
// next/image (vinext) pide las fotos a `/_next/image?url=...&w=...&q=...`. Esas
// URL las atiende el Worker y CADA una cuenta en el cupo gratuito de
// solicitudes (100.000/día para toda la cuenta, compartido con el ERP). Con
// rutas sin "?" las mismas fotos ya redimensionadas se publican como archivos
// estáticos de Cloudflare (gratis e ilimitados, no cuentan en el cupo):
//
//   /images/rosales/x.jpg?v=abc123, 640, 75  →  /_img/640/75/vabc123/images/rosales/x.jpg.webp
//   /logo.png (sin versión)                    →  /_img/640/75/-/logo.png.webp
//
// Si una foto todavía no está como archivo estático (p. ej. el dueño la acaba
// de cambiar en el ERP), Cloudflare entrega la solicitud al Worker, que la
// genera al vuelo (entrada-worker.js) y pide reconstruir la web (lib/catalogo.ts).
//
// La función se inyecta tal cual en el navegador (vite.config.ts): no puede
// usar nada externo.
export function rutaImagenEstatica(src, ancho, calidad) {
  if (typeof src !== "string" || src.charAt(0) !== "/" || src.charAt(1) === "/") return null;
  var m = /^([^?#]*)(?:\?v=([^&#]*))?$/.exec(src);
  if (!m || !/^\/[A-Za-z0-9._\/-]+$/.test(m[1]) || m[1].indexOf("..") >= 0 || m[1].indexOf("/_img/") === 0) return null;
  var v = m[2] ? "v" + m[2].replace(/[^A-Za-z0-9_-]/g, "") : "-";
  return "/_img/" + ancho + "/" + calidad + "/" + v + m[1] + ".webp";
}

/** Inversa (la usa el Worker cuando el archivo estático aún no existe). */
export function leerRutaImagenEstatica(ruta) {
  var m = /^\/_img\/(\d+)\/(\d+)\/(-|v[A-Za-z0-9_-]*)(\/[A-Za-z0-9._\/-]+)\.webp$/.exec(ruta);
  if (!m || m[4].indexOf("..") >= 0) return null;
  return { ancho: Number(m[1]), calidad: Number(m[2]), src: m[4] + (m[3] === "-" ? "" : "?v=" + m[3].slice(1)) };
}

/** Anchos que genera next/image (vinext ALL_IMAGE_WIDTHS). Se generan todos (sin agrandar: si el original es menor, queda de su tamaño). */
export const ANCHOS_IMAGEN = [16, 32, 48, 64, 96, 128, 256, 384, 640, 750, 828, 1080, 1200, 1920, 2048, 3840];
export const ANCHO_MAXIMO_ESTATICO = 3840;

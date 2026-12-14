import { env } from "cloudflare:workers";
import { cargarCatalogo, copiarFotosPendientes, estadoSincronizacion, frescuraCatalogo, pedirReconstruccionSiFaltanFotos, sincronizarConErp } from "@/lib/catalogo";

// Diagnóstico público y sin datos privados: de dónde viene el catálogo que
// muestra la web ("erp" = copia al día del ERP, "copia-kv" = el ERP falló en
// la última revisión y se usa la última copia válida, "incluido" = respaldo
// del código), cuándo se generó y cuántos productos tiene.
//
// La tarea programada (cada 5 minutos) la llama internamente (host "interno")
// para sincronizar con el ERP y completar la copia de fotos en KV.
export async function GET(req: Request) {
  const u = new URL(req.url);
  // Diagnóstico SOLO en pruebas: ?sincronizar=1 ejecuta la misma sincronización que la tarea programada.
  const interna = u.hostname === "interno" || ((env as { ENTORNO?: string }).ENTORNO === "pruebas" && u.searchParams.get("sincronizar") === "1");
  const sync = interna ? await sincronizarConErp().catch((e) => ({ resultado: "error", detalle: String(e) })) : null;
  const c = await cargarCatalogo();
  const fotosPendientes = interna ? await copiarFotosPendientes(c).catch(() => -1) : null;
  const reconstruccion = interna ? await pedirReconstruccionSiFaltanFotos(c).catch(() => "error") : null;
  const { estado, pendiente } = await estadoSincronizacion();
  const frescura = await frescuraCatalogo();
  return Response.json(
    {
      origen: c.origen,
      generado: c.generado,
      version: c.version,
      productos: c.productos.length,
      descontinuados: c.descontinuados.length,
      fotos: Object.keys(c.imagenes).length,
      frescura,
      ultimaSincronizacion: estado,
      cambioMasivoPendiente: pendiente ? { motivo: pendiente.motivo, confirmaciones: pendiente.vistas, desde: pendiente.desde } : null,
      ...(interna ? { sync, fotosPendientes, reconstruccion } : {}),
    },
    { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } }
  );
}

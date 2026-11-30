import { cargarCatalogo, catalogoActual, copiarFotosPendientes } from "@/lib/catalogo";

// Diagnóstico público y sin datos privados: de dónde viene el catálogo que
// muestra la web ("erp", "copia-kv" o "incluido"), cuándo se generó y
// cuántos productos tiene. La tarea programada (cada 5 minutos) la llama
// internamente para consultar el ERP y completar la copia de fotos en KV, de
// modo que la web siga mostrando fotos si el ERP no responde.
export async function GET(req: Request) {
  const antes = catalogoActual().origen;
  // Solo la tarea programada (llamada interna) fuerza la consulta al ERP; las
  // visitas externas a esta ruta leen la copia, como cualquier página.
  const interna = new URL(req.url).hostname === "interno";
  const c = await cargarCatalogo({ consultarErp: interna });
  const fotosPendientes = interna ? await copiarFotosPendientes(c).catch(() => -1) : null;
  return Response.json(
    {
      origen: c.origen,
      generado: c.generado,
      productos: c.productos.length,
      fotos: Object.keys(c.imagenes).length,
      fotosPendientes,
      origenPrevio: antes,
    },
    { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } }
  );
}

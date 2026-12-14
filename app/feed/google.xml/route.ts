import { cargarCatalogo } from "@/lib/catalogo";
import { getProductos } from "@/lib/productos";
import { resolverImagenPublica } from "@/lib/images";
import { construirItems, feedXml } from "@/lib/feedGoogle";
import type { Producto } from "@/lib/types";

// Feed de Google Merchant Center: https://viverolascolonias.cl/feed/google.xml
// Siempre generado desde el catálogo vigente del ERP (ver lib/feedGoogle.ts).
// ?diagnostico=1 → JSON con totales y productos omitidos (sin datos privados).
export const dynamic = "force-dynamic";

function fotos(p: Producto): string[] {
  const carpeta = p.categoria === "Rosal" ? "rosales" : "plantas";
  const lista: string[] = [];
  const portada = resolverImagenPublica(`images/${carpeta}/${p.slug}`);
  if (!portada) return lista;
  lista.push(portada);
  for (let n = 2; n <= (p.fotosGaleria ?? 1); n++) {
    const extra = resolverImagenPublica(`images/${carpeta}/${p.slug}__${n}`);
    if (extra) lista.push(extra);
  }
  return lista;
}

export async function GET(req: Request) {
  const catalogo = await cargarCatalogo();
  const { items, omitidos } = construirItems(getProductos(), fotos);
  if (new URL(req.url).searchParams.get("diagnostico") === "1") {
    return Response.json(
      {
        origen: catalogo.origen,
        versionCatalogo: catalogo.version,
        productosPublicados: items.length + omitidos.length,
        enFeed: items.length,
        disponibles: items.filter((i) => i.disponibilidad === "in_stock").length,
        agotados: items.filter((i) => i.disponibilidad === "out_of_stock").length,
        omitidos,
      },
      { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } },
    );
  }
  return new Response(feedXml(items), {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      // Google lo descarga 1 vez al día: caché corta para reflejar el ERP.
      "Cache-Control": "public, max-age=300",
      "X-Robots-Tag": "noindex",
    },
  });
}

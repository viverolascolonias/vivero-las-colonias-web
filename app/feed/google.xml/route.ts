import { cargarCatalogo, fotosCopiadas, frescuraCatalogo, FEED_MAX_DESACTUALIZADO_MS } from "@/lib/catalogo";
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
  // ERP desconectado: hasta 6 h se entrega la última copia válida (sigue
  // siendo la información vigente más probable). Pasado ese plazo, o si solo
  // queda el catálogo de respaldo incluido en el código, se responde 503:
  // Google conserva lo de su última descarga correcta y reintenta, en vez de
  // recibir precios o disponibilidad posiblemente viejos.
  const f = await frescuraCatalogo();
  const desde = f.desactualizadoDesde ? Date.parse(f.desactualizadoDesde) : NaN;
  const vencido = catalogo.origen === "incluido" || (!f.alDia && Number.isFinite(desde) && Date.now() - desde > FEED_MAX_DESACTUALIZADO_MS);
  const diag = new URL(req.url).searchParams.get("diagnostico");
  if (diag === "fotos") {
    // ¿Cada foto del feed existe y se puede servir aun con el ERP desconectado?
    // (índice de copias en el KV de la web, misma versión que publica el ERP)
    const copiadas = await fotosCopiadas();
    const revisar = items.flatMap((i) => [i.imagen, ...i.imagenesAdicionales]).map((u) => {
      const sin = new URL(u).pathname.slice(1);
      const ruta = decodeURIComponent(sin);
      const v = new URL(u).searchParams.get("v");
      const enCatalogo = !!catalogo.imagenes[ruta] || catalogo.origen === "incluido";
      const copia = copiadas[ruta];
      return { ruta, enCatalogo, copiaKv: copia !== undefined && (v === null || String(copia) === v) };
    });
    return Response.json(
      {
        fotos: revisar.length,
        publicadasPorElErp: revisar.filter((r) => r.enCatalogo).length,
        conCopiaEnLaWeb: revisar.filter((r) => r.copiaKv).length,
        sinCopia: revisar.filter((r) => !r.copiaKv).map((r) => r.ruta),
      },
      { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } },
    );
  }
  if (diag === "1") {
    return Response.json(
      {
        origen: catalogo.origen,
        frescura: f,
        feedEntregado: !vencido,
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
  if (vencido) {
    return new Response("Catálogo temporalmente no sincronizado con el ERP; reintente más tarde.", {
      status: 503,
      headers: { "Retry-After": "3600", "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "Content-Type": "text/plain; charset=utf-8" },
    });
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

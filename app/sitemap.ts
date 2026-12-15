import type { MetadataRoute } from "next";
import { getProductos } from "@/lib/productos";
import { GUIAS } from "@/lib/guias";
import { POLITICAS, POLITICAS_APROBADAS } from "@/lib/politicas";
import { SITE_URL } from "@/lib/seo";

// Se regenera en cada build/request (force-dynamic más abajo), pero el
// `lastModified` de cada URL YA NO usa la hora de la visita -- eso hacía que
// cambiara en cada rastreo de Google sin que el contenido cambiara
// realmente, y Google puede aprender a ignorar la señal si detecta que
// "siempre cambia". Cada fecha de abajo es real (día en que se modificó el
// contenido de esa ruta o se sincronizó el catálogo) y hay que actualizarla
// a mano la próxima vez que se edite esa página o se corra `sync-erp` con
// cambios reales -- mismo criterio que SLUGS_AGOTADOS en lib/config.ts.
export const dynamic = "force-dynamic";

// Última sincronización real del catálogo desde el ERP (`npm run sync-erp`)
// -- no hay fecha por producto individual en data/productos.json, así que
// se usa esta fecha única para las 48 fichas de rosal.
const ULTIMA_SINCRONIZACION_CATALOGO = new Date("2026-08-22");

const PAGINAS_ESTATICAS: {
  ruta: string;
  prioridad: number;
  frecuencia: MetadataRoute.Sitemap[number]["changeFrequency"];
  lastmod: Date;
}[] = [
  { ruta: "", prioridad: 1, frecuencia: "weekly", lastmod: new Date("2026-08-29") },
  { ruta: "/rosales", prioridad: 0.9, frecuencia: "weekly", lastmod: new Date("2026-08-28") },
  { ruta: "/rosales/arbustivos", prioridad: 0.8, frecuencia: "weekly", lastmod: new Date("2026-08-28") },
  { ruta: "/rosales/trepadores", prioridad: 0.8, frecuencia: "weekly", lastmod: new Date("2026-08-28") },
  { ruta: "/rosales/medio-pie", prioridad: 0.8, frecuencia: "weekly", lastmod: new Date("2026-08-28") },
  { ruta: "/plantas", prioridad: 0.7, frecuencia: "weekly", lastmod: new Date("2026-08-28") },
  { ruta: "/guias", prioridad: 0.6, frecuencia: "monthly", lastmod: new Date("2026-08-28") },
  { ruta: "/paisajismo", prioridad: 0.6, frecuencia: "monthly", lastmod: new Date("2026-08-28") },
  { ruta: "/nosotros", prioridad: 0.5, frecuencia: "monthly", lastmod: new Date("2026-08-28") },
  { ruta: "/contacto", prioridad: 0.5, frecuencia: "monthly", lastmod: new Date("2026-08-28") },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const estaticas: MetadataRoute.Sitemap = PAGINAS_ESTATICAS.map((p) => ({
    url: `${SITE_URL}${p.ruta}`,
    lastModified: p.lastmod,
    changeFrequency: p.frecuencia,
    priority: p.prioridad,
  }));

  const productos: MetadataRoute.Sitemap = getProductos().map((p) => ({
    url: `${SITE_URL}/${p.categoria === "Rosal" ? "rosales" : "plantas"}/${p.slug}`,
    lastModified: ULTIMA_SINCRONIZACION_CATALOGO,
    changeFrequency: "weekly",
    priority: p.categoria === "Rosal" ? 0.7 : 0.5,
  }));

  const guias: MetadataRoute.Sitemap = GUIAS.map((g) => ({
    url: `${SITE_URL}/guias/${g.slug}`,
    lastModified: g.fechaPublicacion,
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  // Políticas: solo cuando la dueña las apruebe (hoy son borradores con noindex).
  const politicas: MetadataRoute.Sitemap = POLITICAS_APROBADAS
    ? [`${SITE_URL}/politicas`, ...POLITICAS.map((p) => `${SITE_URL}/politicas/${p.slug}`)].map((url) => ({
        url,
        lastModified: new Date("2026-12-15"),
        changeFrequency: "yearly" as const,
        priority: 0.3,
      }))
    : [];
  return [...estaticas, ...productos, ...guias, ...politicas];
}

import type { MetadataRoute } from "next";
import { env } from "cloudflare:workers";
import { SITE_URL } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  // Entorno de pruebas: nada se indexa. Se PERMITE rastrear a propósito: Google
  // solo respeta "noindex" (cabecera X-Robots-Tag + <meta name="robots">, que el
  // Worker agrega a TODAS las respuestas) en páginas que puede leer; con
  // "Disallow" podría indexar la URL sin contenido si alguien la enlaza.
  // Sin sitemap, para no invitar a rastrear.
  if ((env as unknown as { ENTORNO?: string }).ENTORNO !== "produccion") {
    return { rules: { userAgent: "*", allow: "/" } };
  }
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/carrito"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}

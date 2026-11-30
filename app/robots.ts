import type { MetadataRoute } from "next";
import { env } from "cloudflare:workers";
import { SITE_URL } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  // Entorno de pruebas: nada se indexa (la web oficial no se ve afectada).
  if ((env as unknown as { ENTORNO?: string }).ENTORNO !== "produccion") {
    return { rules: { userAgent: "*", disallow: "/" } };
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

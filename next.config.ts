import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // En Vercel las páginas se generaban estáticas y <title>, descripción y
  // canonical iban en el <head>. En Cloudflare se generan al vuelo (catálogo
  // del ERP) y Next/vinext enviaría esos metadatos "en streaming" dentro del
  // <body>. Con esta expresión todos los visitantes los reciben en el <head>,
  // igual que en producción (mejor para SEO y vistas previas de enlaces).
  htmlLimitedBots: /.*/,
  images: {
    // resolverImagenPublica agrega ?v=<mtime> a las fotos de /images para
    // que el navegador nunca muestre una versión vieja en caché después de
    // reemplazar una fotografía real -- sin esto next/image rechaza el
    // query string en imágenes locales optimizadas. Sin `search` acá
    // permite cualquier query string (o ninguno), así que también cubre el
    // resto de las imágenes locales servidas desde /public (logo, etc).
    localPatterns: [{ pathname: "/**" }],
  },
};

export default nextConfig;

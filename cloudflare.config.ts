import { bindings, defineConfig, defineWorker } from "cf/config";

// Página web de Vivero Las Colonias — entorno de PRUEBAS en Cloudflare (plan Free, $0).
// No reemplaza a www.viverolascolonias.cl (sigue en Vercel, sin cambios).
// - ARCHIVOS: KV propio de la web (imágenes del sitio, copia de fotos del
//   ERP y "último catálogo válido").
// - CATALOGO_URL: catálogo público del ERP de PRUEBAS (solo lectura).
// - ENTORNO: "pruebas" → no indexable por buscadores.
export default defineConfig({
  worker: defineWorker({
    name: "vivero-web-prueba",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-11-29",
    compatibilityFlags: ["nodejs_compat"],
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      ARCHIVOS: bindings.kv({ id: "391a96db53354ff4b4eba3a677b1e4e4" }),
      CATALOGO_URL: bindings.text("https://vivero-erp-prueba.viverolascolonias.workers.dev"),
      ENTORNO: bindings.text("pruebas"),
      // También declarados en scripts/nube/publicar-pruebas.mjs (despliegue real):
      // ERP → service binding a "vivero-erp-prueba"; IMAGES → Cloudflare Images.
    },
  }),
});

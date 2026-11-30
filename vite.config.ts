import { defineConfig, type Plugin } from "vite";
import vinext from "vinext";
import { cloudflare } from "@cloudflare/vite-plugin";
import { rutaImagenEstatica } from "./scripts/nube/ruta-imagen.mjs";

// Ahorro del cupo gratuito de solicitudes del Worker (100.000/día, compartido
// por toda la cuenta, incluido el ERP). Se ajustan dos piezas de vinext al
// compilar; si una actualización de vinext cambia ese código, la compilación
// FALLA a propósito (para revisar el ajuste, nunca quedar sin él en silencio).
//  1. next/image genera rutas sin "?" (/_img/<ancho>/<calidad>/<versión>/<ruta>.webp)
//     que se publican como archivos estáticos (gratis, no cuentan en el cupo).
//  2. <Link> ya no precarga cada enlace visible (≈ 8–18 solicitudes por
//     página): la página se pide al tocar el enlace (1 solicitud).
function ahorroDeSolicitudes(): Plugin {
  const reemplazar = (codigo: string, viejo: string, nuevo: string, archivo: string) => {
    if (!codigo.includes(viejo)) throw new Error(`ahorroDeSolicitudes: cambió ${archivo} (vinext). Revisar vite.config.ts.`);
    return codigo.replace(viejo, nuevo);
  };
  return {
    name: "vlc-ahorro-de-solicitudes",
    enforce: "pre",
    transform(codigo, id) {
      if (id.includes("vinext/dist/shims/image-props.js")) {
        const c = reemplazar(
          codigo,
          "return `${__imageEndpoint}?url=${encodeURIComponent(source.src)}&w=${width}&q=${q}${deploymentQuery}`;",
          "{ const __ruta = deploymentQuery ? null : rutaImagenEstatica(source.src, width, q); if (__ruta) return __ruta; }\n\treturn `${__imageEndpoint}?url=${encodeURIComponent(source.src)}&w=${width}&q=${q}${deploymentQuery}`;",
          "image-props.js"
        );
        return { code: `${c}\n${rutaImagenEstatica.toString()}\n`, map: null };
      }
      if (id.includes("vinext/dist/shims/link.js")) {
        return {
          // Sin `prefetch` explícito = prefetch={false} (ni al aparecer en pantalla ni al tocar).
          code: reemplazar(
            codigo,
            "const effectivePrefetchProp = isShallowPagesLink ? false : prefetchProp;",
            "const effectivePrefetchProp = isShallowPagesLink ? false : prefetchProp ?? false;",
            "link.js"
          ),
          map: null,
        };
      }
      return null;
    },
  };
}

export default defineConfig({
  plugins: [
    ahorroDeSolicitudes(),
    vinext(),
    cloudflare({
      viteEnvironment: {
        name: "rsc",
        childEnvironments: ["ssr"],
      },
    }),
  ],
});

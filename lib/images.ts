import { catalogoActual } from "@/lib/catalogo";
import manifiesto from "@/lib/manifiesto-imagenes.json";

// Resuelve imágenes reales con el placeholder de marca como único fallback.
// Solo para Server Components (los "use client" reciben la ruta resuelta).
//
// En Cloudflare no hay disco: se consulta
//  - el catálogo del ERP (fotos de productos: images/rosales|plantas/...), y
//  - lib/manifiesto-imagenes.json, generado al compilar con las imágenes
//    propias del sitio (portada, paisajismo, nosotros...) y las fotos del
//    catálogo incluido de respaldo.
// Las imágenes se sirven desde app/images/[...ruta]/route.ts.
const EXTENSIONES = [".jpg", ".jpeg", ".png", ".webp"] as const;
const DEL_SITIO = manifiesto as Record<string, string>;

/** ¿Es una foto de producto (la manda el ERP)? Las portadas de las tarjetas de
 * categoría (images/plantas/ornamental|arbol|arbusto|interior|otra, ver
 * IMAGENES.md) viven en la misma carpeta pero son imágenes propias del sitio. */
export function esFotoDeCatalogo(ruta: string): boolean {
  return (
    /^images\/(rosales|plantas)\//.test(ruta) &&
    !/^images\/plantas\/(ornamental|arbol|arbusto|interior|otra)(\.[a-z]+)?$/.test(ruta)
  );
}

/**
 * Busca un archivo real para `rutaBase` (sin extensión, p. ej.
 * "images/rosales/amarilla-boton-arbustiva-baja"), probando .jpg, .jpeg,
 * .png y .webp en ese orden. Devuelve la ruta pública con versión, o `null`
 * si la imagen no existe (el componente muestra el placeholder de marca).
 */
export function resolverImagenPublica(rutaBase: string): string | null {
  const c = catalogoActual();
  const esCatalogo = esFotoDeCatalogo(rutaBase);
  // Portadas de categorías: si el ERP publicó una (ERP → Catálogo web), manda
  // esa; si no, la del sitio (si existiera) o el placeholder de marca.
  if (!esCatalogo && c.origen !== "incluido") {
    for (const ext of EXTENSIONES) {
      const img = c.imagenes[`${rutaBase}${ext}`];
      if (img) return `/${rutaBase}${ext}?v=${img.version}`;
    }
  }
  for (const ext of EXTENSIONES) {
    const ruta = `${rutaBase}${ext}`;
    // Con catálogo del ERP manda el ERP (una foto quitada allá desaparece acá).
    if (esCatalogo && c.origen !== "incluido") {
      const img = c.imagenes[ruta];
      if (img) return `/${ruta}?v=${img.version}`;
      continue;
    }
    const v = DEL_SITIO[ruta];
    if (v !== undefined) return `/${ruta}?v=${v}`;
  }
  return null;
}

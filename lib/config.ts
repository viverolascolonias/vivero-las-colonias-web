/**
 * Activa el límite real de stock en el catálogo y el carrito. Hoy está en
 * `false` porque el ERP todavía no tiene cargadas las cantidades reales de
 * plantas/rosales -- toda la estructura ya existe (Producto.stock,
 * escalasPrecio, el tope de cantidad del carrito, el mensaje "Quedan N
 * disponibles") y sigue viva, simplemente no se aplica todavía.
 *
 * Cuando el ERP tenga stock real cargado (ver "Cargar stock real" en
 * /rosales del ERP), activar acá pasando esto a `true` -- eso alcanza para
 * que el catálogo, el carrito y el checkout empiecen a respetar el stock
 * real sin tocar ningún otro archivo.
 *
 * IMPORTANTE: existe un valor gemelo en scripts/sync-erp-catalog.mjs (no
 * puede importar este archivo TypeScript directamente al ser un script
 * Node plano) -- mantenerlos sincronizados.
 */
export const LIMITAR_POR_STOCK = false;

/**
 * Modalidad "Sujeto a confirmación": mientras el inventario físico no esté
 * cargado en el ERP, ningún producto se muestra como "Disponible" a secas.
 * Los productos que se pueden solicitar dicen "Sujeto a confirmación" y el
 * catálogo, la ficha y el carrito muestran AVISO_DISPONIBILIDAD. Es
 * independiente del stock numérico (no se inventa ninguna cantidad). Los
 * productos de SLUGS_AGOTADOS siguen como "Agotado" y no se pueden pedir.
 *
 * Cuando el stock real esté cargado, pasar a `false` (y LIMITAR_POR_STOCK a
 * `true`) vuelve a mostrar "Disponible".
 */
export const DISPONIBILIDAD_SUJETA_A_CONFIRMACION = true;
export const AVISO_DISPONIBILIDAD = "Disponibilidad sujeta a confirmación por WhatsApp";

/**
 * Variedades marcadas manualmente como agotadas, independiente del stock
 * real del ERP (que hoy no está cargado del todo -- ver LIMITAR_POR_STOCK
 * arriba). Se aplica en lib/productos.ts, así que sobrevive a la próxima
 * corrida de `npm run sync-erp` en vez de perderse.
 *
 * Usa el `slug` del producto (visible en la URL, ej. "/rosales/<slug>").
 * Para volver a poner una variedad disponible, sacarla de esta lista.
 */
// TRASLADADA AL ERP (30-11-2026): solo se aplica al catálogo incluido de
// respaldo. Para cambiar un estado, usar el ERP → Catálogo web.
export const SLUGS_AGOTADOS: string[] = [
  "clavel-arbustiva-baja",
  "payaso-arbustiva-baja",
  "diva-de-divas-arbustiva-baja",
  "fire-arbustiva-baja",
  // Agotados desde el 21-10-2026:
  "big-purple-arbustiva-baja",
  "choking-blue-arbustiva-baja",
  "corazon-purpura-arbustiva-baja",
];

/**
 * Productos que existen en el ERP pero NO se publican en la web (no
 * aparecen en catálogo, ficha, sitemap ni carrito). Se aplica en
 * lib/productos.ts, así que sobrevive a cada `npm run sync-erp`.
 *
 * Usa el `slug` del producto. Para publicar uno, sacarlo de esta lista.
 */
// TRASLADADA AL ERP (30-11-2026, estado "Oculto"): solo se aplica al
// catálogo incluido de respaldo. Para cambiarla, usar el ERP → Catálogo web.
export const SLUGS_NO_PUBLICADOS: string[] = [
  "freedom-trepadora",
  "iceberg-trepadora",
];

/**
 * Leyenda de impuestos junto a precios (ficha y carrito). DESACTIVADA (null):
 * la dueña informó el 15-12-2026 que los precios actuales NO incluyen IVA, lo
 * que contradice una convención anterior; está pendiente la confirmación del
 * contador. NO cambia ningún precio: solo muestra el texto que se apruebe,
 * p. ej. "Precios con IVA incluido" o "Precios + IVA".
 */
export const TEXTO_IMPUESTOS: string | null = null;

/** Medios de pago y plazo aprobados por la dueña (15-12-2026). Carrito y WhatsApp. */
export const TEXTO_MEDIOS_PAGO =
  "Medios de pago: transferencia bancaria (o efectivo al retirar). Pago dentro de 48 h desde la confirmación.";

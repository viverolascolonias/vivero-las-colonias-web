// Precio unitario de un producto en el carrito y en la compra rápida.
//
// Desde el 21-10-2026 todos los productos, rosales incluidos, parten del
// precio individual que viene del ERP (Producto.precioVenta vía
// `npm run sync-erp`, campo `precio` de data/productos.json). Antes los
// rosales usaban tarifas fijas por forma escritas acá ($5.000 / $8.500 /
// $12.000); esas tarifas base se eliminaron.
//
// Se mantienen los descuentos mayoristas de Arbustiva baja, por tramo de
// cantidad TOTAL de arbustivas del pedido (todas las variedades, igual que
// el ERP; antes se contaba por producto):
//   1-49 → precio individual de la variedad (ERP)
//   50-99 → $4.200 c/u ("Mayorista +50")
//   100+ → $3.800 c/u ("Mayorista +100")
// No modificar estos tramos sin confirmación directa del vivero.

const TRAMOS_MAYORISTAS_ARBUSTIVA_BAJA = [
  { cantidadMinima: 100, precio: 3800, nombre: "Mayorista +100" },
  { cantidadMinima: 50, precio: 4200, nombre: "Mayorista +50" },
] as const;

// Promoción de Navidad 2026 (aprobada por el vivero el 01-12-2026):
//   Rosales Arbustiva baja a $5.200 c/u cuando el pedido suma MÁS DE 5
//   arbustivas (6 o más, mezclando variedades). No aplica a Medio pie ni
//   Trepadora. Vigente hasta el 20-12-2026 inclusive (hora de Chile).
//   Con 50+ o 100+ arbustivas se sigue usando el tramo mayorista,
//   que es más bajo. Por debajo de 6 se cobra el precio habitual del ERP.
export const PROMO_NAVIDAD = {
  // Cierre definitivo de la campaña del 20-12-2026 en la web estática.
  activa: false,
  nombre: "Promoción Navidad",
  precio: 5200,
  cantidadMinima: 6,
  // 21-12-2026 00:00 en Chile (UTC-3) = fin del 20-12-2026.
  hasta: Date.parse("2026-12-21T03:00:00Z"),
} as const;

export function promoNavidadVigente(ahora: number = Date.now()): boolean {
  return PROMO_NAVIDAD.activa && ahora < PROMO_NAVIDAD.hasta;
}

/** Datos de la promoción para mostrar (precio tachado, carrito y WhatsApp).
 * Objeto constante (referencia estable para useSyncExternalStore). */
const PROMO_INFO = {
  nombre: PROMO_NAVIDAD.nombre,
  precio: PROMO_NAVIDAD.precio,
  cantidadMinima: PROMO_NAVIDAD.cantidadMinima,
  hasta: "2026-12-20",
} as const;

/** Promoción vigente hoy (null al terminar: vuelven solos los precios habituales). */
export function promocionActual(): typeof PROMO_INFO | null {
  return promoNavidadVigente() ? PROMO_INFO : null;
}

/** Total de rosales Arbustiva baja del pedido (todas las variedades). */
export function totalArbustivas(items: { subcategoria: string | null; cantidad: number }[]): number {
  return items.reduce((acc, i) => acc + (i.subcategoria === "Arbustiva baja" ? i.cantidad : 0), 0);
}

export type ProductoParaPrecio = {
  subcategoria: string | null;
  /** Precio individual tal como viene del ERP. null = "Consultar precio". */
  precio: number | null;
};

/** Nombre del tramo aplicado, solo informativo (ej. para mostrar "Mayorista
 * +50" junto al precio) -- null cuando se cobra el precio individual. */
export type PrecioResuelto = { precio: number | null; tramo: string | null };

/** `arbustivasPedido`: total de Arbustiva baja del pedido completo (para la
 * promoción de Navidad). Si no se indica, se usa la cantidad de esta línea. */
export function resolverPrecioUnitario(
  producto: ProductoParaPrecio,
  cantidad: number,
  arbustivasPedido: number = cantidad
): PrecioResuelto {
  if (producto.subcategoria === "Arbustiva baja") {
    // Tramos mayoristas sobre el TOTAL de arbustivas del pedido (variedades
    // mezcladas), igual que el ERP (lib/business.ts › resolverPrecio).
    const tramo = TRAMOS_MAYORISTAS_ARBUSTIVA_BAJA.find((t) => arbustivasPedido >= t.cantidadMinima);
    if (tramo) return { precio: tramo.precio, tramo: tramo.nombre };
    if (
      promoNavidadVigente() &&
      arbustivasPedido >= PROMO_NAVIDAD.cantidadMinima &&
      (producto.precio == null || producto.precio > PROMO_NAVIDAD.precio)
    ) {
      return { precio: PROMO_NAVIDAD.precio, tramo: PROMO_NAVIDAD.nombre };
    }
  }
  return { precio: producto.precio, tramo: null };
}

/** Precio base (1 unidad), el que se muestra en catálogo y ficha. */
export function precioBase(producto: ProductoParaPrecio): number | null {
  return resolverPrecioUnitario(producto, 1).precio;
}

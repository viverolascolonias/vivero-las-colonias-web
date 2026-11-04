// Precio unitario de un producto en el carrito y en la compra rápida.
//
// Desde el 21-10-2026 todos los productos, rosales incluidos, parten del
// precio individual que viene del ERP (Producto.precioVenta vía
// `npm run sync-erp`, campo `precio` de data/productos.json). Antes los
// rosales usaban tarifas fijas por forma escritas acá ($5.000 / $8.500 /
// $12.000); esas tarifas base se eliminaron.
//
// Se mantienen sin cambios los descuentos mayoristas de Arbustiva baja,
// por tramo de cantidad (aplica al pedido completo de ese producto):
//   1-49 → precio individual de la variedad (ERP)
//   50-99 → $4.200 c/u ("Mayorista +50")
//   100+ → $3.800 c/u ("Mayorista +100")
// No modificar estos tramos sin confirmación directa del vivero.

const TRAMOS_MAYORISTAS_ARBUSTIVA_BAJA = [
  { cantidadMinima: 100, precio: 3800, nombre: "Mayorista +100" },
  { cantidadMinima: 50, precio: 4200, nombre: "Mayorista +50" },
] as const;

export type ProductoParaPrecio = {
  subcategoria: string | null;
  /** Precio individual tal como viene del ERP. null = "Consultar precio". */
  precio: number | null;
};

/** Nombre del tramo aplicado, solo informativo (ej. para mostrar "Mayorista
 * +50" junto al precio) -- null cuando se cobra el precio individual. */
export type PrecioResuelto = { precio: number | null; tramo: string | null };

export function resolverPrecioUnitario(producto: ProductoParaPrecio, cantidad: number): PrecioResuelto {
  if (producto.subcategoria === "Arbustiva baja") {
    const tramo = TRAMOS_MAYORISTAS_ARBUSTIVA_BAJA.find((t) => cantidad >= t.cantidadMinima);
    if (tramo) return { precio: tramo.precio, tramo: tramo.nombre };
  }
  return { precio: producto.precio, tramo: null };
}

/** Precio base (1 unidad), el que se muestra en catálogo y ficha. */
export function precioBase(producto: ProductoParaPrecio): number | null {
  return resolverPrecioUnitario(producto, 1).precio;
}

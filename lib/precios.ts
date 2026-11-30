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
//   50-99 → precio mayorista 50 del ERP (hoy $4.200 c/u, "Mayorista +50")
//   100+ → precio mayorista 100 del ERP (hoy $3.800 c/u, "Mayorista +100")
// No modificar estos tramos sin confirmación directa del vivero.

// Los valores vienen del ERP (Configuración de precios) a través del
// catálogo público; estos son los de respaldo si el ERP no los informa.
export type PreciosMayoristas = { mayorista50: number; mayorista100: number };
export const PRECIOS_MAYORISTAS_POR_DEFECTO: PreciosMayoristas = { mayorista50: 4200, mayorista100: 3800 };

let TRAMOS_MAYORISTAS_ARBUSTIVA_BAJA = tramos(PRECIOS_MAYORISTAS_POR_DEFECTO);

function tramos(p: PreciosMayoristas) {
  return [
    { cantidadMinima: 100, precio: p.mayorista100, nombre: "Mayorista +100" },
    { cantidadMinima: 50, precio: p.mayorista50, nombre: "Mayorista +50" },
  ] as const;
}

/** Fija los precios mayoristas vigentes (servidor: desde el catálogo del ERP;
 * navegador: desde el CarritoProvider). Ignora valores inválidos. */
export function establecerPreciosMayoristas(p: PreciosMayoristas | null | undefined) {
  if (!p || !(p.mayorista50 > 0) || !(p.mayorista100 > 0)) return;
  TRAMOS_MAYORISTAS_ARBUSTIVA_BAJA = tramos(p);
}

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

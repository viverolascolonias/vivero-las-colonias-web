import { getProductos } from "@/lib/productos";
import { catalogoActual } from "@/lib/catalogo";
import type { CatalogoCarrito } from "@/app/components/carrito/CarritoContext";

/** Precios, disponibilidad y precios mayoristas vigentes para el carrito
 * (solo datos públicos del catálogo). Lo usan el layout y /api/carrito. */
export function catalogoCarrito(): CatalogoCarrito {
  const productos = getProductos();
  return {
    preciosVigentes: Object.fromEntries(productos.map((p) => [p.id, p.precio])),
    solicitables: productos.filter((p) => p.disponible).map((p) => p.id),
    preciosMayoristas: catalogoActual().preciosMayoristas,
    embalaje: catalogoActual().embalaje,
  };
}

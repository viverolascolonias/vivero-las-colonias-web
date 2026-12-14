import type { Producto } from "@/lib/types";
import { resolverImagenPublica } from "@/lib/images";
import ProductoCard from "./ProductoCard";
import CatalogoBuscable from "./CatalogoBuscable";

export function itemsCatalogo(productos: Producto[]) {
  return productos.map((p) => ({ producto: p, imagen: resolverImagenPublica(`images/${p.categoria === "Rosal" ? "rosales" : "plantas"}/${p.slug}`) }));
}

/** `buscable`: agrega buscador y filtros (color, precio, disponibilidad) en el navegador. */
export default function GridProductos({ productos, buscable = false }: { productos: Producto[]; buscable?: boolean }) {
  if (productos.length === 0) {
    return (
      <p className="py-16 text-center text-sm text-[var(--color-ink-soft)]">
        No hay productos disponibles en esta categoría por ahora.
      </p>
    );
  }
  if (buscable) return <CatalogoBuscable items={itemsCatalogo(productos)} />;

  return (
    <ul className="grid grid-cols-2 gap-5 md:grid-cols-3 lg:grid-cols-4 md:gap-6" aria-label="Productos">
      {productos.map((p, i) => {
        const carpeta = p.categoria === "Rosal" ? "rosales" : "plantas";
        const imagen = resolverImagenPublica(`images/${carpeta}/${p.slug}`);
        return (
          <li key={p.id}>
            <ProductoCard producto={p} imagen={imagen} prioridad={i < 2} />
          </li>
        );
      })}
    </ul>
  );
}

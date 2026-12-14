import { resolverImagenPublica } from "@/lib/images";
import FotoProducto from "@/app/components/producto/FotoProducto";
import CarruselFotos from "@/app/components/producto/CarruselFotos";
import type { Producto } from "@/lib/types";

// Fotografía de la ficha de producto. Con una sola foto se muestra igual que
// siempre; si el producto tiene galería en el ERP (fotosGaleria > 1), se
// muestra un carrusel: primero la portada y luego el resto, con flechas,
// puntos y deslizamiento táctil. El catálogo (tarjetas) sigue mostrando
// solo la portada.
export default function GaleriaProducto({ producto }: { producto: Producto }) {
  const carpeta = producto.categoria === "Rosal" ? "rosales" : "plantas";
  const rutaBase = `images/${carpeta}/${producto.slug}`;
  const imagen = resolverImagenPublica(rutaBase);

  const adicionales: string[] = [];
  for (let n = 2; n <= (producto.fotosGaleria ?? 1); n++) {
    const ruta = resolverImagenPublica(`${rutaBase}__${n}`);
    if (ruta) adicionales.push(ruta);
  }

  if (imagen && adicionales.length > 0) {
    return <CarruselFotos producto={producto} imagenes={[imagen, ...adicionales]} />;
  }

  return (
    <div className="w-full">
      <div className="relative aspect-square w-full overflow-hidden rounded-2xl">
        <FotoProducto
          producto={producto}
          imagen={imagen}
          sizes="(min-width: 768px) 50vw, 100vw"
          placeholderVariant="sage"
          prioridad
        />
      </div>
      {!imagen && (
        <p className="mt-2 text-center text-xs text-[var(--color-ink-soft)]">
          Fotografía de {producto.nombre} próximamente
        </p>
      )}
    </div>
  );
}

import type { Metadata } from "next";
import Container from "@/app/components/ui/Container";
import Breadcrumbs from "@/app/components/ui/Breadcrumbs";
import CatalogoBuscable from "@/app/components/catalogo/CatalogoBuscable";
import { itemsCatalogo } from "@/app/components/catalogo/GridProductos";
import { getProductos } from "@/lib/productos";

// Buscador de todo el catálogo (rosales y plantas). Las páginas de resultados
// no se indexan (contenido duplicado de las fichas y categorías).
export const metadata: Metadata = {
  title: "Buscar rosales y plantas",
  description: "Busca rosales y plantas de Vivero Las Colonias por nombre, variedad, color o tipo, y filtra por precio y disponibilidad.",
  alternates: { canonical: "/buscar" },
  robots: { index: false, follow: true },
};

export default async function BuscarPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const consulta = typeof q === "string" ? q.slice(0, 80) : "";
  return (
    <div className="py-12 md:py-16">
      <Container>
        <Breadcrumbs items={[{ label: "Inicio", href: "/" }, { label: "Buscar" }]} />
        <h1 className="mb-8 text-center text-4xl md:text-5xl font-medium text-[var(--color-forest-dark)]">Buscar en el catálogo</h1>
        <CatalogoBuscable
          items={itemsCatalogo(getProductos())}
          filtrosIniciales={consulta ? { q: consulta } : {}}
          mostrarForma
          etiquetaBusqueda="Nombre, variedad, color o tipo de planta"
          autoFoco={!consulta}
        />
      </Container>
    </div>
  );
}

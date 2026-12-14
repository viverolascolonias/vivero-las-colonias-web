import type { Metadata } from "next";
import Link from "next/link";
import Container from "@/app/components/ui/Container";
import GridProductos from "@/app/components/catalogo/GridProductos";
import CategoriaPlantaCard from "@/app/components/catalogo/CategoriaPlantaCard";
import Breadcrumbs, { type MigaPan } from "@/app/components/ui/Breadcrumbs";
import JsonLd from "@/app/components/ui/JsonLd";
import {
  getPlantas,
  getCategoriaBotanica,
  getCategoriasBotanicasConPlantas,
  CATEGORIAS_PLANTAS,
} from "@/lib/productos";
import { collectionPageJsonLd, SITE_URL } from "@/lib/seo";
import type { Producto } from "@/lib/types";

type SearchParams = { categoria?: string; caracteristica?: string };

// URL de /plantas conservando solo los filtros indicados.
function urlPlantas(filtros: { categoria?: string; caracteristica?: string }): string {
  const params = new URLSearchParams();
  if (filtros.categoria) params.set("categoria", filtros.categoria);
  if (filtros.caracteristica) params.set("caracteristica", filtros.caracteristica);
  const qs = params.toString();
  return qs ? `/plantas?${qs}` : "/plantas";
}

// El listado general (sin filtro) siempre se indexa: tiene contenido real
// (las 5 categorías + lo que haya cargado). Una categoría específica que
// hoy no tiene ninguna variedad cargada se marca noindex -- es contenido
// vacío, no vale la pena que Google la indexe así -- pero en cuanto se
// cargue el catálogo real de esa categoría en el ERP, esta misma lógica la
// vuelve indexable sola, con su propio título, sin tocar código de nuevo.
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}): Promise<Metadata> {
  const { categoria, caracteristica } = await searchParams;
  const categoriaActiva = categoria as Exclude<Producto["categoria"], "Rosal"> | undefined;
  const categoriaInfo = CATEGORIAS_PLANTAS.find((c) => c.valor === categoriaActiva);
  const caracteristicaInfo = getCategoriaBotanica(caracteristica);

  // Filtro por característica botánica (pleno sol, bajo consumo de agua...):
  // página propia, indexable solo si tiene plantas.
  if (caracteristicaInfo) {
    const plantas = getPlantas(categoriaInfo ? categoriaActiva : undefined).filter((p) =>
      p.categoriasBotanicas?.includes(caracteristicaInfo.slug)
    );
    return {
      title: `Plantas · ${caracteristicaInfo.label}`,
      description: caracteristicaInfo.descripcion,
      alternates: {
        canonical: urlPlantas({ categoria: categoriaInfo?.valor, caracteristica: caracteristicaInfo.slug }),
      },
      ...(plantas.length > 0 ? {} : { robots: { index: false, follow: true } }),
    };
  }

  if (!categoriaActiva || !categoriaInfo) {
    return {
      title: "Plantas ornamentales, árboles y arbustos",
      description:
        "Ornamentales, árboles, arbustos y plantas de interior de Vivero Las Colonias, con despacho en Chile: tan parte del vivero como nuestros rosales.",
      alternates: { canonical: "/plantas" },
    };
  }

  const tieneProductos = getPlantas(categoriaActiva).length > 0;
  return {
    title: categoriaInfo.label,
    description: categoriaInfo.descripcion,
    alternates: { canonical: `/plantas?categoria=${categoriaActiva}` },
    ...(tieneProductos ? {} : { robots: { index: false, follow: true } }),
  };
}

export default async function PlantasPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const { categoria, caracteristica } = await searchParams;
  const categoriaActiva = categoria as Exclude<Producto["categoria"], "Rosal"> | undefined;
  const plantasCategoria = getPlantas(categoriaActiva);
  const categoriaInfo = CATEGORIAS_PLANTAS.find((c) => c.valor === categoriaActiva);

  // Características botánicas: se ofrecen solo las que tienen plantas en la
  // vista actual, para no mostrar filtros que llevan a una página vacía.
  const caracteristicasDisponibles = getCategoriasBotanicasConPlantas(plantasCategoria);
  const caracteristicaInfo = getCategoriaBotanica(caracteristica);
  const productos = caracteristicaInfo
    ? plantasCategoria.filter((p) => p.categoriasBotanicas?.includes(caracteristicaInfo.slug))
    : plantasCategoria;

  const migas: MigaPan[] = [
    { label: "Inicio", href: "/" },
    ...(categoriaActiva && categoriaInfo
      ? [{ label: "Plantas", href: "/plantas" }, { label: categoriaInfo.label }]
      : [{ label: "Plantas" }]),
  ];

  // Solo en el listado general (sin filtro): lista las 5 categorías reales
  // que ya se muestran en pantalla, no productos -- hoy no hay ninguno
  // cargado todavía, así que no hay nada que listar como ItemList de
  // productos sin inventar disponibilidad.
  const jsonLd = !categoriaActiva
    ? collectionPageJsonLd({
        nombre: "Plantas",
        descripcion:
          "Ornamentales, árboles, arbustos y plantas de interior de Vivero Las Colonias, con despacho en Chile: tan parte del vivero como nuestros rosales.",
        url: `${SITE_URL}/plantas`,
        items: CATEGORIAS_PLANTAS.map((c) => ({
          nombre: c.label,
          url: `${SITE_URL}/plantas?categoria=${c.valor}`,
          imagenUrl: null,
        })),
      })
    : null;

  return (
    <div className="py-16 md:py-20">
      {jsonLd && <JsonLd data={jsonLd} />}
      <Container>
        <Breadcrumbs items={migas} />
        <div className="mb-10 text-center">
          <p className="mb-3 text-xs font-medium tracking-[0.2em] uppercase text-[var(--color-earth-text)]">
            Nuestro catálogo
          </p>
          <h1 className="text-4xl md:text-5xl font-medium text-[var(--color-forest-dark)]">Plantas</h1>
          <p className="mx-auto mt-4 max-w-xl text-[var(--color-ink-soft)] leading-relaxed">
            Ornamentales, árboles, arbustos y plantas de interior: tan parte de Vivero Las Colonias
            como nuestros rosales.
          </p>
        </div>

        <div className="mb-12 flex flex-wrap items-center justify-center gap-3">
          <Link
            href={urlPlantas({ caracteristica: caracteristicaInfo?.slug })}
            className={`inline-flex min-h-11 items-center rounded-full border px-5 py-2 text-sm transition-colors ${
              !categoriaActiva
                ? "border-[var(--color-forest)] bg-[var(--color-forest)] text-[var(--color-cream-50)]"
                : "border-[var(--color-border)] text-[var(--color-ink-soft)] hover:border-[var(--color-forest)] hover:text-[var(--color-forest)]"
            }`}
          >
            Todas
          </Link>
          {CATEGORIAS_PLANTAS.map((c) => (
            <Link
              key={c.valor}
              href={urlPlantas({ categoria: c.valor, caracteristica: caracteristicaInfo?.slug })}
              className={`inline-flex min-h-11 items-center rounded-full border px-5 py-2 text-sm transition-colors ${
                categoriaActiva === c.valor
                  ? "border-[var(--color-forest)] bg-[var(--color-forest)] text-[var(--color-cream-50)]"
                  : "border-[var(--color-border)] text-[var(--color-ink-soft)] hover:border-[var(--color-forest)] hover:text-[var(--color-forest)]"
              }`}
            >
              {c.label}
            </Link>
          ))}
        </div>

        {(caracteristicasDisponibles.length > 0 || caracteristicaInfo) && (
          <div className="-mt-6 mb-12 flex flex-wrap items-center justify-center gap-x-2 gap-y-2">
            <span className="mr-1 text-xs font-medium tracking-[0.2em] uppercase text-[var(--color-earth-text)]">
              Características
            </span>
            {caracteristicasDisponibles.map((c) => {
              const activa = caracteristicaInfo?.slug === c.slug;
              return (
                <Link
                  key={c.slug}
                  href={urlPlantas({ categoria: categoriaActiva, caracteristica: activa ? undefined : c.slug })}
                  aria-current={activa ? "true" : undefined}
                  className={`inline-flex min-h-11 items-center rounded-full px-3.5 py-1.5 text-xs transition-colors ${
                    activa
                      ? "bg-[var(--color-sage-light)] text-[var(--color-forest-dark)]"
                      : "text-[var(--color-ink-soft)] hover:text-[var(--color-forest)]"
                  }`}
                >
                  {c.label}
                  {activa && <span aria-hidden className="ml-1.5">×</span>}
                </Link>
              );
            })}
          </div>
        )}

        {caracteristicaInfo ? (
          // Filtro por característica botánica: grilla directa (una planta
          // puede aparecer en varias características sin duplicarse).
          <>
            <p className="mx-auto mb-8 max-w-xl text-center text-sm text-[var(--color-ink-soft)]">
              {caracteristicaInfo.descripcion}
            </p>
            <GridProductos productos={productos} />
          </>
        ) : categoriaActiva ? (
          // Categoría específica: si ya tiene variedades reales, la grilla de
          // productos (misma que Rosales); si no, una tarjeta de esa
          // categoría puntual en vez de un mensaje genérico.
          productos.length > 0 ? (
            <GridProductos productos={productos} buscable />
          ) : (
            <div className="mx-auto max-w-sm">
              {categoriaInfo && (
                <CategoriaPlantaCard
                  valor={categoriaInfo.valor}
                  label={categoriaInfo.label}
                  descripcion={categoriaInfo.descripcion}
                  href={`/plantas?categoria=${categoriaInfo.valor}`}
                  cantidad={0}
                />
              )}
              <p className="mt-6 text-center text-sm text-[var(--color-ink-soft)] leading-relaxed">
                Todavía no tenemos variedades cargadas en esta categoría. Ya está preparada en la web y
                aparecerá automáticamente apenas se incorpore al catálogo.
              </p>
            </div>
          )
        ) : (
          <>
            <div className="grid grid-cols-2 gap-5 md:grid-cols-3 lg:grid-cols-5 md:gap-6">
              {CATEGORIAS_PLANTAS.map((c, i) => (
                <CategoriaPlantaCard
                  key={c.valor}
                  valor={c.valor}
                  label={c.label}
                  descripcion={c.descripcion}
                  href={`/plantas?categoria=${c.valor}`}
                  cantidad={productos.filter((p) => p.categoria === c.valor).length}
                  indice={i}
                />
              ))}
            </div>

            {productos.length > 0 && (
              <div className="mt-16">
                <h2 className="mb-6 text-xl font-medium text-[var(--color-forest-dark)]">
                  Todas las plantas
                </h2>
                <GridProductos productos={productos} buscable />
              </div>
            )}
          </>
        )}
      </Container>
    </div>
  );
}

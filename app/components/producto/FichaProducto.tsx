import Link from "next/link";
import Container from "@/app/components/ui/Container";
import Badge from "@/app/components/ui/Badge";
import Breadcrumbs, { type MigaPan } from "@/app/components/ui/Breadcrumbs";
import GridProductos from "@/app/components/catalogo/GridProductos";
import GaleriaProducto from "./GaleriaProducto";
import Disponibilidad from "./Disponibilidad";
import BotonComprar from "./BotonComprar";
import WhatsAppButton from "@/app/components/ui/WhatsAppButton";
import FichaBotanicaSeccion from "./FichaBotanicaSeccion";
import { getCategoriasBotanicas, getProductos } from "@/lib/productos";
import { alternativasDisponibles, motivoAlternativa } from "@/lib/busqueda";
import { itemsCatalogo } from "@/app/components/catalogo/GridProductos";
import ProductoCard from "@/app/components/catalogo/ProductoCard";
import { formatCLP } from "@/lib/format";
import PrecioOferta from "@/app/components/promo/PrecioOferta";
import { resolverImagenPublica } from "@/lib/images";
import { productoJsonLd } from "@/lib/seo";
import type { Producto } from "@/lib/types";

// Enlaza la categoría de rosal a su página propia (/rosales/arbustivos,
// etc.) -- mismo mapeo que FiltrosRosal, coordinado a mano porque uno vive
// en un Server Component y el otro es un componente compartido simple.
const RUTA_POR_SUBCATEGORIA: Record<string, string> = {
  "Arbustiva baja": "/rosales/arbustivos",
  Trepadora: "/rosales/trepadores",
  "Medio pie": "/rosales/medio-pie",
};

// Mismo texto que el <h1> de cada página de categoría y que la miga de pan
// de esta misma ficha (ver LABEL_POR_SUBCATEGORIA en
// app/rosales/[slug]/page.tsx) -- el badge mostraba antes el valor crudo de
// subcategoría del ERP ("Arbustiva baja"), distinto al de la miga de pan
// ("Rosales arbustivos") aunque apuntan al mismo lugar.
const LABEL_POR_SUBCATEGORIA: Record<string, string> = {
  "Arbustiva baja": "Rosales arbustivos",
  Trepadora: "Rosales trepadores",
  "Medio pie": "Rosales medio pie",
};

// Ficha botánica (floración, color, aroma): viene del ERP vía
// `npm run sync-erp`, nunca se completa a mano acá. Si una variedad no
// tiene ningún dato confirmado todavía, no se muestra nada.
function FichaBotanica({ producto }: { producto: Producto }) {
  if (producto.categoria !== "Rosal") return null;

  const partes = [
    producto.tipoFloracion ? `${producto.subcategoria} · ${producto.tipoFloracion}` : null,
    producto.color ?? null,
    producto.aromatica === null || producto.aromatica === undefined
      ? null
      : producto.aromatica
        ? "Aromática"
        : "No aromática",
  ].filter((parte): parte is string => Boolean(parte));

  if (partes.length === 0) return null;

  return (
    <p className="mt-3 text-sm text-[var(--color-ink-soft)]">{partes.join(" · ")}</p>
  );
}

// Categorías automáticas de la ficha botánica (pleno sol, bajo consumo de
// agua...), enlazadas al catálogo filtrado. Solo plantas con ficha publicada.
function CategoriasBotanicas({ producto }: { producto: Producto }) {
  const categorias = getCategoriasBotanicas().filter((c) => producto.categoriasBotanicas?.includes(c.slug));
  if (categorias.length === 0) return null;
  return (
    <div className="mt-8 border-t border-[var(--color-border)] pt-6">
      <h2 className="mb-3 text-xs font-medium tracking-[0.2em] uppercase text-[var(--color-earth-text)]">Ideal para</h2>
      <ul className="flex flex-wrap gap-2">
        {categorias.map((c) => (
          <li key={c.slug}>
            <Link
              href={`/plantas?caracteristica=${c.slug}`}
              className="inline-block rounded-full border border-[var(--color-border)] px-3.5 py-1.5 text-xs text-[var(--color-ink-soft)] transition-colors hover:border-[var(--color-forest)] hover:text-[var(--color-forest)]"
            >
              {c.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function FichaProducto({
  producto,
  migas,
  relacionados = [],
  tituloRelacionados,
}: {
  producto: Producto;
  migas: MigaPan[];
  relacionados?: Producto[];
  /** Título de la grilla inferior; por defecto "Otras variedades …" (rosales). */
  tituloRelacionados?: string;
}) {
  const carpeta = producto.categoria === "Rosal" ? "rosales" : "plantas";
  const imagenUrl = resolverImagenPublica(`images/${carpeta}/${producto.slug}`);
  const jsonLd = productoJsonLd({
    nombre: producto.nombre,
    descripcion: producto.descripcion,
    slug: producto.slug,
    categoria: producto.categoria,
    subcategoria: producto.subcategoria,
    precio: producto.precio,
    disponible: producto.disponible,
    imagenUrl,
    tipoFloracion: producto.tipoFloracion,
    color: producto.color,
    aromatica: producto.aromatica,
  });
  const rutaSubcategoria = producto.subcategoria ? RUTA_POR_SUBCATEGORIA[producto.subcategoria] : undefined;
  const alternativas = producto.disponible ? [] : alternativasDisponibles(producto, getProductos());

  return (
    <div className="py-12 md:py-16">
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Container>
        <Breadcrumbs items={migas} />
      </Container>
      <Container className="grid gap-12 md:grid-cols-2 md:items-start">
        <GaleriaProducto producto={producto} />

        <div>
          <div className="mb-3 flex items-center gap-2">
            <Badge tone="sage">{producto.categoria}</Badge>
            {producto.subcategoria && rutaSubcategoria ? (
              <Link href={rutaSubcategoria}>
                <Badge tone="sand">{LABEL_POR_SUBCATEGORIA[producto.subcategoria] ?? producto.subcategoria}</Badge>
              </Link>
            ) : (
              producto.subcategoria && (
                <Badge tone="sand">{LABEL_POR_SUBCATEGORIA[producto.subcategoria] ?? producto.subcategoria}</Badge>
              )
            )}
          </div>

          <h1 className="font-[var(--font-heading)] text-3xl md:text-4xl text-[var(--color-forest-dark)]">
            {producto.nombre}
            {producto.subcategoria && (
              // Forma de cultivo o presentación dentro del título (SEO y claridad):
              // «Freedom — Rosal medio pie», «Aeonium rojo — Bolsa diámetro 26 cm».
              <span className="mt-1 block font-[var(--font-body)] text-base md:text-lg text-[var(--color-ink-soft)]">
                {producto.categoria === "Rosal" ? `Rosal ${producto.subcategoria.toLowerCase()}` : producto.subcategoria}
              </span>
            )}
          </h1>
          {producto.ficha?.nombreCientifico && (
            // Información complementaria, discreta: no es el protagonista de la ficha.
            <p className="mt-1 text-sm italic text-[var(--color-ink-soft)]">{producto.ficha.nombreCientifico}</p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-4">
            <span className="text-2xl text-[var(--color-ink)]">
              <PrecioOferta producto={producto} grande />
            </span>
            <Disponibilidad disponible={producto.disponible} />
          </div>

          <FichaBotanica producto={producto} />

          {producto.descripcion && (
            <p className="mt-6 leading-relaxed text-[var(--color-ink-soft)]">{producto.descripcion}</p>
          )}

          <div className="mt-8">
            <BotonComprar producto={producto} />
            {alternativas.length > 0 && (
              <a href="#alternativas" className="mt-3 flex min-h-11 items-center justify-center text-sm text-[var(--color-forest-dark)] underline underline-offset-2">
                Ver {alternativas.length === 1 ? "1 alternativa disponible" : `${alternativas.length} alternativas disponibles`}
              </a>
            )}
            <WhatsAppButton
              mensaje={`Hola, me interesa ${producto.nombre}. ¿Me pueden dar más información?`}
              className="mt-3 w-full"
            >
              Consultar por WhatsApp
            </WhatsAppButton>
          </div>

          <CategoriasBotanicas producto={producto} />

          {producto.caracteristicas && producto.caracteristicas.length > 0 && (
            <div className="mt-10 border-t border-[var(--color-border)] pt-6">
              <h2 className="mb-3 text-xs font-medium tracking-[0.2em] uppercase text-[var(--color-earth-text)]">
                Características
              </h2>
              <ul className="space-y-1.5 text-sm text-[var(--color-ink)]">
                {producto.caracteristicas.map((c) => (
                  <li key={c} className="flex items-center gap-2">
                    <span className="h-1 w-1 rounded-full bg-[var(--color-forest)]" />
                    {c}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {producto.cuidados && producto.cuidados.length > 0 && (
            <div className="mt-8 border-t border-[var(--color-border)] pt-6">
              <h2 className="mb-3 text-xs font-medium tracking-[0.2em] uppercase text-[var(--color-earth-text)]">
                Cuidados
              </h2>
              <ul className="space-y-1.5 text-sm text-[var(--color-ink)]">
                {producto.cuidados.map((c) => (
                  <li key={c} className="flex items-center gap-2">
                    <span className="h-1 w-1 rounded-full bg-[var(--color-forest)]" />
                    {c}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {producto.categoria === "Rosal" && (
            <div className="mt-8 border-t border-[var(--color-border)] pt-6">
              <h2 className="mb-2 text-xs font-medium tracking-[0.2em] uppercase text-[var(--color-earth-text)]">
                Cuidados
              </h2>
              <p className="text-sm leading-relaxed text-[var(--color-ink-soft)]">
                Revisa nuestras guías para{" "}
                <Link href="/guias/como-plantar-un-rosal" className="text-[var(--color-forest-dark)] underline">
                  plantarlo
                </Link>
                ,{" "}
                <Link href="/guias/como-cuidar-un-rosal" className="text-[var(--color-forest-dark)] underline">
                  cuidarlo
                </Link>{" "}
                y{" "}
                <Link href="/guias/cuando-podar-rosales" className="text-[var(--color-forest-dark)] underline">
                  podarlo
                </Link>
                .
              </p>
            </div>
          )}
        </div>
      </Container>

      {alternativas.length > 0 && (
        // Producto agotado: alternativas DISPONIBLES parecidas por atributos
        // reales del catálogo (misma variedad en otra forma, color, forma,
        // tipo de floración o condiciones de cultivo). Nunca se inventan.
        <Container id="alternativas" className="mt-12 border-t border-[var(--color-border)] pt-10">
          <h2 className="text-xl font-medium text-[var(--color-forest-dark)]">Disponibles y parecidas</h2>
          <p className="mt-1 mb-6 text-sm text-[var(--color-ink-soft)]">
            {producto.nombre} está agotada por ahora. Estas opciones sí puedes pedirlas hoy:
          </p>
          <ul className="grid grid-cols-2 gap-5 md:grid-cols-4 md:gap-6">
            {itemsCatalogo(alternativas).map(({ producto: p, imagen }) => (
              <li key={p.id}>
                <ProductoCard producto={p} imagen={imagen} />
                <p className="mt-2 px-1 text-xs text-[var(--color-ink-soft)]">{motivoAlternativa(producto, p)}</p>
              </li>
            ))}
          </ul>
        </Container>
      )}

      {producto.ficha && <FichaBotanicaSeccion ficha={producto.ficha} />}

      {relacionados.length > 0 && (
        <Container className="mt-16 border-t border-[var(--color-border)] pt-12">
          <h2 className="mb-6 text-xl font-medium text-[var(--color-forest-dark)]">
            {tituloRelacionados ??
              `Otras variedades ${producto.subcategoria ? producto.subcategoria.toLowerCase() : ""}`}
          </h2>
          <GridProductos productos={relacionados} />
        </Container>
      )}
    </div>
  );
}

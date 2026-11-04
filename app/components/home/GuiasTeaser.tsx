import Link from "next/link";
import Container from "@/app/components/ui/Container";
import SectionHeading from "@/app/components/ui/SectionHeading";
import { LinkButton } from "@/app/components/ui/Button";
import { GUIAS } from "@/lib/guias";

// 3 guías evergreen (no la de temporada "Rosales en primavera", que no
// tiene sentido como vitrina permanente) para que la homepage enlace a
// /guias -- antes solo se llegaba ahí por el menú o el footer.
const SLUGS_DESTACADOS = ["tipos-de-rosales", "como-elegir-un-rosal", "como-plantar-un-rosal"] as const;

export default function GuiasTeaser() {
  const destacadas = SLUGS_DESTACADOS.map((slug) => GUIAS.find((g) => g.slug === slug)).filter(
    (g): g is (typeof GUIAS)[number] => Boolean(g)
  );

  if (destacadas.length === 0) return null;

  return (
    <section className="py-20 md:py-28">
      <Container>
        <SectionHeading
          eyebrow="Aprende con nosotros"
          title="Guías de rosales"
          subtitle="Lo que sabemos sobre rosales, escrito desde nuestra experiencia cultivándolos día a día."
        />
        <div className="grid gap-6 sm:grid-cols-3">
          {destacadas.map((g) => (
            <Link
              key={g.slug}
              href={`/guias/${g.slug}`}
              className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-cream-50)] p-6 transition-colors hover:border-[var(--color-forest)]"
            >
              <h3 className="font-[var(--font-heading)] text-lg text-[var(--color-forest-dark)]">{g.titulo}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-soft)]">{g.resumen}</p>
            </Link>
          ))}
        </div>
        <div className="mt-12 text-center">
          <LinkButton href="/guias" variant="secondary">
            Ver todas las guías
          </LinkButton>
        </div>
      </Container>
    </section>
  );
}

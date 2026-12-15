import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Container from "@/app/components/ui/Container";
import Breadcrumbs from "@/app/components/ui/Breadcrumbs";
import { POLITICAS, POLITICAS_APROBADAS, politicaPorSlug } from "@/lib/politicas";
import FranjaBorrador from "@/app/politicas/FranjaBorrador";

export function generateStaticParams() {
  return POLITICAS.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = politicaPorSlug((await params).slug);
  if (!p) return {};
  return {
    title: p.titulo,
    description: p.descripcion,
    alternates: { canonical: `/politicas/${p.slug}` },
    ...(POLITICAS_APROBADAS ? {} : { robots: { index: false, follow: true } }),
  };
}

export default async function PoliticaPage({ params }: { params: Promise<{ slug: string }> }) {
  const p = politicaPorSlug((await params).slug);
  if (!p) notFound();
  return (
    <div className="py-16 md:py-20">
      <Container>
        <Breadcrumbs items={[{ label: "Inicio", href: "/" }, { label: "Políticas y ayuda", href: "/politicas" }, { label: p.titulo }]} />
        <FranjaBorrador />
        <article className="mx-auto max-w-2xl">
          <h1 className="mb-8 text-3xl md:text-4xl font-medium leading-tight text-[var(--color-forest-dark)]">{p.titulo}</h1>
          {/* HTML generado en el servidor desde Markdown propio y escapado (lib/markdown.ts). */}
          <div className="texto-politica" dangerouslySetInnerHTML={{ __html: p.html }} />
          <p className="mt-12 border-t border-[var(--color-border)] pt-6 text-sm text-[var(--color-ink-soft)]">
            <Link href="/politicas" className="underline underline-offset-4 hover:text-[var(--color-forest)]">Ver todas las políticas y guías</Link>
          </p>
        </article>
      </Container>
    </div>
  );
}

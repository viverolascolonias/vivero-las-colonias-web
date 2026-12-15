import type { Metadata } from "next";
import Link from "next/link";
import Container from "@/app/components/ui/Container";
import Breadcrumbs from "@/app/components/ui/Breadcrumbs";
import { env } from "cloudflare:workers";
import { notFound } from "next/navigation";
import { POLITICAS, POLITICAS_APROBADAS, POLITICAS_VISIBLES } from "@/lib/politicas";
import FranjaBorrador from "@/app/politicas/FranjaBorrador";

// Doble resguardo: además del interruptor de compilación (POLITICAS_VISIBLES),
// en un Worker con ENTORNO=produccion las políticas no aprobadas responden 404.
export const dynamic = "force-dynamic";
function ocultas(): boolean {
  if (POLITICAS_APROBADAS) return false;
  if (!POLITICAS_VISIBLES) return true;
  return (env as unknown as { ENTORNO?: string }).ENTORNO === "produccion";
}

export const metadata: Metadata = {
  title: "Políticas y ayuda",
  description: "Términos y condiciones, envíos y embalaje, garantías y devoluciones, privacidad, guías de recepción y cuidados, y preguntas frecuentes de Vivero Las Colonias.",
  alternates: { canonical: "/politicas" },
  ...(POLITICAS_APROBADAS ? {} : { robots: { index: false, follow: true } }),
};

export default function PoliticasPage() {
  if (ocultas()) notFound();
  const grupos = ["Condiciones", "Guías y ayuda"] as const;
  return (
    <div className="py-16 md:py-20">
      <Container>
        <Breadcrumbs items={[{ label: "Inicio", href: "/" }, { label: "Políticas y ayuda" }]} />
        <FranjaBorrador />
        <div className="mb-12 text-center">
          <p className="mb-3 text-xs font-medium tracking-[0.2em] uppercase text-[var(--color-earth-text)]">Compra con confianza</p>
          <h1 className="text-4xl md:text-5xl font-medium text-[var(--color-forest-dark)]">Políticas y ayuda</h1>
        </div>
        <div className="mx-auto grid max-w-2xl gap-10">
          {grupos.map((g) => (
            <section key={g} aria-labelledby={`grupo-${g}`}>
              <h2 id={`grupo-${g}`} className="mb-4 text-xs font-medium tracking-[0.2em] uppercase text-[var(--color-earth-text)]">{g}</h2>
              <div className="grid gap-4">
                {POLITICAS.filter((p) => p.grupo === g).map((p) => (
                  <Link
                    key={p.slug}
                    href={`/politicas/${p.slug}`}
                    className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-cream-50)] p-5 transition-colors hover:border-[var(--color-forest)]"
                  >
                    <span className="block text-lg font-medium text-[var(--color-forest-dark)]">{p.titulo}</span>
                    <span className="mt-1 block text-sm leading-relaxed text-[var(--color-ink-soft)]">{p.descripcion}</span>
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
      </Container>
    </div>
  );
}

import Link from "next/link";
import { SITE_EMAIL } from "@/lib/seo";
import { POLITICAS_VISIBLES } from "@/lib/politicasConfig";
import Image from "next/image";
import Container from "@/app/components/ui/Container";
import { linkWhatsApp } from "@/lib/whatsapp";

export default function Footer() {
  return (
    <footer className="mt-24 border-t border-[var(--color-border)] bg-[var(--color-cream-100)]">
      <Container className="grid gap-10 py-14 md:grid-cols-3">
        <div>
          <Link href="/" className="flex items-center gap-3">
            <Image
              src="/logo-vivero-las-colonias-verde.png"
              alt=""
              width={1024}
              height={1024}
              className="h-10 w-10 shrink-0"
            />
            <span className="font-[var(--font-heading)] text-xl font-medium text-[var(--color-forest-dark)]">
              Vivero Las Colonias
            </span>
          </Link>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-[var(--color-ink-soft)]">
            Especialistas en rosales y variedades poco comunes. Plantas, árboles y paisajismo, con
            asesoría personalizada en cada etapa.
          </p>
        </div>

        <div>
          <h3 className="mb-4 text-xs font-medium tracking-[0.2em] uppercase text-[var(--color-earth-text)]">
            Explorar
          </h3>
          <ul className="space-y-2.5 text-sm text-[var(--color-ink)]">
            <li><Link href="/rosales" className="hover:text-[var(--color-forest)]">Rosales</Link></li>
            <li><Link href="/plantas" className="hover:text-[var(--color-forest)]">Plantas</Link></li>
            <li><Link href="/paisajismo" className="hover:text-[var(--color-forest)]">Paisajismo</Link></li>
            <li><Link href="/guias" className="hover:text-[var(--color-forest)]">Guías de rosales</Link></li>
            <li><Link href="/nosotros" className="hover:text-[var(--color-forest)]">Nosotros</Link></li>
            <li><Link href="/contacto" className="hover:text-[var(--color-forest)]">Contacto</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="mb-4 text-xs font-medium tracking-[0.2em] uppercase text-[var(--color-earth-text)]">
            Contacto
          </h3>
          <ul className="space-y-2.5 text-sm text-[var(--color-ink)]">
            <li>
              <a
                href={linkWhatsApp("")}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[var(--color-forest)]"
              >
                WhatsApp +56 9 2365 2575
              </a>
              <span className="block text-xs text-[var(--color-ink-soft)]">Canal principal de atención</span>
            </li>
            <li>
              <a href={`mailto:${SITE_EMAIL}`} className="break-all hover:text-[var(--color-forest)]">
                {SITE_EMAIL}
              </a>
            </li>
            <li>
              <a
                href="https://instagram.com/viverolascoloniaschile"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[var(--color-forest)]"
              >
                @viverolascoloniaschile
              </a>
            </li>
          </ul>
        </div>
      </Container>

      <div className="border-t border-[var(--color-border)] py-6">
        <Container className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <p className="text-xs text-[var(--color-ink-soft)]">
            © {new Date().getFullYear()} Vivero Las Colonias. Todos los derechos reservados.
          </p>
          {POLITICAS_VISIBLES && (
          <nav aria-label="Políticas" className="flex flex-wrap gap-x-5 text-xs text-[var(--color-ink-soft)]">
            <Link href="/politicas/terminos-y-condiciones" className="inline-flex min-h-[44px] items-center hover:text-[var(--color-forest)]">Términos y condiciones</Link>
            <Link href="/politicas/envios-embalaje-entregas" className="inline-flex min-h-[44px] items-center hover:text-[var(--color-forest)]">Envíos y embalaje</Link>
            <Link href="/politicas/garantias-cambios-devoluciones" className="inline-flex min-h-[44px] items-center hover:text-[var(--color-forest)]">Garantías y devoluciones</Link>
            <Link href="/politicas/privacidad" className="inline-flex min-h-[44px] items-center hover:text-[var(--color-forest)]">Privacidad</Link>
            <Link href="/politicas/preguntas-frecuentes" className="inline-flex min-h-[44px] items-center hover:text-[var(--color-forest)]">Preguntas frecuentes</Link>
          </nav>
          )}
        </Container>
      </div>
    </footer>
  );
}

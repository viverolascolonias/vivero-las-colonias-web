"use client";

// Parte de navegador de la franja de promoción: la oculta sola si la
// promoción venció mientras la página estaba abierta o en caché.
import { useSyncExternalStore } from "react";
import Link from "next/link";
import { promocionVigente, type PromocionArbustivas } from "@/lib/precios";

const sinSuscripcion = () => () => {};

export default function FranjaPromocionCliente({ promo, enlace }: { promo: PromocionArbustivas; enlace: boolean }) {
  const vigente = useSyncExternalStore(sinSuscripcion, () => promocionVigente(promo), () => true);
  if (!vigente) return null;
  return (
    <aside
      aria-label={promo.titulo || promo.nombre}
      className="border-b border-[var(--color-border)] bg-[var(--color-cream-200)] text-[var(--color-forest-dark)]"
    >
      <div className="mx-auto w-full max-w-6xl px-6 py-3.5 text-center md:px-10 md:py-4">
        {promo.titulo && (
          <p className="text-[0.68rem] font-medium tracking-[0.22em] uppercase text-[var(--color-earth-text)]">{promo.titulo}</p>
        )}
        <p className="mt-1 font-[var(--font-heading)] text-base leading-snug md:text-lg">{promo.textoPrincipal}</p>
        {promo.textoSecundario && (
          <p className="mt-1 text-xs leading-relaxed text-[var(--color-ink-soft)] md:text-sm">{promo.textoSecundario}</p>
        )}
        {(promo.textoPie || enlace) && (
          <p className="mt-1 text-[0.7rem] tracking-wide text-[var(--color-ink-soft)] md:text-xs">
            {promo.textoPie}
            {enlace && (
              <>
                {promo.textoPie && " · "}
                <Link href="/rosales/arbustivos" className="text-[var(--color-forest-dark)] underline underline-offset-2">
                  Ver rosales arbustivos
                </Link>
              </>
            )}
          </p>
        )}
      </div>
    </aside>
  );
}

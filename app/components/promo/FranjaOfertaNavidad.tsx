"use client";

// Franja de la Oferta Navideña 2026 (aprobada por el vivero el 01-12-2026).
// Se muestra en la portada y en los catálogos de rosales. Desaparece sola al
// terminar la promoción (fin del 20-12-2026, hora de Chile): se calcula al
// compilar y otra vez en el navegador, así que nunca queda un aviso vencido.
// Usa los mismos datos que el cálculo del carrito (lib/precios.ts).
import { useSyncExternalStore } from "react";
import Link from "next/link";
import { PROMO_NAVIDAD, promoNavidadVigente } from "@/lib/precios";
import { formatCLP } from "@/lib/format";

const VIGENTE_AL_COMPILAR = promoNavidadVigente();
const sinSuscripcion = () => () => {};

export default function FranjaOfertaNavidad({ enlace = false }: { enlace?: boolean }) {
  // Servidor: vigencia al compilar. Navegador: vigencia en este momento.
  const vigente = useSyncExternalStore(sinSuscripcion, () => promoNavidadVigente(), () => VIGENTE_AL_COMPILAR);
  if (!vigente) return null;

  return (
    <aside
      aria-label="Oferta navideña"
      className="border-b border-[var(--color-border)] bg-[var(--color-cream-200)] text-[var(--color-forest-dark)]"
    >
      <div className="mx-auto w-full max-w-6xl px-6 py-3.5 text-center md:px-10 md:py-4">
        <p className="text-[0.68rem] font-medium tracking-[0.22em] uppercase text-[var(--color-earth)]">
          Oferta navideña
        </p>
        <p className="mt-1 font-[var(--font-heading)] text-base leading-snug md:text-lg">
          Rosales arbustivos bajos a <strong className="font-semibold">{formatCLP(PROMO_NAVIDAD.precio)} c/u</strong>{" "}
          en compras superiores a {PROMO_NAVIDAD.cantidadMinima - 1} unidades.
        </p>
        <p className="mt-1 text-xs leading-relaxed text-[var(--color-ink-soft)] md:text-sm">
          Combina tus variedades favoritas · Hasta el 20 de diciembre o hasta agotar stock.
        </p>
        <p className="mt-1 text-[0.7rem] tracking-wide text-[var(--color-ink-soft)] md:text-xs">
          Somos productores · Envíos a todo Chile
          {enlace && (
            <>
              {" · "}
              <Link href="/rosales/arbustivos" className="text-[var(--color-forest)] underline underline-offset-2">
                Ver rosales arbustivos
              </Link>
            </>
          )}
        </p>
      </div>
    </aside>
  );
}

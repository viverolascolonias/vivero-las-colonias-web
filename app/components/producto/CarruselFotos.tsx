"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import FotoProducto from "@/app/components/producto/FotoProducto";
import type { Producto } from "@/lib/types";

// Galería de la ficha de producto: deslizamiento nativo (scroll-snap) en
// celulares y tablets, flechas y teclado (← →) en computador, y puntos para
// saber cuántas fotos hay. Mismo marco cuadrado y esquinas que la foto única,
// para que las fichas con y sin galería se vean uniformes.
export default function CarruselFotos({ producto, imagenes }: { producto: Producto; imagenes: string[] }) {
  const pistaRef = useRef<HTMLDivElement>(null);
  const [actual, setActual] = useState(0);
  const total = imagenes.length;

  const ir = useCallback(
    (i: number) => {
      const pista = pistaRef.current;
      if (!pista) return;
      const destino = (i + total) % total;
      pista.scrollTo({ left: destino * pista.clientWidth, behavior: "smooth" });
    },
    [total]
  );

  useEffect(() => {
    const pista = pistaRef.current;
    if (!pista) return;
    let marco = 0;
    const alDeslizar = () => {
      cancelAnimationFrame(marco);
      marco = requestAnimationFrame(() => setActual(Math.round(pista.scrollLeft / Math.max(1, pista.clientWidth))));
    };
    pista.addEventListener("scroll", alDeslizar, { passive: true });
    return () => {
      cancelAnimationFrame(marco);
      pista.removeEventListener("scroll", alDeslizar);
    };
  }, []);

  const nombre = producto.categoria === "Rosal" ? `Rosa ${producto.nombre}` : producto.nombre;

  return (
    <div className="w-full">
      <div
        className="group relative aspect-square w-full overflow-hidden rounded-2xl"
        role="region"
        aria-roledescription="carrusel"
        aria-label={`Fotografías de ${nombre}`}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") {
            e.preventDefault();
            ir(actual + 1);
          } else if (e.key === "ArrowLeft") {
            e.preventDefault();
            ir(actual - 1);
          }
        }}
      >
        <div
          ref={pistaRef}
          className="flex h-full w-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {imagenes.map((src, i) => (
            <div
              key={src}
              className="relative h-full w-full shrink-0 snap-center overflow-hidden"
              aria-roledescription="foto"
              aria-label={`${i + 1} de ${total}`}
            >
              {i === 0 ? (
                <FotoProducto producto={producto} imagen={src} sizes="(min-width: 768px) 50vw, 100vw" prioridad />
              ) : (
                <Image
                  src={src}
                  alt={`${nombre}, foto ${i + 1} de ${total} — Vivero Las Colonias`}
                  fill
                  sizes="(min-width: 768px) 50vw, 100vw"
                  className="object-cover"
                />
              )}
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => ir(actual - 1)}
          aria-label="Foto anterior"
          className="absolute left-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-[var(--color-cream-50)]/85 text-[var(--color-forest-dark)] shadow-sm backdrop-blur transition-opacity hover:bg-[var(--color-cream-50)] md:opacity-60 md:group-hover:opacity-100 md:focus-visible:opacity-100"
        >
          <Flecha direccion="izquierda" />
        </button>
        <button
          type="button"
          onClick={() => ir(actual + 1)}
          aria-label="Foto siguiente"
          className="absolute right-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-[var(--color-cream-50)]/85 text-[var(--color-forest-dark)] shadow-sm backdrop-blur transition-opacity hover:bg-[var(--color-cream-50)] md:opacity-60 md:group-hover:opacity-100 md:focus-visible:opacity-100"
        >
          <Flecha direccion="derecha" />
        </button>

        <span aria-live="polite" className="absolute bottom-3 right-3 rounded-full bg-[var(--color-forest-dark)]/70 px-2.5 py-1 text-[11px] font-medium tracking-wide text-[var(--color-cream-50)]">
          {actual + 1} / {total}
        </span>
      </div>

      <div className="mt-3 flex justify-center gap-2" aria-hidden>
        {imagenes.map((src, i) => (
          <button
            key={src}
            type="button"
            tabIndex={-1}
            onClick={() => ir(i)}
            className={`h-1.5 rounded-full transition-all ${
              i === actual ? "w-6 bg-[var(--color-forest)]" : "w-1.5 bg-[var(--color-border)] hover:bg-[var(--color-sage-light)]"
            }`}
          />
        ))}
      </div>
    </div>
  );
}

function Flecha({ direccion }: { direccion: "izquierda" | "derecha" }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path
        d={direccion === "izquierda" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

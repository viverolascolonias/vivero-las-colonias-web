"use client";

// Precio de un producto en catálogo y ficha. Durante la Oferta navideña, los
// rosales Arbustiva baja DISPONIBLES muestran el precio habitual tachado, el
// precio promocional y la condición. Al terminar la promoción (o si se
// desactiva en el ERP) vuelve solo el precio habitual: el precio guardado en el
// ERP nunca cambia. Mismo archivo en la web oficial y en la de Cloudflare.
//
// La vigencia se vuelve a comprobar en el navegador (useSyncExternalStore): si
// una página quedó generada antes del fin de la promoción, al abrirla después
// del 20-12 se muestra igual el precio habitual.
import { useSyncExternalStore } from "react";
import { formatCLP } from "@/lib/format";
import { promocionActual } from "@/lib/precios";

type ProductoPrecio = { subcategoria: string | null; precio: number | null; disponible: boolean };
const sinSuscripcion = () => () => {};

export default function PrecioOferta({ producto, grande = false }: { producto: ProductoPrecio; grande?: boolean }) {
  const vigente = useSyncExternalStore(sinSuscripcion, promocionActual, promocionActual);
  const promo =
    vigente && producto.disponible && producto.subcategoria === "Arbustiva baja" && producto.precio != null && producto.precio > vigente.precio
      ? vigente
      : null;
  if (!promo) return <>{producto.precio != null ? formatCLP(producto.precio) : "Consultar precio"}</>;
  return (
    <span className="inline-flex flex-col gap-0.5">
      <span>
        <s className="text-[var(--color-ink-soft)]" aria-label={`Precio habitual ${formatCLP(producto.precio!)}`}>
          {formatCLP(producto.precio!)}
        </s>{" "}
        <b className={`whitespace-nowrap font-medium text-[var(--color-forest-dark)] ${grande ? "text-2xl" : ""}`}>{formatCLP(promo.precio)} c/u</b>{" "}
        <span className="ml-1 inline-flex items-center rounded-full border border-[var(--color-border)] px-2 py-0.5 align-middle text-[10px] font-medium uppercase tracking-wide text-[var(--color-earth-text)]">
          {promo.titulo || promo.nombre}
        </span>
      </span>
      <span className="text-xs text-[var(--color-ink-soft)]">Desde {promo.cantidadMinima} rosales arbustivos bajos, combinando variedades.</span>
    </span>
  );
}

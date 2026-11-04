import Badge from "@/app/components/ui/Badge";
import { AVISO_DISPONIBILIDAD, DISPONIBILIDAD_SUJETA_A_CONFIRMACION } from "@/lib/config";

// "Agotado" solo para lo marcado expresamente sin disponibilidad
// (SLUGS_AGOTADOS). El resto, mientras no haya inventario físico cargado,
// se muestra "Sujeto a confirmación" (ver lib/config.ts).
export default function Disponibilidad({ disponible }: { disponible: boolean }) {
  if (!disponible) {
    return (
      <Badge tone="outline" className="normal-case">
        Agotado
      </Badge>
    );
  }
  return (
    <Badge tone="sage" className="normal-case">
      {DISPONIBILIDAD_SUJETA_A_CONFIRMACION ? "Sujeto a confirmación" : "Disponible"}
    </Badge>
  );
}

/** Aviso discreto bajo los botones de compra. */
export function AvisoDisponibilidad({ className = "" }: { className?: string }) {
  if (!DISPONIBILIDAD_SUJETA_A_CONFIRMACION) return null;
  return (
    <p className={`text-xs leading-relaxed text-[var(--color-ink-soft)] ${className}`}>
      {AVISO_DISPONIBILIDAD}.
    </p>
  );
}

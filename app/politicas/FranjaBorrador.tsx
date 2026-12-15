import { POLITICAS_APROBADAS } from "@/lib/politicas";

/** Aviso discreto mientras las políticas no estén aprobadas por la dueña. */
export default function FranjaBorrador() {
  if (POLITICAS_APROBADAS) return null;
  return (
    <p role="note" className="mx-auto mb-8 max-w-2xl rounded-xl border border-[var(--color-border)] bg-[var(--color-cream-100)] px-4 py-2 text-center text-xs text-[var(--color-earth-text)]">
      Borrador en revisión: este texto aún no está aprobado.
    </p>
  );
}

import Container from "@/app/components/ui/Container";
import type { FichaBotanica } from "@/lib/types";

// Cuidados de la planta para el cliente: "Lo esencial" (datos prácticos de
// un vistazo) + apartados breves, todos visibles para leerlos en menos de
// un minuto desde el celular. Todo viene del ERP (FichaBotanica) vía
// `npm run sync-erp`, solo con datos confirmados: si un dato o apartado no
// está, no se muestra. Los datos técnicos (familia, origen, etc.) quedan
// solo en el ERP.
//
// La descripción no se repite acá: ya se muestra junto a la fotografía
// (ver FichaProducto).
export default function FichaBotanicaSeccion({ ficha }: { ficha: FichaBotanica }) {
  const apartados = ficha.apartados.filter((a) => a.clave !== "descripcion");
  if (ficha.esencial.length === 0 && apartados.length === 0) return null;

  return (
    <section className="mt-14 border-y border-[var(--color-border)] bg-[var(--color-cream-100)] py-12 md:py-16">
      <Container className="max-w-3xl">
        <p className="mb-2 text-xs font-medium tracking-[0.2em] uppercase text-[var(--color-earth-text)]">
          Ficha de cuidados
        </p>
        <h2 className="text-2xl md:text-3xl font-medium text-[var(--color-forest-dark)]">Cómo cuidarla</h2>

        {ficha.esencial.length > 0 && (
          <dl className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-border)]">
            {ficha.esencial.map((dato) => (
              <div
                key={dato.label}
                className="bg-[var(--color-cream-50)] px-4 py-3.5 [&:last-child:nth-child(odd)]:col-span-2"
              >
                <dt className="text-[11px] font-medium tracking-[0.12em] uppercase text-[var(--color-earth-text)]">
                  {dato.label}
                </dt>
                <dd className="mt-1 text-[15px] leading-snug text-[var(--color-ink)]">{dato.valor}</dd>
              </div>
            ))}
          </dl>
        )}

        {apartados.length > 0 && (
          <div className="mt-10 divide-y divide-[var(--color-border)] border-y border-[var(--color-border)]">
            {apartados.map((a) => (
              <div key={a.clave} className="py-5">
                <h3
                  className={`text-lg text-[var(--color-forest-dark)] ${
                    a.clave === "textoRecomendaciones" ? "italic" : ""
                  }`}
                >
                  {a.titulo}
                </h3>
                <p className="mt-1.5 whitespace-pre-line text-[15px] leading-relaxed text-[var(--color-ink-soft)]">
                  {a.texto}
                </p>
              </div>
            ))}
          </div>
        )}
      </Container>
    </section>
  );
}

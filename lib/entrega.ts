// Modalidades de entrega y embalaje (regla de 5 plantas confirmada por la dueña, 14-12-2026).
// Mismo archivo en la web oficial (main) y en la web de Cloudflare.
//
//  - Retiro presencial en vivero: sin embalaje ni transporte.
//  - Envío por Bluexpress: embalaje de $5.000 por cada grupo de hasta 5 plantas
//    (sobre el TOTAL de plantas del pedido, redondeando hacia arriba). El
//    transporte NO está incluido: lo paga el cliente a Bluexpress.
//  - Despacho particular a domicilio: transporte a cotizar según la comuna. No
//    lleva el embalaje de Bluexpress.

export const EMBALAJE_BLUEXPRESS_POR_GRUPO = 5000;
export const PLANTAS_POR_EMBALAJE = 5;

export type TipoEntregaWeb = "retiro" | "transporte" | "despacho";

export const LABEL_TIPO_ENTREGA: Record<TipoEntregaWeb, string> = {
  retiro: "Retiro presencial en vivero",
  transporte: "Envío por Bluexpress",
  despacho: "Despacho particular a domicilio",
};

/** Explicación breve de cada modalidad (carrito y WhatsApp). */
export const NOTA_TIPO_ENTREGA: Record<TipoEntregaWeb, string> = {
  retiro: "Sin costo de embalaje ni transporte. Coordinamos día y hora del retiro por WhatsApp.",
  transporte: `Embalaje: ${formatoPesos(EMBALAJE_BLUEXPRESS_POR_GRUPO)} por cada grupo de hasta ${PLANTAS_POR_EMBALAJE} plantas. El transporte no está incluido: se paga directamente a Bluexpress.`,
  despacho: "El costo de transporte se cotiza según la comuna y se informa por WhatsApp antes de confirmar.",
};

function formatoPesos(n: number): string {
  return "$" + Math.round(n).toLocaleString("es-CL").replace(/,/g, ".");
}

/** Grupos de embalaje: 1–5 plantas = 1, 6–10 = 2, 11–15 = 3… */
export function gruposEmbalaje(totalPlantas: number): number {
  return totalPlantas > 0 ? Math.ceil(totalPlantas / PLANTAS_POR_EMBALAJE) : 0;
}

/** Costo de embalaje según la modalidad (solo Bluexpress lo cobra). */
export function costoEmbalaje(tipo: TipoEntregaWeb, totalPlantas: number): number {
  return tipo === "transporte" ? gruposEmbalaje(totalPlantas) * EMBALAJE_BLUEXPRESS_POR_GRUPO : 0;
}

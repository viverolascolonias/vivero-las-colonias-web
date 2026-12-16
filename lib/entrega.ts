// Modalidades de entrega y embalaje.
//
// Reglas vigentes (confirmadas por la dueña el 14-12-2026; reemplazan las del
// 02-12-2026 de $5.000 por cada 6 plantas):
//  - Retiro presencial en vivero: sin embalaje ni transporte.
//  - Envío por empresa de transporte externa (Bluexpress): embalaje de $5.000
//    por cada grupo de hasta 5 plantas (sobre el TOTAL de plantas del pedido,
//    todas cuentan igual, redondeando hacia arriba). El transporte es aparte.
//  - Despacho particular a domicilio: sin embalaje; transporte a cotizar.
//
// El precio por grupo, las plantas por grupo y las modalidades que lo cobran
// se administran en el ERP (Configuración de precios → Embalaje) y llegan en
// el catálogo público (`embalaje`). Sin ese dato se usan los valores por
// defecto de abajo. Nada de esto requiere cambiar código.

export type TipoEntregaWeb = "retiro" | "transporte" | "despacho";
export const TIPOS_ENTREGA: TipoEntregaWeb[] = ["retiro", "transporte", "despacho"];

export type ConfigEmbalaje = {
  precioPorGrupo: number;
  plantasPorGrupo: number;
  modalidadesConCobro: TipoEntregaWeb[];
};

export const EMBALAJE_POR_DEFECTO: ConfigEmbalaje = {
  precioPorGrupo: 5000,
  plantasPorGrupo: 5,
  modalidadesConCobro: ["transporte"],
};

let vigente: ConfigEmbalaje = EMBALAJE_POR_DEFECTO;

/** Fija la configuración vigente (servidor: al cargar el catálogo; navegador: CarritoProvider). */
export function establecerEmbalaje(c: ConfigEmbalaje | null | undefined): void {
  vigente = c ?? EMBALAJE_POR_DEFECTO;
}

export function embalajeVigente(): ConfigEmbalaje {
  return vigente;
}

/** Valida y normaliza el objeto `embalaje` del catálogo del ERP; null si es inválido. */
export function normalizarEmbalaje(x: unknown): ConfigEmbalaje | null {
  if (!x || typeof x !== "object" || Array.isArray(x)) return null;
  const o = x as Record<string, unknown>;
  // Igual que el ERP (lib/embalajeReglas.ts): precio $0 permitido (embalaje sin cobro), plantas ≥ 1.
  const entero = (n: unknown, min: number) => typeof n === "number" && Number.isInteger(n) && n >= min;
  if (!entero(o.precioPorGrupo, 0) || !entero(o.plantasPorGrupo, 1)) return null;
  if ((o.plantasPorGrupo as number) > 1000 || (o.precioPorGrupo as number) > 10_000_000) return null;
  if (!Array.isArray(o.modalidadesConCobro) || !o.modalidadesConCobro.every((m) => TIPOS_ENTREGA.includes(m as TipoEntregaWeb))) return null;
  return {
    precioPorGrupo: o.precioPorGrupo as number,
    plantasPorGrupo: o.plantasPorGrupo as number,
    modalidadesConCobro: [...new Set(o.modalidadesConCobro as TipoEntregaWeb[])],
  };
}

export const LABEL_TIPO_ENTREGA: Record<TipoEntregaWeb, string> = {
  retiro: "Retiro presencial en vivero",
  transporte: "Envío por Bluexpress",
  despacho: "Despacho particular a domicilio",
};

function formatoPesos(n: number): string {
  return "$" + Math.round(n).toLocaleString("es-CL").replace(/,/g, ".");
}

/** ¿Esta modalidad cobra embalaje? */
export function cobraEmbalaje(tipo: TipoEntregaWeb, c: ConfigEmbalaje = vigente): boolean {
  return c.modalidadesConCobro.includes(tipo);
}

/** Grupos de embalaje (con 5 por grupo: 1–5 = 1, 6–10 = 2, 11–15 = 3…). */
export function gruposEmbalaje(totalPlantas: number, c: ConfigEmbalaje = vigente): number {
  return totalPlantas > 0 ? Math.ceil(totalPlantas / c.plantasPorGrupo) : 0;
}

/** Costo de embalaje según la modalidad (solo las modalidades configuradas lo cobran). */
export function costoEmbalaje(tipo: TipoEntregaWeb, totalPlantas: number, c: ConfigEmbalaje = vigente): number {
  return cobraEmbalaje(tipo, c) ? gruposEmbalaje(totalPlantas, c) * c.precioPorGrupo : 0;
}

/** Texto del embalaje: «$5.000 por cada grupo de hasta 5 plantas». */
export function textoTarifaEmbalaje(c: ConfigEmbalaje = vigente): string {
  return `${formatoPesos(c.precioPorGrupo)} por cada grupo de hasta ${c.plantasPorGrupo} planta${c.plantasPorGrupo === 1 ? "" : "s"}`;
}

/** Explicación breve de cada modalidad (carrito y WhatsApp), con los valores vigentes. */
export function notaTipoEntrega(tipo: TipoEntregaWeb, c: ConfigEmbalaje = vigente): string {
  const embalaje = cobraEmbalaje(tipo, c) ? `Embalaje: ${textoTarifaEmbalaje(c)}.` : "Sin costo de embalaje.";
  if (tipo === "retiro") return `${embalaje} Sin transporte. Coordinamos día y hora del retiro por WhatsApp.`;
  if (tipo === "transporte") return `${embalaje} El transporte es un costo aparte: lo cobra la empresa de transporte según destino y tamaño.`;
  return `${embalaje} El transporte se cotiza según la comuna y se informa por WhatsApp antes de confirmar.`;
}

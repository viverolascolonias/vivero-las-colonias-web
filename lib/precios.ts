// Precio unitario de un producto en el carrito y en la compra rápida.
//
// Desde el 21-10-2026 todos los productos, rosales incluidos, parten del
// precio individual que viene del ERP (Producto.precioVenta vía
// `npm run sync-erp`, campo `precio` de data/productos.json). Antes los
// rosales usaban tarifas fijas por forma escritas acá ($5.000 / $8.500 /
// $12.000); esas tarifas base se eliminaron.
//
// Descuentos mayoristas de Arbustiva baja por cantidad TOTAL de arbustivas
// del pedido (todas las variedades, igual que el ERP), y la promoción de
// arbustivas que se administra en el ERP (ver PromocionArbustivas):
//   1-49 → precio individual de la variedad (ERP)
//   50-99 → precio mayorista 50 del ERP (hoy $4.200 c/u, "Mayorista +50")
//   100+ → precio mayorista 100 del ERP (hoy $3.800 c/u, "Mayorista +100")
// No modificar estos tramos sin confirmación directa del vivero.

// Los valores vienen del ERP (Configuración de precios) a través del
// catálogo público; estos son los de respaldo si el ERP no los informa.
export type PreciosMayoristas = { mayorista50: number; mayorista100: number; promocion?: PromocionArbustivas | null };

/** Promoción de arbustivas administrada en el ERP (Configuración de precios →
 * Promoción) y recibida con el catálogo público. Misma forma que en el ERP
 * (lib/clasificacion.ts). */
export type PromocionArbustivas = {
  activa: boolean;
  nombre: string;
  precio: number;
  cantidadMinima: number;
  /** Primer día de vigencia, AAAA-MM-DD (opcional; sin él rige desde que se activa). */
  desde?: string;
  /** Último día de vigencia, AAAA-MM-DD (incluido, hora de Chile). */
  hasta: string;
  titulo: string;
  textoPrincipal: string;
  textoSecundario: string;
  textoPie: string;
};

/** Oferta Navideña 2026 aprobada el 01-12-2026. Solo se usa si el ERP todavía
 * no informa promociones (versión anterior del catálogo público). */
export const PROMOCION_POR_DEFECTO: PromocionArbustivas = {
  activa: true,
  nombre: "Promoción Navidad",
  precio: 5200,
  cantidadMinima: 6,
  hasta: "2026-12-20",
  titulo: "Oferta navideña",
  textoPrincipal: "Rosales arbustivos bajos a $5.200 c/u en compras superiores a 5 unidades.",
  textoSecundario: "Combina tus variedades favoritas · Hasta el 20 de diciembre o hasta agotar stock.",
  textoPie: "Somos productores · Envíos a todo Chile",
};

/** 00:00 hora de Chile continental (America/Santiago, con horario de verano)
 * del día AAAA-MM-DD, en ms. Si ese día la hora salta de 00:00 a 01:00, se
 * usa el primer instante del día. NaN si la fecha es inválida. */
export function inicioDiaChile(fecha: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return NaN;
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" });
  for (const off of ["-03:00", "-04:00"]) {
    const t = Date.parse(`${fecha}T00:00:00${off}`);
    if (!Number.isFinite(t)) return NaN;
    try {
      if (fmt.format(t).replace(/\D/g, "") === `${fecha.replace(/-/g, "")}00`) return t;
    } catch {
      return Date.parse(`${fecha}T00:00:00-03:00`);
    }
  }
  return Date.parse(`${fecha}T00:00:00-04:00`);
}

function diaSiguiente(fecha: string): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** Inicio de la vigencia (ms): 00:00 de `desde`, hora de Chile. Sin `desde` = ya comenzó. */
export function inicioPromocion(p: Pick<PromocionArbustivas, "desde">): number {
  if (!p.desde) return -Infinity;
  const t = inicioDiaChile(p.desde);
  return Number.isFinite(t) ? t : Infinity;
}

/** Fin de la vigencia (ms): 00:00 del día siguiente a `hasta`, hora de Chile (con horario de verano). */
export function finPromocion(p: Pick<PromocionArbustivas, "hasta">): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.hasta)) return 0;
  const t = inicioDiaChile(diaSiguiente(p.hasta));
  return Number.isFinite(t) ? t : 0;
}

export function promocionVigente(p: PromocionArbustivas | null | undefined, ahora: number = Date.now()): p is PromocionArbustivas {
  return !!p && p.activa && p.precio > 0 && p.cantidadMinima > 0 && ahora >= inicioPromocion(p) && ahora < finPromocion(p);
}

/** Total de rosales Arbustiva baja del pedido (todas las variedades). */
export function totalArbustivas(items: { subcategoria: string | null; cantidad: number }[]): number {
  return items.reduce((acc, i) => acc + (i.subcategoria === "Arbustiva baja" ? i.cantidad : 0), 0);
}

export const PRECIOS_MAYORISTAS_POR_DEFECTO: PreciosMayoristas = { mayorista50: 4200, mayorista100: 3800, promocion: PROMOCION_POR_DEFECTO };

let TRAMOS_MAYORISTAS_ARBUSTIVA_BAJA = tramos(PRECIOS_MAYORISTAS_POR_DEFECTO);
let PROMOCION: PromocionArbustivas | null = PROMOCION_POR_DEFECTO;

/** Promoción que aplica hoy el carrito (null = ninguna vigente). */
export function promocionActual(): PromocionArbustivas | null {
  return promocionVigente(PROMOCION) ? PROMOCION : null;
}

function tramos(p: PreciosMayoristas) {
  return [
    { cantidadMinima: 100, precio: p.mayorista100, nombre: "Mayorista +100" },
    { cantidadMinima: 50, precio: p.mayorista50, nombre: "Mayorista +50" },
  ] as const;
}

/** Fija los precios mayoristas vigentes (servidor: desde el catálogo del ERP;
 * navegador: desde el CarritoProvider). Ignora valores inválidos. */
export function establecerPreciosMayoristas(p: PreciosMayoristas | null | undefined) {
  if (!p || !(p.mayorista50 > 0) || !(p.mayorista100 > 0)) return;
  TRAMOS_MAYORISTAS_ARBUSTIVA_BAJA = tramos(p);
  // undefined = el ERP aún no informa promociones: se mantiene la vigente.
  if (p.promocion !== undefined) PROMOCION = p.promocion;
}

export type ProductoParaPrecio = {
  subcategoria: string | null;
  /** Precio individual tal como viene del ERP. null = "Consultar precio". */
  precio: number | null;
};

/** Nombre del tramo aplicado, solo informativo (ej. para mostrar "Mayorista
 * +50" junto al precio) -- null cuando se cobra el precio individual. */
export type PrecioResuelto = { precio: number | null; tramo: string | null };

/** `arbustivasPedido`: total de Arbustiva baja del pedido completo (todas las
 * variedades), igual que el ERP. Si no se indica, se usa esta línea. */
export function resolverPrecioUnitario(
  producto: ProductoParaPrecio,
  cantidad: number,
  arbustivasPedido: number = cantidad
): PrecioResuelto {
  if (producto.subcategoria === "Arbustiva baja") {
    const candidatas: { precio: number; tramo: string }[] = [];
    const tramo = TRAMOS_MAYORISTAS_ARBUSTIVA_BAJA.find((t) => arbustivasPedido >= t.cantidadMinima);
    if (tramo) candidatas.push({ precio: tramo.precio, tramo: tramo.nombre });
    const promo = promocionActual();
    if (promo && arbustivasPedido >= promo.cantidadMinima && !(producto.precio != null && producto.precio <= promo.precio)) {
      candidatas.push({ precio: promo.precio, tramo: promo.nombre });
    }
    // La más conveniente para el cliente (a igual precio, el mayorista).
    const mejor = candidatas.reduce<(typeof candidatas)[number] | null>((m, c) => (!m || c.precio < m.precio ? c : m), null);
    if (mejor) return mejor;
  }
  return { precio: producto.precio, tramo: null };
}

/** Precio base (1 unidad), el que se muestra en catálogo y ficha. */
export function precioBase(producto: ProductoParaPrecio): number | null {
  return resolverPrecioUnitario(producto, 1).precio;
}

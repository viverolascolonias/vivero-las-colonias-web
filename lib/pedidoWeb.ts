import { TEXTO_MEDIOS_PAGO } from "@/lib/config";
import { formatCLP } from "@/lib/format";
import { promocionActual, resolverPrecioUnitario, totalArbustivas } from "@/lib/precios";
import type { ItemCarrito } from "@/app/components/carrito/CarritoContext";

import { LABEL_TIPO_ENTREGA, cobraEmbalaje, costoEmbalaje, gruposEmbalaje, notaTipoEntrega, type TipoEntregaWeb } from "@/lib/entrega";

export { LABEL_TIPO_ENTREGA, type TipoEntregaWeb };

export type DatosClienteWeb = {
  nombre: string;
  telefono: string;
  email: string;
  region: string;
  comuna: string;
  tipoEntrega: TipoEntregaWeb;
  /** Solo si tipoEntrega es "despacho". */
  direccion?: string;
  /** Solo si tipoEntrega es "transporte". */
  empresaTransporte?: string;
  /** Sucursal Bluexpress de destino (tipoEntrega "transporte"). */
  sucursal?: string;
};

const STORAGE_KEY_DATOS_CLIENTE = "vlc-datos-cliente";

/** Recuerda los datos de contacto/entrega en este navegador para no
 * pedirlos de nuevo en la próxima visita — mismo patrón que ya usa el
 * carrito (localStorage, sin backend). */
export function guardarDatosCliente(datos: DatosClienteWeb): void {
  try {
    window.localStorage.setItem(STORAGE_KEY_DATOS_CLIENTE, JSON.stringify(datos));
  } catch {
    // localStorage no disponible: no es crítico, simplemente no se recuerda.
  }
}

export function leerDatosClienteGuardados(): DatosClienteWeb | null {
  try {
    const guardado = window.localStorage.getItem(STORAGE_KEY_DATOS_CLIENTE);
    return guardado ? (JSON.parse(guardado) as DatosClienteWeb) : null;
  } catch {
    return null;
  }
}

/**
 * Código de referencia legible (ej. "VL-260822-1830-K7") para que el
 * cliente y el personal del vivero puedan ubicar este pedido en la
 * conversación de WhatsApp. NO es el número oficial de Pedido del ERP —
 * ese lo asigna crearPedido() recién cuando el personal lo registra ahí.
 */
export function generarReferenciaPedido(): string {
  const ahora = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const fecha = `${pad(ahora.getFullYear() % 100)}${pad(ahora.getMonth() + 1)}${pad(ahora.getDate())}`;
  const hora = `${pad(ahora.getHours())}${pad(ahora.getMinutes())}`;
  const sufijo = Math.random().toString(36).slice(2, 4).toUpperCase();
  return `VL-${fecha}-${hora}-${sufijo}`;
}

const FORMAS_ROSAL = ["Arbustiva baja", "Trepadora", "Medio pie"];
function esRosal(item: ItemCarrito): boolean {
  return FORMAS_ROSAL.includes(item.subcategoria ?? "");
}

function lineaPrecio(item: ItemCarrito, arbustivas: number): string {
  const { precio } = resolverPrecioUnitario(item, item.cantidad, arbustivas);
  if (precio == null) return `${item.cantidad} x A confirmar`;
  // El nombre del tramo (promoción, mayorista) NO va en esta línea: el
  // importador del ERP solo reconoce "N x $P = $T" al final. Se informa en
  // «Observaciones» (ver notaTramos), que el ERP guarda en el pedido.
  return `${item.cantidad} x ${formatCLP(precio)} = ${formatCLP(precio * item.cantidad)}`;
}

/** Nota con los precios especiales aplicados (promoción o mayorista), o null.
 * Va en «Observaciones», que el ERP guarda en el pedido. */
function notaTramos(items: ItemCarrito[], arbustivas: number): string | null {
  const tramos = new Set<string>();
  const promo = promocionActual();
  for (const i of items) {
    const { precio, tramo } = resolverPrecioUnitario(i, i.cantidad, arbustivas);
    if (!tramo || precio == null) continue;
    if (promo && tramo === promo.nombre)
      tramos.add(`${promo.nombre} aplicada: rosales arbustivos bajos a ${formatCLP(precio)} c/u desde ${promo.cantidadMinima} unidades combinando variedades (hasta el ${promo.hasta.split("-").reverse().join("-")})`);
    else tramos.add(`Precio por mayor aplicado en rosales arbustivos bajos: ${tramo} ${formatCLP(precio)} c/u`);
  }
  return tramos.size ? `Observaciones: ${[...tramos].join(". ")}.` : null;
}

/** Totales del pedido según la modalidad de entrega (web, carrito y WhatsApp usan esto). */
export function resumenPedido(items: ItemCarrito[], tipo: TipoEntregaWeb) {
  const arbustivas = totalArbustivas(items);
  const plantas = items.reduce((s, i) => s + i.cantidad, 0);
  const subtotal = items.reduce((s, i) => s + (resolverPrecioUnitario(i, i.cantidad, arbustivas).precio ?? 0) * i.cantidad, 0);
  const embalaje = costoEmbalaje(tipo, plantas);
  const preciosPorConfirmar = items.some((i) => resolverPrecioUnitario(i, i.cantidad, arbustivas).precio == null);
  const grupos = cobraEmbalaje(tipo) ? gruposEmbalaje(plantas) : 0;
  return { arbustivas, plantas, subtotal, embalaje, total: subtotal + embalaje, grupos, preciosPorConfirmar };
}

/** Arma el texto del pedido para enviar por WhatsApp — el cliente nunca
 * tiene que escribirlo a mano. Formato compatible con el importador del ERP
 * (individual y masivo): líneas "N x $P = $T", "Clave: valor" y avisos ℹ️/⚠️
 * que el importador ignora. */
export function construirMensajeWhatsApp(
  items: ItemCarrito[],
  datos: DatosClienteWeb,
  referencia: string,
  catalogoDesactualizado = false
): string {
  const r = resumenPedido(items, datos.tipoEntrega);
  const lineasProductos = items
    .map((i) => `${esRosal(i) ? "🌹" : "🌿"} ${i.nombre}${i.subcategoria ? ` (${i.subcategoria})` : ""} — ${lineaPrecio(i, r.arbustivas)}`)
    .join("\n");

  const entrega = [`Modalidad de entrega: ${LABEL_TIPO_ENTREGA[datos.tipoEntrega]}`];
  if (datos.tipoEntrega === "transporte") {
    entrega.push("Empresa de transporte: Bluexpress");
    if (datos.sucursal) entrega.push(`Sucursal de destino: ${datos.sucursal}`);
  }
  if (datos.tipoEntrega === "despacho" && datos.direccion) entrega.push(`Dirección: ${datos.direccion}`);

  const transporte =
    datos.tipoEntrega === "transporte"
      ? "Despacho: transporte Bluexpress no incluido (se paga a Bluexpress)"
      : datos.tipoEntrega === "despacho"
        ? "Despacho: por cotizar según comuna (no incluido)"
        : null;

  return [
    `🌹 *Nuevo pedido — Vivero Las Colonias* 🌹`,
    `Referencia: #${referencia}`,
    ``,
    `*Datos del cliente*`,
    `Nombre: ${datos.nombre}`,
    `Teléfono: ${formatoTelefono(datos.telefono)}`,
    datos.email ? `Email: ${datos.email}` : null,
    `Región: ${datos.region}`,
    `Comuna: ${datos.comuna}`,
    ``,
    `*Entrega*`,
    ...entrega,
    ``,
    `*Pedido*`,
    lineasProductos,
    ``,
    `Cantidad total de plantas: ${r.plantas}`,
    `Subtotal de productos: ${formatCLP(r.subtotal)}`,
    `Embalaje: ${formatCLP(r.embalaje)}${r.grupos ? ` (${r.grupos} grupo${r.grupos === 1 ? "" : "s"})` : ""}`,
    transporte,
    `*Total a pagar: ${formatCLP(r.total)}*${transporte ? " (transporte aparte)" : ""}`,
    notaTramos(items, r.arbustivas),
    ``,
    `ℹ️ ${notaTipoEntrega(datos.tipoEntrega)}`,
    catalogoDesactualizado ? `⚠️ Precios y disponibilidad en actualización: el vivero los confirmará antes de cualquier pago.` : null,
    TEXTO_MEDIOS_PAGO,
    `⚠️ Pedido preliminar${r.preciosPorConfirmar ? ", con precios por confirmar" : ""}: el vivero confirmará la disponibilidad y coordinará la entrega por WhatsApp. Este mensaje no constituye una compra confirmada.`,
  ]
    .filter((linea) => linea !== null)
    .join("\n");
}

/** Teléfono chileno: 9 dígitos (celular 9XXXXXXXX o fijo con código de área),
 * con o sin +56, espacios o guiones. */
export function telefonoChilenoValido(t: string): boolean {
  let d = t.replace(/\D/g, "");
  if (d.startsWith("56") && d.length === 11) d = d.slice(2);
  return /^[2-9]\d{8}$/.test(d);
}

/** Formato uniforme para el mensaje: +56 9 1234 5678. */
export function formatoTelefono(t: string): string {
  let d = t.replace(/\D/g, "");
  if (d.startsWith("56") && d.length === 11) d = d.slice(2);
  if (!/^\d{9}$/.test(d)) return t.trim();
  return d.startsWith("9") ? `+56 9 ${d.slice(1, 5)} ${d.slice(5)}` : `+56 ${d.slice(0, 1)} ${d.slice(1, 5)} ${d.slice(5)}`;
}

export function correoValido(c: string | undefined): boolean {
  return !c || !c.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c.trim());
}


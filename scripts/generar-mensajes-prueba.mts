// Genera mensajes de WhatsApp REALES (mismo código del carrito) para probar la
// compatibilidad con el importador del ERP. Solo imprime JSON; no envía nada.
// Uso: npx tsx scripts/generar-mensajes-prueba.mts > mensajes.json
import { construirMensajeWhatsApp, resumenPedido, type DatosClienteWeb } from "../lib/pedidoWeb";
import { resolverPrecioUnitario, totalArbustivas } from "../lib/precios";

const P = {
  whisky: { productoId: "caeeebd106f5de811607b1217", slug: "whisky-arbustiva-baja", nombre: "Whisky", subcategoria: "Arbustiva baja", precio: 7500, stock: 0 },
  black: { productoId: "c33df33194958fe5793f2838d", slug: "black-magic-arbustiva-baja", nombre: "Black Magic", subcategoria: "Arbustiva baja", precio: 7000, stock: 0 },
  angelica: { productoId: "cmsnvmm1t001e9e7qzp6bmbp7", slug: "angelica-arbustiva-baja", nombre: "Angélica", subcategoria: "Arbustiva baja", precio: 7000, stock: 0 },
  iceMP: { productoId: "ce45c37cd16705737e83485d4", slug: "iceberg-medio-pie", nombre: "Iceberg", subcategoria: "Medio pie", precio: 10500, stock: 0 },
  lavanda: { productoId: "cmvy18q6z000eukskttai1juw", slug: "lavanda-francesa-bolsa-diametro-18-cm", nombre: "Lavanda Francesa", subcategoria: "Bolsa diámetro 18 cm", precio: 5350, stock: 0 },
};
const it = (p: (typeof P)[keyof typeof P], cantidad: number) => ({ ...p, cantidad });
const base: Omit<DatosClienteWeb, "tipoEntrega"> = { nombre: "Cliente Prueba", telefono: "+56 9 1234 5678", email: "", region: "Región Metropolitana", comuna: "Paine", direccion: "Calle Prueba 123", empresaTransporte: "", sucursal: "Bluexpress Temuco centro" };
const casos = [
  { nombre: "5 arbustivas · Bluexpress", tipo: "transporte", items: [it(P.whisky, 3), it(P.black, 2)] },
  { nombre: "6 arbustivas mezcladas · Bluexpress", tipo: "transporte", items: [it(P.whisky, 3), it(P.black, 3)] },
  { nombre: "7 plantas (6 arbustivas + 1 lavanda) · Bluexpress", tipo: "transporte", items: [it(P.whisky, 3), it(P.angelica, 3), it(P.lavanda, 1)] },
  { nombre: "12 plantas mezcladas · Bluexpress", tipo: "transporte", items: [it(P.whisky, 4), it(P.black, 4), it(P.iceMP, 2), it(P.lavanda, 2)] },
  { nombre: "13 plantas · Bluexpress", tipo: "transporte", items: [it(P.whisky, 5), it(P.black, 4), it(P.iceMP, 2), it(P.lavanda, 2)] },
  { nombre: "6 arbustivas · Retiro presencial", tipo: "retiro", items: [it(P.whisky, 2), it(P.black, 2), it(P.angelica, 2)] },
  { nombre: "7 plantas · Despacho particular", tipo: "despacho", items: [it(P.whisky, 6), it(P.iceMP, 1)] },
  { nombre: "5 arbustivas + medio pie (sin promo) · Retiro", tipo: "retiro", items: [it(P.whisky, 5), it(P.iceMP, 3)] },
] as const;
const salida = casos.map((c, k) => {
  const items = c.items as unknown as Parameters<typeof resumenPedido>[0];
  const datos = { ...base, tipoEntrega: c.tipo } as DatosClienteWeb;
  const arb = totalArbustivas(items);
  return {
    caso: c.nombre,
    tipo: c.tipo,
    resumen: resumenPedido(items, c.tipo),
    precios: Object.fromEntries(items.map((i) => [i.nombre + "|" + i.subcategoria, resolverPrecioUnitario(i, i.cantidad, arb).precio])),
    mensaje: construirMensajeWhatsApp(items, datos, `VL-261202-12${String(k).padStart(2, "0")}-T${k}`),
  };
});
console.log(JSON.stringify(salida));

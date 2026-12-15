import { env } from "cloudflare:workers";
import { cargarCatalogo, frescuraCatalogo } from "@/lib/catalogo";
import { getProductos } from "@/lib/productos";
import { resolverPrecioUnitario, totalArbustivas } from "@/lib/precios";
import { telefonoChilenoValido } from "@/lib/pedidoWeb";
import { costoEmbalaje, type TipoEntregaWeb } from "@/lib/entrega";

// Copia del pedido del carrito para la bandeja «Pedidos web (por revisar)» del
// ERP. El cliente SIEMPRE envía su pedido por WhatsApp; esto es un aviso extra
// para el vivero y nunca bloquea al cliente. En el ERP solo queda «Por
// revisar»: no crea pedido, venta, pago, boleta ni movimiento de stock.
// Activo solo con PEDIDOS_WEB=1 (variable del Worker).
const NO = (estado: number, motivo: string) => Response.json({ ok: false, motivo }, { status: estado, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

export async function POST(req: Request) {
  if ((env as unknown as { PEDIDOS_WEB?: string }).PEDIDOS_WEB !== "1") return NO(404, "desactivado");
  // Solo desde la propia web (navegador en el mismo sitio).
  const origen = req.headers.get("origin");
  if (origen && new URL(origen).host !== new URL(req.url).host) return NO(403, "origen no permitido");
  const texto = await req.text();
  if (texto.length > 20000) return NO(413, "demasiado grande");
  let p: { referencia?: unknown; cliente?: unknown; items?: unknown; mensaje?: unknown };
  try {
    p = JSON.parse(texto);
  } catch {
    return NO(400, "JSON inválido");
  }
  if (!Array.isArray(p.items) || p.items.length === 0 || p.items.length > 60) return NO(422, "líneas inválidas");
  const cli = p.cliente as { telefono?: unknown; nombre?: unknown } | undefined;
  if (!cli || typeof cli.nombre !== "string" || !cli.nombre.trim() || typeof cli.telefono !== "string" || !telefonoChilenoValido(cli.telefono)) {
    return NO(422, "datos del cliente inválidos");
  }

  // Precios y disponibilidad los decide el catálogo vigente, no el navegador.
  await cargarCatalogo();
  const porId = new Map(getProductos().map((x) => [x.id, x]));
  const items = [];
  const lineas = (p.items as { productoId?: unknown; cantidad?: unknown }[]).map((i) => ({
    prod: typeof i?.productoId === "string" ? porId.get(i.productoId) : undefined,
    cantidad: Number(i?.cantidad),
  }));
  for (const l of lineas) {
    if (!l.prod || !l.prod.disponible || !Number.isInteger(l.cantidad) || l.cantidad < 1 || l.cantidad > 5000) return NO(422, "producto no disponible");
  }
  // Igual que el carrito: la promoción y los tramos mayoristas se calculan
  // sobre el TOTAL de arbustivas del pedido (variedades combinadas).
  const arbustivas = totalArbustivas(lineas.map((l) => ({ subcategoria: l.prod!.subcategoria, cantidad: l.cantidad })));
  let total = 0;
  let totalCompleto = true;
  for (const { prod, cantidad } of lineas) {
    const { precio } = resolverPrecioUnitario(prod!, cantidad, arbustivas);
    if (precio == null) totalCompleto = false;
    else total += precio * cantidad;
    items.push({ productoId: prod!.id, cantidad, precio });
  }
  const tipo = (p.cliente as { tipoEntrega?: unknown } | undefined)?.tipoEntrega;
  if (tipo === "retiro" || tipo === "transporte" || tipo === "despacho")
    total += costoEmbalaje(tipo as TipoEntregaWeb, lineas.reduce((s, l) => s + l.cantidad, 0));
  // Protección de ventas: si el catálogo de la web no está al día con el ERP,
  // la bandeja lo marca para revisar precio y disponibilidad antes de confirmar
  // (lo decide el servidor, no el navegador).
  const f = await frescuraCatalogo();
  const fecha = (iso?: string | null) => (iso ? new Date(iso).toLocaleString("es-CL", { timeZone: "America/Santiago" }) : "sin dato");
  const avisoCatalogo = f.alDia ? undefined : `Sin sincronizar desde ${fecha(f.desactualizadoDesde)} (${f.motivo ?? "ERP sin respuesta"}); última revisión correcta: ${fecha(f.revisado)}`;
  const cuerpo = JSON.stringify({ referencia: p.referencia, cliente: p.cliente, items, totalEstimado: totalCompleto ? total : null, mensaje: p.mensaje, ...(avisoCatalogo ? { avisoCatalogo } : {}) });
  // Por la red interna (service binding; host "interno", inalcanzable desde Internet).
  const { CATALOGO_URL: base, ERP } = env as unknown as { CATALOGO_URL?: string; ERP?: Fetcher };
  if (!ERP && !base) return NO(503, "sin ERP");
  const destino = ERP ? "https://interno/api/pedidos-web/recibir" : `${String(base).replace(/\/$/, "")}/api/pedidos-web/recibir`;
  try {
    const init = { method: "POST", body: cuerpo, headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(8000) };
    const res = ERP ? await ERP.fetch(destino, init) : await fetch(destino, init);
    const json = (await res.json().catch(() => ({}))) as { ok?: boolean; duplicado?: boolean; motivo?: string };
    return Response.json({ ok: !!json.ok, duplicado: !!json.duplicado, ...(json.ok ? {} : { motivo: res.status === 422 ? json.motivo : "bandeja no disponible por ahora (el pedido igual llega por WhatsApp)" }) }, { status: res.ok ? 200 : 502, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
  } catch (e) {
    console.error("Pedido web no llegó al ERP:", e instanceof Error ? e.name : "error");
    return NO(502, "ERP no respondió");
  }
}

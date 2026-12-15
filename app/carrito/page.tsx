"use client";

import { useEffect, useRef, useState } from "react";
import Container from "@/app/components/ui/Container";
import { Button, LinkButton } from "@/app/components/ui/Button";
import { useCarrito, type CambioCarrito } from "@/app/components/carrito/CarritoContext";
import DatosClienteForm from "@/app/components/carrito/DatosClienteForm";
import { AvisoDisponibilidad } from "@/app/components/producto/Disponibilidad";
import { formatCLP } from "@/lib/format";
import { LIMITAR_POR_STOCK } from "@/lib/config";
import { resolverPrecioUnitario, totalArbustivas } from "@/lib/precios";
import { abrirWhatsApp, linkWhatsApp } from "@/lib/whatsapp";
import {
  construirMensajeWhatsApp,
  generarReferenciaPedido,
  leerDatosClienteGuardados,
  type DatosClienteWeb,
} from "@/lib/pedidoWeb";

type Paso = "carrito" | "datos" | "confirmado";

const nombreLinea = (i: { nombre: string; subcategoria: string | null }) => (i.subcategoria ? `${i.nombre} (${i.subcategoria})` : i.nombre);

export default function CarritoPage() {
  const { items, actualizarCantidad, quitarItem, totalEstimado, vaciar, revalidar, ultimaValidacion, catalogoAlDia } = useCarrito();
  const [paso, setPaso] = useState<Paso>("carrito");
  // Antes de pedir los datos (y, si pasó un rato, antes de enviar) se
  // revalidan precios y disponibilidad con el catálogo vigente del ERP.
  const [cambios, setCambios] = useState<CambioCarrito[]>([]);
  const [validando, setValidando] = useState(false);

  async function continuarADatos() {
    setValidando(true);
    const c = await revalidar();
    setValidando(false);
    if (c && c.length) {
      setCambios(c);
      return; // el cliente revisa el carrito actualizado y vuelve a presionar
    }
    setCambios([]);
    setPaso("datos");
  }
  const [datosGuardados, setDatosGuardados] = useState<DatosClienteWeb | null>(null);
  const [referencia, setReferencia] = useState<string | null>(null);

  useEffect(() => {
    setDatosGuardados(leerDatosClienteGuardados());
  }, []);

  // Evita pedidos duplicados por doble toque: un solo envío a la vez.
  const enviando = useRef(false);

  async function enviarPedido(datos: DatosClienteWeb) {
    if (enviando.current) return;
    enviando.current = true;
    let enviado = false;
    try {
      enviado = await enviarPedidoUnaVez(datos);
    } finally {
      // Si se envió, queda bloqueado (la pantalla pasa a «confirmado»); si no
      // (cambios de precio o error), se puede volver a intentar.
      if (!enviado) enviando.current = false;
    }
  }

  async function enviarPedidoUnaVez(datos: DatosClienteWeb): Promise<boolean> {
    let esperado = false;
    if (Date.now() - ultimaValidacion() > 2 * 60_000) {
      // Pasó tiempo desde la última revisión: se vuelve a validar.
      esperado = true;
      const c = await revalidar();
      if (c && c.length) {
        setCambios(c);
        setPaso("carrito");
        return false;
      }
    }
    const ref = generarReferenciaPedido();
    const mensaje = construirMensajeWhatsApp(items, datos, ref, !catalogoAlDia);
    // Copia para la bandeja «Por revisar» del vivero (no bloquea: si falla, el
    // pedido igual va por WhatsApp). sendBeacon sobrevive al cambio de página.
    try {
      const copia = JSON.stringify({
        referencia: `#${ref}`,
        cliente: datos,
        items: items.map((i) => ({ productoId: i.productoId, cantidad: i.cantidad })),
        mensaje,
      });
      navigator.sendBeacon?.("/api/pedidos-web", new Blob([copia], { type: "application/json" }));
    } catch {
      // sin copia: el vivero recibe el pedido igual por WhatsApp
    }
    // Tras una espera, Safari (iPhone) bloquea ventanas nuevas: se abre en la misma pestaña.
    if (esperado) window.location.href = linkWhatsApp(mensaje);
    else abrirWhatsApp(mensaje);
    setReferencia(ref);
    setPaso("confirmado");
    vaciar();
    return true;
  }

  // Protección de ventas: si la web no pudo confirmar sus datos con el ERP, el
  // catálogo sigue visible y el pedido se puede enviar, pero se avisa que el
  // vivero confirmará precio y disponibilidad (nada se cobra desde la web).
  const avisoCatalogo = !catalogoAlDia && (
    <div role="status" className="mb-6 rounded-2xl border border-[var(--color-border)] bg-[var(--color-cream-100)] p-4 text-sm text-[var(--color-forest-dark)]">
      <p className="font-medium">Estamos actualizando precios y disponibilidad.</p>
      <p className="mt-1">Puedes enviar tu pedido igual: te confirmaremos por WhatsApp el precio y la disponibilidad de cada planta antes de cualquier pago.</p>
    </div>
  );

  const avisoCambios = cambios.length > 0 && (
    <div role="status" className="mb-6 rounded-2xl border border-[var(--color-border)] bg-[var(--color-cream-100)] p-4 text-sm text-[var(--color-forest-dark)]">
      <p className="font-medium">Actualizamos tu carrito con los precios y la disponibilidad vigentes:</p>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        {cambios.map((c, i) => (
          <li key={i}>
            {c.tipo === "no-disponible"
              ? `${c.nombre}: ya no está disponible y se quitó del carrito.`
              : c.tipo === "precio"
                ? `${c.nombre}: precio actualizado de ${c.antes === null ? "a consultar" : formatCLP(c.antes)} a ${c.ahora === null ? "a consultar" : formatCLP(c.ahora)}.`
                : "Se actualizaron los precios por mayor."}
          </li>
        ))}
      </ul>
      {items.length > 0 && (
        <p className="mt-2">Revisa el total y vuelve a presionar el botón para continuar.</p>
      )}
    </div>
  );

  if (paso === "confirmado") {
    return (
      <Container className="py-24 text-center">
        <h1 className="text-3xl font-medium text-[var(--color-forest-dark)]">
          Tu pedido fue enviado por WhatsApp
        </h1>
        <p className="mx-auto mt-3 max-w-md text-[var(--color-ink-soft)]">
          Referencia <span className="font-medium text-[var(--color-forest-dark)]">#{referencia}</span>. En
          breve te contactaremos para confirmar disponibilidad, precio final y forma de despacho. Este
          mensaje todavía no es una compra confirmada.
        </p>
        <LinkButton href="/rosales" className="mt-8">
          Seguir viendo rosales
        </LinkButton>
      </Container>
    );
  }

  if (items.length === 0) {
    return (
      <Container className="py-24 text-center">
        <div className="mx-auto max-w-xl text-left">{avisoCambios}{avisoCatalogo}</div>
        <h1 className="text-3xl font-medium text-[var(--color-forest-dark)]">Tu carrito está vacío</h1>
        <p className="mt-3 text-[var(--color-ink-soft)]">Aún no has agregado rosales ni plantas.</p>
        <LinkButton href="/rosales" className="mt-8">
          Ver rosales
        </LinkButton>
      </Container>
    );
  }

  return (
    <div className="py-16 md:py-20">
      <Container className="max-w-3xl">
        <h1 className="mb-8 text-3xl font-medium text-[var(--color-forest-dark)]">Tu carrito</h1>

        {paso === "carrito" && (
          <>
            {avisoCambios}
            {avisoCatalogo}
            <ul className="divide-y divide-[var(--color-border)] rounded-2xl border border-[var(--color-border)] bg-[var(--color-cream-50)]">
              {items.map((item) => {
                const enMaximo = LIMITAR_POR_STOCK && item.cantidad >= item.stock;
                const { precio: precioUnitario, tramo } = resolverPrecioUnitario(item, item.cantidad, totalArbustivas(items));
                return (
                  <li key={item.productoId} className="flex items-center gap-4 p-5">
                    <div className="min-w-0 flex-1">
                      <p className="font-[var(--font-heading)] text-[var(--color-forest-dark)]">
                        {item.nombre}
                      </p>
                      {item.subcategoria && (
                        <p className="text-xs text-[var(--color-ink-soft)]">{item.subcategoria}</p>
                      )}
                      <p className="mt-1 text-sm text-[var(--color-ink)]">
                        {tramo && item.precio != null && precioUnitario != null && precioUnitario < item.precio && (
                          <s className="mr-1 text-[var(--color-ink-soft)]">{formatCLP(item.precio)}</s>
                        )}
                        {precioUnitario != null ? `${formatCLP(precioUnitario)} c/u` : "Consultar precio"}
                        {tramo && (
                          <span className="ml-2 inline-flex items-center rounded-full bg-[var(--color-cream-200)] px-2 py-0.5 text-xs font-medium text-[var(--color-forest-dark)]">
                            {tramo}
                          </span>
                        )}
                      </p>
                      {precioUnitario != null && (
                        <p className="mt-0.5 text-xs text-[var(--color-ink-soft)]">
                          Subtotal: {formatCLP(precioUnitario * item.cantidad)}
                        </p>
                      )}
                      {LIMITAR_POR_STOCK && item.stock <= 5 && (
                        <p className="mt-0.5 text-xs text-[var(--color-earth-text)]">
                          Quedan {item.stock} disponible{item.stock === 1 ? "" : "s"}.
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <div className="flex items-center rounded-full border border-[var(--color-border)]" role="group" aria-label={`Cantidad de ${nombreLinea(item)}`}>
                        <button
                          type="button"
                          className="flex h-11 w-11 items-center justify-center rounded-full text-lg text-[var(--color-forest-dark)] hover:bg-[var(--color-cream-200)] disabled:opacity-40"
                          onClick={() => actualizarCantidad(item.productoId, item.cantidad - 1)}
                          disabled={item.cantidad <= 1}
                          aria-label={`Restar una unidad de ${nombreLinea(item)}`}
                        >
                          −
                        </button>
                        <span className="min-w-8 text-center text-base tabular-nums" aria-live="polite" aria-atomic="true">
                          <span className="sr-only">Cantidad: </span>
                          {item.cantidad}
                        </span>
                        <button
                          type="button"
                          className="flex h-11 w-11 items-center justify-center rounded-full text-lg text-[var(--color-forest-dark)] hover:bg-[var(--color-cream-200)] disabled:opacity-40"
                          onClick={() => actualizarCantidad(item.productoId, item.cantidad + 1)}
                          disabled={enMaximo}
                          aria-label={`Sumar una unidad de ${nombreLinea(item)}`}
                        >
                          +
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => quitarItem(item.productoId)}
                        className="min-h-11 px-2 text-sm text-[var(--color-earth-text)] underline-offset-2 hover:underline"
                        aria-label={`Quitar ${nombreLinea(item)} del carrito`}
                      >
                        Quitar
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="mt-8 flex items-center justify-between border-t border-[var(--color-border)] pt-6">
              <span className="text-[var(--color-ink-soft)]">
                Subtotal de productos
                <span className="block text-xs">Embalaje y transporte según la modalidad de entrega (siguiente paso).</span>
              </span>
              <span className="text-2xl font-medium text-[var(--color-forest-dark)]">
                {formatCLP(totalEstimado)}
              </span>
            </div>

            <div className="mt-6 space-y-3">
              <Button onClick={continuarADatos} disabled={validando} className="w-full">
                {validando ? "Revisando precios y disponibilidad…" : "Continuar con mis datos"}
              </Button>
              <p className="text-center text-xs text-[var(--color-ink-soft)]">
                No hay pago en línea. Completas tus datos de entrega y te contactamos por WhatsApp para
                confirmar tu pedido.
              </p>
              <AvisoDisponibilidad className="text-center" />
            </div>
          </>
        )}

        {paso === "datos" && avisoCatalogo}
        {paso === "datos" && (
          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-cream-50)] p-6">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="font-[var(--font-heading)] text-xl text-[var(--color-forest-dark)]">
                Tus datos
              </h2>
              <button
                type="button"
                onClick={() => setPaso("carrito")}
                className="text-sm text-[var(--color-ink-soft)] hover:underline"
              >
                Volver al carrito
              </button>
            </div>
            <DatosClienteForm valorInicial={datosGuardados} onCompletado={enviarPedido} items={items} />
          </div>
        )}
      </Container>
    </div>
  );
}

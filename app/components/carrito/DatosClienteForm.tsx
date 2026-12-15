"use client";

import { useState } from "react";
import { Button } from "@/app/components/ui/Button";
import { comunaOficial, comunasDeRegion, REGIONES, regionPorComuna } from "@/lib/comunas";
import {
  guardarDatosCliente,
  LABEL_TIPO_ENTREGA,
  correoValido,
  resumenPedido,
  telefonoChilenoValido,
  type DatosClienteWeb,
  type TipoEntregaWeb,
} from "@/lib/pedidoWeb";
import { embalajeVigente, notaTipoEntrega } from "@/lib/entrega";
import { POLITICAS_VISIBLES } from "@/lib/politicasConfig";
import { TEXTO_IMPUESTOS, TEXTO_MEDIOS_PAGO } from "@/lib/config";
import { formatCLP } from "@/lib/format";
import type { ItemCarrito } from "@/app/components/carrito/CarritoContext";

const CAMPO =
  "w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-cream-50)] px-4 py-2.5 text-base md:text-sm outline-none focus:border-[var(--color-forest)]";
const LABEL = "mb-1.5 block text-sm text-[var(--color-ink-soft)]";

const VACIO: DatosClienteWeb = {
  nombre: "",
  telefono: "",
  email: "",
  region: "",
  comuna: "",
  tipoEntrega: "retiro",
  direccion: "",
  empresaTransporte: "",
  sucursal: "",
};

// Datos de contacto y entrega antes de enviar el pedido por WhatsApp. Sigue
// el mismo patrón que ContactoForm (formulario simple, sin backend propio),
// pero acá los datos se guardan en localStorage para no pedirlos de nuevo
// la próxima vez que la persona compre.
export default function DatosClienteForm({
  valorInicial,
  onCompletado,
  items,
}: {
  valorInicial: DatosClienteWeb | null;
  onCompletado: (datos: DatosClienteWeb) => void;
  /** Para mostrar embalaje y total según la modalidad elegida. */
  items: ItemCarrito[];
}) {
  // Datos guardados de compras anteriores: se ajustan a la lista oficial de
  // regiones y comunas (antes eran texto libre).
  const [datos, setDatos] = useState<DatosClienteWeb>(() => {
    const d = valorInicial ?? VACIO;
    const comuna = comunaOficial(d.comuna) ?? "";
    const region = REGIONES.includes(d.region) ? d.region : (regionPorComuna(comuna) ?? "");
    return { ...d, region, comuna: comuna && regionPorComuna(comuna) === region ? comuna : "" };
  });
  const comunas = comunasDeRegion(datos.region);

  function actualizarRegion(region: string) {
    setDatos((prev) => ({ ...prev, region, comuna: regionPorComuna(prev.comuna) === region ? prev.comuna : "" }));
  }

  const telefonoOk = telefonoChilenoValido(datos.telefono);
  const correoOk = correoValido(datos.email);
  const faltan = [
    !datos.nombre.trim() && "nombre",
    !telefonoOk && "teléfono válido",
    !correoOk && "correo válido",
    !datos.region && "región",
    !datos.comuna.trim() && "comuna",
    datos.tipoEntrega === "despacho" && !datos.direccion?.trim() && "dirección de entrega",
    datos.tipoEntrega === "transporte" && !datos.sucursal?.trim() && "sucursal de Bluexpress",
  ].filter(Boolean) as string[];
  const puedeContinuar = faltan.length === 0;
  const [tocado, setTocado] = useState<Record<string, boolean>>({});
  const marcar = (campo: string) => () => setTocado((t) => ({ ...t, [campo]: true }));
  const r = resumenPedido(items, datos.tipoEntrega);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!puedeContinuar) return;
    guardarDatosCliente(datos);
    onCompletado(datos);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" autoComplete="on">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className={LABEL} htmlFor="nombre">
            Nombre completo
          </label>
          <input
            id="nombre"
            name="name"
            required
            autoComplete="name"
            autoCapitalize="words"
            enterKeyHint="next"
            value={datos.nombre}
            onChange={(e) => setDatos({ ...datos, nombre: e.target.value })}
            className={CAMPO}
            placeholder="Tu nombre"
          />
        </div>
        <div>
          <label className={LABEL} htmlFor="telefono">
            Teléfono
          </label>
          <input
            id="telefono"
            name="tel"
            type="tel"
            required
            inputMode="tel"
            autoComplete="tel"
            enterKeyHint="next"
            value={datos.telefono}
            onChange={(e) => setDatos({ ...datos, telefono: e.target.value })}
            onBlur={marcar("telefono")}
            aria-invalid={tocado.telefono && !telefonoOk}
            aria-describedby={tocado.telefono && !telefonoOk ? "telefono-error" : undefined}
            className={CAMPO}
            placeholder="+56 9 1234 5678"
          />
          {tocado.telefono && !telefonoOk && (
            <p id="telefono-error" className="mt-1 text-xs text-[#9a3b2e]">Ingresa un teléfono chileno de 9 dígitos, por ejemplo +56 9 1234 5678.</p>
          )}
        </div>
        <div>
          <label className={LABEL} htmlFor="email">
            Correo (opcional)
          </label>
          <input
            id="email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="next"
            value={datos.email}
            onChange={(e) => setDatos({ ...datos, email: e.target.value })}
            onBlur={marcar("email")}
            aria-invalid={tocado.email && !correoOk}
            className={CAMPO}
          />
        </div>
        <div>
          <label className={LABEL} htmlFor="region">
            Región
          </label>
          <select
            id="region"
            name="address-level1"
            required
            autoComplete="address-level1"
            value={datos.region}
            onChange={(e) => actualizarRegion(e.target.value)}
            className={CAMPO}
          >
            <option value="">Elige tu región</option>
            {REGIONES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={LABEL} htmlFor="comuna">
            Comuna
          </label>
          <select
            id="comuna"
            name="address-level2"
            required
            autoComplete="address-level2"
            disabled={!datos.region}
            value={datos.comuna}
            onChange={(e) => setDatos({ ...datos, comuna: e.target.value })}
            className={`${CAMPO} disabled:opacity-60`}
          >
            <option value="">{datos.region ? "Elige tu comuna" : "Primero elige la región"}</option>
            {comunas.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={LABEL} htmlFor="tipoEntrega">
            Tipo de entrega
          </label>
          <select
            id="tipoEntrega"
            value={datos.tipoEntrega}
            onChange={(e) => setDatos({ ...datos, tipoEntrega: e.target.value as TipoEntregaWeb })}
            className={CAMPO}
          >
            {(Object.keys(LABEL_TIPO_ENTREGA) as TipoEntregaWeb[]).map((valor) => (
              <option key={valor} value={valor}>
                {LABEL_TIPO_ENTREGA[valor]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {datos.tipoEntrega === "despacho" && (
        <div>
          <label className={LABEL} htmlFor="direccion">
            Dirección de despacho
          </label>
          <input
            id="direccion"
            name="street-address"
            required
            autoComplete="street-address"
            enterKeyHint="done"
            value={datos.direccion}
            onChange={(e) => setDatos({ ...datos, direccion: e.target.value })}
            className={CAMPO}
            placeholder="Calle, número, depto/casa"
          />
        </div>
      )}

      {datos.tipoEntrega === "transporte" && (
        <div>
          <label className={LABEL} htmlFor="sucursalTransporte">
            Sucursal Bluexpress de destino
          </label>
          <input
            id="sucursalTransporte"
            required
            autoComplete="off"
            enterKeyHint="done"
            value={datos.sucursal}
            onChange={(e) => setDatos({ ...datos, sucursal: e.target.value })}
            className={CAMPO}
            placeholder="Ciudad y sucursal de Bluexpress"
          />
        </div>
      )}

      <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-cream-100)] p-4 text-sm text-[var(--color-ink)]">
        <p className="text-[var(--color-ink-soft)]">{notaTipoEntrega(datos.tipoEntrega)}</p>
        <dl className="mt-3 space-y-1">
          <div className="flex justify-between"><dt>Plantas</dt><dd>{r.plantas}</dd></div>
          <div className="flex justify-between"><dt>Subtotal de productos</dt><dd>{formatCLP(r.subtotal)}</dd></div>
          <div className="flex justify-between">
            <dt>Embalaje{r.grupos ? ` (${r.grupos} × ${formatCLP(embalajeVigente().precioPorGrupo)})` : ""}</dt>
            <dd>{formatCLP(r.embalaje)}</dd>
          </div>
          {datos.tipoEntrega !== "retiro" && (
            <div className="flex justify-between text-[var(--color-ink-soft)]">
              <dt>Transporte</dt>
              <dd>{datos.tipoEntrega === "transporte" ? "Se paga a Bluexpress" : "Por cotizar"}</dd>
            </div>
          )}
          <div className="flex justify-between border-t border-[var(--color-border)] pt-2 font-medium text-[var(--color-forest-dark)]">
            <dt>Total a pagar{datos.tipoEntrega !== "retiro" ? " (sin transporte)" : ""}</dt>
            <dd>{formatCLP(r.total)}</dd>
          </div>
        </dl>
        {TEXTO_IMPUESTOS && <p className="mt-2 text-xs text-[var(--color-ink-soft)]">{TEXTO_IMPUESTOS}</p>}
        <p className="mt-3 border-t border-[var(--color-border)] pt-3 text-xs text-[var(--color-ink-soft)]">{TEXTO_MEDIOS_PAGO}</p>
      </div>

      {POLITICAS_VISIBLES && (
      <p className="text-center text-xs text-[var(--color-ink-soft)]">
        Antes de enviar, revisa nuestros{" "}
        <a href="/politicas" target="_blank" rel="noopener" className="underline underline-offset-4 hover:text-[var(--color-forest)]">
          Términos, envíos y garantías
        </a>
        .
      </p>
      )}

      {!puedeContinuar && (
        <p className="text-center text-xs text-[var(--color-ink-soft)]" aria-live="polite">
          Para continuar, completa: {faltan.join(", ")}.
        </p>
      )}
      <Button type="submit" disabled={!puedeContinuar} className="w-full disabled:opacity-50">
        Continuar
      </Button>
    </form>
  );
}

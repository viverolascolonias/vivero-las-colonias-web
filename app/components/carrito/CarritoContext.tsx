"use client";

// Carrito preparado a nivel de UI/estado únicamente. No hay checkout ni
// pago real todavía -- eso es una etapa posterior, explícitamente fuera de
// alcance por ahora. Persiste en localStorage solo para que la revisión
// visual se sienta completa (agregar, cambiar cantidad, quitar).

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { LIMITAR_POR_STOCK } from "@/lib/config";
import { establecerPreciosMayoristas, resolverPrecioUnitario, totalArbustivas, type PreciosMayoristas } from "@/lib/precios";
import { establecerEmbalaje, type ConfigEmbalaje } from "@/lib/entrega";

/** Datos vigentes del catálogo que el servidor entrega al carrito (antes se
 * leían del JSON incluido; ahora el catálogo viene del ERP y puede cambiar
 * sin volver a publicar la web):
 *  - preciosVigentes: precio actual de cada producto, para que un ítem
 *    guardado antes de un cambio de precios se cobre al precio actual.
 *  - solicitables: productos publicados y no agotados; un ítem guardado que
 *    ya no cumple esto se quita del carrito al cargarlo. */
export type CatalogoCarrito = {
  preciosVigentes: Record<string, number | null>;
  solicitables: string[];
  preciosMayoristas: PreciosMayoristas;
  /** Tarifa de embalaje del ERP (ausente en versiones antiguas → por defecto). */
  embalaje?: ConfigEmbalaje;
  /** Solo en /api/carrito: false = la web no está al día con el ERP. */
  frescura?: { alDia: boolean; revisado: string | null };
};

/** Mientras LIMITAR_POR_STOCK esté apagado, ningún producto activo del
 * catálogo queda bloqueado por su stock real (todavía no cargado en el
 * ERP) -- el campo `stock` se sigue guardando y usando tal cual apenas se
 * active el límite, sin tocar este archivo de nuevo. */
function topeCantidad(stock: number): number {
  return LIMITAR_POR_STOCK ? stock : Infinity;
}

export type ItemCarrito = {
  productoId: string;
  slug: string;
  nombre: string;
  subcategoria: string | null;
  precio: number | null;
  /** Stock real del ERP al momento de agregarlo — nunca se permite superarlo
   * en el carrito. No se descuenta nada real acá, es solo un tope de UI. */
  stock: number;
  cantidad: number;
};

/** Un ajuste hecho al revalidar el carrito contra el catálogo vigente. */
export type CambioCarrito =
  | { tipo: "precio"; nombre: string; antes: number | null; ahora: number | null }
  | { tipo: "no-disponible"; nombre: string }
  | { tipo: "mayoristas" };

type CarritoContextValue = {
  items: ItemCarrito[];
  agregarItem: (item: Omit<ItemCarrito, "cantidad">, cantidad?: number) => void;
  actualizarCantidad: (productoId: string, cantidad: number) => void;
  quitarItem: (productoId: string) => void;
  vaciar: () => void;
  cantidadTotal: number;
  totalEstimado: number;
  /** Consulta precios y disponibilidad vigentes y ajusta el carrito. Devuelve
   * los cambios aplicados ([] si no hubo) o null si no se pudo consultar. */
  revalidar: () => Promise<CambioCarrito[] | null>;
  /** Momento (ms) de la última revalidación exitosa. */
  ultimaValidacion: () => number;
  /** false si en la última revalidación el catálogo no estaba al día con el ERP. */
  catalogoAlDia: boolean;
};

const CarritoContext = createContext<CarritoContextValue | null>(null);

const STORAGE_KEY = "vlc-carrito";

export function CarritoProvider({ children, catalogo }: { children: React.ReactNode; catalogo: CatalogoCarrito }) {
  // El catálogo del servidor puede refrescarse con revalidar() sin recargar la página.
  const [vigente, setVigente] = useState<CatalogoCarrito>(catalogo);
  establecerPreciosMayoristas(vigente.preciosMayoristas);
  establecerEmbalaje(vigente.embalaje);
  const PRECIO_VIGENTE = useMemo(() => new Map(Object.entries(vigente.preciosVigentes)), [vigente.preciosVigentes]);
  const SOLICITABLES = useMemo(() => new Set(vigente.solicitables), [vigente.solicitables]);
  const [items, setItems] = useState<ItemCarrito[]>([]);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const validado = useRef(0);
  const [hidratado, setHidratado] = useState(false);

  useEffect(() => {
    try {
      const guardado = window.localStorage.getItem(STORAGE_KEY);
      if (guardado) {
        const guardados = JSON.parse(guardado) as ItemCarrito[];
        setItems(
          guardados.filter((i) => SOLICITABLES.has(i.productoId)).map((i) => (PRECIO_VIGENTE.has(i.productoId) ? { ...i, precio: PRECIO_VIGENTE.get(i.productoId)! } : i))
        );
      }
    } catch {
      // localStorage no disponible o corrupto: seguimos con carrito vacío.
    }
    setHidratado(true);
  }, []);

  useEffect(() => {
    if (!hidratado) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }, [items, hidratado]);

  function agregarItem(item: Omit<ItemCarrito, "cantidad">, cantidad = 1) {
    if (!SOLICITABLES.has(item.productoId)) return;
    setItems((prev) => {
      const existe = prev.find((i) => i.productoId === item.productoId);
      if (existe) {
        const nuevaCantidad = Math.min(topeCantidad(existe.stock), existe.cantidad + cantidad);
        return prev.map((i) => (i.productoId === item.productoId ? { ...i, cantidad: nuevaCantidad } : i));
      }
      return [...prev, { ...item, cantidad: Math.min(topeCantidad(item.stock), Math.max(1, cantidad)) }];
    });
  }

  function actualizarCantidad(productoId: string, cantidad: number) {
    setItems((prev) =>
      prev.map((i) =>
        i.productoId === productoId ? { ...i, cantidad: Math.min(topeCantidad(i.stock), Math.max(1, cantidad)) } : i
      )
    );
  }

  function quitarItem(productoId: string) {
    setItems((prev) => prev.filter((i) => i.productoId !== productoId));
  }

  function vaciar() {
    setItems([]);
  }

  async function revalidar(): Promise<CambioCarrito[] | null> {
    let nuevo: CatalogoCarrito;
    try {
      const r = await fetch("/api/carrito", { cache: "no-store" });
      if (!r.ok) return null;
      nuevo = (await r.json()) as CatalogoCarrito;
      if (!nuevo || typeof nuevo.preciosVigentes !== "object" || !Array.isArray(nuevo.solicitables)) return null;
    } catch {
      return null;
    }
    const precios = new Map(Object.entries(nuevo.preciosVigentes));
    const solicitables = new Set(nuevo.solicitables);
    const cambios: CambioCarrito[] = [];
    const ajustados: ItemCarrito[] = [];
    for (const i of itemsRef.current) {
      if (!solicitables.has(i.productoId)) {
        cambios.push({ tipo: "no-disponible", nombre: nombreItem(i) });
        continue;
      }
      const ahora = precios.has(i.productoId) ? precios.get(i.productoId)! : i.precio;
      if (ahora !== i.precio) cambios.push({ tipo: "precio", nombre: nombreItem(i), antes: i.precio, ahora });
      ajustados.push({ ...i, precio: ahora });
    }
    const m0 = vigente.preciosMayoristas, m1 = nuevo.preciosMayoristas;
    const hayArbustivaBaja = ajustados.some((i) => i.subcategoria === "Arbustiva baja");
    if (hayArbustivaBaja && JSON.stringify(m0) !== JSON.stringify(m1)) cambios.push({ tipo: "mayoristas" });
    establecerPreciosMayoristas(nuevo.preciosMayoristas);
    establecerEmbalaje(nuevo.embalaje);
    setVigente(nuevo);
    if (cambios.length) setItems(ajustados);
    validado.current = Date.now();
    return cambios;
  }

  const cantidadTotal = useMemo(() => items.reduce((acc, i) => acc + i.cantidad, 0), [items]);
  const totalEstimado = useMemo(
    () =>
      items.reduce((acc, i) => acc + (resolverPrecioUnitario(i, i.cantidad, totalArbustivas(items)).precio ?? 0) * i.cantidad, 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `vigente` cambia los precios mayoristas
    [items, vigente]
  );

  return (
    <CarritoContext.Provider
      value={{
        items,
        agregarItem,
        actualizarCantidad,
        quitarItem,
        vaciar,
        cantidadTotal,
        totalEstimado,
        revalidar,
        catalogoAlDia: vigente.frescura?.alDia !== false,
        ultimaValidacion: () => validado.current,
      }}
    >
      {children}
    </CarritoContext.Provider>
  );
}

function nombreItem(i: ItemCarrito): string {
  return i.subcategoria ? `${i.nombre} (${i.subcategoria})` : i.nombre;
}

export function useCarrito() {
  const ctx = useContext(CarritoContext);
  if (!ctx) throw new Error("useCarrito debe usarse dentro de <CarritoProvider>.");
  return ctx;
}

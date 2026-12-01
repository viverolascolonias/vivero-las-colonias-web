"use client";

// Carrito preparado a nivel de UI/estado únicamente. No hay checkout ni
// pago real todavía -- eso es una etapa posterior, explícitamente fuera de
// alcance por ahora. Persiste en localStorage solo para que la revisión
// visual se sienta completa (agregar, cambiar cantidad, quitar).

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { LIMITAR_POR_STOCK } from "@/lib/config";
import { resolverPrecioUnitario, totalArbustivas } from "@/lib/precios";
import { getProductos } from "@/lib/productos";

/** Precio vigente de cada producto según el catálogo publicado. Se usa al
 * leer un carrito guardado en el navegador, para que un ítem agregado
 * antes de un cambio de precios se muestre y se cobre al precio actual. */
const PRECIO_VIGENTE = new Map(getProductos().map((p) => [p.id, p.precio] as const));

/** Productos que hoy se pueden solicitar: publicados y no marcados como
 * agotados. Un ítem guardado en el navegador que ya no cumple esto (se
 * agotó o se despublicó) se quita del carrito al cargarlo, para que nunca
 * llegue en un pedido como si estuviera disponible. */
const SOLICITABLES = new Set(getProductos().filter((p) => p.disponible).map((p) => p.id));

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

type CarritoContextValue = {
  items: ItemCarrito[];
  agregarItem: (item: Omit<ItemCarrito, "cantidad">, cantidad?: number) => void;
  actualizarCantidad: (productoId: string, cantidad: number) => void;
  quitarItem: (productoId: string) => void;
  vaciar: () => void;
  cantidadTotal: number;
  totalEstimado: number;
};

const CarritoContext = createContext<CarritoContextValue | null>(null);

const STORAGE_KEY = "vlc-carrito";

export function CarritoProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ItemCarrito[]>([]);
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

  const cantidadTotal = useMemo(() => items.reduce((acc, i) => acc + i.cantidad, 0), [items]);
  const totalEstimado = useMemo(
    () =>
      items.reduce((acc, i) => acc + (resolverPrecioUnitario(i, i.cantidad, totalArbustivas(items)).precio ?? 0) * i.cantidad, 0),
    [items]
  );

  return (
    <CarritoContext.Provider
      value={{ items, agregarItem, actualizarCantidad, quitarItem, vaciar, cantidadTotal, totalEstimado }}
    >
      {children}
    </CarritoContext.Provider>
  );
}

export function useCarrito() {
  const ctx = useContext(CarritoContext);
  if (!ctx) throw new Error("useCarrito debe usarse dentro de <CarritoProvider>.");
  return ctx;
}

"use client";

// Catálogo con buscador y filtros combinables (color, precio, forma,
// disponibilidad). Todo ocurre en el navegador sobre el catálogo que ya trae la
// página (mismos datos del ERP): sin servicios externos ni solicitudes extra.
// Los filtros quedan en la URL (?q=…&color=…&precio=…&disponibilidad=…) para
// compartir o volver atrás; la página servida (la que indexa Google) es la
// lista completa sin filtrar.
import { useEffect, useMemo, useState } from "react";
import type { Producto } from "@/lib/types";
import ProductoCard from "./ProductoCard";
import { aplicarFiltros, buscarProductos, coloresDisponibles, RANGOS_PRECIO, type Filtros } from "@/lib/busqueda";

export type ItemCatalogo = { producto: Producto; imagen: string | null };

const CLAVES: (keyof Filtros)[] = ["q", "color", "precio", "disponibilidad", "forma"];

function leerUrl(): Filtros {
  if (typeof window === "undefined") return {};
  const sp = new URLSearchParams(window.location.search);
  const f: Filtros = {};
  for (const k of CLAVES) {
    const v = sp.get(k);
    if (v) f[k] = v.slice(0, 80);
  }
  return f;
}

function escribirUrl(f: Filtros) {
  const sp = new URLSearchParams(window.location.search);
  for (const k of CLAVES) {
    if (f[k]) sp.set(k, f[k]!);
    else sp.delete(k);
  }
  const qs = sp.toString();
  window.history.replaceState(window.history.state, "", `${window.location.pathname}${qs ? `?${qs}` : ""}`);
}

const SELECT =
  "h-11 w-full rounded-full border border-[var(--color-border)] bg-[var(--color-cream-50)] px-4 text-base md:text-sm text-[var(--color-ink)] outline-none focus:border-[var(--color-forest)]";

export default function CatalogoBuscable({
  items,
  filtrosIniciales = {},
  mostrarForma = false,
  etiquetaBusqueda = "Buscar por nombre, color o tipo",
  autoFoco = false,
}: {
  items: ItemCatalogo[];
  /** Filtros que ya venían en la URL al servir la página (p. ej. /buscar?q=…). */
  filtrosIniciales?: Filtros;
  /** Mostrar el filtro por forma de cultivo (solo donde hay varias formas). */
  mostrarForma?: boolean;
  etiquetaBusqueda?: string;
  autoFoco?: boolean;
}) {
  const [f, setF] = useState<Filtros>(filtrosIniciales);
  const [texto, setTexto] = useState(filtrosIniciales.q ?? "");

  // Filtros guardados en la URL (al volver atrás o abrir un enlace compartido).
  useEffect(() => {
    const desdeUrl = leerUrl();
    if (CLAVES.some((k) => desdeUrl[k])) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sincroniza con la URL una sola vez al cargar
      setF(desdeUrl);
      setTexto(desdeUrl.q ?? "");
    }
  }, []);

  // La búsqueda se aplica con una pequeña pausa mientras se escribe.
  useEffect(() => {
    const t = setTimeout(() => {
      setF((prev) => {
        const q = texto.trim() || undefined;
        if (prev.q === q) return prev;
        const nuevo = { ...prev, q };
        escribirUrl(nuevo);
        return nuevo;
      });
    }, 200);
    return () => clearTimeout(t);
  }, [texto]);

  function cambiar(k: keyof Filtros, v: string | undefined) {
    setF((prev) => {
      const nuevo = { ...prev, [k]: v || undefined };
      escribirUrl(nuevo);
      return nuevo;
    });
  }
  function limpiar() {
    setTexto("");
    setF({});
    escribirUrl({});
  }

  const productos = useMemo(() => items.map((i) => i.producto), [items]);
  const imagenes = useMemo(() => new Map(items.map((i) => [i.producto.id, i.imagen])), [items]);
  const colores = useMemo(() => coloresDisponibles(productos), [productos]);
  const formas = useMemo(() => [...new Set(productos.map((p) => p.subcategoria).filter(Boolean))] as string[], [productos]);
  const busqueda = useMemo(() => buscarProductos(productos, f.q ?? ""), [productos, f.q]);
  const visibles = useMemo(() => aplicarFiltros(busqueda.productos, f), [busqueda, f]);
  const hayFiltros = CLAVES.some((k) => f[k]);
  const conForma = mostrarForma && formas.length > 1;
  // Cantidad de selectores (color, precio, forma): si es impar, "Solo disponibles" completa la fila.
  const selectores = (colores.length > 0 ? 1 : 0) + 1 + (conForma ? 1 : 0);

  return (
    <div id="catalogo">
      <form role="search" className="mx-auto mb-6 max-w-2xl" onSubmit={(e) => { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); }}>
        <label htmlFor="buscar-catalogo" className="sr-only">
          {etiquetaBusqueda}
        </label>
        <div className="relative">
          <svg className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[var(--color-ink-soft)]" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <circle cx="11" cy="11" r="6.5" />
            <path d="M16 16l4.5 4.5" strokeLinecap="round" />
          </svg>
          <input
            id="buscar-catalogo"
            type="search"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            autoFocus={autoFoco}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder={etiquetaBusqueda}
            className="h-12 w-full rounded-full border border-[var(--color-border)] bg-[var(--color-cream-50)] pl-11 pr-12 text-base text-[var(--color-ink)] outline-none placeholder:text-[var(--color-ink-soft)] focus:border-[var(--color-forest)]"
          />
          {texto && (
            <button
              type="button"
              onClick={() => setTexto("")}
              aria-label="Borrar búsqueda"
              className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-[var(--color-ink-soft)] hover:text-[var(--color-forest-dark)]"
            >
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
              </svg>
            </button>
          )}
        </div>
      </form>

      <div className={`mx-auto mb-4 grid max-w-2xl grid-cols-2 gap-3 ${selectores === 3 ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
        {colores.length > 0 && (
          <div>
            <label htmlFor="filtro-color" className="sr-only">Color</label>
            <select id="filtro-color" className={SELECT} value={f.color ?? ""} onChange={(e) => cambiar("color", e.target.value)}>
              <option value="">Color</option>
              {colores.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        )}
        <div>
          <label htmlFor="filtro-precio" className="sr-only">Precio</label>
          <select id="filtro-precio" className={SELECT} value={f.precio ?? ""} onChange={(e) => cambiar("precio", e.target.value)}>
            <option value="">Precio</option>
            {RANGOS_PRECIO.map((r) => (
              <option key={r.valor} value={r.valor}>{r.label}</option>
            ))}
          </select>
        </div>
        {conForma && (
          <div>
            <label htmlFor="filtro-forma" className="sr-only">Forma</label>
            <select id="filtro-forma" className={SELECT} value={f.forma ?? ""} onChange={(e) => cambiar("forma", e.target.value)}>
              <option value="">Forma</option>
              {formas.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
        )}
        <label className={`${selectores % 2 === 0 ? "col-span-2" : ""} flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full border border-[var(--color-border)] px-4 text-sm text-[var(--color-ink)] sm:col-span-1 has-[:checked]:border-[var(--color-forest)] has-[:checked]:bg-[var(--color-cream-200)]`}>
          <input
            type="checkbox"
            className="h-4 w-4 accent-[var(--color-forest)]"
            checked={f.disponibilidad === "disponibles"}
            onChange={(e) => cambiar("disponibilidad", e.target.checked ? "disponibles" : undefined)}
          />
          Solo disponibles
        </label>
      </div>

      <div className="mx-auto mb-8 flex max-w-2xl items-center justify-between gap-3 text-sm text-[var(--color-ink-soft)]">
        <p aria-live="polite">
          {visibles.length === 1 ? "1 producto" : `${visibles.length} productos`}
          {busqueda.aproximado && visibles.length > 0 ? " · resultados aproximados" : ""}
        </p>
        {hayFiltros && (
          <button type="button" onClick={limpiar} className="min-h-11 px-2 text-[var(--color-forest-dark)] underline underline-offset-2">
            Limpiar filtros
          </button>
        )}
      </div>

      {visibles.length === 0 ? (
        <div className="py-12 text-center text-sm text-[var(--color-ink-soft)]">
          <p>No encontramos productos con esa búsqueda o filtros.</p>
          <p className="mt-2">Prueba con otra palabra (por ejemplo, el color o el nombre de la variedad) o</p>
          <button type="button" onClick={limpiar} className="mt-3 min-h-11 px-3 text-[var(--color-forest-dark)] underline underline-offset-2">
            ver todo el catálogo
          </button>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-5 md:grid-cols-3 lg:grid-cols-4 md:gap-6" aria-label="Productos">
          {visibles.map((p, i) => (
            <li key={p.id}>
              <ProductoCard producto={p} imagen={imagenes.get(p.id) ?? null} prioridad={i < 2} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

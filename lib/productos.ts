import type { CategoriaBotanica, Producto, SubcategoriaRosal } from "@/lib/types";
import { catalogoActual } from "@/lib/catalogo";
import { SLUGS_AGOTADOS, SLUGS_NO_PUBLICADOS } from "@/lib/config";

// Capa de datos del catálogo. HOY lee data/productos.json (una fotografía
// de solo lectura del ERP, generada por scripts/sync-erp-catalog.mjs).
// MAÑANA, cuando exista la API del ERP, solo esta función cambia de
// implementación (fetch en vez de import) — ningún componente ni página
// que consuma getProductos()/getProductoBySlug() necesita modificarse.

// Fuente ÚNICA de estado comercial: el ERP (Disponible / Agotado / Oculto /
// Descontinuado, tabla web_estado_producto). Las listas manuales de
// lib/config.ts (SLUGS_NO_PUBLICADOS / SLUGS_AGOTADOS) se trasladaron al ERP
// el 30-11-2026 y SOLO se aplican al catálogo incluido de respaldo
// (data/productos.json del 04-11), que no trae esos estados. Con el catálogo
// del ERP no se aplican: así nunca hay dos fuentes contradictorias.
// El catálogo viene del ERP (lib/catalogo.ts) y puede cambiar sin volver a
// publicar la web; lo derivado se recalcula solo cuando cambia el catálogo.
const derivados = new WeakMap<object, { productos: Producto[]; compartidas: Set<string> }>();
function base() {
  const c = catalogoActual();
  let d = derivados.get(c);
  if (!d) {
    const productos = c.origen === "incluido" ? c.productos.filter((p) => !SLUGS_NO_PUBLICADOS.includes(p.slug)) : c.productos;
    d = { productos, compartidas: descripcionesCompartidas(productos) };
    derivados.set(c, d);
  }
  return d;
}

export const SUBCATEGORIAS_ROSAL: SubcategoriaRosal[] = ["Arbustiva baja", "Trepadora", "Medio pie"];

// Fuente única para las categorías de Plantas: la usan tanto la página
// /plantas como la sección de inicio, para que nunca queden desalineadas.
export const CATEGORIAS_PLANTAS: {
  valor: Exclude<Producto["categoria"], "Rosal">;
  label: string;
  descripcion: string;
}[] = [
  {
    valor: "Ornamental",
    label: "Ornamentales",
    descripcion: "Follajes y flores para dar color y textura a cualquier rincón del jardín.",
  },
  {
    valor: "Arbol",
    label: "Árboles",
    descripcion: "Especies que dan estructura, sombra y carácter al paisaje.",
  },
  {
    valor: "Arbusto",
    label: "Arbustos",
    descripcion: "Formas y volúmenes que dan cuerpo y definen espacios en el jardín.",
  },
  {
    valor: "Interior",
    label: "Plantas de interior",
    descripcion: "Verde para living, oficinas y espacios cerrados, fácil de cuidar.",
  },
  {
    valor: "Otra",
    label: "Otras",
    descripcion: "Especies adicionales que vamos incorporando al catálogo.",
  },
];

// Lista manual de agotados: solo para el catálogo incluido de respaldo (con
// el catálogo del ERP, "Agotado" llega como disponible=false desde el ERP).
function conDisponibilidadManual(producto: Producto): Producto {
  if (catalogoActual().origen !== "incluido" || !SLUGS_AGOTADOS.includes(producto.slug)) return producto;
  return { ...producto, disponible: false, stock: 0 };
}

// Algunas variedades (Da Vinci, Freedom, Iceberg, etc.) existen en más de
// una forma de cultivo y comparten la misma VariedadRosal.resumen en el
// ERP -- correcto ahí (es la misma ficha botánica), pero eso deja el
// mismo texto de descripción en 2-3 URLs distintas de la web (ej.
// /rosales/da-vinci-arbustiva-baja y /rosales/da-vinci-medio-pie). Se
// detecta acá y se agrega una frase corta y verídica distinguiendo la
// forma de cultivo, para que cada URL tenga contenido único sin inventar
// nada sobre la variedad misma.
function descripcionesCompartidas(PRODUCTOS: Producto[]): Set<string> {
  const conteo = new Map<string, number>();
  for (const p of PRODUCTOS) {
    if (p.categoria !== "Rosal" || !p.descripcion) continue;
    conteo.set(p.descripcion, (conteo.get(p.descripcion) ?? 0) + 1);
  }
  return new Set(Array.from(conteo.entries()).filter(([, n]) => n > 1).map(([d]) => d));
}

// Antes esta función también rellenaba "características" y "cuidados" con
// un bloque genérico idéntico en las 48 fichas (ninguno de los dos viene
// del ERP) -- se sacó a propósito: es contenido duplicado sin valor real,
// y la guía "Cómo plantar un rosal" ya cubre esos cuidados generales una
// sola vez, enlazada desde cada ficha (ver FichaProducto). Solo se
// completa acá lo que realmente puede faltar en el JSON: la descripción,
// que sí viene de VariedadRosal.resumen en el ERP para las 48 variedades
// actuales, pero podría faltar en una nueva variedad recién cargada.
function conContenidoGenerico(productoOriginal: Producto): Producto {
  const producto = conDisponibilidadManual(productoOriginal);
  if (producto.categoria !== "Rosal") return producto;

  const descripcionBase =
    producto.descripcion ??
    `${producto.nombre} es una variedad de rosal cultivada por Vivero Las Colonias. ` +
      `Ficha detallada disponible próximamente.`;

  const descripcion =
    producto.descripcion && producto.subcategoria && base().compartidas.has(producto.descripcion)
      ? `${descripcionBase} En Vivero Las Colonias la cultivamos en su forma ${producto.subcategoria.toLowerCase()}.`
      : descripcionBase;

  return { ...producto, descripcion };
}

export function getProductos(): Producto[] {
  return base().productos.map(conContenidoGenerico);
}

export function getProductoBySlug(slug: string): Producto | undefined {
  const producto = base().productos.find((p) => p.slug === slug);
  return producto ? conContenidoGenerico(producto) : undefined;
}

export function getRosales(subcategoria?: SubcategoriaRosal): Producto[] {
  return getProductos().filter(
    (p) => p.categoria === "Rosal" && (!subcategoria || p.subcategoria === subcategoria)
  );
}

export function getRosalesDestacados(cantidad = 4): Producto[] {
  return getRosales().slice(0, cantidad);
}

export function getPlantas(categoria?: Exclude<Producto["categoria"], "Rosal">): Producto[] {
  return getProductos().filter((p) => p.categoria !== "Rosal" && (!categoria || p.categoria === categoria));
}

// ---------------------------------------------------------------------
// Categorías botánicas automáticas (pleno sol, bajo consumo de agua...)
// Se calculan en el ERP a partir de la ficha técnica y llegan ya resueltas
// en cada producto (categoriasBotanicas). Acá solo se filtra: una planta
// puede estar en varias categorías sin duplicarse.
// ---------------------------------------------------------------------
export function getCategoriasBotanicas(): CategoriaBotanica[] {
  return catalogoActual().categoriasBotanicas;
}

export function getCategoriaBotanica(slug: string | undefined): CategoriaBotanica | undefined {
  return slug ? getCategoriasBotanicas().find((c) => c.slug === slug) : undefined;
}

/** Categorías botánicas que tienen al menos una planta (para no mostrar filtros vacíos). */
export function getCategoriasBotanicasConPlantas(plantas: Producto[]): (CategoriaBotanica & { cantidad: number })[] {
  return getCategoriasBotanicas().map((c) => ({
    ...c,
    cantidad: plantas.filter((p) => p.categoriasBotanicas?.includes(c.slug)).length,
  })).filter((c) => c.cantidad > 0);
}

/** Otras presentaciones comerciales de la misma planta (misma ficha botánica). */
export function getOtrasPresentaciones(producto: Producto): Producto[] {
  if (!producto.fichaId) return [];
  return getProductos().filter((p) => p.fichaId === producto.fichaId && p.id !== producto.id);
}

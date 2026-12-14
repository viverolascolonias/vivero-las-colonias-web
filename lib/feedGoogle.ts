// Feed de productos para Google Merchant Center (RSS 2.0 + espacio g:).
//
// Se genera en cada solicitud desde el MISMO catálogo que muestra la web
// (catálogo público del ERP → copia KV → respaldo incluido), así que precios y
// disponibilidad son siempre los del ERP. Solo incluye productos publicados
// (Disponible o Agotado); Oculto, Inactivo y Descontinuado nunca llegan aquí
// porque el ERP no los publica.
//
// Reglas (14-12-2026, autorización Fase 1):
// - Nada inventado: sin GTIN/MPN (identifier_exists=no), sin condición, sin
//   envíos ni políticas de devolución (se configuran en la cuenta de Merchant
//   Center con datos reales de la dueña), sin precios de oferta (la Promoción
//   Navidad es por volumen ≥6 unidades: no es un sale_price de 1 unidad).
// - Un producto sin precio público, sin foto real o sin descripción se OMITE
//   (Google lo rechazaría); el diagnóstico (?diagnostico=1) dice cuáles y por qué.
// - Identificador estable: el id del producto en el ERP (no cambia aunque se
//   renombre la variedad; el slug sí podría cambiar).

import type { Producto } from "@/lib/types";

export const SITIO_FEED = "https://viverolascolonias.cl";
export const MARCA = "Vivero Las Colonias";
/** Taxonomía de Google: 985 = "Home & Garden > Plants" (Casa y jardín > Plantas). */
export const CATEGORIA_GOOGLE = "985";

const NOMBRE_CATEGORIA: Record<string, string> = {
  Rosal: "Rosales",
  Ornamental: "Plantas > Ornamentales",
  Arbol: "Plantas > Árboles",
  Arbusto: "Plantas > Arbustos",
  Interior: "Plantas > Plantas de interior",
  Otra: "Plantas > Otras",
};

export type ItemFeed = {
  id: string;
  titulo: string;
  descripcion: string;
  enlace: string;
  imagen: string;
  imagenesAdicionales: string[];
  disponibilidad: "in_stock" | "out_of_stock";
  precio: string;
  tipoProducto: string;
  etiqueta0: string;
};

export type Omitido = { slug: string; motivo: string };

/** Quita caracteres de control que invalidan el XML y espacios repetidos. */
function limpiar(texto: string): string {
  return texto.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, "").replace(/\s+/g, " ").trim();
}

export function escaparXml(texto: string): string {
  return limpiar(texto)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** Recorta en el último espacio antes del límite (Google: título ≤150, descripción ≤5000). */
function recortar(texto: string, max: number): string {
  const t = limpiar(texto);
  if (t.length <= max) return t;
  const corte = t.slice(0, max - 1);
  const espacio = corte.lastIndexOf(" ");
  return `${(espacio > max * 0.6 ? corte.slice(0, espacio) : corte).trim()}…`;
}

/** Mismo título que la ficha de la web (metadata de /rosales/[slug] y /plantas/[slug]). */
export function tituloProducto(p: Producto): string {
  if (p.categoria === "Rosal") return p.subcategoria ? `Rosa ${p.nombre} — Rosal ${p.subcategoria}` : `Rosa ${p.nombre}`;
  return p.subcategoria ? `${p.nombre} — ${p.subcategoria}` : p.nombre;
}

function descripcionProducto(p: Producto): string | null {
  const d = p.descripcion ?? p.ficha?.apartados.find((a) => a.clave === "descripcion")?.texto;
  return d && limpiar(d) ? d : null;
}

/** Productos del catálogo → ítems válidos para Google + lista de omitidos con motivo.
 * `imagenDe(producto)` devuelve las rutas públicas de las fotos (portada primero). */
export function construirItems(
  productos: Producto[],
  imagenDe: (p: Producto) => string[],
  sitio = SITIO_FEED,
): { items: ItemFeed[]; omitidos: Omitido[] } {
  const items: ItemFeed[] = [];
  const omitidos: Omitido[] = [];
  const ids = new Set<string>();
  for (const p of productos) {
    const carpeta = p.categoria === "Rosal" ? "rosales" : "plantas";
    if (p.precio == null || !(p.precio > 0)) {
      omitidos.push({ slug: p.slug, motivo: "sin precio público" });
      continue;
    }
    const fotos = imagenDe(p);
    if (fotos.length === 0) {
      omitidos.push({ slug: p.slug, motivo: "sin foto real (Google exige imagen)" });
      continue;
    }
    const descripcion = descripcionProducto(p);
    if (!descripcion) {
      omitidos.push({ slug: p.slug, motivo: "sin descripción" });
      continue;
    }
    if (!p.id || ids.has(p.id)) {
      omitidos.push({ slug: p.slug, motivo: "id del ERP vacío o repetido" });
      continue;
    }
    ids.add(p.id);
    const absoluta = (r: string) => (r.startsWith("http") ? r : `${sitio}${r.startsWith("/") ? "" : "/"}${r}`);
    items.push({
      id: p.id,
      titulo: recortar(tituloProducto(p), 150),
      descripcion: recortar(descripcion, 5000),
      enlace: `${sitio}/${carpeta}/${p.slug}`,
      imagen: absoluta(fotos[0]),
      imagenesAdicionales: fotos.slice(1, 11).map(absoluta),
      disponibilidad: p.disponible ? "in_stock" : "out_of_stock",
      // Google: número con punto decimal + código ISO 4217. CLP no usa decimales.
      precio: `${Math.round(p.precio)} CLP`,
      tipoProducto: p.categoria === "Rosal" && p.subcategoria ? `Rosales > ${p.subcategoria}` : (NOMBRE_CATEGORIA[p.categoria] ?? "Plantas"),
      etiqueta0: p.categoria === "Rosal" ? "Rosal" : "Planta",
    });
  }
  return { items, omitidos };
}

export function feedXml(items: ItemFeed[], sitio = SITIO_FEED): string {
  const e = escaparXml;
  const cuerpo = items
    .map((i) =>
      [
        "    <item>",
        `      <g:id>${e(i.id)}</g:id>`,
        `      <title>${e(i.titulo)}</title>`,
        `      <description>${e(i.descripcion)}</description>`,
        `      <link>${e(i.enlace)}</link>`,
        `      <g:image_link>${e(i.imagen)}</g:image_link>`,
        ...i.imagenesAdicionales.map((u) => `      <g:additional_image_link>${e(u)}</g:additional_image_link>`),
        `      <g:availability>${i.disponibilidad}</g:availability>`,
        `      <g:price>${e(i.precio)}</g:price>`,
        `      <g:brand>${e(MARCA)}</g:brand>`,
        "      <g:identifier_exists>no</g:identifier_exists>",
        `      <g:google_product_category>${CATEGORIA_GOOGLE}</g:google_product_category>`,
        `      <g:product_type>${e(i.tipoProducto)}</g:product_type>`,
        `      <g:custom_label_0>${e(i.etiqueta0)}</g:custom_label_0>`,
        "    </item>",
      ].join("\n"),
    )
    .join("\n");
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">',
    "  <channel>",
    `    <title>${e(MARCA)} — catálogo de productos</title>`,
    `    <link>${e(sitio)}</link>`,
    "    <description>Rosales y plantas de Vivero Las Colonias. Precios en pesos chilenos.</description>",
    cuerpo,
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");
}

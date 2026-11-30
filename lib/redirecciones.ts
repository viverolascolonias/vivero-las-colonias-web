import type { Catalogo, Descontinuado } from "@/lib/catalogo";

// Productos "Descontinuados" en el ERP: su URL antigua responde 301 (permanente)
// hacia la página más adecuada, para conservar el posicionamiento en Google:
//  1. la ruta indicada en el ERP, si se eligió una;
//  2. la misma variedad en otra forma de cultivo que siga publicada
//     (ej. Da Vinci Medio pie → Da Vinci Arbustiva baja);
//  3. la categoría correspondiente (arbustivos, trepadores, medio pie, plantas).
const POR_SUBCATEGORIA: Record<string, string> = {
  "Arbustiva baja": "/rosales/arbustivos",
  Trepadora: "/rosales/trepadores",
  "Medio pie": "/rosales/medio-pie",
};

export function destinoDescontinuado(d: Descontinuado, c: Catalogo): string {
  if (d.redireccion) return d.redireccion;
  const esRosal = d.carpeta === "rosales";
  const misma = c.productos.find((p) => p.nombre === d.nombre && (p.categoria === "Rosal") === esRosal);
  if (misma) return `/${d.carpeta}/${misma.slug}`;
  if (esRosal) return POR_SUBCATEGORIA[d.subcategoria ?? ""] ?? "/rosales";
  return "/plantas";
}

/** Si la ruta es la ficha de un producto descontinuado, devuelve el destino. */
export function redireccionPara(ruta: string, c: Catalogo): string | null {
  const m = /^\/(rosales|plantas)\/([a-z0-9-]+)\/?$/.exec(ruta);
  if (!m || !c.descontinuados.length) return null;
  const d = c.descontinuados.find((x) => x.carpeta === m[1] && x.slug === m[2]);
  if (!d || c.productos.some((p) => p.slug === d.slug)) return null;
  const destino = destinoDescontinuado(d, c);
  return destino === ruta ? null : destino;
}

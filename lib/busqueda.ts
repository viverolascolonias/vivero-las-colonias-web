// Buscador del catálogo, 100 % local (navegador), sin servicios externos.
//
// Busca por nombre/variedad, forma de cultivo, color, tipo de floración,
// categoría y nombre común/científico de la ficha botánica — SOLO datos que
// vienen del ERP. Tolera tildes, mayúsculas y errores de tipeo:
//   "roza amarila" → rosales amarillos · "sevilana" → Sevillana ·
//   "lavanda frances" → Lavanda francesa.
// Cada palabra de la búsqueda debe coincidir con alguna palabra del producto
// (exacta, por prefijo o con 1–2 letras de diferencia según su largo). Si con
// todas las palabras no hay resultados, se muestran los que coinciden con la
// mayoría ("resultados aproximados").
import type { Producto } from "@/lib/types";

export function normalizarTexto(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9ñ\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const VACIAS = new Set(["de", "del", "la", "el", "los", "las", "y", "en", "para", "con", "un", "una", "color", "planta", "plantas"]);

// Sinónimos de la búsqueda → palabras del catálogo (sin inventar atributos:
// solo formas distintas de nombrar lo mismo).
const SINONIMOS: Record<string, string[]> = {
  rosa: ["rosal"],
  rosas: ["rosal"],
  rosales: ["rosal"],
  arbustivo: ["arbustiva"],
  arbustivos: ["arbustiva"],
  trepador: ["trepadora"],
  trepadores: ["trepadora"],
  enredadera: ["trepadora"],
  amarillo: ["amarillo", "amarilla"],
  amarilla: ["amarillo", "amarilla"],
  blanco: ["blanco", "blanca"],
  blanca: ["blanco", "blanca"],
  rojo: ["rojo", "roja"],
  roja: ["rojo", "roja"],
  rosado: ["rosado", "rosada"],
  rosada: ["rosado", "rosada"],
  morado: ["morado", "morada", "purpura"],
  morada: ["morado", "morada", "purpura"],
  lila: ["lila", "lavanda"],
  arbol: ["arbol"],
  arboles: ["arbol"],
  aromatico: ["aromatica"],
  aromatica: ["aromatica"],
  perfumada: ["aromatica"],
  fragante: ["aromatica"],
};

const CATEGORIA_TEXTO: Record<string, string> = {
  Rosal: "rosal",
  Ornamental: "ornamental",
  Arbol: "arbol",
  Arbusto: "arbusto",
  Interior: "interior",
  Otra: "",
};

/** Palabras con las que se puede encontrar un producto (normalizadas). */
export function palabrasProducto(p: Producto): string[] {
  const partes = [
    p.nombre,
    p.categoria === "Rosal" ? "rosal" : "",
    CATEGORIA_TEXTO[p.categoria] ?? "",
    p.subcategoria ?? "",
    p.color ?? "",
    p.tipoFloracion ?? "",
    p.aromatica ? "aromatica" : "",
    p.ficha?.nombreComun ?? "",
    p.ficha?.nombreCientifico ?? "",
  ];
  return [...new Set(normalizarTexto(partes.join(" ")).split(" ").filter((w) => w.length > 1))];
}

/** Distancia de Damerau-Levenshtein (con transposición de letras vecinas). */
function distancia(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let minFila = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      minFila = Math.min(minFila, d[i][j]);
    }
    if (minFila > max) return max + 1;
  }
  return d[a.length][b.length];
}

/** Errores tolerados según el largo de la palabra buscada. */
function tolerancia(largo: number): number {
  return largo <= 3 ? 0 : largo <= 6 ? 1 : 2;
}

/** Puntaje (0–1) de una palabra buscada contra las palabras del producto. */
function puntajePalabra(q: string, palabras: string[]): number {
  const variantes = SINONIMOS[q] ? [q, ...SINONIMOS[q]] : [q];
  let mejor = 0;
  for (const v of variantes) {
    for (const w of palabras) {
      if (w === v) return 1;
      if (v.length >= 3 && w.startsWith(v)) mejor = Math.max(mejor, 0.9);
      else {
        const max = tolerancia(v.length);
        if (max > 0) {
          // Compara también con el inicio de la palabra del producto ("frances" ~ "francesa").
          const dist = Math.min(distancia(v, w, max), w.length > v.length ? distancia(v, w.slice(0, v.length), max) : max + 1);
          if (dist <= max) mejor = Math.max(mejor, dist === 1 ? 0.75 : 0.6);
        }
      }
    }
  }
  return mejor;
}

export type ResultadoBusqueda = { productos: Producto[]; aproximado: boolean; terminos: string[] };

export function buscarProductos(productos: Producto[], consulta: string): ResultadoBusqueda {
  const terminos = normalizarTexto(consulta)
    .split(" ")
    .filter((w) => w.length > 1 && !VACIAS.has(w));
  if (terminos.length === 0) return { productos, aproximado: false, terminos };
  const puntuados = productos.map((p) => {
    const palabras = palabrasProducto(p);
    const puntos = terminos.map((t) => puntajePalabra(t, palabras));
    return { p, todos: puntos.every((x) => x > 0), coinciden: puntos.filter((x) => x > 0).length, suma: puntos.reduce((s, x) => s + x, 0) };
  });
  const orden = (a: (typeof puntuados)[number], b: (typeof puntuados)[number]) =>
    b.suma - a.suma || Number(b.p.disponible) - Number(a.p.disponible) || a.p.nombre.localeCompare(b.p.nombre, "es");
  const exactos = puntuados.filter((x) => x.todos).sort(orden);
  if (exactos.length > 0) return { productos: exactos.map((x) => x.p), aproximado: false, terminos };
  const maximo = Math.max(0, ...puntuados.map((x) => x.coinciden));
  if (maximo === 0) return { productos: [], aproximado: false, terminos };
  return { productos: puntuados.filter((x) => x.coinciden === maximo).sort(orden).map((x) => x.p), aproximado: true, terminos };
}

// ---- Filtros (combinables, guardados en la URL) ---------------------------

export type Filtros = { q?: string; color?: string; precio?: string; disponibilidad?: string; forma?: string };

/** Rangos de precio fijos, sobre el precio de 1 unidad del ERP. */
export const RANGOS_PRECIO: { valor: string; label: string; min: number; max: number }[] = [
  { valor: "hasta-7000", label: "Hasta $7.000", min: 0, max: 7000 },
  { valor: "7001-10000", label: "$7.001 a $10.000", min: 7001, max: 10000 },
  { valor: "mas-10000", label: "Más de $10.000", min: 10001, max: Infinity },
];

export function aplicarFiltros(productos: Producto[], f: Filtros): Producto[] {
  const rango = RANGOS_PRECIO.find((r) => r.valor === f.precio);
  return productos.filter(
    (p) =>
      (!f.color || familiasColor(p.color).includes(f.color)) &&
      (!f.forma || p.subcategoria === f.forma) &&
      (!rango || (p.precio != null && p.precio >= rango.min && p.precio <= rango.max)) &&
      (f.disponibilidad !== "disponibles" || p.disponible),
  );
}

// Familias de color para filtrar. El color del ERP es texto descriptivo
// ("Rojo centro amarillo", "Blanco crema/bordes fucsias"): un producto queda en
// cada familia cuyo nombre aparece en su color (sin deducir nada más).
const FAMILIAS: { familia: string; raices: string[] }[] = [
  { familia: "Amarillo", raices: ["amarill"] },
  { familia: "Blanco y crema", raices: ["blanc", "crema", "beige"] },
  { familia: "Lila y púrpura", raices: ["lila", "purpura", "violeta", "morad", "malva"] },
  { familia: "Naranja", raices: ["naranja", "anaranjad", "albaricoque"] },
  { familia: "Rojo", raices: ["roj", "burdeos"] },
  { familia: "Rosado y fucsia", raices: ["rosad", "fucsia", "palo rosa", "rosa "] },
];

export function familiasColor(color: string | null | undefined): string[] {
  if (!color) return [];
  const t = ` ${normalizarTexto(color)} `;
  return FAMILIAS.filter((f) => f.raices.some((r) => t.includes(r.startsWith("rosa ") ? ` ${r}` : r))).map((f) => f.familia);
}

/** Familias de color presentes en el catálogo (solo las que tiene algún producto). */
export function coloresDisponibles(productos: Producto[]): string[] {
  const presentes = new Set(productos.flatMap((p) => familiasColor(p.color)));
  return FAMILIAS.map((f) => f.familia).filter((f) => presentes.has(f));
}

// ---- Alternativas para productos agotados ---------------------------------

/** Productos DISPONIBLES parecidos a uno agotado, por atributos reales del
 * catálogo (misma forma, color, tipo de floración, aroma, categoría y
 * características botánicas). Nunca se inventa ningún atributo. */
export function alternativasDisponibles(producto: Producto, todos: Producto[], cantidad = 4): Producto[] {
  const misFamilias = new Set(familiasColor(producto.color));
  const misCaract = new Set(producto.categoriasBotanicas ?? []);
  const evaluar = (p: Producto) => {
    const mismaVariedad = (p.nombre === producto.nombre && p.categoria === producto.categoria) || (!!producto.fichaId && p.fichaId === producto.fichaId);
    const colorComun = familiasColor(p.color).some((f) => misFamilias.has(f));
    const caractComunes = (p.categoriasBotanicas ?? []).filter((c) => misCaract.has(c)).length;
    // Requisito mínimo de parecido REAL: misma variedad en otra forma, mismo
    // color (rosales) o mismas características botánicas (plantas).
    const parecido = mismaVariedad || (p.categoria === producto.categoria && (colorComun || caractComunes > 0));
    let s = 0;
    if (mismaVariedad) s += 6;
    if (colorComun) s += 4;
    if (producto.subcategoria && p.subcategoria === producto.subcategoria) s += 3;
    if (producto.tipoFloracion && p.tipoFloracion === producto.tipoFloracion) s += 2;
    if (producto.aromatica && p.aromatica) s += 1;
    s += caractComunes;
    return { p, s, parecido };
  };
  return todos
    .filter((p) => p.disponible && p.id !== producto.id)
    .map(evaluar)
    .filter((x) => x.parecido)
    .sort((a, b) => b.s - a.s || a.p.nombre.localeCompare(b.p.nombre, "es"))
    .slice(0, cantidad)
    .map((x) => x.p);
}

/** Por qué se recomienda (texto breve, solo atributos reales compartidos). */
export function motivoAlternativa(base: Producto, p: Producto): string {
  if (p.nombre === base.nombre) return `Misma variedad, forma ${p.subcategoria?.toLowerCase() ?? ""}`.trim();
  if (base.fichaId && p.fichaId === base.fichaId) return "Misma especie";
  const partes: string[] = [];
  const comunes = familiasColor(p.color).filter((f) => familiasColor(base.color).includes(f));
  if (comunes.length) partes.push(`color ${comunes[0].toLowerCase()}`);
  if (base.categoria === "Rosal" && base.subcategoria && p.subcategoria === base.subcategoria) partes.push("misma forma");
  if (base.tipoFloracion && p.tipoFloracion === base.tipoFloracion) partes.push(base.tipoFloracion.toLowerCase());
  if (!partes.length && (p.categoriasBotanicas ?? []).some((c) => (base.categoriasBotanicas ?? []).includes(c))) partes.push("condiciones de cultivo similares");
  return partes.length ? partes.join(" · ").replace(/^./, (c) => c.toUpperCase()) : "Características similares";
}

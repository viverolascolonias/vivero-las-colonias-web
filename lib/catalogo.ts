// Fuente del catálogo de la web: el ERP de Vivero Las Colonias.
//
// La web LEE el catálogo público del ERP (solo lectura, sin datos privados):
//   GET <CATALOGO_URL>/api/catalogo-publico   (con ETag: si no cambió → 304)
// y lo guarda como "último catálogo válido" en su propio Workers KV.
//
// Quién consulta al ERP: la TAREA PROGRAMADA de la web (cada 5 minutos, vía
// /api/estado-catalogo → sincronizarConErp()). Las visitas leen la copia de KV
// (caché en memoria de 2 min), así la carga sobre el ERP no depende del tráfico.
//
// Escrituras en KV (gratis: 1.000/día): SOLO cuando algo cambió.
//   - catálogo: al cambiar su contenido (ETag distinto);
//   - fotos: solo las nuevas o cambiadas (copiarFotosPendientes);
//   - estado de la sincronización: solo al pasar de OK a error o viceversa.
//
// Antes de reemplazar la copia válida, el catálogo nuevo se VALIDA (estructura,
// tipos, slugs únicos, sin campos privados) y se compara con la copia: si
// desaparece más de la mitad de los productos de golpe, se retiene y solo se
// acepta si el ERP lo confirma en 3 revisiones seguidas (~15 min). Un error
// del ERP nunca deja la web sin productos.
//
// Orden al cargar: copia en KV → (si no hay copia) ERP directo → catálogo
// incluido en el código (data/*.json). Un cambio en el ERP se ve en la web en
// menos de ~10 minutos.
//
// La web NUNCA recibe clientes, ventas, costos, márgenes, precios especiales
// ni cantidades de inventario: el ERP no los publica.

import { env } from "cloudflare:workers";
import productosIncluidos from "@/data/productos.json";
import categoriasIncluidas from "@/data/categorias-botanicas.json";
import type { CategoriaBotanica, Producto } from "@/lib/types";
import fotosEstaticas from "@/lib/fotos-estaticas.json";
import { EMBALAJE_POR_DEFECTO, establecerEmbalaje, normalizarEmbalaje, type ConfigEmbalaje } from "@/lib/entrega";
import { establecerPreciosMayoristas, PRECIOS_MAYORISTAS_POR_DEFECTO, PROMOCION_POR_DEFECTO, type PreciosMayoristas, type PromocionArbustivas } from "@/lib/precios";

type Entorno = { ARCHIVOS?: KVNamespace; CATALOGO_URL?: string; ENTORNO?: string; ERP?: Fetcher; DEPLOY_HOOK_URL?: string };
const entorno = () => env as unknown as Entorno;

/** Pide una ruta pública al ERP. En Cloudflare un Worker no puede llamar por
 * HTTP a otro Worker de la misma cuenta en workers.dev (error 1042), así que
 * se usa el "service binding" ERP (gratis, sin pasar por Internet) y, si no
 * existe (por ejemplo en desarrollo local), un fetch normal a CATALOGO_URL. */
export function pedirAlErp(ruta: string, espera: number, cabeceras: Record<string, string> = {}): Promise<Response> | null {
  const { CATALOGO_URL: base, ERP } = entorno();
  if (!base) return null;
  const url = `${base.replace(/\/$/, "")}${ruta}`;
  const init = { signal: AbortSignal.timeout(espera), headers: { Accept: "application/json, image/*", ...cabeceras } };
  return ERP ? ERP.fetch(url, init) : fetch(url, init);
}

export type OrigenCatalogo = "erp" | "copia-kv" | "incluido";
/** Producto retirado: la web redirige (301) su URL antigua. */
export type Descontinuado = {
  slug: string;
  carpeta: "rosales" | "plantas";
  nombre: string;
  subcategoria: string | null;
  redireccion: string | null;
};
export type Catalogo = {
  productos: Producto[];
  categoriasBotanicas: CategoriaBotanica[];
  preciosMayoristas: PreciosMayoristas;
  /** Tarifa de embalaje administrada en el ERP (o la por defecto). */
  embalaje: ConfigEmbalaje;
  /** "images/<carpeta>/<archivo>" → versión de la foto (para refrescar cachés). */
  imagenes: Record<string, { version: number }>;
  descontinuados: Descontinuado[];
  origen: OrigenCatalogo;
  generado: string;
  /** Huella del contenido: cambia solo si cambia el catálogo (clave de caché). */
  version: string;
};

const CLAVE_KV = "catalogo/ultimo-valido";
const CLAVE_ESTADO = "catalogo/estado-sync";
const CLAVE_PENDIENTE = "catalogo/pendiente";
/** Latido: última revisión EXITOSA contra el ERP (≤ 1 escritura por hora). */
const CLAVE_REVISADO = "catalogo/revisado";
const LATIDO_CADA_MS = 60 * 60_000;
/** Catálogo "desactualizado" si el ERP falla hace más de 20 min, o si no hay
 * una revisión exitosa hace más de 90 min (p. ej. la tarea programada se detuvo). */
export const DESACTUALIZADO_FALLA_MS = 20 * 60_000;
export const DESACTUALIZADO_LATIDO_MS = 90 * 60_000;
/** El feed de Google deja de entregarse (503) tras 6 h desactualizado. */
export const FEED_MAX_DESACTUALIZADO_MS = 6 * 3600_000;
const DURACION_MS = 2 * 60_000;
const ESPERA_ERP_MS = 4_000;
const ESPERA_ERP_REINTENTO_MS = 8_000;
const CONFIRMACIONES_CAMBIO_MASIVO = 3;
type MetaCopia = { huella: string; guardado: number };
/** `desde`: desde cuándo está en este estado (OK o error). `ultimoError`
 * conserva la causa y duración del último corte aunque ya se haya recuperado
 * (antes se perdía al volver a OK). `historial`: últimos 10 cambios de estado. */
type CambioSync = { ok: boolean; en: string; detalle?: string };
type EstadoSync = {
  ok: boolean;
  desde: string;
  detalle?: string;
  fallosSeguidos?: number;
  ultimoError?: { desde: string; hasta?: string; detalle?: string; fallos?: number };
  historial?: CambioSync[];
};
type Pendiente = { huella: string; vistas: number; desde: string; motivo: string };

/** La web no recibe inventario: `stock` queda en 0 solo para compatibilidad
 * de tipos (se usa únicamente si LIMITAR_POR_STOCK se activa en el futuro). */
function normalizarProductos(lista: unknown[]): Producto[] {
  return (lista as Producto[]).map((p) => ({ ...p, stock: 0 }));
}

function incluido(): Catalogo {
  return {
    productos: normalizarProductos(productosIncluidos as unknown[]),
    categoriasBotanicas: categoriasIncluidas as CategoriaBotanica[],
    preciosMayoristas: PRECIOS_MAYORISTAS_POR_DEFECTO,
    embalaje: EMBALAJE_POR_DEFECTO,
    imagenes: {},
    descontinuados: [],
    origen: "incluido",
    generado: "2026-11-04T17:28:33Z",
    version: "incluido-2026-11-04",
  };
}

const CATEGORIAS = new Set(["Rosal", "Ornamental", "Arbol", "Arbusto", "Interior", "Otra"]);
const CAMPOS_PRIVADOS = ["stockActual", "costoUnitario", "margen", "rut", "telefono", "email", "clienteId", "precioEspecial", "estadoWeb"];
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const esPrecio = (v: unknown) => typeof v === "number" && Number.isFinite(v) && v >= 0;

/** Validación estricta. Devuelve el motivo del rechazo, o null si es válido. */
export function validarCatalogo(c: unknown): string | null {
  const x = c as Record<string, unknown>;
  if (!x || typeof x !== "object") return "no es un objeto";
  if (x.version !== 1) return "versión de formato desconocida";
  if (typeof x.generado !== "string") return "sin fecha de generación";
  if (!Array.isArray(x.productos) || x.productos.length === 0) return "sin productos";
  const slugs = new Set<string>();
  for (const p of x.productos as Record<string, unknown>[]) {
    const id = `producto ${String(p?.slug ?? p?.id ?? "?")}`;
    if (!p || typeof p !== "object") return "producto inválido";
    if (typeof p.id !== "string" || !p.id) return `${id}: sin id`;
    if (typeof p.slug !== "string" || !SLUG.test(p.slug)) return `${id}: slug inválido`;
    if (slugs.has(p.slug)) return `${id}: slug repetido`;
    slugs.add(p.slug);
    if (typeof p.nombre !== "string" || !p.nombre.trim()) return `${id}: sin nombre`;
    if (typeof p.categoria !== "string" || !CATEGORIAS.has(p.categoria)) return `${id}: categoría desconocida`;
    if (p.subcategoria !== null && p.subcategoria !== undefined && typeof p.subcategoria !== "string") return `${id}: subcategoría inválida`;
    if (p.precio !== null && !esPrecio(p.precio)) return `${id}: precio inválido`;
    if (typeof p.disponible !== "boolean") return `${id}: disponibilidad inválida`;
    if (!Array.isArray(p.escalasPrecio)) return `${id}: escalas inválidas`;
    for (const e of p.escalasPrecio as Record<string, unknown>[]) {
      if (!Number.isInteger(e?.cantidadMinima) || (e.cantidadMinima as number) < 1 || !esPrecio(e.precio)) return `${id}: escala inválida`;
    }
    const privado = CAMPOS_PRIVADOS.find((k) => k in p);
    if (privado) return `${id}: trae un campo privado (${privado})`;
  }
  if (!Array.isArray(x.categoriasBotanicas)) return "categorías botánicas inválidas";
  for (const cb of x.categoriasBotanicas as Record<string, unknown>[]) {
    if (typeof cb?.slug !== "string" || typeof cb?.label !== "string") return "categoría botánica inválida";
  }
  if (!x.imagenes || typeof x.imagenes !== "object" || Array.isArray(x.imagenes)) return "imágenes inválidas";
  for (const [ruta, img] of Object.entries(x.imagenes as Record<string, unknown>)) {
    if (!/^images\/(rosales|plantas)\/[A-Za-z0-9_.-]+$/.test(ruta) || ruta.includes("..")) return `imagen con ruta inválida (${ruta})`;
    if (typeof (img as { version?: unknown })?.version !== "number") return `imagen sin versión (${ruta})`;
  }
  const m = x.preciosMayoristas as Record<string, unknown> | null | undefined;
  if (m !== null && m !== undefined && (!esPrecio(m.mayorista50) || !esPrecio(m.mayorista100))) return "precios mayoristas inválidos";
  if (x.embalaje !== undefined && x.embalaje !== null && !normalizarEmbalaje(x.embalaje)) return "embalaje inválido";
  const pr = x.promocion as Record<string, unknown> | null | undefined;
  if (pr !== null && pr !== undefined) {
    if (typeof pr !== "object" || !esPrecio(pr.precio) || !Number.isInteger(pr.cantidadMinima) || (pr.cantidadMinima as number) < 1) return "promoción inválida";
    if (typeof pr.hasta !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(pr.hasta) || typeof pr.nombre !== "string") return "promoción inválida";
    if (pr.desde !== undefined && (typeof pr.desde !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(pr.desde))) return "promoción inválida";
    for (const k of ["titulo", "textoPrincipal", "textoSecundario", "textoPie"]) if (typeof pr[k] !== "string") return "promoción inválida";
  }
  if (x.descontinuados !== undefined) {
    if (!Array.isArray(x.descontinuados)) return "descontinuados inválidos";
    for (const d of x.descontinuados as Record<string, unknown>[]) {
      if (typeof d?.slug !== "string" || !SLUG.test(d.slug) || (d.carpeta !== "rosales" && d.carpeta !== "plantas")) return "descontinuado inválido";
      if (slugs.has(d.slug)) return `"${d.slug}" figura publicado y descontinuado a la vez`;
      if (d.redireccion !== null && d.redireccion !== undefined && (typeof d.redireccion !== "string" || !/^\/[a-z0-9/-]*$/.test(d.redireccion))) {
        return `redirección inválida para ${d.slug}`;
      }
    }
  }
  return null;
}

type Datos = Omit<Catalogo, "origen" | "version" | "descontinuados"> & {
  descontinuados?: Descontinuado[];
  /** Promoción del ERP; undefined = ERP sin promociones (se usa la aprobada por defecto). */
  promocion?: PromocionArbustivas | null;
  /** Embalaje del ERP; ausente = ERP antiguo (se usa EMBALAJE_POR_DEFECTO). */
  embalaje?: unknown;
};

let actual: Catalogo = incluido();
let vence = 0;
let cargando: Promise<Catalogo> | null = null;

/** Catálogo vigente (sincrónico). Siempre llamar antes a `cargarCatalogo()` (lo hace proxy.ts). */
export function catalogoActual(): Catalogo {
  return actual;
}

function aplicar(c: Catalogo, duracion = DURACION_MS): Catalogo {
  actual = c;
  vence = Date.now() + duracion;
  establecerPreciosMayoristas(c.preciosMayoristas);
  establecerEmbalaje(c.embalaje);
  return c;
}

async function huella(texto: string): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto)));
  return [...h].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function armar(datos: Datos, origen: OrigenCatalogo, version: string): Catalogo {
  return {
    productos: normalizarProductos(datos.productos),
    categoriasBotanicas: datos.categoriasBotanicas,
    preciosMayoristas: {
      ...(datos.preciosMayoristas ?? PRECIOS_MAYORISTAS_POR_DEFECTO),
      promocion: datos.promocion === undefined ? PROMOCION_POR_DEFECTO : datos.promocion,
    },
    embalaje: normalizarEmbalaje(datos.embalaje) ?? EMBALAJE_POR_DEFECTO,
    imagenes: datos.imagenes,
    descontinuados: datos.descontinuados ?? [],
    origen,
    generado: datos.generado,
    version,
  };
}

/** Guarda el estado de la sincronización. Escribe en KV solo cuando cambia
 * (OK ↔ error) y, durante un corte, en los primeros 6 fallos y luego 1 de cada
 * 12 (≈1/hora): así un ERP caído todo el día no agota las 1.000 escrituras
 * gratuitas de KV. Cada fallo y cada recuperación quedan además en Workers Logs
 * (console.warn, sin datos privados) para investigar la causa. */
async function registrarEstado(kv: KVNamespace, ok: boolean, detalle?: string): Promise<void> {
  const previo = (await kv.get<EstadoSync>(CLAVE_ESTADO, "json").catch(() => null)) ?? null;
  const ahora = new Date().toISOString();
  const historial = (c: CambioSync) => [c, ...(previo?.historial ?? [])].slice(0, 10);
  if (ok) {
    if (previo?.ok) return;
    if (previo && !previo.ok) {
      console.warn(`[sync-erp] recuperado tras ${previo.fallosSeguidos ?? 1} fallo(s); causa: ${previo.detalle ?? "desconocida"}; desde ${previo.desde}`);
    }
    const estado: EstadoSync = {
      ok: true,
      desde: ahora,
      ...(previo && !previo.ok
        ? { ultimoError: { desde: previo.desde, hasta: ahora, detalle: previo.detalle, fallos: previo.fallosSeguidos ?? 1 } }
        : previo?.ultimoError
          ? { ultimoError: previo.ultimoError }
          : {}),
      historial: historial({ ok: true, en: ahora }),
    };
    await kv.put(CLAVE_ESTADO, JSON.stringify(estado));
    return;
  }
  console.warn(`[sync-erp] fallo: ${detalle ?? "sin detalle"}`);
  const fallos = previo && !previo.ok ? (previo.fallosSeguidos ?? 1) + 1 : 1;
  if (previo && !previo.ok && fallos > 6 && fallos % 12 !== 0) return;
  const estado: EstadoSync = {
    ok: false,
    desde: previo && !previo.ok ? previo.desde : ahora,
    detalle,
    fallosSeguidos: fallos,
    ...(previo?.ultimoError ? { ultimoError: previo.ultimoError } : {}),
    historial: previo && !previo.ok ? (previo.historial ?? []) : historial({ ok: false, en: ahora, detalle }),
  };
  await kv.put(CLAVE_ESTADO, JSON.stringify(estado));
}

/** Registra una revisión exitosa contra el ERP, como máximo 1 vez por hora. */
async function latido(kv: KVNamespace): Promise<void> {
  const previo = await kv.get(CLAVE_REVISADO).catch(() => null);
  const t = previo ? Date.parse(previo) : NaN;
  if (Number.isFinite(t) && Date.now() - t < LATIDO_CADA_MS) return;
  await kv.put(CLAVE_REVISADO, new Date().toISOString()).catch(() => {});
}

export type Frescura = {
  /** true = el catálogo de la web coincide con el ERP (revisado hace poco). */
  alDia: boolean;
  /** Última revisión exitosa conocida (ISO) o null. */
  revisado: string | null;
  /** Desde cuándo está desactualizado (ISO), solo si alDia = false. */
  desactualizadoDesde?: string;
  motivo?: string;
};
let frescuraCache: { valor: Frescura; hasta: number } | null = null;

/** ¿Está al día el catálogo? Lo usan el carrito, la bandeja de pedidos y el
 * feed de Google. Caché de 60 s por instancia (lecturas KV). */
export async function frescuraCatalogo(): Promise<Frescura> {
  if (frescuraCache && Date.now() < frescuraCache.hasta) return frescuraCache.valor;
  const kv = entorno().ARCHIVOS;
  let valor: Frescura;
  if (!kv) {
    valor = actual.origen === "incluido" ? { alDia: false, revisado: null, motivo: "sin conexión con el ERP (catálogo de respaldo)" } : { alDia: true, revisado: null };
  } else {
    const [estado, revisado] = await Promise.all([
      kv.get<EstadoSync>(CLAVE_ESTADO, "json").catch(() => null),
      kv.get(CLAVE_REVISADO).catch(() => null),
    ]);
    const ahora = Date.now();
    const tRev = revisado ? Date.parse(revisado) : NaN;
    if (actual.origen === "incluido") {
      valor = { alDia: false, revisado, desactualizadoDesde: estado && !estado.ok ? estado.desde : undefined, motivo: "catálogo de respaldo (sin copia del ERP)" };
    } else if (estado && !estado.ok && ahora - Date.parse(estado.desde) > DESACTUALIZADO_FALLA_MS) {
      valor = { alDia: false, revisado, desactualizadoDesde: estado.desde, motivo: estado.detalle ?? "el ERP no responde" };
    } else if (Number.isFinite(tRev) && ahora - tRev > DESACTUALIZADO_LATIDO_MS) {
      valor = { alDia: false, revisado, desactualizadoDesde: new Date(tRev + LATIDO_CADA_MS).toISOString(), motivo: "sin revisiones recientes del ERP" };
    } else {
      valor = { alDia: true, revisado };
    }
  }
  frescuraCache = { valor, hasta: Date.now() + 60_000 };
  return valor;
}

export type ResultadoSync = {
  resultado: "sin-cambios" | "actualizado" | "retenido" | "rechazado" | "sin-conexion";
  detalle?: string;
  productos?: number;
  cambios?: { nuevos: string[]; modificados: string[]; retirados: string[] };
};

function diferencias(antes: Datos | null, despues: Datos): ResultadoSync["cambios"] {
  const a = new Map((antes?.productos ?? []).map((p) => [p.slug, JSON.stringify(p)]));
  const d = new Map(despues.productos.map((p) => [p.slug, JSON.stringify(p)]));
  return {
    nuevos: [...d.keys()].filter((s) => !a.has(s)),
    modificados: [...d.keys()].filter((s) => a.has(s) && a.get(s) !== d.get(s)),
    retirados: [...a.keys()].filter((s) => !d.has(s)),
  };
}

/** La ejecuta la tarea programada: consulta el ERP y, si el catálogo cambió y
 * es válido, reemplaza la copia en KV. Nunca deja la web sin productos. */
export async function sincronizarConErp(): Promise<ResultadoSync> {
  const kv = entorno().ARCHIVOS;
  const previa = kv ? await kv.getWithMetadata<unknown, MetaCopia>(CLAVE_KV, "json").catch(() => null) : null;
  const datosPrevios = previa?.value && !validarCatalogo(previa.value) ? (previa.value as Datos) : null;
  const huellaPrevia = datosPrevios ? previa?.metadata?.huella : undefined;

  // Recuperación automática: si el ERP no responde a tiempo o responde 5xx
  // (p. ej. arranque en frío del Worker + D1), se reintenta UNA vez en la
  // misma ejecución con más plazo antes de registrar el fallo. Si igual falla,
  // la web sigue con la última copia válida y la tarea de 5 min reintenta.
  const cabeceras: Record<string, string> = huellaPrevia ? { "If-None-Match": `"${huellaPrevia}"` } : {};
  let r: Response | null = null;
  let causa = "";
  for (const espera of [ESPERA_ERP_MS, ESPERA_ERP_REINTENTO_MS]) {
    try {
      r = await pedirAlErp("/api/catalogo-publico", espera, cabeceras);
      if (r && r.status >= 500) {
        causa = `ERP respondió ${r.status}`;
        continue;
      }
      break;
    } catch (e) {
      r = null;
      const nombre = e instanceof Error ? e.name : "";
      causa = nombre === "TimeoutError" || nombre === "AbortError" ? `ERP sin respuesta en ${espera / 1000} s` : e instanceof Error ? e.message : "sin respuesta";
    }
  }
  if (!r && kv) await registrarEstado(kv, false, causa || "sin respuesta");
  if (r?.status === 304 && datosPrevios && huellaPrevia) {
    if (kv) await Promise.all([registrarEstado(kv, true), latido(kv)]);
    if (actual.version !== huellaPrevia) aplicar(armar(datosPrevios, "erp", huellaPrevia));
    return { resultado: "sin-cambios", productos: datosPrevios.productos.length };
  }
  if (!r || !r.ok) {
    if (kv && r) await registrarEstado(kv, false, `ERP respondió ${r.status}`);
    return { resultado: "sin-conexion", detalle: r ? `ERP respondió ${r.status}` : "ERP sin respuesta" };
  }

  let texto: string, datos: unknown;
  try {
    texto = await r.text();
    datos = JSON.parse(texto);
  } catch {
    if (kv) await registrarEstado(kv, false, "respuesta no es JSON");
    return { resultado: "rechazado", detalle: "la respuesta del ERP no es JSON válido" };
  }
  const motivo = validarCatalogo(datos);
  if (motivo) {
    if (kv) await registrarEstado(kv, false, `catálogo rechazado: ${motivo}`);
    return { resultado: "rechazado", detalle: motivo };
  }
  const nuevo = datos as Datos;
  const etag = r.headers.get("ETag")?.replace(/^W\//, "").replace(/"/g, "");
  const h = etag || (await huella(JSON.stringify({ ...nuevo, generado: "" })));
  if (kv) await Promise.all([registrarEstado(kv, true), latido(kv)]);
  if (h === huellaPrevia && datosPrevios) {
    if (actual.version !== h) aplicar(armar(datosPrevios, "erp", h));
    return { resultado: "sin-cambios", productos: datosPrevios.productos.length };
  }

  // Protección ante un cambio masivo (p. ej. un error que desactiva todo): si
  // desaparece más de la mitad de los productos se exige confirmación.
  if (kv && datosPrevios && datosPrevios.productos.length >= 10 && nuevo.productos.length < datosPrevios.productos.length * 0.5) {
    const p = (await kv.get<Pendiente>(CLAVE_PENDIENTE, "json").catch(() => null)) ?? null;
    const vistas = p?.huella === h ? p.vistas + 1 : 1;
    if (vistas < CONFIRMACIONES_CAMBIO_MASIVO) {
      const motivoRet = `de ${datosPrevios.productos.length} a ${nuevo.productos.length} productos`;
      await kv.put(CLAVE_PENDIENTE, JSON.stringify({ huella: h, vistas, desde: p?.huella === h ? p.desde : new Date().toISOString(), motivo: motivoRet } satisfies Pendiente));
      return { resultado: "retenido", detalle: `cambio masivo (${motivoRet}); confirmación ${vistas}/${CONFIRMACIONES_CAMBIO_MASIVO}` };
    }
    await kv.delete(CLAVE_PENDIENTE);
  }

  const cambios = diferencias(datosPrevios, nuevo);
  if (kv) await kv.put(CLAVE_KV, texto, { metadata: { huella: h, guardado: Date.now() } satisfies MetaCopia });
  aplicar(armar(nuevo, "erp", h));
  return { resultado: "actualizado", productos: nuevo.productos.length, cambios };
}

/** Copia en KV (la que leen las visitas). */
async function desdeCopia(): Promise<Catalogo | null> {
  try {
    const kv = entorno().ARCHIVOS;
    if (!kv) return null;
    const [copia, estado] = await Promise.all([
      kv.getWithMetadata<unknown, MetaCopia>(CLAVE_KV, "json"),
      kv.get<EstadoSync>(CLAVE_ESTADO, "json").catch(() => null),
    ]);
    if (validarCatalogo(copia.value)) return null;
    const datos = copia.value as Datos;
    const version = copia.metadata?.huella ?? (await huella(JSON.stringify({ ...datos, generado: "" })));
    return armar(datos, estado && !estado.ok ? "copia-kv" : "erp", version);
  } catch {
    return null;
  }
}

/** Índice de fotos ya copiadas al KV de la web ({ "images/...": versión }):
 * esas fotos se pueden servir aunque el ERP esté desconectado. */
export async function fotosCopiadas(): Promise<Record<string, string>> {
  const kv = entorno().ARCHIVOS;
  if (!kv) return {};
  return ((await kv.get<Record<string, string>>(CLAVE_FOTOS, "json").catch(() => null)) ?? {}) as Record<string, string>;
}

/** Estado de la última sincronización (diagnóstico). */
export async function estadoSincronizacion(): Promise<{ estado: EstadoSync | null; pendiente: Pendiente | null }> {
  const kv = entorno().ARCHIVOS;
  if (!kv) return { estado: null, pendiente: null };
  const [estado, pendiente] = await Promise.all([
    kv.get<EstadoSync>(CLAVE_ESTADO, "json").catch(() => null),
    kv.get<Pendiente>(CLAVE_PENDIENTE, "json").catch(() => null),
  ]);
  return { estado, pendiente };
}

// --- Copia anticipada de fotos -------------------------------------------
// Para que la web muestre TODAS las fotos aunque el ERP se caiga, cada vez que
// la tarea programada consulta el ERP se copian a KV las fotos nuevas o cambiadas
// (máx. 15 por ejecución: el plan Free permite 50 subsolicitudes). El índice
// "fotos/copiadas" ({ruta: versión}) evita listar KV en cada visita.
export type MetaFoto = { tipo: string; version?: string };
const TIPOS_FOTO: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
const CLAVE_FOTOS = "fotos/copiadas";
const MAX_FOTOS_POR_VEZ = 15;
let fotosAlDia = "";

/** Descarga una foto publicada del ERP y la guarda en KV. Devuelve los bytes o null. */
export async function copiarFotoDelErp(ruta: string, version: string): Promise<{ datos: ArrayBuffer; tipo: string } | null> {
  const kv = entorno().ARCHIVOS;
  const [, carpeta, archivo] = ruta.split("/");
  try {
    const r = await pedirAlErp(`/api/catalogo-publico/imagen/${carpeta}/${archivo}`, 6000);
    if (!r?.ok) return null;
    const datos = await r.arrayBuffer();
    const tipo = r.headers.get("content-type") ?? TIPOS_FOTO[archivo.split(".").pop()!.toLowerCase()] ?? "image/jpeg";
    await kv?.put(`img/${ruta}`, datos, { metadata: { tipo, version } satisfies MetaFoto });
    return { datos, tipo };
  } catch {
    return null;
  }
}

/** Copia a KV las fotos nuevas o cambiadas del catálogo del ERP. La ejecuta la
 * tarea programada (cada 5 min, ver publicar-pruebas.mjs) vía /api/estado-catalogo. */
export async function copiarFotosPendientes(c: Catalogo): Promise<number> {
  const kv = entorno().ARCHIVOS;
  if (!kv) return 0;
  const objetivo = Object.fromEntries(Object.entries(c.imagenes).map(([r, i]) => [r, String(i.version)]));
  const firma = JSON.stringify(objetivo);
  if (c.origen === "incluido" || firma === fotosAlDia) return 0;
  const copiadas = ((await kv.get(CLAVE_FOTOS, "json")) ?? {}) as Record<string, string>;
  const pendientes = Object.keys(objetivo).filter((r) => copiadas[r] !== objetivo[r]);
  for (const ruta of pendientes.slice(0, MAX_FOTOS_POR_VEZ)) {
    if (await copiarFotoDelErp(ruta, objetivo[ruta])) copiadas[ruta] = objetivo[ruta];
  }
  if (pendientes.length) await kv.put(CLAVE_FOTOS, JSON.stringify(copiadas));
  if (pendientes.length <= MAX_FOTOS_POR_VEZ) fotosAlDia = firma;
  return Math.max(0, pendientes.length - MAX_FOTOS_POR_VEZ);
}

/** Carga (o reutiliza) el catálogo para una visita. Nunca falla: en el peor
 * caso, el incluido. */
export async function cargarCatalogo(): Promise<Catalogo> {
  if (Date.now() < vence) return actual;
  cargando ??= (async () => {
    const copia = await desdeCopia();
    if (copia) return aplicar(copia);
    // Sin copia (primer arranque): se consulta el ERP directamente.
    const r = await sincronizarConErp().catch(() => null);
    if (r && (r.resultado === "actualizado" || r.resultado === "sin-cambios") && actual.origen === "erp") return actual;
    return aplicar(incluido(), 60_000); // se reintenta en 1 minuto
  })().finally(() => {
    cargando = null;
  });
  return cargando;
}

// La caché de páginas del Worker (scripts/nube/publicar-pruebas.mjs) usa la
// versión del catálogo como parte de la clave: así una página guardada nunca
// sobrevive a un cambio del catálogo.
(globalThis as Record<string, unknown>).__vlcCatalogo = {
  cargar: async () => (await cargarCatalogo()).version,
  version: () => actual.version,
};


// --- Reconstrucción automática por fotos nuevas --------------------------------
// Las fotos optimizadas se publican como archivos estáticos al compilar
// (scripts/nube/generar-fotos.mjs → lib/fotos-estaticas.json). Si el dueño
// cambia o agrega una foto/portada en el ERP, esa foto la sirve el Worker
// (nunca falta) y la tarea programada pide UNA reconstrucción a Cloudflare
// (Deploy Hook de Workers Builds, secreto DEPLOY_HOOK_URL). Máximo una
// solicitud por cada conjunto de fotos distinto y no más de una cada 15 min.
const CLAVE_RECONSTRUCCION = "fotos/reconstruccion-pedida";
const MAX_RECONSTRUCCIONES_DIA = 4;
const MAX_RECONSTRUCCIONES_MES = 40;
const INCLUIDAS = new Set(fotosEstaticas as string[]);
export async function pedirReconstruccionSiFaltanFotos(c: Catalogo): Promise<string> {
  const { DEPLOY_HOOK_URL: hook, ARCHIVOS: kv } = entorno();
  if (!hook || !kv || c.origen === "incluido") return "no aplica";
  const faltan = Object.entries(c.imagenes).map(([r, i]) => `${r}@${i.version}`).filter((x) => !INCLUIDAS.has(x));
  if (!faltan.length) return "al día";
  const huella = faltan.sort().join("|");
  const previa = (await kv.get(CLAVE_RECONSTRUCCION, "json")) as { huella: string; en: number; mes?: string; enMes?: number; dia?: string; enDia?: number } | null;
  if (previa && (previa.huella === huella || Date.now() - previa.en < 15 * 60_000)) return `ya pedida (${faltan.length} fotos)`;
  // Tope de minutos de compilación (plan gratuito: 3.000/mes; ~6 min por
  // compilación): máximo 4 al día y 40 al mes (~240 min, 8 % del cupo). Si se
  // alcanza, NO pasa nada malo: el Worker sigue sirviendo las fotos nuevas
  // (/_img al vuelo) y se publican como estáticas en la próxima compilación.
  const hoy = new Date().toISOString().slice(0, 10);
  const mes = hoy.slice(0, 7);
  const enMes = previa?.mes === mes ? (previa.enMes ?? 0) : 0;
  const enDia = previa?.dia === hoy ? (previa.enDia ?? 0) : 0;
  if (enDia >= MAX_RECONSTRUCCIONES_DIA || enMes >= MAX_RECONSTRUCCIONES_MES) return `tope alcanzado (${enDia} hoy, ${enMes} este mes): fotos servidas por el Worker`;
  const r = await fetch(hook, { method: "POST", signal: AbortSignal.timeout(10000) }).catch(() => null);
  if (!r?.ok) return `fallo al pedir (${r?.status ?? "sin respuesta"}): fotos servidas por el Worker`;
  await kv.put(CLAVE_RECONSTRUCCION, JSON.stringify({ huella, en: Date.now(), mes, enMes: enMes + 1, dia: hoy, enDia: enDia + 1 }));
  return `pedida (${faltan.length} fotos; ${enDia + 1} hoy, ${enMes + 1} este mes)`;
}

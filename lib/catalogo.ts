// Fuente del catálogo de la web: el ERP de Vivero Las Colonias.
//
// La web LEE el catálogo público del ERP (solo lectura, sin datos privados):
//   GET <CATALOGO_URL>/api/catalogo-publico
// y lo guarda como "último catálogo válido" en su propio Workers KV.
//
// Quién consulta al ERP: la TAREA PROGRAMADA de la web (cada 5 minutos, vía
// /api/estado-catalogo). Las visitas leen la copia en KV, así la carga sobre
// el ERP no depende del tráfico (límites gratuitos de D1/KV). Orden:
//   1. Copia en KV revisada contra el ERP hace menos de 15 min → origen "erp".
//   2. Si está vieja (la tarea no corre): se consulta al ERP directamente.
//   3. Si el ERP no responde o la respuesta no es válida: la última copia
//      válida en KV, aunque sea vieja → origen "copia-kv".
//   4. Si tampoco existe: el catálogo incluido en el código
//      (data/productos.json + data/categorias-botanicas.json) → "incluido".
// Así la web sigue funcionando aunque el ERP esté caído. Caché en memoria de
// cada instancia: 2 minutos (1 minuto si el ERP falló). Un cambio en el ERP
// se ve en la web en menos de ~10 minutos.
//
// La web NUNCA recibe clientes, ventas, costos, márgenes, precios especiales
// ni cantidades de inventario: el ERP no los publica.

import { env } from "cloudflare:workers";
import productosIncluidos from "@/data/productos.json";
import categoriasIncluidas from "@/data/categorias-botanicas.json";
import type { CategoriaBotanica, Producto } from "@/lib/types";
import { establecerPreciosMayoristas, PRECIOS_MAYORISTAS_POR_DEFECTO, type PreciosMayoristas } from "@/lib/precios";

type Entorno = { ARCHIVOS?: KVNamespace; CATALOGO_URL?: string; ENTORNO?: string; ERP?: Fetcher };
const entorno = () => env as unknown as Entorno;

/** Pide una ruta pública al ERP. En Cloudflare un Worker no puede llamar por
 * HTTP a otro Worker de la misma cuenta en workers.dev (error 1042), así que
 * se usa el "service binding" ERP (gratis, sin pasar por Internet) y, si no
 * existe (por ejemplo en desarrollo local), un fetch normal a CATALOGO_URL. */
export function pedirAlErp(ruta: string, espera: number): Promise<Response> | null {
  const { CATALOGO_URL: base, ERP } = entorno();
  if (!base) return null;
  const url = `${base.replace(/\/$/, "")}${ruta}`;
  const init = { signal: AbortSignal.timeout(espera), headers: { Accept: "application/json, image/*" } };
  return ERP ? ERP.fetch(url, init) : fetch(url, init);
}

export type OrigenCatalogo = "erp" | "copia-kv" | "incluido";
export type Catalogo = {
  productos: Producto[];
  categoriasBotanicas: CategoriaBotanica[];
  preciosMayoristas: PreciosMayoristas;
  /** "images/<carpeta>/<archivo>" → versión de la foto (para refrescar cachés). */
  imagenes: Record<string, { version: number }>;
  origen: OrigenCatalogo;
  generado: string;
};

const CLAVE_KV = "catalogo/ultimo-valido";
const DURACION_MS = 2 * 60_000;
const COPIA_VIGENTE_MS = 15 * 60_000;
type MetaCopia = { revisado: number; huella: string };
const ESPERA_ERP_MS = 4_000;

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
    imagenes: {},
    origen: "incluido",
    generado: "2026-11-04T17:28:33Z",
  };
}

/** Validación estricta antes de aceptar un catálogo como "válido". */
function validar(c: unknown): c is Omit<Catalogo, "origen"> & { version: number } {
  const x = c as Record<string, unknown>;
  if (!x || x.version !== 1 || !Array.isArray(x.productos) || x.productos.length === 0) return false;
  if (!Array.isArray(x.categoriasBotanicas) || typeof x.imagenes !== "object" || x.imagenes === null) return false;
  const camposPrivados = ["stockActual", "costoUnitario", "margen", "rut", "telefono", "email", "clienteId"];
  return (x.productos as Record<string, unknown>[]).every(
    (p) =>
      typeof p.id === "string" &&
      typeof p.slug === "string" &&
      /^[a-z0-9-]+$/.test(p.slug) &&
      typeof p.nombre === "string" &&
      typeof p.categoria === "string" &&
      (p.precio === null || typeof p.precio === "number") &&
      !camposPrivados.some((k) => k in p)
  );
}

let actual: Catalogo = incluido();
let vence = 0;
let cargando: Promise<Catalogo> | null = null;

/** Catálogo vigente (sincrónico). Siempre llamar antes a `cargarCatalogo()` (lo hace proxy.ts). */
export function catalogoActual(): Catalogo {
  return actual;
}

function aplicar(c: Catalogo): Catalogo {
  actual = c;
  establecerPreciosMayoristas(c.preciosMayoristas);
  return c;
}

async function huella(texto: string): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto)));
  return [...h].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function armar(datos: Omit<Catalogo, "origen">, origen: OrigenCatalogo): Catalogo {
  return {
    productos: normalizarProductos(datos.productos),
    categoriasBotanicas: datos.categoriasBotanicas,
    preciosMayoristas: datos.preciosMayoristas ?? PRECIOS_MAYORISTAS_POR_DEFECTO,
    imagenes: datos.imagenes,
    origen,
    generado: datos.generado,
  };
}

async function desdeErp(): Promise<Catalogo | null> {
  try {
    const r = await pedirAlErp("/api/catalogo-publico", ESPERA_ERP_MS);
    if (!r || !r.ok) return null;
    const texto = await r.text();
    const datos = JSON.parse(texto);
    if (!validar(datos)) return null;
    // Guarda la copia "último válido" (con la hora de revisión). Se reescribe
    // si cambió el contenido o cada ≥4 min para marcarla vigente; con la tarea
    // cada 5 min son ~290 escrituras/día (KV gratis: 1.000/día).
    const kv = entorno().ARCHIVOS;
    if (kv) {
      const { generado: _g, ...contenido } = datos;
      const h = await huella(JSON.stringify(contenido));
      const previa = (await kv.getWithMetadata<MetaCopia>(CLAVE_KV, "stream").then((x) => {
        x.value?.cancel().catch(() => {});
        return x.metadata;
      })) ?? null;
      if (!previa || previa.huella !== h || Date.now() - previa.revisado > 4 * 60_000) {
        await kv.put(CLAVE_KV, texto, { metadata: { revisado: Date.now(), huella: h } satisfies MetaCopia });
      }
    }
    return armar(datos, "erp");
  } catch {
    return null;
  }
}

/** Copia en KV. Con `soloVigente`, solo si se revisó contra el ERP hace < 15 min. */
async function desdeCopia(soloVigente: boolean): Promise<Catalogo | null> {
  try {
    const kv = entorno().ARCHIVOS;
    if (!kv) return null;
    const { value: datos, metadata } = await kv.getWithMetadata<unknown, MetaCopia>(CLAVE_KV, "json");
    if (!validar(datos)) return null;
    const vigente = !!metadata && Date.now() - metadata.revisado < COPIA_VIGENTE_MS;
    if (soloVigente && !vigente) return null;
    return armar(datos, vigente ? "erp" : "copia-kv");
  } catch {
    return null;
  }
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
  if (c.origen !== "erp" || firma === fotosAlDia) return 0;
  const copiadas = ((await kv.get(CLAVE_FOTOS, "json")) ?? {}) as Record<string, string>;
  const pendientes = Object.keys(objetivo).filter((r) => copiadas[r] !== objetivo[r]);
  for (const ruta of pendientes.slice(0, MAX_FOTOS_POR_VEZ)) {
    if (await copiarFotoDelErp(ruta, objetivo[ruta])) copiadas[ruta] = objetivo[ruta];
  }
  if (pendientes.length) await kv.put(CLAVE_FOTOS, JSON.stringify(copiadas));
  if (pendientes.length <= MAX_FOTOS_POR_VEZ) fotosAlDia = firma;
  return Math.max(0, pendientes.length - MAX_FOTOS_POR_VEZ);
}

/** Carga (o reutiliza) el catálogo. Nunca falla: en el peor caso, el incluido.
 * `consultarErp`: lo usa la tarea programada para revisar el ERP siempre. */
export async function cargarCatalogo(opciones: { consultarErp?: boolean } = {}): Promise<Catalogo> {
  if (!opciones.consultarErp && Date.now() < vence) return actual;
  const tarea = async () => {
    const c =
      (opciones.consultarErp ? null : await desdeCopia(true)) ??
      (await desdeErp()) ??
      (await desdeCopia(false)) ??
      incluido();
    // Si el ERP falló, se reintenta antes (1 minuto).
    vence = Date.now() + (c.origen === "erp" ? DURACION_MS : 60_000);
    return aplicar(c);
  };
  if (opciones.consultarErp) return tarea();
  cargando ??= tarea().finally(() => {
    cargando = null;
  });
  return cargando;
}

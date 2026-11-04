#!/usr/bin/env node
// Exporta el catálogo real del ERP hacia data/productos.json, incluyendo
// la ficha botánica (VariedadRosal) y su fotografía.
//
// Es de SOLO LECTURA respecto de la base del ERP: ejecuta un único SELECT
// contra el archivo dev.db del ERP a través del CLI `sqlite3` y nunca
// escribe, modifica ni migra nada en ese proyecto. Lo único que este script
// escribe es dentro de la propia web (data/productos.json y una copia de
// cada fotografía en public/images/rosales/) -- el ERP sigue siendo la
// única fuente editable; esto es solo una sincronización de lectura.
//
// Uso:
//   npm run sync-erp
//   ERP_DB_PATH=/ruta/al/dev.db npm run sync-erp

import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");

const DB_PATH =
  process.env.ERP_DB_PATH ?? resolve(ROOT, "..", "ERP vivero las colonias", "dev.db");
const ERP_ROOT = dirname(DB_PATH);
const ERP_UPLOADS_DIR = resolve(ERP_ROOT, "public", "uploads", "rosales");

const OUT_PATH = resolve(ROOT, "data", "productos.json");
// Las fotos de rosales van a images/rosales y las del resto del catálogo a
// images/plantas -- las mismas carpetas donde las busca la web
// (GaleriaProducto / GridProductos según la categoría).
const WEB_IMAGES_DIR = resolve(ROOT, "public", "images", "rosales");
const WEB_IMAGES_PLANTAS_DIR = resolve(ROOT, "public", "images", "plantas");

// Reglas de las fichas botánicas (vocabularios, qué se publica y cómo se
// calculan las categorías automáticas). Se importan DIRECTO desde el ERP
// para que haya una sola fuente de verdad: si el ERP cambia una regla, la
// web la toma en la próxima sincronización sin tocar este script.
const REGLAS_BOTANICAS_PATH = resolve(ERP_ROOT, "lib", "botanica-reglas.mjs");
// Nombres y descripciones de las categorías automáticas (pleno sol, bajo
// consumo de agua, etc.), también tomados del ERP, para los filtros de la web.
const OUT_CATEGORIAS_PATH = resolve(ROOT, "data", "categorias-botanicas.json");

const EXTENSIONES_IMAGEN = ["jpg", "jpeg", "png", "webp"];

// Precios: desde el 21-10-2026 TODOS los productos (rosales incluidos) usan
// su propio Producto.precioVenta del ERP. Antes los rosales usaban tarifas
// fijas por forma ($5.000 / $8.500 / $12.000) escritas acá; se eliminaron
// para que el precio individual de cada variedad cargado en el ERP sea el
// que se publica. Ver resolverPrecioPublico() más abajo.

// Gemelo de lib/config.ts (LIMITAR_POR_STOCK) -- este script no puede
// importar ese archivo TypeScript directamente al ser Node plano, así que
// se mantiene sincronizado a mano. Con esto en `false`, todo producto
// activo queda "disponible" para poder seleccionarse y agregarse al
// carrito aunque el ERP todavía no tenga stock real cargado; el número de
// stock real se sigue exportando igual (ver más abajo), listo para cuando
// se active el límite.
const LIMITAR_POR_STOCK = false;

function consultar(sql) {
  const salida = execFileSync("sqlite3", ["-json", DB_PATH, sql], { encoding: "utf-8" });
  return JSON.parse(salida || "[]");
}

/**
 * Fichas botánicas publicables del ERP (ver sqlFichas), ya preparadas para la web (solo
 * datos confirmados: lo marcado "por confirmar" nunca sale del ERP).
 * Devuelve un Map fichaId -> ficha. Si el ERP todavía no tiene la tabla o
 * el archivo de reglas (versión anterior), devuelve un Map vacío y el
 * catálogo se exporta exactamente como antes.
 */
async function cargarFichasPublicadas() {
  const fichas = new Map();
  if (!existsSync(REGLAS_BOTANICAS_PATH)) return fichas;
  const tabla = consultar("SELECT name FROM sqlite_master WHERE type='table' AND name='FichaBotanica';");
  if (tabla.length === 0) return fichas;

  const { normalizarFicha, fichaParaWeb, leerUmbrales, CATEGORIAS_BOTANICAS } = await import(
    pathToFileURL(REGLAS_BOTANICAS_PATH).href
  );
  // Criterios vigentes de las categorías (editables en el ERP).
  const tieneConfig =
    consultar("SELECT name FROM sqlite_master WHERE type='table' AND name='ConfiguracionBotanica';").length > 0;
  const umbrales = leerUmbrales(tieneConfig ? consultar("SELECT * FROM ConfiguracionBotanica WHERE id = 'global';")[0] : null);
  const categorias = CATEGORIAS_BOTANICAS.map(({ slug, label, descripcion }) => ({
    slug,
    label,
    descripcion: descripcion(umbrales),
  }));
  writeFileSync(OUT_CATEGORIAS_PATH, JSON.stringify(categorias, null, 2) + "\n", "utf-8");

  // Una ficha sale a la web cuando está marcada como publicada en el ERP o
  // cuando tiene al menos una presentación comercial ACTIVA y completa
  // (presentación + precio): activar el producto en el ERP es la decisión
  // de publicarlo. Lo marcado "por confirmar" igual nunca sale del ERP.
  const sqlFichas =
    "SELECT * FROM FichaBotanica WHERE publicada = 1 OR id IN (" +
    "SELECT fichaBotanicaId FROM Producto WHERE estado = 'Activo' AND categoria <> 'Rosal' " +
    "AND precioVenta > 0 AND TRIM(IFNULL(subcategoria, '')) <> '' AND fichaBotanicaId IS NOT NULL);";
  for (const fila of consultar(sqlFichas)) {
    fichas.set(fila.id, fichaParaWeb(normalizarFicha(fila), umbrales));
  }
  return fichas;
}

async function exportarDesdeErp() {
  if (!existsSync(DB_PATH)) {
    throw new Error(
      `No se encontró el dev.db del ERP en "${DB_PATH}". ` +
        `Indica la ruta con la variable de entorno ERP_DB_PATH.`
    );
  }

  const fichasPublicadas = await cargarFichasPublicadas();
  const tieneColumnaFicha = consultar("PRAGMA table_info(Producto);").some((c) => c.name === "fichaBotanicaId");

  const query =
    "SELECT p.id, p.nombre, p.categoria, p.subcategoria, p.precioVenta, p.stockActual, " +
    (tieneColumnaFicha ? "p.fichaBotanicaId AS fichaBotanicaId, " : "") +
    "p.fotoUrl AS productoFotoUrl, " +
    "v.tipoFloracion AS tipoFloracion, v.color AS color, v.aromatica AS aromatica, v.resumen AS resumen " +
    "FROM Producto p LEFT JOIN VariedadRosal v ON v.id = p.variedadRosalId " +
    "WHERE p.estado = 'Activo' ORDER BY p.nombre, p.subcategoria;";

  const salida = execFileSync("sqlite3", ["-json", DB_PATH, query], {
    encoding: "utf-8",
  });

  // Plantas (no rosales) sin presentación o sin precio confirmados no se
  // publican aunque estén activas: quedan solo en el ERP hasta completarse.
  const filasTodas = JSON.parse(salida || "[]");
  const filas = filasTodas.filter(
    (f) => f.categoria === "Rosal" || (Number(f.precioVenta) > 0 && String(f.subcategoria ?? "").trim() !== "")
  );
  const omitidas = filasTodas.length - filas.length;

  // Tramos de precio por cantidad (ej. +50 unidades = $4.200). Hoy la tabla
  // está vacía en el ERP -- se deja lista para cuando el usuario cargue
  // tramos reales ahí, sin que este script necesite cambiar.
  const escalasQuery = "SELECT productoId, cantidadMinima, precio FROM PrecioPorCantidad ORDER BY cantidadMinima;";
  const escalasSalida = execFileSync("sqlite3", ["-json", DB_PATH, escalasQuery], { encoding: "utf-8" });
  const escalasFilas = JSON.parse(escalasSalida || "[]");
  const escalasPorProducto = new Map();
  for (const e of escalasFilas) {
    const lista = escalasPorProducto.get(e.productoId) ?? [];
    lista.push({ cantidadMinima: e.cantidadMinima, precio: Math.round(Number(e.precio) || 0) });
    escalasPorProducto.set(e.productoId, lista);
  }

  // Galería (ProductoFoto, ERP con galería de fotos). La primera foto de
  // cada producto es la portada y sale como siempre (Producto.fotoUrl ->
  // <slug>.ext); las siguientes se copian como <slug>__2.ext, <slug>__3.ext…
  // y el producto lleva `fotosGaleria` (total de fotos) solo si tiene más de
  // una, así los productos con una sola foto se exportan igual que antes.
  const tieneGaleria =
    consultar("SELECT name FROM sqlite_master WHERE type='table' AND name='ProductoFoto';").length > 0;
  const galeriaPorProducto = new Map();
  if (tieneGaleria) {
    for (const f of consultar("SELECT productoId, url FROM ProductoFoto ORDER BY productoId, orden, createdAt;")) {
      const lista = galeriaPorProducto.get(f.productoId) ?? [];
      lista.push(f.url);
      galeriaPorProducto.set(f.productoId, lista);
    }
  }

  let fotosSincronizadas = 0;
  let fotosAdicionales = 0;

  const productos = filas.map((fila) => {
    const slug = slugify(`${fila.nombre}${fila.subcategoria ? "-" + fila.subcategoria : ""}`);
    const carpetaFotos = fila.categoria === "Rosal" ? WEB_IMAGES_DIR : WEB_IMAGES_PLANTAS_DIR;
    if (sincronizarFoto(slug, fila.productoFotoUrl, carpetaFotos)) fotosSincronizadas++;
    const adicionales = (galeriaPorProducto.get(fila.id) ?? []).slice(1);
    adicionales.forEach((url, i) => {
      if (sincronizarFoto(`${slug}__${i + 2}`, url, carpetaFotos)) fotosAdicionales++;
    });
    limpiarAdicionalesSobrantes(slug, adicionales.length + 1, carpetaFotos);

    const stock = Math.max(0, Math.round(Number(fila.stockActual) || 0));

    // Ficha botánica compartida (solo si está publicada en el ERP). Las
    // claves se agregan únicamente cuando existe ficha, así los productos
    // sin ficha (todos los rosales) se exportan exactamente igual que antes.
    const ficha = fila.fichaBotanicaId ? fichasPublicadas.get(fila.fichaBotanicaId) : undefined;
    const descripcionFicha = ficha?.apartados.find((a) => a.clave === "descripcion")?.texto;

    return {
      id: fila.id,
      slug,
      nombre: fila.nombre,
      categoria: fila.categoria,
      subcategoria: fila.subcategoria ?? null,
      precio: resolverPrecioPublico(fila),
      escalasPrecio: escalasPorProducto.get(fila.id) ?? [],
      // Stock real del ERP -- se exporta siempre, independientemente de si
      // el límite está activo, para que la estructura esté lista de
      // antemano. `disponible` solo se deriva del stock cuando
      // LIMITAR_POR_STOCK está activo; mientras esté en `false`, cualquier
      // producto activo del catálogo queda disponible para agregarse al
      // carrito aunque su stock real todavía sea 0.
      stock,
      disponible: LIMITAR_POR_STOCK ? stock > 0 : true,
      imagen: null,
      tipoFloracion: fila.tipoFloracion ?? null,
      color: fila.color ?? null,
      aromatica: fila.aromatica === null || fila.aromatica === undefined ? null : Boolean(fila.aromatica),
      descripcion: fila.resumen ?? descripcionFicha ?? undefined,
      ...(ficha
        ? { fichaId: fila.fichaBotanicaId, ficha, categoriasBotanicas: ficha.categorias }
        : {}),
      ...(adicionales.length > 0 ? { fotosGaleria: adicionales.length + 1 } : {}),
    };
  });

  mkdirSync(dirname(OUT_PATH), { recursive: true });
  writeFileSync(OUT_PATH, JSON.stringify(productos, null, 2) + "\n", "utf-8");

  console.log(`Exportados ${productos.length} productos reales desde el ERP -> ${OUT_PATH}`);
  console.log(`Fotografías sincronizadas desde el ERP: ${fotosSincronizadas}`);
  if (fotosAdicionales > 0) console.log(`Fotografías de galería (adicionales a la portada): ${fotosAdicionales}`);
  if (omitidas > 0) console.log(`Plantas activas omitidas por falta de presentación o precio: ${omitidas}`);
  console.log(
    `Fichas botánicas publicadas: ${fichasPublicadas.size} (${productos.filter((p) => p.ficha).length} presentaciones con ficha)`
  );
}

/**
 * Copia la fotografía de UNA forma de cultivo puntual (Producto.fotoUrl,
 * ej. "Cocktail · Trepadora") desde public/uploads/rosales del ERP hacia
 * public/images/rosales de la web, con el nombre de archivo que espera
 * resolverImagenPublica (slug.ext) -- el slug ya incluye la subcategoría,
 * así que cada forma se sincroniza de forma independiente. Si el ERP
 * todavía no tiene foto para esa forma puntual, no toca nada -- así se
 * conserva cualquier fotografía cargada manualmente antes de que existiera
 * esta conexión.
 */
function sincronizarFoto(slug, fotoUrlErp, carpetaDestino = WEB_IMAGES_DIR) {
  if (!fotoUrlErp) return false;

  const nombreArchivoErp = basename(fotoUrlErp);
  // Fotos de rosales: public/uploads/rosales del ERP (como siempre). Fotos
  // del resto del catálogo: public/uploads/plantas.
  const carpetaErp = fotoUrlErp.startsWith("/uploads/plantas/")
    ? resolve(ERP_ROOT, "public", "uploads", "plantas")
    : ERP_UPLOADS_DIR;
  const rutaOrigen = resolve(carpetaErp, nombreArchivoErp);
  if (!existsSync(rutaOrigen)) return false;

  const ext = (nombreArchivoErp.split(".").pop() || "jpg").toLowerCase();
  mkdirSync(carpetaDestino, { recursive: true });

  // Limpia otras extensiones del mismo slug para que resolverImagenPublica
  // no encuentre una versión vieja ambigua junto a la nueva.
  for (const otraExt of EXTENSIONES_IMAGEN) {
    if (otraExt === ext) continue;
    const rutaVieja = resolve(carpetaDestino, `${slug}.${otraExt}`);
    if (existsSync(rutaVieja)) rmSync(rutaVieja);
  }

  copyFileSync(rutaOrigen, resolve(carpetaDestino, `${slug}.${ext}`));
  return true;
}

/** Borra fotos de galería que ya no existen en el ERP (<slug>__N.ext con
 * N > total), para que una foto eliminada desaparezca también de la web. */
function limpiarAdicionalesSobrantes(slug, total, carpeta) {
  if (!existsSync(carpeta)) return;
  // Los slugs solo tienen a-z, 0-9 y guiones (ver slugify), no hace falta escaparlos.
  const patron = new RegExp(`^${slug}__(\\d+)\\.(jpg|jpeg|png|webp)$`);
  for (const nombre of readdirSync(carpeta)) {
    const m = patron.exec(nombre);
    if (m && Number(m[1]) > total) rmSync(resolve(carpeta, nombre));
  }
}

// Precio público = Producto.precioVenta del ERP, el mismo para todas las
// categorías (cada rosal tiene su precio individual por variedad + forma).
function resolverPrecioPublico(fila) {
  const precio = Math.round(Number(fila.precioVenta) || 0);
  return precio > 0 ? precio : null; // null => "Consultar precio" en la web
}

function slugify(texto) {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

await exportarDesdeErp();

import { env } from "cloudflare:workers";
import { cargarCatalogo, copiarFotoDelErp, type MetaFoto } from "@/lib/catalogo";
import { esFotoDeCatalogo } from "@/lib/images";

// Sirve /images/... (en Vercel eran archivos de public/images).
//  - Fotos de productos (images/rosales|plantas/...): del ERP, con copia en
//    el KV de la web; si el ERP no responde se sirve la última copia.
//  - Imágenes propias del sitio (portada, paisajismo, nosotros...) y fotos
//    del catálogo de respaldo: del KV de la web (se suben al publicar).
type Entorno = { ARCHIVOS: KVNamespace };
type Meta = MetaFoto;
const TIPOS: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

function responder(datos: ArrayBuffer, tipo: string) {
  return new Response(datos, {
    headers: { "Content-Type": tipo, "Cache-Control": "public, max-age=86400", "X-Content-Type-Options": "nosniff" },
  });
}

export async function GET(_req: Request, { params }: { params: Promise<{ ruta: string[] }> }) {
  const partes = (await params).ruta;
  if (!partes.every((p) => /^[A-Za-z0-9_.-]+$/.test(p) && p !== "..")) return new Response("No encontrado", { status: 404 });
  const ruta = `images/${partes.join("/")}`;
  const ext = (partes.at(-1)?.split(".").pop() ?? "").toLowerCase();
  if (!TIPOS[ext]) return new Response("No encontrado", { status: 404 });
  const e = env as unknown as Entorno;
  const copia = await e.ARCHIVOS.getWithMetadata<Meta>(`img/${ruta}`, "arrayBuffer");

  const c = await cargarCatalogo();
  // Fotos de productos y portadas publicadas por el ERP (ERP → Catálogo web).
  const esCatalogo = esFotoDeCatalogo(ruta) || (c.origen !== "incluido" && !!c.imagenes[ruta]);
  if (esCatalogo && c.origen !== "incluido") {
    const img = c.imagenes[ruta];
    if (!img) return new Response("No encontrado", { status: 404 });
    const version = String(img.version);
    if (copia.value && copia.metadata?.version === version) return responder(copia.value, copia.metadata.tipo);
    const nueva = await copiarFotoDelErp(ruta, version);
    if (nueva) return responder(nueva.datos, nueva.tipo);
    // ERP no disponible: se usa la última copia, si existe.
    if (copia.value) return responder(copia.value, copia.metadata?.tipo ?? TIPOS[ext]);
    return new Response("No encontrado", { status: 404 });
  }
  if (copia.value) return responder(copia.value, copia.metadata?.tipo ?? TIPOS[ext]);
  return new Response("No encontrado", { status: 404 });
}

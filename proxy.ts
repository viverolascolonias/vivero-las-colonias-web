import { NextResponse, type NextRequest } from "next/server";
import { env } from "cloudflare:workers";
import { cargarCatalogo } from "@/lib/catalogo";
import { redireccionPara } from "@/lib/redirecciones";

// Antes de cada página: asegura el catálogo vigente (copia del ERP en KV, con
// caché de 2 minutos; ver lib/catalogo.ts) y redirige (301) las fichas de
// productos Descontinuados. Fuera de producción se pide a los buscadores no
// indexar nada (además lo refuerza el Worker en TODAS las respuestas).
export async function proxy(req: NextRequest) {
  const c = await cargarCatalogo();
  const destino = redireccionPara(req.nextUrl.pathname, c);
  const r = destino ? NextResponse.redirect(new URL(destino, req.url), 301) : NextResponse.next();
  if ((env as unknown as { ENTORNO?: string }).ENTORNO !== "produccion") r.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive, noimageindex");
  return r;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};

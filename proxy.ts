import { NextResponse } from "next/server";
import { env } from "cloudflare:workers";
import { cargarCatalogo } from "@/lib/catalogo";

// Antes de cada página: asegura el catálogo vigente del ERP (con caché de 5
// minutos y copia de respaldo; ver lib/catalogo.ts). En el entorno de
// PRUEBAS además se pide a los buscadores no indexar nada, para no competir
// con www.viverolascolonias.cl.
export async function proxy() {
  await cargarCatalogo();
  const r = NextResponse.next();
  if ((env as unknown as { ENTORNO?: string }).ENTORNO !== "produccion") r.headers.set("X-Robots-Tag", "noindex, nofollow");
  return r;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};

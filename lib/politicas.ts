// Políticas comerciales y legales (contenido/politicas/*.md).
//
// POLITICAS_APROBADAS: mientras sea false (borradores en revisión), las
// páginas llevan noindex, NO entran al sitemap y muestran la franja
// «Borrador en revisión». Cambiar a true SOLO con la aprobación de la dueña.
import { markdownAHtml, type Documento } from "@/lib/markdown";
import terminos from "@/contenido/politicas/terminos-y-condiciones.md?raw";
import envios from "@/contenido/politicas/envios-embalaje-entregas.md?raw";
import garantias from "@/contenido/politicas/garantias-cambios-devoluciones.md?raw";
import privacidad from "@/contenido/politicas/privacidad.md?raw";
import recepcion from "@/contenido/politicas/guia-recepcion-plantas.md?raw";
import cuidados from "@/contenido/politicas/guia-cuidados-post-recepcion.md?raw";
import faq from "@/contenido/politicas/preguntas-frecuentes.md?raw";

import { POLITICAS_APROBADAS, POLITICAS_VISIBLES, COMPILACION_PRODUCCION } from "@/lib/politicasConfig";
export { POLITICAS_APROBADAS, POLITICAS_VISIBLES, COMPILACION_PRODUCCION };

export type Politica = Documento & { slug: string; descripcion: string; grupo: "Condiciones" | "Guías y ayuda" };

const FUENTES: { slug: string; md: string; descripcion: string; grupo: Politica["grupo"] }[] = [
  { slug: "terminos-y-condiciones", md: terminos, grupo: "Condiciones", descripcion: "Condiciones de compra de plantas en Vivero Las Colonias: productos, precios, proceso de pedido por WhatsApp, entregas, garantías y atención al cliente." },
  { slug: "envios-embalaje-entregas", md: envios, grupo: "Condiciones", descripcion: "Retiro en el vivero, despacho particular y envío por Bluexpress a todo Chile: costos de embalaje, transporte y cómo enviamos los rosales." },
  { slug: "garantias-cambios-devoluciones", md: garantias, grupo: "Condiciones", descripcion: "Garantías, cambios y devoluciones de Vivero Las Colonias: errores de variedad, daños de transporte, reposiciones y derechos del consumidor." },
  { slug: "privacidad", md: privacidad, grupo: "Condiciones", descripcion: "Qué datos personales recopila Vivero Las Colonias al gestionar tu pedido, para qué los usamos, con quién los compartimos y cómo ejercer tus derechos." },
  { slug: "guia-recepcion-plantas", md: recepcion, grupo: "Guías y ayuda", descripcion: "Qué hacer al recibir tus plantas: revisión del pedido, estrés normal del traslado, primeros cuidados y rosales en bolsa de cultivo." },
  { slug: "guia-cuidados-post-recepcion", md: cuidados, grupo: "Guías y ayuda", descripcion: "Cuidados generales para las primeras semanas después de recibir tus plantas: adaptación, plantación, riego, poda y asesoría gratuita." },
  { slug: "preguntas-frecuentes", md: faq, grupo: "Guías y ayuda", descripcion: "Respuestas sobre pedidos, pagos, despachos a regiones, costo de embalaje, retiro en el vivero, recepción de plantas y precios por cantidad." },
];

export const POLITICAS: Politica[] = FUENTES.map((f) => ({ slug: f.slug, descripcion: f.descripcion, grupo: f.grupo, ...markdownAHtml(f.md) }));

export function politicaPorSlug(slug: string): Politica | undefined {
  return POLITICAS.find((p) => p.slug === slug);
}

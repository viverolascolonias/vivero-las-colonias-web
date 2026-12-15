// Interruptores de las políticas, SIN el contenido (este archivo puede llegar
// al navegador; los textos .md y sus notas internas, no).
//
// POLITICAS_APROBADAS: mientras sea false (borradores), noindex, fuera del
// sitemap y franja «Borrador en revisión». Cambiar a true SOLO con la
// aprobación de la dueña.
export const POLITICAS_APROBADAS = false;

/** Compilación de producción (Workers Builds de vivero-web). */
export const COMPILACION_PRODUCCION = process.env.VLC_ENTORNO_COMPILACION === "produccion";

/** Mientras no estén aprobadas, las políticas SOLO existen en pruebas/local:
 * en producción responden 404 y no se enlazan (decisión de la dueña 15-12-2026). */
export const POLITICAS_VISIBLES = POLITICAS_APROBADAS || !COMPILACION_PRODUCCION;

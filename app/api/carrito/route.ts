import { cargarCatalogo } from "@/lib/catalogo";
import { catalogoCarrito } from "@/lib/carritoServidor";

// Precios y disponibilidad VIGENTES para revalidar el carrito justo antes de
// enviar un pedido por WhatsApp. Solo datos públicos (lo mismo que ya va en
// cada página); nunca stock, costos ni datos de clientes.
export async function GET() {
  await cargarCatalogo();
  return Response.json(catalogoCarrito(), { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}

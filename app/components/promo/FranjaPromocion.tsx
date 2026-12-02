// Franja de la promoción de rosales arbustivos. Sus textos, precio y fecha de
// término se administran en el ERP (Configuración de precios → Promoción) y
// llegan con el catálogo público: no hace falta cambiar código para crear,
// modificar o retirar una promoción. Desaparece sola al vencer.
import { catalogoActual } from "@/lib/catalogo";
import { promocionVigente } from "@/lib/precios";
import FranjaPromocionCliente from "./FranjaPromocionCliente";

export default function FranjaPromocion({ enlace = false }: { enlace?: boolean }) {
  const promo = catalogoActual().preciosMayoristas.promocion;
  if (!promocionVigente(promo) || !promo.textoPrincipal) return null;
  return <FranjaPromocionCliente promo={promo} enlace={enlace} />;
}

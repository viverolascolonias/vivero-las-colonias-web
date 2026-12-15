# Políticas comerciales y legales — puntos que requieren decisión o revisión (15-12-2026)

Textos en `contenido/politicas/*.md` (borradores; la de garantías es el texto
exacto entregado por la dueña el 14-12-2026). NINGUNO se publica sin su
aprobación. Claude no es abogado: se recomienda revisión jurídica.

## Decisiones comerciales de la dueña
1. RUT de Vivero Las Colonias SpA (términos y privacidad).
2. Medios de pago aceptados y plazo para pagar tras la confirmación.
3. ¿Precios publicados con IVA incluido? (confirmar con el contador; hoy la
   convención del ERP para plantas es precio público con IVA).
4. Plazo de conservación de datos (contador).
5. Plazo de respuesta a reclamos y medio/plazo de devolución de dinero.
6. Quién paga el traslado de una reposición o devolución por defecto.

## Revisión jurídica
7. Derecho a retracto (Ley 19.496 art. 3 bis b): mantenerlo (10 días desde la
   recepción) o comunicar su exclusión para plantas vivas según el reglamento
   publicado el 27-08-2024. Los textos de garantías, términos y FAQ deben
   quedar coherentes con la decisión, y la exclusión (si se adopta) debe
   mostrarse en el carrito ANTES de enviar el pedido.
8. Garantías (texto de la dueña), correcciones propuestas:
   - Indicar el plazo de garantía legal: 6 meses desde la recepción.
   - Sección 7: «Como beneficio comercial voluntario, no ofrecemos
     devoluciones…» → «No realizamos devoluciones de dinero por simple cambio
     de preferencia, sin perjuicio del derecho a retracto y de la garantía
     legal establecidos por la ley.»
   - Mantener garantía y retracto en secciones separadas.
9. Privacidad: vigencia de la Ley 21.719 (1-12-2026 según su texto; hubo un
   proyecto para postergarla a 15-10-2027). Redactada para cumplir ambos
   escenarios (cita Ley 19.628 «y sus modificaciones»).
10. Canal formal de contacto: contacto@viverolascolonias.cl NO recibe correo
    hoy (sin MX). Solución: Cloudflare Email Routing gratis tras migrar el
    dominio (27-12). No publicar políticas que remitan a ese correo antes.

## Contradicciones revisadas
- Embalaje: la regla anterior ($5.000 por cada 6 plantas, lib/entrega.ts) queda
  reemplazada por $5.000 cada 5 plantas SOLO para Bluexpress; despacho
  particular y retiro sin embalaje (confirmado 14-12-2026). Sin otras
  contradicciones con acuerdos previos (descuentos mayoristas de arbustivas,
  precios individuales, promociones desde el ERP, retiro con cita previa).
- «Disponibilidad sujeta a confirmación por WhatsApp» (lib/config.ts) es
  coherente con los términos (confirmación antes del pago).


## Decisiones de la dueña (15-12-2026) — aplicadas a los borradores
- RUT 78.520.159-0 (dígito verificador válido por módulo 11; no verificado
  contra el registro del SII desde la sesión).
- Pagos: transferencia y efectivo presencial; 48 h desde la confirmación;
  liberación de reserva previo aviso (ERP: alertas, sin cancelación automática).
- Reclamos: 2 días hábiles (objetivo); devoluciones por transferencia en 10
  días hábiles (objetivo); prevalecen los plazos legales.
- Costos de errores atribuibles al vivero: a cargo del vivero.
- Retracto: SE MANTIENE (opción A). No se excluye sin revisión jurídica.
- Garantías: 3 correcciones incorporadas (6 meses; frase sección 7;
  garantía y retracto separados como secciones 9 y 10).
- Correo: contacto@ → Email Routing a viverolascoloniaspaine@gmail.com en la
  migración; mientras tanto la web muestra Gmail + WhatsApp (en pruebas).

## Aún pendiente (no bloquea el desarrollo)
- IVA: la dueña informó que los precios actuales NO incluyen IVA; contradice
  la convención de nov-2026 (precio público con IVA). Contador debe resolver
  antes de publicar; la ley exige informar el precio final total.
- Retracto: quién paga el traslado de vuelta y cómo se acredita el estado de
  una planta viva devuelta (revisión jurídica).
- Confirmación escrita del contrato: SERNAC indica que si la empresa no envía
  confirmación escrita, el plazo de retracto se extiende a 90 días → el
  vivero debe enviar siempre la confirmación por escrito (WhatsApp/correo).
- Vigencia Ley 21.719 (1-12-2026 vs 15-10-2027 por Ley 21.855): confirmar.
- Plazo tributario de conservación de datos: contador.

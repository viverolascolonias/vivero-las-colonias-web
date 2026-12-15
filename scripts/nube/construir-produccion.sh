#!/usr/bin/env bash
# Compilación de la WEB DEFINITIVA en Workers Builds (Cloudflare, gratis).
#
# Producción usa SIEMPRE la versión aprobada anotada en despliegue/produccion.txt
# (un commit ya probado), aunque la rama tenga cambios más nuevos en prueba.
# Cada compilación descarga las fotos y portadas VIGENTES del ERP y las publica
# optimizadas como archivos estáticos (gratis, fuera del cupo de solicitudes).
#
# Se ejecuta al cambiar despliegue/produccion.txt (ruta vigilada en Workers
# Builds) o cuando la web lo pide sola porque cambió una foto en el ERP
# (Deploy Hook). Publicar: comando de despliegue
#   npx wrangler deploy -c .cloudflare/despliegue/wrangler.jsonc
set -euo pipefail

# git checkout cambia este mismo archivo: se ejecuta una copia.
if [ "${VLC_COPIA:-}" != "1" ]; then
  copia="$(mktemp)"; cp "$0" "$copia"
  VLC_COPIA=1 exec bash "$copia" "$@"
fi

APROBADO="$(tr -d ' \r\n' < despliegue/produccion.txt)"
if ! [[ "$APROBADO" =~ ^[0-9a-f]{40}$ ]]; then echo "despliegue/produccion.txt no tiene un commit válido"; exit 1; fi
echo "Versión aprobada de producción: $APROBADO"
git fetch --quiet --depth=1 origin "$APROBADO" 2>/dev/null || git fetch --quiet origin
git checkout --quiet --force "$APROBADO"

npm ci --no-audit --no-fund
node scripts/nube/manifiesto-imagenes.mjs
CATALOGO_URL="https://vivero-erp.viverolascolonias.workers.dev" node scripts/nube/generar-fotos.mjs .cloudflare/fotos
VLC_ENTORNO_COMPILACION=produccion npm run build:vinext
KV_PRODUCCION="423e96f412e64eea9f83c6975b884e1e" node scripts/nube/publicar-pruebas.mjs --produccion --estaticos --solo-preparar

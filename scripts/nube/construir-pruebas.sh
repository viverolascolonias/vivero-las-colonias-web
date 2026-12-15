#!/usr/bin/env bash
# Compilación de la WEB DE PRUEBAS en Workers Builds (Cloudflare, gratis).
#
# Cada push a claude/web-cloudflare-pruebas publica la rama en `vivero-web-prueba`
# (ENTORNO=pruebas: noindex, ERP de pruebas `vivero-erp-prueba`). Producción
# (`vivero-web`) NO se toca: esa usa scripts/nube/construir-produccion.sh y la
# versión aprobada de despliegue/produccion.txt.
#
# Workers Builds (Worker vivero-web-prueba):
#   Rama:                    claude/web-cloudflare-pruebas
#   Comando de compilación:  bash scripts/nube/construir-pruebas.sh
#   Comando de despliegue:   npx wrangler deploy -c .cloudflare/despliegue/wrangler.jsonc
#   Rutas vigiladas:         (todas)
set -euo pipefail
npm ci --no-audit --no-fund
node scripts/nube/manifiesto-imagenes.mjs
CATALOGO_URL="https://vivero-erp-prueba.viverolascolonias.workers.dev" node scripts/nube/generar-fotos.mjs .cloudflare/fotos
npm run build:vinext
node scripts/nube/publicar-pruebas.mjs --estaticos --solo-preparar

# Despliegue de la web definitiva (Workers Builds)

`produccion.txt` contiene el commit APROBADO que publica Cloudflare Workers
Builds en el Worker `vivero-web` (ver scripts/nube/construir-produccion.sh).

- Cambiar este archivo (y hacer push) = publicar esa versión en producción.
- Cambios en la rama que no tocan este archivo NO llegan a producción.
- Cuando el dueño cambia una foto o portada en el ERP, la web pide sola una
  reconstrucción (Deploy Hook): se recompila el MISMO commit aprobado con las
  fotos nuevas.

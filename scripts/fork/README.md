# Traer cambios del Nod original

Este fork sigue a [n8n-io/nod](https://github.com/n8n-io/nod) pero tiene cambios propios (interfaz en español con `src/web/i18n/es.json`, ajustes para móvil y el despliegue en `deploy-server.yml`). **Un push a `main` despliega en producción**, así que las novedades del original entran siempre por una PR.

## Cómo funciona

El workflow [Traer el Nod original](../../.github/workflows/sync-upstream.yml) se ejecuta los lunes a las 06:00 UTC, y a mano desde Actions > Traer el Nod original > Run workflow. Ejecuta [`sync-upstream.sh`](sync-upstream.sh), que:

1. Mira si el original tiene commits que `main` no tiene. Si no hay, termina.
2. Si ya hay una PR de sincronización abierta, no la toca (puede tener conflictos resueltos a mano).
3. Hace merge del original sobre `main` en la rama `sincronizar/original`:
   - **Merge limpio:** abre una PR lista para revisar.
   - **Con conflictos:** sube el original tal cual a esa rama y abre una PR en borrador que lista los ficheros en conflicto.
4. En la descripción de la PR pone las novedades, los ficheros de interfaz que cambian y, si existe el script `i18n:check`, sus avisos de textos sin traducir.

`main` no se toca nunca desde el workflow.

## Qué hacer con la PR

1. Si está en borrador por conflictos: en la rama `sincronizar/original`, `git merge origin/main`, resolver conservando lo propio del fork y hacer push. Se le puede pedir a Claude en un hilo.
2. Revisar `es.json`: todo texto de pantalla nuevo o cambiado necesita su traducción o sale en inglés.
3. Comprobar tipos, build y tests (ver `CLAUDE.md`), y probar en el móvil si toca la interfaz.
4. Mergear con **"Create a merge commit"**, nunca con squash ni rebase: si se aplasta, Git pierde la cuenta de lo que ya se trajo y la próxima sincronización vuelve a chocar con todo. Mergear despliega en producción.

## Probarlo sin subir nada

```sh
DRY_RUN=1 REPORT=/tmp/informe.md scripts/fork/sync-upstream.sh
cat /tmp/informe.md
```

## Permisos

Con el token por defecto de Actions hacen falta dos cosas:

- En Settings > Actions > General, activar "Allow GitHub Actions to create and approve pull requests".
- Que el original no cambie ficheros de `.github/workflows`: el token por defecto no puede subirlos y el push falla.

Para evitar ambas cosas, crea un secreto `SYNC_TOKEN` con un token de grano fino sobre este repo con permisos de lectura y escritura en Contents, Pull requests y Workflows. Con él, además, la PR lanza los demás workflows del repo.

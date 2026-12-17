@AGENTS.md

# Este fork

Este repositorio es un fork de [n8n-io/nod](https://github.com/n8n-io/nod). Las reglas de `AGENTS.md` siguen valiendo; esto añade solo lo propio del fork.

## Push a main despliega

El workflow **Deploy server** actualiza el servidor propio en cada push a `main`. Trabaja siempre en una rama y abre un pull request. No hagas merge ni push a `main` sin autorización explícita. Una versión desplegada no se deshace volviendo a un commit anterior: se restaura la copia de seguridad (ver [Server operations](docs/src/content/docs/deploy/server-operations.md)).

El workflow **Traer el Nod original** trae las novedades de n8n-io/nod en una PR desde la rama `sincronizar/original`, cada semana o a mano. Nunca toca `main` por sí mismo.

## Comprobaciones

Necesitas Node.js 24.21.0 o posterior y pnpm 10.34.5.

```sh
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm run lint
pnpm run i18n:check
pnpm exec vite build
```

Las mismas pruebas que exige el despliegue, con un PostgreSQL desechable en `TEST_DATABASE_URL`:

```sh
pnpm exec tsx --test tests/schedules.test.ts tests/thread.test.ts
```

## Interfaz en español

La interfaz se traduce en el navegador con `src/web/i18n/es.json` y `src/web/i18n/overlay.ts`. El código sigue con los textos en inglés. Cada texto de pantalla nuevo o cambiado necesita su entrada en `strings`, o en `templates` si lleva partes variables (`{0}`). `pnpm run i18n:check` avisa de los que faltan; pásalo también después de traer cambios del original.

## Commits

Los commits propios del fork van en español y describen el efecto para quien usa Nod, por ejemplo «El chat sigue en el último mensaje al enviar desde el móvil».

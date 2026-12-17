#!/usr/bin/env bash
# Trae los cambios del Nod original (n8n-io/nod) a una rama y abre una PR contra main.
# Nunca toca main: push a main despliega en producción.
#
# Uso: scripts/fork/sync-upstream.sh            (lo ejecuta el workflow "Traer el Nod original")
#      DRY_RUN=1 scripts/fork/sync-upstream.sh  (solo informa, sin push ni PR)
#
# Variables: GH_TOKEN (para push y PR), GITHUB_REPOSITORY (owner/repo del fork),
#            UPSTREAM (por defecto n8n-io/nod), BASE (por defecto main),
#            REPORT (fichero donde escribir el informe en Markdown).
set -euo pipefail

UPSTREAM="${UPSTREAM:-n8n-io/nod}"
BASE="${BASE:-main}"
BRANCH="${BRANCH:-sincronizar/original}"
REPO="${GITHUB_REPOSITORY:-caraiapp/nod}"
REPORT="${REPORT:-$(mktemp)}"
DRY_RUN="${DRY_RUN:-}"

log() { printf '%s\n' "$*" >&2; }

git remote get-url upstream >/dev/null 2>&1 || git remote add upstream "https://github.com/$UPSTREAM.git"
git fetch --quiet --no-tags upstream main
git fetch --quiet --no-tags origin "$BASE"

base_sha=$(git rev-parse "origin/$BASE")
upstream_sha=$(git rev-parse upstream/main)
pending=$(git rev-list --count "origin/$BASE..upstream/main")
log "Cambios del original pendientes: $pending"

if [ "$pending" -eq 0 ]; then
  echo "El fork ya tiene todo lo del original ($UPSTREAM@${upstream_sha:0:7})." > "$REPORT"
  echo "estado=al-dia"
  exit 0
fi

# Si ya hay una PR de sincronización abierta, no se pisa: puede tener conflictos resueltos a mano.
if [ -z "$DRY_RUN" ]; then
  open_pr=$(gh api "repos/$REPO/pulls?state=open&head=${REPO%%/*}:$BRANCH" --jq '.[0].html_url // empty')
  if [ -n "$open_pr" ]; then
    echo "Ya hay una PR de sincronización abierta: $open_pr. Mergéala o ciérrala y vuelve a lanzar el workflow." > "$REPORT"
    echo "estado=pr-abierta"
    exit 0
  fi
fi

start_ref=$(git symbolic-ref --quiet --short HEAD || git rev-parse HEAD)
merge_base=$(git merge-base "origin/$BASE" upstream/main)
git checkout --quiet -B "$BRANCH" "origin/$BASE"

conflicts=""
if git merge --no-ff --no-edit -m "Incorpora las novedades del Nod original ($pending cambios)" upstream/main >/dev/null 2>&1; then
  state=limpio
else
  conflicts=$(git diff --name-only --diff-filter=U)
  git merge --abort
  # Con conflictos, la rama es el original tal cual: la PR muestra los conflictos
  # y se resuelven haciendo merge de main en esta rama.
  git checkout --quiet -B "$BRANCH" upstream/main
  state=conflictos
fi

# Informe
{
  if [ "$state" = limpio ]; then
    echo "Trae **$pending cambios** del [Nod original](https://github.com/$UPSTREAM) (hasta \`${upstream_sha:0:7}\`). El merge sale limpio."
  else
    echo "Trae **$pending cambios** del [Nod original](https://github.com/$UPSTREAM) (hasta \`${upstream_sha:0:7}\`), pero **chocan con cambios propios** y hay que resolverlos antes de mergear."
    echo
    echo "### Ficheros en conflicto"
    printf '%s\n' "$conflicts" | sed 's/^/- `/; s/$/`/'
    echo
    echo "Para resolverlo: en esta rama, \`git merge origin/$BASE\`, resolver los conflictos conservando lo propio del fork (español, móvil), revisar \`es.json\` y hacer push. Se lo puedes pedir a Claude."
  fi
  echo
  echo "### Novedades del original"
  git log --no-merges --max-count=40 --format='- %s' "origin/$BASE..upstream/main"
  if [ "$pending" -gt 40 ]; then echo "- … y más (ver la pestaña Commits)"; fi
  echo
  echo "### Traducción (es.json)"
  ui_files=$(git diff --name-only "$merge_base" upstream/main -- 'src/web/**/*.tsx' 'src/web/**/*.ts' | grep -v '^src/web/i18n/' || true)
  ui_count=$(printf '%s' "$ui_files" | grep -c . || true)
  echo "El original cambia **$ui_count ficheros de la interfaz**. Todo texto nuevo o cambiado necesita su entrada en \`src/web/i18n/es.json\` o saldrá en inglés."
  if [ "$ui_count" -gt 0 ]; then
    echo
    echo "<details><summary>Ficheros de interfaz cambiados</summary>"
    echo
    printf '%s\n' "$ui_files" | sed 's/^/- `/; s/$/`/'
    echo
    echo "</details>"
  fi
} > "$REPORT"

if [ "$state" = limpio ] && [ -n "${I18N_CHECK:-}" ]; then
  # Comprobación automática de textos sin traducir, si el fork la tiene.
  if out=$(eval "$I18N_CHECK" 2>&1); then
    printf '\nComprobación de textos sin traducir: sin avisos.\n' >> "$REPORT"
  else
    { echo; echo "**Comprobación de textos sin traducir: hay avisos.**"; echo; echo '```'; printf '%s\n' "$out" | tail -n 80 || true; echo '```'; } >> "$REPORT"
  fi
fi

{
  echo
  echo "---"
  echo "Antes de mergear: revisar es.json y probar en el móvil. **Mergear esta PR despliega en producción.**"
} >> "$REPORT"

echo "estado=$state"
if [ -n "$DRY_RUN" ]; then
  log "DRY_RUN: no se hace push ni PR. Informe en $REPORT"
  git checkout --quiet "$start_ref"
  git branch --quiet -D "$BRANCH"
  exit 0
fi

git push --force --quiet origin "HEAD:refs/heads/$BRANCH"

title="chore(sync): traer el Nod original ($pending cambios)"
draft=false
if [ "$state" = conflictos ]; then title="${title%)}, con conflictos)"; draft=true; fi
jq -n --arg title "$title" --arg head "$BRANCH" --arg base "$BASE" --rawfile body "$REPORT" --argjson draft "$draft" \
  '{title:$title, head:$head, base:$base, body:$body, draft:$draft, maintainer_can_modify:true}' \
  | gh api "repos/$REPO/pulls" --input - --jq '.html_url'

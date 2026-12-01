#!/bin/sh
set -eu
{
  case "${1:-}" in '') [ "$#" -eq 0 ] ;; --https) [ "$#" -eq 1 ] ;; *) echo 'Usage: sh deploy.sh [--https]' >&2; exit 1 ;; esac
  revision=${SSH_ORIGINAL_COMMAND:-}
  [ "${#revision}" -eq 40 ] || { echo 'Deploy refused: the request must be one full commit hash.' >&2; exit 1; }
  case "$revision" in *[!a-f0-9]*) echo 'Deploy refused: the request must be one full commit hash.' >&2; exit 1 ;; esac
  cd "$(dirname "$0")"
  [ -f .env ] || { echo 'Deploy refused: this installation has no .env. Run setup.sh first.' >&2; exit 1; }
  [ -z "$(git status --porcelain --untracked-files=no)" ] || { echo 'Deploy refused: the server checkout has local changes.' >&2; exit 1; }
  git fetch --quiet origin main
  git merge-base --is-ancestor "$revision" origin/main || { echo "Deploy refused: $revision is not on origin/main." >&2; exit 1; }
  git merge-base --is-ancestor HEAD "$revision" || { echo "Deploy refused: $revision is older than the installed revision $(git rev-parse HEAD)." >&2; exit 1; }
  backups=$(cd ../.. && pwd)-backups
  (umask 077 && mkdir -p "$backups")
  rm -rf "$backups/incoming"
  sh backup.sh "$backups/incoming" || { rm -rf "$backups/incoming"; echo 'Deploy refused: the backup before the update failed.' >&2; exit 1; }
  rm -rf "$backups/latest"
  mv "$backups/incoming" "$backups/latest"
  printf 'Backup kept: %s\n' "$backups/latest"
  if command -v rclone >/dev/null 2>&1 && rclone listremotes | grep -qx 'nod-backup:'; then
    rclone sync "$backups/latest" nod-backup:latest || { echo 'Deploy refused: the copy of the backup to the nod-backup remote failed.' >&2; exit 1; }
    printf 'Backup copied to the nod-backup remote.\n'
  fi
  git merge --quiet --ff-only "$revision"
  if [ "${1:-}" = --https ]; then
    docker compose --profile https up -d --build --wait --wait-timeout 300
  else
    docker compose up -d --build --wait --wait-timeout 300
  fi
  printf 'Deployed source revision: %s\n' "$revision"
  exit 0
}

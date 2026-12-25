#!/bin/bash
set -Eeuo pipefail
umask 077
ROOT="${ESSKOMPASS_ROOT:?Bitte ESSKOMPASS_ROOT auf den Ordner der App auf dem Server setzen}"
PORT="${ESSKOMPASS_PORT:-8410}"
REPO="$ROOT/repo.git"
SHA="${1:?Commit fehlt}"
[[ "$SHA" =~ ^[a-f0-9]{40}$ ]] || exit 2
mkdir -p "$ROOT/deploy" "$ROOT/releases" "$ROOT/backups" "$ROOT/data"
exec 9>"$ROOT/deploy/deploy.lock"
flock -w 900 9 || { echo "Ein anderes Deployment läuft."; exit 1; }
STAMP="$(date -u +%Y%m%dT%H%M%SZ)-${SHA:0:12}"
RELEASE="$ROOT/releases/$STAMP"
IMAGE="esskompass:${SHA:0:12}"
CANDIDATE="esskompass-check-${SHA:0:12}"
OLD="esskompass-previous-$STAMP"
STOPPED=0
RENAMED=0
STARTED=0
SUCCESS=0
BACKUP=""
cleanup() {
  result=$?
  trap - EXIT
  docker rm -f "$CANDIDATE" >/dev/null 2>&1 || true
  if [[ $SUCCESS -eq 0 && ( $STOPPED -eq 1 || $STARTED -eq 1 ) ]]; then
    echo "Deployment fehlgeschlagen; vorherigen Stand wiederherstellen."
    if [[ $STARTED -eq 1 ]]; then docker logs --tail 30 esskompass || true; docker rm -f esskompass >/dev/null 2>&1 || true; fi
    if [[ -n "$BACKUP" && -s "$BACKUP" && $STARTED -eq 1 ]]; then
      mv -- "$ROOT/data" "$ROOT/failed-data-$STAMP"
      tar -xzf "$BACKUP" -C "$ROOT"
    fi
    if [[ $RENAMED -eq 1 ]]; then docker rename "$OLD" esskompass; fi
    if [[ $STOPPED -eq 1 ]]; then docker start esskompass >/dev/null 2>&1 || true; fi
  fi
  exit "$result"
}
trap cleanup EXIT
healthy() {
  for attempt in $(seq 1 45); do
    if docker exec "$1" node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" >/dev/null 2>&1; then return 0; fi
    sleep 2
  done
  docker logs --tail 30 "$1" || true
  return 1
}
mkdir "$RELEASE"
git --git-dir="$REPO" archive "$SHA" | tar -x -C "$RELEASE"
echo "Baue Esskompass ${SHA:0:12}."
docker build --label "org.opencontainers.image.revision=$SHA" -t "$IMAGE" "$RELEASE"
docker run -d --name "$CANDIDATE" --label de.esskompass.managed=true --read-only --tmpfs /tmp:rw,noexec,nosuid,size=128m --tmpfs /data:rw,nosuid,uid=10001,gid=10001,mode=0700,size=128m --env ESSKOMPASS_TEST=1 --env APP_ORIGINS=http://localhost:3000 "$IMAGE" >/dev/null
healthy "$CANDIDATE"
docker exec "$CANDIDATE" node server/smoke.mjs
docker rm -f "$CANDIDATE" >/dev/null
if docker inspect esskompass >/dev/null 2>&1; then
  [[ "$(docker inspect -f '{{index .Config.Labels "de.esskompass.managed"}}' esskompass)" == true ]] || { echo "Containername gehört nicht zu diesem Deployment."; exit 1; }
  docker stop -t 30 esskompass >/dev/null
  STOPPED=1
fi
BACKUP="$ROOT/backups/data-$STAMP.tar.gz"
tar -czf "$BACKUP" -C "$ROOT" data
if [[ $STOPPED -eq 1 ]]; then docker rename esskompass "$OLD"; RENAMED=1; fi
chown -R 10001:10001 "$ROOT/data"
chmod 700 "$ROOT/data"
if ! docker run -d --name esskompass --label de.esskompass.managed=true --label 'net.unraid.docker.webui=http://[IP]:[PORT:3000]/' --restart unless-stopped --log-opt max-size=10m --log-opt max-file=3 --read-only --tmpfs /tmp:rw,noexec,nosuid,size=128m --env-file "$ROOT/deploy/app.env" --mount "type=bind,src=$ROOT/data,dst=/data" -p "$PORT":3000 "$IMAGE" >/dev/null; then
  STARTED=1
  exit 1
fi
STARTED=1
healthy esskompass
docker exec esskompass node -e "fetch('http://127.0.0.1:3000/api/state?date=2026-09-12').then(r=>process.exit(r.status===401?0:1)).catch(()=>process.exit(1))"
SUCCESS=1
if [[ $RENAMED -eq 1 ]]; then docker rm "$OLD" >/dev/null; fi
printf '%s
' "$SHA" > "$ROOT/deploy/current-commit"
echo "Esskompass ist bereit auf Port $PORT."

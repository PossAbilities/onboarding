#!/usr/bin/env bash
# Onboarding frontend -> Ryan's Cloud VPS. Run by .github/workflows/deploy.yml
# as the `deploy` user after the repo tarball has been copied to ~.
#  - extracts to /opt/onboarding
#  - reads the Supabase keys from the running ob-kong container (the deploy user
#    can't read /opt/onboarding-supabase/.env, which is why the site was stuck
#    in demo mode)
#  - keeps the app secrets already in /opt/onboarding/.env
#  - builds, swaps the container, health-checks, and rolls back if it fails
set -euo pipefail
SRC=/opt/onboarding
API_URL=https://onboarding-api.possabilities.org.uk
SITE_URL=https://onboarding.possabilities.org.uk
NAME=ryan-onboarding
IMAGE=ryan-cloud-onboarding

echo "=== extract to $SRC ==="
# Start from a clean copy so files deleted from the repo don't linger on the
# server (and in the image). Only the app secrets (.env*) are kept.
find "$SRC" -mindepth 1 -maxdepth 1 ! -name '.env*' -exec rm -rf {} +
tar xzf "$HOME/onboarding-frontend.tar.gz" -C "$SRC"
cd "$SRC"
REV=$(cat REVISION 2>/dev/null || echo unknown)
echo "revision: $REV"

kong_env() { docker inspect ob-kong --format '{{range .Config.Env}}{{println .}}{{end}}' | grep "^$1=" | cut -d= -f2-; }
ANON=$(kong_env SUPABASE_ANON_KEY)
SRK=$(kong_env SUPABASE_SERVICE_KEY)
if [ -z "$ANON" ] || [ -z "$SRK" ]; then
  echo "!! Could not read Supabase keys from ob-kong — refusing to build a demo-mode site."; exit 1
fi
keep() { grep "^$1=" .env 2>/dev/null | head -1 | cut -d= -f2- || true; }
RESEND=$(keep RESEND_API_KEY); EMAILFROM=$(keep EMAIL_FROM); CREDK=$(keep CREDENTIALS_KEY)
CRONS=$(keep CRON_SECRET); STALE=$(keep REMINDER_STALE_DAYS)
for v in RESEND CREDK CRONS; do
  [ -n "${!v}" ] || { echo "!! $v missing from $SRC/.env"; exit 1; }
done

umask 077
cat > .env.new <<ENV
NEXT_PUBLIC_SUPABASE_URL=$API_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY=$ANON
NEXT_PUBLIC_SITE_URL=$SITE_URL
SUPABASE_SERVICE_ROLE_KEY=$SRK
RESEND_API_KEY=$RESEND
EMAIL_FROM=${EMAILFROM:-PossAbilities <onboarding@possabilities.org.uk>}
CREDENTIALS_KEY=$CREDK
CRON_SECRET=$CRONS
REMINDER_STALE_DAYS=${STALE:-3}
ENV
mv .env.new .env && chmod 600 .env
echo "--- .env keys ---"; sed -E 's/=.*/=<set>/' .env

echo "=== build $IMAGE:latest ==="
docker image inspect "$IMAGE:latest" >/dev/null 2>&1 && docker tag "$IMAGE:latest" "$IMAGE:previous"
# Build output stays in the Actions log so a skipped or cached build is visible.
docker build --progress=plain -t "$IMAGE:latest" \
  --build-arg NEXT_PUBLIC_SUPABASE_URL="$API_URL" \
  --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY="$ANON" \
  --build-arg NEXT_PUBLIC_SITE_URL="$SITE_URL" . 2>&1 \
  | sed -E 's/(eyJ[A-Za-z0-9._-]+)/<jwt>/g'

# Remember every network the current container is on (Caddy reaches it by name).
NETS=$(docker inspect "$NAME" --format '{{range $k,$v := .NetworkSettings.Networks}}{{$k}} {{end}}' 2>/dev/null || true)
[ -n "$NETS" ] || NETS="onboarding-supabase_default"
FIRST=${NETS%% *}

run() {
  docker rm -f "$NAME" >/dev/null 2>&1 || true
  docker run -d --name "$NAME" --restart unless-stopped --memory 768m \
    --network "$FIRST" --env-file .env "$1" >/dev/null
  for n in $NETS; do [ "$n" = "$FIRST" ] || docker network connect "$n" "$NAME"; done
}
check() {
  for i in $(seq 1 20); do
    code=$(docker run --rm --network "$FIRST" curlimages/curl:latest -s -o /dev/null -w '%{http_code}' "http://$NAME:3000/login" || true)
    [ "$code" = 200 ] && return 0; sleep 3
  done
  return 1
}

echo "=== run $NAME on: $NETS ==="
run "$IMAGE:latest"
# The running container must be the commit we were asked to deploy.
running_rev() { docker exec "$NAME" cat /app/REVISION 2>/dev/null || echo missing; }
if check && [ "$(running_rev)" = "$REV" ]; then
  echo "=== healthy (/login 200, revision $REV) ==="
else
  echo "!! new build failed its health check or is not revision $REV (running: $(running_rev)) — rolling back"
  docker logs "$NAME" --tail 30 2>&1 | sed -E 's/(eyJ[A-Za-z0-9._-]+)/<jwt>/g'
  if docker image inspect "$IMAGE:previous" >/dev/null 2>&1; then run "$IMAGE:previous"; check || true; fi
  exit 1
fi
docker image prune -f >/dev/null
echo "=== DONE ==="

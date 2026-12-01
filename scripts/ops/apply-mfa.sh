#!/usr/bin/env bash
# One-off: switch the onboarding database to compulsory two-step sign-in.
#  1. fresh backup (local copy + R2 upload) before touching anything
#  2. apply migrations 0011 (re-run, idempotent), 0013, 0014
#  3. auth server settings: TOTP on, phone MFA off, min password 10,
#     12h inactivity sign-out (backs up the compose file; rolls back on failure)
#  4. rotate CRON_SECRET and schedule weekday reminder emails
#  5. report
set -euo pipefail
TS=$(date +%Y%m%d-%H%M%S)
MIG=../../supabase/migrations
STACK=/opt/onboarding-supabase
NET=onboarding-supabase_default

echo "== 1. backup"
mkdir -p ~/backups && chmod 700 ~/backups
docker exec ob-db pg_dump -U postgres -d postgres --clean --if-exists \
  --exclude-schema=cron --exclude-schema=net --exclude-schema=pgmq --exclude-schema=vault \
  | gzip > ~/backups/onboarding-pre-mfa-$TS.sql.gz
chmod 600 ~/backups/onboarding-pre-mfa-$TS.sql.gz
ls -la ~/backups/onboarding-pre-mfa-$TS.sql.gz
docker exec ob-backup backup 2>&1 | grep -iE "uploaded|error" | sed -E 's/PGPASSWORD=[^ ]+/PGPASSWORD=<redacted>/' || true

echo "== 2. migrations"
SU=postgres
docker exec ob-db psql -U supabase_admin -d postgres -Atc "select 1" >/dev/null 2>&1 && SU=supabase_admin
run_sql() { docker exec -i ob-db psql -U "$1" -d postgres -v ON_ERROR_STOP=1 --single-transaction -q < "$2"; echo "applied $(basename "$2") as $1"; }
run_sql postgres "$MIG/0011_admin_users.sql"
run_sql postgres "$MIG/0013_security_fixes.sql"
run_sql "$SU" "$MIG/0014_require_mfa.sql"

echo "== 3. auth settings"
SVC=$(docker inspect ob-auth --format '{{index .Config.Labels "com.docker.compose.service"}}')
echo "auth service: $SVC"
NEWVARS="GOTRUE_MFA_TOTP_ENROLL_ENABLED=true GOTRUE_MFA_TOTP_VERIFY_ENABLED=true GOTRUE_MFA_PHONE_ENROLL_ENABLED=false GOTRUE_MFA_PHONE_VERIFY_ENABLED=false GOTRUE_PASSWORD_MIN_LENGTH=10 GOTRUE_SESSIONS_INACTIVITY_TIMEOUT=12h GOTRUE_SECURITY_REFRESH_TOKEN_ROTATION_ENABLED=true GOTRUE_MAILER_EXTERNAL_HOSTS=onboarding-api.possabilities.org.uk"
docker run --rm -e NEWVARS="$NEWVARS" -e TS="$TS" -v "$STACK:$STACK" -w "$STACK" alpine:3.20 sh -euc '
  cp -p docker-compose.yml "docker-compose.yml.bak-$TS"
  for kv in $NEWVARS; do
    k=${kv%%=*}; v=${kv#*=}
    if grep -q "$k" docker-compose.yml; then echo "  $k already set"; continue; fi
    line=$(grep -n "GOTRUE_DISABLE_SIGNUP" docker-compose.yml | head -1)
    n=${line%%:*}; text=${line#*:}
    indent=$(printf "%s" "$text" | sed -E "s/^([[:space:]]*).*/\1/")
    case "$text" in
      *"- GOTRUE_DISABLE_SIGNUP"*) new="${indent}- ${k}=${v}" ;;
      *) new="${indent}${k}: \"${v}\"" ;;
    esac
    awk -v n="$n" -v new="$new" "{print} NR==n{print new}" docker-compose.yml > /tmp/c && cat /tmp/c > docker-compose.yml
    echo "  added $k"
  done
'
compose() {
  docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v "$STACK:$STACK" -w "$STACK" docker:cli \
    compose -p onboarding-supabase -f docker-compose.yml -f docker-compose.backup.yml "$@"
}
compose config --quiet
compose up -d --no-deps "$SVC" 2>&1 | tail -3
healthy=no
for i in $(seq 1 20); do
  if docker run --rm --network "$NET" curlimages/curl:latest -sf http://ob-auth:9999/health >/dev/null 2>&1; then healthy=yes; break; fi
  sleep 3
done
echo "auth healthy: $healthy"
if [ "$healthy" != yes ]; then
  echo "!! auth unhealthy, restoring compose file"
  docker logs ob-auth --tail 20 2>&1 | cut -c1-300
  docker run --rm -e TS="$TS" -v "$STACK:$STACK" -w "$STACK" alpine:3.20 sh -c 'cp -p "docker-compose.yml.bak-$TS" docker-compose.yml'
  compose up -d --no-deps "$SVC" 2>&1 | tail -2
  exit 1
fi
docker inspect ob-auth --format '{{range .Config.Env}}{{println .}}{{end}}' | grep -E "MFA|PASSWORD_MIN|INACTIVITY|ROTATION|EXTERNAL_HOSTS|DISABLE_SIGNUP"

echo "== 4. reminders"
NEWSECRET=$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')
sed -i "s/^CRON_SECRET=.*/CRON_SECRET=$NEWSECRET/" /opt/onboarding/.env
chmod 600 /opt/onboarding/.env
cat > ~/onboarding-reminders.sh <<'SH'
#!/usr/bin/env bash
# Weekday reminder emails for stalled starters. Secret read at run time, never in crontab.
S=$(grep '^CRON_SECRET=' /opt/onboarding/.env | cut -d= -f2-)
docker run --rm --network onboarding-supabase_default curlimages/curl:latest -s -X POST \
  -H "x-cron-secret: $S" http://ryan-onboarding:3000/api/cron/reminders
echo
SH
chmod 700 ~/onboarding-reminders.sh
( crontab -l 2>/dev/null | grep -v onboarding-reminders.sh; echo "7 9 * * 1-5 $HOME/onboarding-reminders.sh >> $HOME/onboarding-reminders.log 2>&1" ) | crontab -
crontab -l | grep onboarding

echo "== 5. report"
q() { docker exec ob-db psql -U postgres -d postgres -Atc "$1"; }
q "select 'tables with require_mfa: '||count(*) from pg_policies where policyname='require_mfa' and schemaname='public'"
q "select 'public tables: '||count(*) from pg_tables where schemaname='public'"
q "select 'storage require_mfa: '||count(*) from pg_policies where policyname='require_mfa' and schemaname='storage'"
q "select 'idea_votes exists: '||(to_regclass('public.idea_votes') is not null)"
echo "users:"; q "select u.email||' | admin='||coalesce(p.is_admin,false)||' | '||coalesce(p.status,'-')||' | last sign-in '||coalesce(to_char(u.last_sign_in_at,'YYYY-MM-DD'),'never') from auth.users u left join public.profiles p on p.id=u.id order by u.created_at"
echo "== DONE"

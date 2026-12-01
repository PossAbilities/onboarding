#!/usr/bin/env bash
# Re-run of apply-mfa.sh steps 4-5 (step 4 stopped on an empty crontab).
set -euo pipefail
echo "== 4. reminders"
grep -c '^CRON_SECRET=.\{48\}$' /opt/onboarding/.env | sed 's/^/cron secret set (48 chars): /'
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
{ crontab -l 2>/dev/null | grep -v onboarding-reminders.sh || true; echo "7 9 * * 1-5 $HOME/onboarding-reminders.sh >> $HOME/onboarding-reminders.log 2>&1"; } | crontab -
crontab -l | grep onboarding

echo "== 5. report"
q() { docker exec ob-db psql -U postgres -d postgres -Atc "$1"; }
q "select 'tables with require_mfa: '||count(*) from pg_policies where policyname='require_mfa' and schemaname='public'"
q "select 'public tables: '||count(*) from pg_tables where schemaname='public'"
q "select 'storage require_mfa: '||count(*) from pg_policies where policyname='require_mfa' and schemaname='storage'"
q "select 'idea_votes exists: '||(to_regclass('public.idea_votes') is not null)"
echo "users:"; q "select u.email||' | admin='||coalesce(p.is_admin,false)||' | '||coalesce(p.status,'-')||' | last sign-in '||coalesce(to_char(u.last_sign_in_at,'YYYY-MM-DD'),'never') from auth.users u left join public.profiles p on p.id=u.id order by u.created_at"
echo "== DONE"

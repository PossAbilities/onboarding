#!/usr/bin/env bash
# Read-only: state of the existing ob-* (onboarding) Supabase stack. Changes nothing.
redact() { sed -E 's/^([A-Za-z0-9_]*(KEY|SECRET|PASSWORD|TOKEN|PASS|JWT|DSN|DATABASE_URL)[A-Za-z0-9_]*=).+/\1<redacted>/I'; }
lens() { while IFS= read -r l; do k="${l%%=*}"; v="${l#*=}"; echo "$k len=${#v}"; done; }

echo "== app .env (lengths only)"; lens < /opt/onboarding/.env
echo "== Dockerfile in /opt/onboarding"; ls -la /opt/onboarding; cat /opt/onboarding/Dockerfile 2>&1
echo "== ryan-onboarding logs"; docker logs ryan-onboarding --tail 15 2>&1
echo "== kong key env (lengths)"; docker inspect ob-kong --format '{{range .Config.Env}}{{println .}}{{end}}' | grep -E '^SUPABASE_(ANON|SERVICE)_KEY=' | lens
echo "== compose project"; docker inspect ob-db --format '{{index .Config.Labels "com.docker.compose.project.working_dir"}} {{index .Config.Labels "com.docker.compose.project.config_files"}}'
echo "== auth env"; docker inspect ob-auth --format '{{range .Config.Env}}{{println .}}{{end}}' | redact | sort
echo "== auth logs"; docker logs ob-auth --tail 8 2>&1 | cut -c1-300
echo "== db: tables + rows"
docker exec ob-db psql -U postgres -d postgres -At -c "select table_name from information_schema.tables where table_schema='public' order by 1;" 2>&1 | tr '\n' ' '; echo
docker exec ob-db psql -U postgres -d postgres -At -c "select 'auth.users='||count(*) from auth.users; " 2>&1
docker exec ob-db psql -U postgres -d postgres -At -c "select 'profiles='||count(*)||' admins='||count(*) filter (where is_admin) from public.profiles;" 2>&1
docker exec ob-db psql -U postgres -d postgres -At -c "select 'modules='||count(*) from public.modules;" 2>&1
docker exec ob-db psql -U postgres -d postgres -At -c "select 'candidate_records='||count(*) from public.candidate_records;" 2>&1
docker exec ob-db psql -U postgres -d postgres -At -c "select 'mfa_factors='||count(*) from auth.mfa_factors;" 2>&1
docker exec ob-db psql -U postgres -d postgres -At -c "select tablename||' rls='||rowsecurity from pg_tables where schemaname='public' and not rowsecurity;" 2>&1
docker exec ob-db psql -U postgres -d postgres -At -c "select id||' public='||public from storage.buckets;" 2>&1
docker exec ob-db psql -U postgres -d postgres -At -c "select proname from pg_proc where proname in ('protect_profile_columns','is_admin') ;" 2>&1
echo "== backup container"; docker inspect ob-backup --format '{{.Config.Image}}'; docker inspect ob-backup --format '{{range .Config.Env}}{{println .}}{{end}}' | redact
docker inspect ob-backup --format '{{range .Mounts}}{{.Source}} -> {{.Destination}}{{println}}{{end}}'
docker logs ob-backup --since 72h 2>&1 | tail -12 | cut -c1-300
echo "== ob-db labels"; docker inspect ob-db --format '{{range $k,$v := .Config.Labels}}{{$k}}={{$v}}{{println}}{{end}}' | grep -iv compose
echo "== mem"; docker stats --no-stream --format '{{.Name}} {{.MemUsage}}' | grep -E '^(ob-|ryan-onboarding)'

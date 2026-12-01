#!/usr/bin/env bash
set -euo pipefail
kong_env() { docker inspect ob-kong --format '{{range .Config.Env}}{{println .}}{{end}}' | grep "^$1=" | cut -d= -f2-; }
docker run --rm --network onboarding-supabase_default -e ANON="$(kong_env SUPABASE_ANON_KEY)" -e SRK="$(kong_env SUPABASE_SERVICE_KEY)" \
  -v "$PWD/e2e_mfa.py:/t.py:ro" python:3.13-alpine python -u /t.py
docker exec ob-db psql -U postgres -d postgres -Atc "select 'leftover test users: '||count(*) from auth.users where email like '%e2e-mfa-%'"

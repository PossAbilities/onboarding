#!/usr/bin/env bash
# Read-only look at the VPS so the onboarding database mirrors the existing
# self-hosted Supabase stacks. Changes nothing. Secret values are redacted.
redact() { sed -E 's/^([A-Za-z0-9_]*(KEY|SECRET|PASSWORD|TOKEN|PASS|JWT)[A-Za-z0-9_]*[[:space:]]*[=:][[:space:]]*).+/\1<redacted>/I'; }

echo "== host"; id; pwd; uname -a; free -h; df -h / | tail -1; nproc
echo "== containers"; docker ps -a --format '{{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}'
echo "== networks"; docker network ls --format '{{.Name}}'
echo "== /opt"; ls -la /opt
echo "== onboarding-deploy"; ls -la /opt/onboarding-deploy 2>&1; cat /opt/onboarding-deploy/build.sh 2>&1 | redact
echo "== onboarding .env keys (names only)"; for f in /opt/onboarding/.env /opt/onboarding-deploy/.env /opt/onboarding-deploy/env; do [ -f "$f" ] && { echo "-- $f"; cut -d= -f1 "$f"; }; done
echo "== supabase stacks"; for d in /opt/*; do [ -f "$d/docker-compose.yml" ] && grep -q supabase/postgres "$d/docker-compose.yml" 2>/dev/null && echo "$d"; done
first=$(for d in /opt/*; do [ -f "$d/docker-compose.yml" ] && grep -q supabase/postgres "$d/docker-compose.yml" && echo "$d"; done | head -1)
echo "== reference stack: $first"; ls -la "$first" 2>&1; ls -la "$first"/*.sh 2>&1
echo "-- compose"; cat "$first/docker-compose.yml" 2>&1 | redact
echo "-- env keys"; cut -d= -f1 "$first/.env" 2>/dev/null
echo "-- setup scripts"; for s in "$first"/*.sh; do echo "---- $s"; redact < "$s"; done
echo "== caddy"; redact < /opt/mhfa/Caddyfile
echo "== backups"; docker ps -a --format '{{.Names}} {{.Image}}' | grep -i backup
for c in $(docker ps -a --format '{{.Names}} {{.Image}}' | grep -i docker-volume-backup | awk '{print $1}'); do echo "-- $c"; docker inspect "$c" --format '{{range .Config.Env}}{{println .}}{{end}}' | redact; docker inspect "$c" --format '{{range .Mounts}}{{.Source}} -> {{.Destination}}{{println}}{{end}}'; done
echo "== crontab"; crontab -l 2>&1 | redact

#!/usr/bin/env bash
q() { docker exec ob-db psql -U postgres -d postgres -Atc "$1"; }
q "select 'auth trigger: '||count(*) from pg_trigger where tgname='on_auth_user_created'"
q "select 'users without profile: '||count(*) from auth.users u where not exists (select 1 from public.profiles p where p.id=u.id)"
q "select 'profiles_select policy: '||coalesce(string_agg(qual,' | '),'none') from pg_policies where tablename='profiles' and cmd='SELECT'"

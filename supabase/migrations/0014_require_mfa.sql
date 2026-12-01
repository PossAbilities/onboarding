-- ============================================================================
--  Migration 0014: compulsory two-step sign-in, enforced by the database.
--
--  The site holds candidates' personal details (date of birth, NI number,
--  right-to-work), so everyone must pass an authenticator-app check before the
--  database will show or change anything. Supabase puts the assurance level in
--  the signed access token: "aal1" = password only, "aal2" = password + code.
--
--  A RESTRICTIVE policy is ANDed with every existing policy, so on top of the
--  current per-row rules, signed-in requests also need aal2. Anonymous requests
--  (the public anon key) never carry aal2, so they're shut out of every table.
--  Server code using the service-role key bypasses RLS as before; it's only
--  reached after requireProfile()/requireAdmin(), which also check aal2.
--
--  Safe to run more than once. Re-run it after adding new tables.
-- ============================================================================

create or replace function public.has_aal2 ()
returns boolean
language sql
stable
set search_path = public
as $$
  select coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2';
$$;
grant execute on function public.has_aal2 () to anon, authenticated, service_role;

-- 1. Every table in public: row security on + restrictive aal2 policy.
do $$
declare
  t record;
begin
  for t in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
  loop
    execute format('alter table public.%I enable row level security', t.relname);
    execute format('drop policy if exists "require_mfa" on public.%I', t.relname);
    execute format(
      'create policy "require_mfa" on public.%I as restrictive for all to anon, authenticated '
      'using (public.has_aal2()) with check (public.has_aal2())',
      t.relname
    );
  end loop;
end
$$;

-- 2. Storage (uploads go through the API with the user's token).
drop policy if exists "require_mfa" on storage.objects;
create policy "require_mfa" on storage.objects as restrictive for all to anon, authenticated
  using (public.has_aal2()) with check (public.has_aal2());

-- 3. Functions that bypass row security must check for themselves.
create or replace function public.vote_for_idea (p_idea_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if not public.has_aal2() then
    raise exception 'Two-step sign-in required' using errcode = '28000';
  end if;

  -- Unknown idea, or your own idea (its starting vote is already yours).
  if not exists (
    select 1 from public.ideas where id = p_idea_id and author_id <> v_user
  ) then
    return false;
  end if;

  insert into public.idea_votes (user_id, idea_id)
  values (v_user, p_idea_id)
  on conflict (user_id, idea_id) do nothing;

  if not found then
    return false; -- already voted
  end if;

  update public.ideas set votes = votes + 1 where id = p_idea_id;
  return true;
end;
$$;

revoke all on function public.vote_for_idea (uuid) from public, anon;
grant execute on function public.vote_for_idea (uuid) to authenticated, service_role;

-- is_admin() only answers "am I an admin?" for the caller; with aal1 it now says no.
create or replace function public.is_admin ()
returns boolean language sql security definer set search_path = public stable as $$
  select public.has_aal2()
     and coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;

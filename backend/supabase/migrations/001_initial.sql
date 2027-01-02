-- Powers Assets Prospect Desk — Supabase schema v1.
-- Run this entire file in Supabase SQL Editor before connecting the PWA.

create extension if not exists pgcrypto;

create table if not exists public.pa_workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Powers Assets Workspace',
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.pa_workspace_memberships (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.pa_workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'agent' check (role in ('owner','admin','agent','partner','viewer')),
  created_at timestamptz not null default now(),
  unique (workspace_id,user_id)
);
create index if not exists pa_workspace_memberships_user_idx on public.pa_workspace_memberships(user_id);

create or replace function public.pa_is_workspace_member(p_workspace_id uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists(
    select 1 from public.pa_workspace_memberships m
    where m.workspace_id=p_workspace_id and m.user_id=auth.uid()
  );
$$;

create or replace function public.pa_has_workspace_role(p_workspace_id uuid,p_roles text[])
returns boolean language sql stable security definer set search_path = public
as $$
  select exists(
    select 1 from public.pa_workspace_memberships m
    where m.workspace_id=p_workspace_id and m.user_id=auth.uid() and m.role=any(p_roles)
  );
$$;

create table if not exists public.pa_prospects (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.pa_workspaces(id) on delete cascade,
  prospect_id text not null,
  record jsonb not null,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(workspace_id,prospect_id)
);
create index if not exists pa_prospects_workspace_updated_idx on public.pa_prospects(workspace_id,updated_at desc);

create table if not exists public.pa_workspace_invites (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.pa_workspaces(id) on delete cascade,
  email text not null,
  role text not null check (role in ('admin','agent','partner','viewer')),
  invited_by uuid references auth.users(id) on delete set null,
  status text not null default 'pending' check (status in ('pending','accepted','revoked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  accepted_at timestamptz,
  unique(workspace_id,email)
);

create table if not exists public.pa_provider_connections (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.pa_workspaces(id) on delete cascade,
  connected_by uuid references auth.users(id) on delete set null,
  provider text not null,
  account_email text not null,
  status text not null default 'connected' check (status in ('connected','disconnected','error')),
  refresh_token_ciphertext text not null,
  refresh_token_iv text not null,
  refresh_token_tag text not null,
  scopes text[] not null default '{}',
  access_token_expires_at timestamptz,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(workspace_id,provider,account_email)
);

create table if not exists public.pa_oauth_states (
  id uuid primary key default gen_random_uuid(),
  state text not null unique,
  provider text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid not null references public.pa_workspaces(id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists pa_oauth_states_expiry_idx on public.pa_oauth_states(expires_at);

create table if not exists public.pa_daily_usage (
  workspace_id uuid not null references public.pa_workspaces(id) on delete cascade,
  action text not null,
  usage_day date not null default (now() at time zone 'utc')::date,
  used integer not null default 0 check (used >= 0),
  updated_at timestamptz not null default now(),
  primary key(workspace_id,action,usage_day)
);

create table if not exists public.pa_integration_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.pa_workspaces(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  provider text not null,
  event_type text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists pa_integration_events_workspace_idx on public.pa_integration_events(workspace_id,created_at desc);

create or replace function public.pa_consume_daily_quota(
  p_workspace_id uuid,p_action text,p_daily_limit integer
) returns boolean
language plpgsql security definer set search_path = public
as $$
declare v_used integer;
begin
  if p_daily_limit<1 then return false; end if;
  insert into public.pa_daily_usage(workspace_id,action,usage_day,used,updated_at)
  values(p_workspace_id,p_action,(now() at time zone 'utc')::date,1,now())
  on conflict(workspace_id,action,usage_day)
  do update set used=public.pa_daily_usage.used+1,updated_at=now()
  where public.pa_daily_usage.used<p_daily_limit
  returning used into v_used;
  return found;
end;
$$;

create or replace function public.pa_create_personal_workspace()
returns trigger language plpgsql security definer set search_path = public
as $$
declare v_workspace_id uuid; v_name text;
begin
  v_name := coalesce(
    nullif(new.raw_user_meta_data->>'workspace_name',''),
    nullif(new.raw_user_meta_data->>'full_name','') || '''s Workspace',
    split_part(coalesce(new.email,'Powers Assets User'),'@',1) || '''s Workspace'
  );
  insert into public.pa_workspaces(name,owner_id) values(v_name,new.id) returning id into v_workspace_id;
  insert into public.pa_workspace_memberships(workspace_id,user_id,role) values(v_workspace_id,new.id,'owner');
  return new;
end;
$$;

drop trigger if exists pa_auth_user_workspace on auth.users;
create trigger pa_auth_user_workspace after insert on auth.users
for each row execute procedure public.pa_create_personal_workspace();

-- Backfill workspaces for auth users created before this migration was installed.
do $$
declare user_row record; v_workspace_id uuid; v_name text;
begin
  for user_row in
    select u.id,u.email,u.raw_user_meta_data
    from auth.users u
    where not exists(select 1 from public.pa_workspace_memberships m where m.user_id=u.id)
  loop
    v_name := coalesce(
      nullif(user_row.raw_user_meta_data->>'workspace_name',''),
      nullif(user_row.raw_user_meta_data->>'full_name','') || '''s Workspace',
      split_part(coalesce(user_row.email,'Powers Assets User'),'@',1) || '''s Workspace'
    );
    insert into public.pa_workspaces(name,owner_id) values(v_name,user_row.id) returning id into v_workspace_id;
    insert into public.pa_workspace_memberships(workspace_id,user_id,role) values(v_workspace_id,user_row.id,'owner');
  end loop;
end $$;

alter table public.pa_workspaces enable row level security;
alter table public.pa_workspace_memberships enable row level security;
alter table public.pa_prospects enable row level security;
alter table public.pa_workspace_invites enable row level security;
alter table public.pa_provider_connections enable row level security;
alter table public.pa_oauth_states enable row level security;
alter table public.pa_daily_usage enable row level security;
alter table public.pa_integration_events enable row level security;

drop policy if exists "workspace members can read workspaces" on public.pa_workspaces;
create policy "workspace members can read workspaces" on public.pa_workspaces
for select to authenticated using(public.pa_is_workspace_member(id));
drop policy if exists "workspace admins can update workspace" on public.pa_workspaces;
create policy "workspace admins can update workspace" on public.pa_workspaces
for update to authenticated using(public.pa_has_workspace_role(id,array['owner','admin']))
with check(public.pa_has_workspace_role(id,array['owner','admin']));

drop policy if exists "members can read workspace membership" on public.pa_workspace_memberships;
create policy "members can read workspace membership" on public.pa_workspace_memberships
for select to authenticated using(public.pa_is_workspace_member(workspace_id));

drop policy if exists "members can read workspace prospects" on public.pa_prospects;
create policy "members can read workspace prospects" on public.pa_prospects
for select to authenticated using(public.pa_is_workspace_member(workspace_id));
drop policy if exists "agents and admins can insert prospects" on public.pa_prospects;
create policy "agents and admins can insert prospects" on public.pa_prospects
for insert to authenticated with check(public.pa_has_workspace_role(workspace_id,array['owner','admin','agent']));
drop policy if exists "agents and admins can update prospects" on public.pa_prospects;
create policy "agents and admins can update prospects" on public.pa_prospects
for update to authenticated using(public.pa_has_workspace_role(workspace_id,array['owner','admin','agent']))
with check(public.pa_has_workspace_role(workspace_id,array['owner','admin','agent']));
drop policy if exists "admins can delete prospects" on public.pa_prospects;
create policy "admins can delete prospects" on public.pa_prospects
for delete to authenticated using(public.pa_has_workspace_role(workspace_id,array['owner','admin']));

-- Sensitive provider tokens, OAuth state, invitations, quotas and event logs are service-role only.
revoke all on public.pa_workspace_invites,public.pa_provider_connections,public.pa_oauth_states,public.pa_daily_usage,public.pa_integration_events from anon,authenticated;
grant all on public.pa_workspaces,public.pa_workspace_memberships,public.pa_prospects,public.pa_workspace_invites,public.pa_provider_connections,public.pa_oauth_states,public.pa_daily_usage,public.pa_integration_events to service_role;
grant select,update on public.pa_workspaces to authenticated;
grant select on public.pa_workspace_memberships to authenticated;
grant select,insert,update,delete on public.pa_prospects to authenticated;

-- Never expose quota mutation or auth trigger function execution to browser roles.
revoke all on function public.pa_consume_daily_quota(uuid,text,integer) from public,anon,authenticated;
revoke all on function public.pa_is_workspace_member(uuid) from public,anon;
revoke all on function public.pa_has_workspace_role(uuid,text[]) from public,anon;
revoke all on function public.pa_create_personal_workspace() from public,anon,authenticated;
grant execute on function public.pa_consume_daily_quota(uuid,text,integer) to service_role;
grant execute on function public.pa_is_workspace_member(uuid) to authenticated;
grant execute on function public.pa_has_workspace_role(uuid,text[]) to authenticated;

do $$
begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime') then
    begin alter publication supabase_realtime add table public.pa_prospects;
    exception when duplicate_object then null; end;
  end if;
end $$;

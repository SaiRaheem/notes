create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  theme text not null default 'dark' check (theme in ('dark', 'light')),
  categories text[] not null default '{}',
  custom_types text[] not null default '{}',
  updated_at timestamptz not null default now()
);

create table if not exists public.collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  description text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.resources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  type text not null,
  url text not null default '',
  description text not null default '',
  category text not null default '',
  tags text[] not null default '{}',
  collection_id uuid,
  status text not null default 'Saved',
  notes text not null default '',
  content text not null default '',
  progress integer not null default 0 check (progress between 0 and 100),
  favorite boolean not null default false,
  archived boolean not null default false,
  attachment jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_opened_at timestamptz
);

create index if not exists resources_user_created_idx on public.resources (user_id, created_at desc);
create index if not exists resources_user_updated_idx on public.resources (user_id, updated_at desc);
create index if not exists collections_user_created_idx on public.collections (user_id, created_at desc);

alter table public.resources replica identity full;
alter table public.collections replica identity full;
alter table public.user_settings replica identity full;

alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.collections enable row level security;
alter table public.resources enable row level security;

drop policy if exists "Profiles are private to their owner" on public.profiles;
create policy "Profiles are private to their owner"
  on public.profiles for all to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists "Settings are private to their owner" on public.user_settings;
create policy "Settings are private to their owner"
  on public.user_settings for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Collections are private to their owner" on public.collections;
create policy "Collections are private to their owner"
  on public.collections for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Resources are private to their owner" on public.resources;
create policy "Resources are private to their owner"
  on public.resources for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create or replace function public.handle_new_resource_vault_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;

  insert into public.user_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_resource_vault on auth.users;
create trigger on_auth_user_created_resource_vault
  after insert on auth.users
  for each row execute procedure public.handle_new_resource_vault_user();

grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.user_settings to authenticated;
grant select, insert, update, delete on public.collections to authenticated;
grant select, insert, update, delete on public.resources to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'resources'
    ) then
      alter publication supabase_realtime add table public.resources;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'collections'
    ) then
      alter publication supabase_realtime add table public.collections;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'user_settings'
    ) then
      alter publication supabase_realtime add table public.user_settings;
    end if;
  end if;
end;
$$;

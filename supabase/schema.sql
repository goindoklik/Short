-- Short Manager schema: synchronized with the live Supabase project.
create extension if not exists pgcrypto;

create table if not exists public.channels (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 name text not null,
 youtube_url text,
 description text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.shorts (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 channel_id uuid references public.channels(id) on delete set null,
 title text not null,
 description text,
 hashtags text,
 tags text,
 stage text not null default 'Ide' check(stage in ('Ide','Produksi','Subtitle','Siap Upload','Terjadwal','Terbit')),
 subtitle_url text,
 thumbnail_url text,
 video_url text,
 scheduled_at timestamptz,
 published_at timestamptz,
 notes text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.assets (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 short_id uuid references public.shorts(id) on delete cascade,
 asset_type text not null check(asset_type in ('video','audio','subtitle','thumbnail','other')),
 name text not null,
 file_url text not null,
 created_at timestamptz not null default now()
);
create table if not exists public.production_tasks (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 short_id uuid not null references public.shorts(id) on delete cascade,
 title text not null,
 is_done boolean not null default false,
 due_at timestamptz,
 sort_order integer not null default 0,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create index if not exists channels_user_id_idx on public.channels(user_id);
create unique index if not exists channels_one_per_user_idx on public.channels(user_id);
create index if not exists shorts_user_id_idx on public.shorts(user_id);
create index if not exists shorts_channel_id_idx on public.shorts(channel_id);
create index if not exists shorts_stage_idx on public.shorts(stage);
create index if not exists assets_user_id_idx on public.assets(user_id);
create index if not exists assets_short_id_idx on public.assets(short_id);
create index if not exists production_tasks_user_id_idx on public.production_tasks(user_id);
create index if not exists production_tasks_short_id_idx on public.production_tasks(short_id);

alter table public.channels enable row level security;
alter table public.shorts enable row level security;
alter table public.assets enable row level security;
alter table public.production_tasks enable row level security;

drop policy if exists "Users manage own channels" on public.channels;
create policy "Users manage own channels" on public.channels for all to authenticated
using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);

drop policy if exists "Users manage own shorts" on public.shorts;
create policy "Users manage own shorts" on public.shorts for all to authenticated
using ((select auth.uid())=user_id)
with check ((select auth.uid())=user_id and (channel_id is null or exists(select 1 from public.channels c where c.id=channel_id and c.user_id=(select auth.uid()))));

drop policy if exists "Users manage own assets" on public.assets;
create policy "Users manage own assets" on public.assets for all to authenticated
using ((select auth.uid())=user_id)
with check ((select auth.uid())=user_id and (short_id is null or exists(select 1 from public.shorts s where s.id=short_id and s.user_id=(select auth.uid()))));

drop policy if exists "Users manage own production tasks" on public.production_tasks;
create policy "Users manage own production tasks" on public.production_tasks for all to authenticated
using ((select auth.uid())=user_id)
with check ((select auth.uid())=user_id and exists(select 1 from public.shorts s where s.id=short_id and s.user_id=(select auth.uid())));

grant usage on schema public to authenticated;
grant select,insert,update,delete on public.channels,public.shorts,public.assets,public.production_tasks to authenticated;

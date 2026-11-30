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
 playlist text check (playlist is null or playlist in ('Kehidupan','Kata Bijak','Renungan')),
 stage text not null default 'Ide' check(stage in ('Ide','Produksi','Subtitle','Siap Upload','Terjadwal','Terbit')),
 subtitle_url text,
 thumbnail_url text,
 video_url text,
 scheduled_at timestamptz,
 published_at timestamptz,
 youtube_video_id text,
 youtube_url text,
 youtube_uploaded_at timestamptz,
 notes text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.youtube_oauth_tokens (
 user_id uuid primary key references auth.users(id) on delete cascade,
 refresh_token text not null,
 channel_title text,
 channel_id text,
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
alter table public.youtube_oauth_tokens enable row level security;
revoke all on public.youtube_oauth_tokens from anon, authenticated;
grant select,insert,update,delete on public.youtube_oauth_tokens to service_role;\nalter table public.youtube_oauth_tokens enable row level security;\nrevoke all on public.youtube_oauth_tokens from anon, authenticated;\ngrant select,insert,update,delete on public.youtube_oauth_tokens to service_role;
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

-- Private bucket for finished Shorts MP4 files.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('short-videos','short-videos',false,524288000,array['video/mp4'])
on conflict (id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "Users read own short videos" on storage.objects;
create policy "Users read own short videos" on storage.objects for select to authenticated
using (bucket_id='short-videos' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Users upload own short videos" on storage.objects;
create policy "Users upload own short videos" on storage.objects for insert to authenticated
with check (bucket_id='short-videos' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Users update own short videos" on storage.objects;
create policy "Users update own short videos" on storage.objects for update to authenticated
using (bucket_id='short-videos' and (storage.foldername(name))[1]=(select auth.uid())::text)
with check (bucket_id='short-videos' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Users delete own short videos" on storage.objects;
create policy "Users delete own short videos" on storage.objects for delete to authenticated
using (bucket_id='short-videos' and (storage.foldername(name))[1]=(select auth.uid())::text);

-- Private bucket for AI-generated Shorts thumbnails.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('short-thumbnails','short-thumbnails',false,10485760,array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "Users read own short thumbnails" on storage.objects;
create policy "Users read own short thumbnails" on storage.objects for select to authenticated
using (bucket_id='short-thumbnails' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Users upload own short thumbnails" on storage.objects;
create policy "Users upload own short thumbnails" on storage.objects for insert to authenticated
with check (bucket_id='short-thumbnails' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Users update own short thumbnails" on storage.objects;
create policy "Users update own short thumbnails" on storage.objects for update to authenticated
using (bucket_id='short-thumbnails' and (storage.foldername(name))[1]=(select auth.uid())::text)
with check (bucket_id='short-thumbnails' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Users delete own short thumbnails" on storage.objects;
create policy "Users delete own short thumbnails" on storage.objects for delete to authenticated
using (bucket_id='short-thumbnails' and (storage.foldername(name))[1]=(select auth.uid())::text);


-- Bank Short: per-category queue items with their own quote, background, and music.
create table if not exists public.bank_short_items (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 category text not null check(category in ('Kehidupan','Renungan','Bijak')),
 quote_text text not null,
 background_path text,
 background_name text,
 music_path text,
 music_name text,
 title text,
 description text,
 hashtags text,
 tags text,
 playlist text check (playlist is null or playlist in ('Kehidupan','Kata Bijak','Renungan')),
 status text not null default 'Draft' check (status in ('Draft','Siap Produksi')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists bank_short_items_user_category_created_idx
 on public.bank_short_items(user_id,category,created_at);
alter table public.bank_short_items enable row level security;
drop policy if exists "Users manage own bank short items" on public.bank_short_items;
create policy "Users manage own bank short items" on public.bank_short_items for all to authenticated
 using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
grant select,insert,update,delete on public.bank_short_items to authenticated;

-- Private bucket for Bank Short source video and music files.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('bank-short-assets','bank-short-assets',false,524288000,array['video/mp4','video/webm','video/quicktime','audio/mpeg','audio/wav','audio/x-wav','audio/mp4','audio/aac'])
on conflict (id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "Users read own bank short assets" on storage.objects;
create policy "Users read own bank short assets" on storage.objects for select to authenticated
using (bucket_id='bank-short-assets' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Users upload own bank short assets" on storage.objects;
create policy "Users upload own bank short assets" on storage.objects for insert to authenticated
with check (bucket_id='bank-short-assets' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Users update own bank short assets" on storage.objects;
create policy "Users update own bank short assets" on storage.objects for update to authenticated
using (bucket_id='bank-short-assets' and (storage.foldername(name))[1]=(select auth.uid())::text)
with check (bucket_id='bank-short-assets' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Users delete own bank short assets" on storage.objects;
create policy "Users delete own bank short assets" on storage.objects for delete to authenticated
using (bucket_id='bank-short-assets' and (storage.foldername(name))[1]=(select auth.uid())::text);

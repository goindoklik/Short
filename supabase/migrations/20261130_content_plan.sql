-- Kubang Kata content planning: apply once in Supabase SQL Editor.
create table if not exists public.content_plan (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 content_type text not null check(content_type in ('Shorts','Video Panjang')),
 category text not null check(category in ('Kehidupan','Kata Bijak','Renungan')),
 title text not null,
 scheduled_at timestamptz not null,
 status text not null default 'Ide' check(status in ('Ide','Produksi','Siap Upload','Terjadwal','Terbit')),
 notes text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(user_id,content_type,scheduled_at)
);
create index if not exists content_plan_user_schedule_idx on public.content_plan(user_id,scheduled_at);
alter table public.content_plan enable row level security;
drop policy if exists "Users manage own content plan" on public.content_plan;
create policy "Users manage own content plan" on public.content_plan for all to authenticated
using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
grant select,insert,update,delete on public.content_plan to authenticated;

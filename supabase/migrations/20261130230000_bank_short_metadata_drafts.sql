alter table public.bank_short_items
  alter column background_path drop not null,
  alter column background_name drop not null,
  alter column music_path drop not null,
  alter column music_name drop not null,
  add column if not exists title text,
  add column if not exists description text,
  add column if not exists hashtags text,
  add column if not exists tags text,
  add column if not exists playlist text,
  add column if not exists status text not null default 'Draft';

alter table public.bank_short_items
  drop constraint if exists bank_short_items_playlist_check,
  add constraint bank_short_items_playlist_check
    check (playlist is null or playlist in ('Kehidupan','Kata Bijak','Renungan')),
  drop constraint if exists bank_short_items_status_check,
  add constraint bank_short_items_status_check
    check (status in ('Draft','Siap Produksi'));

grant select, insert, update, delete on public.bank_short_items to authenticated;

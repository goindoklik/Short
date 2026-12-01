alter table public.shorts add column if not exists editor_source text not null default 'legacy';
update public.shorts set editor_source = 'legacy' where editor_source is null;
alter table public.shorts drop constraint if exists shorts_editor_source_check;
alter table public.shorts add constraint shorts_editor_source_check check (editor_source in ('legacy','editor'));
create index if not exists shorts_editor_source_created_idx on public.shorts(editor_source, created_at desc);

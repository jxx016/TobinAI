alter table uploads add column if not exists is_private boolean not null default false;
alter table upload_sessions add column if not exists is_private boolean not null default false;

do $$
declare
  conname text;
begin
  for conname in
    select c.conname
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    where t.relname = 'uploads'
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) ilike '%kind%'
  loop
    execute format('alter table uploads drop constraint %I', conname);
  end loop;
end $$;

alter table uploads
  add constraint uploads_kind_check
  check (kind in ('photo', 'video', 'note'));

create index if not exists uploads_public_gallery_idx on uploads (is_private, status, created_at desc);

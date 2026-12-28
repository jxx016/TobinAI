alter table uploads alter column data drop not null;
alter table uploads add column if not exists storage_key text;
alter table uploads add column if not exists thumb_key text;

alter table upload_sessions add column if not exists storage_key text;
alter table upload_sessions add column if not exists mime_type text;

create table if not exists upload_rate_events (
  id bigserial primary key,
  bucket text not null,
  created_at timestamptz not null default now()
);

create index if not exists upload_rate_events_bucket_created_idx
  on upload_rate_events (bucket, created_at);

alter table uploads add column if not exists category text;
alter table uploads add column if not exists status text not null default 'pending';
alter table uploads add column if not exists table_label text;
alter table uploads add column if not exists ai_score numeric;
alter table uploads add column if not exists ai_verdict text;

alter table upload_sessions add column if not exists category text;
alter table upload_sessions add column if not exists table_label text;

update uploads set status = 'pending' where status is null or status = '';

alter table uploads drop constraint if exists uploads_category_check;
alter table uploads
  add constraint uploads_category_check
  check (category is null or category in ('happiest_table', 'funniest_candid', 'best_dressed'));

alter table uploads drop constraint if exists uploads_status_check;
alter table uploads
  add constraint uploads_status_check
  check (status in ('pending', 'shortlisted', 'hidden'));

create index if not exists uploads_category_status_idx on uploads (category, status, created_at desc);

create table if not exists category_agent_logs (
  category text primary key check (category in ('happiest_table', 'funniest_candid', 'best_dressed')),
  agent_log text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists upload_sessions (
  id uuid primary key,
  guest_name text not null,
  message text,
  original_name text not null,
  expected_size integer not null,
  received_size integer not null default 0,
  data bytea not null default ''::bytea,
  created_at timestamptz not null default now()
);

create index if not exists upload_sessions_created_at_idx on upload_sessions (created_at);

create table if not exists album_settings (
  id integer primary key check (id = 1),
  couple_names text not null default 'A & J',
  welcome_line text not null default 'Thank you for celebrating with us! Share your photos and videos from the day.',
  guest_base_url text,
  host_token text not null,
  host_claimed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists uploads (
  id uuid primary key,
  guest_name text,
  original_name text not null,
  mime_type text not null,
  kind text not null check (kind in ('photo', 'video')),
  byte_size integer not null,
  data bytea not null,
  created_at timestamptz not null default now()
);

create index if not exists uploads_created_at_idx on uploads (created_at desc);

alter table uploads add column if not exists message text;

update album_settings
set couple_names = 'John & Agnes',
    updated_at = now()
where id = 1
  and couple_names = 'A & J';

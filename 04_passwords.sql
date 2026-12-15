-- =====================================================================
--  Sanatana Sampark – own passwords, forgot-password and admin reset
--  Run AFTER 01_schema.sql (and 03_notifications.sql if you use it),
--  and BEFORE you upload the new index.html. Safe to re-run.
-- =====================================================================

-- true once the person has chosen their own password
alter table public.members add column if not exists pw_custom boolean not null default false;
alter table public.priests add column if not exists pw_custom boolean not null default false;

-- One-time reset links (only the "account" Edge Function reads this table)
create table if not exists public.password_resets (
  id         bigserial primary key,
  kind       text not null check (kind in ('member','priest')),
  ref_id     text,                      -- member or purohit id
  user_id    uuid,                      -- auth user to update
  phone      text,
  token_hash text,                      -- SHA-256 of the link token (the token itself is never stored)
  expires    timestamptz,
  used       boolean not null default false,
  created    timestamptz not null default now()
);
alter table public.password_resets enable row level security;   -- no policies: not readable from the website
create index if not exists password_resets_token_idx on public.password_resets (token_hash);
create index if not exists password_resets_phone_idx on public.password_resets (phone, created);

-- Old reset links are cleaned up automatically when new ones are made
create or replace function public.clean_password_resets() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.password_resets where created < now() - interval '7 days';
  return new;
end $$;
drop trigger if exists trg_clean_password_resets on public.password_resets;
create trigger trg_clean_password_resets after insert on public.password_resets
  for each statement execute function public.clean_password_resets();

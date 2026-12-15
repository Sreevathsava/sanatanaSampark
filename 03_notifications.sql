-- =====================================================================
--  Sanatana Sampark – email notifications (run after 01_schema.sql)
--  Powered by Sri Rama Disha Digital Solutions
--
--  What it does: every time a member, purohit, booking, order, query or
--  review is added or changed, the database calls the "notify" Edge
--  Function, which sends the emails (admin + member/purohit) via Resend.
--
--  Safe to re-run. A failed email can never block a booking or order:
--  the call is made after the change is saved, and errors are only logged.
-- =====================================================================

create extension if not exists pg_net;

-- Log of every notification request (admin can read it; handy for checking)
create table if not exists public.notify_log (
  id         bigserial primary key,
  created    timestamptz not null default now(),
  tbl        text,
  op         text,
  row_id     text,
  dedupe_key text,
  request_id bigint
);
alter table public.notify_log enable row level security;
drop policy if exists ss_notify_log_admin on public.notify_log;
create policy ss_notify_log_admin on public.notify_log for select using (public.is_admin());
create index if not exists notify_log_key_idx on public.notify_log (dedupe_key, created);

create or replace function public.ss_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_url    text;
  v_secret text;
  v_new    jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_old    jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_row    jsonb;
  v_key    text;
  v_rid    bigint;
begin
  v_row := coalesce(v_new, v_old);
  -- ignore updates that changed nothing
  if tg_op = 'UPDATE' and v_new = v_old then return null; end if;

  select decrypted_secret into v_url    from vault.decrypted_secrets where name = 'ss_notify_url'    limit 1;
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'ss_notify_secret' limit 1;
  if v_url is null or v_secret is null then return null; end if;   -- not configured yet

  -- A purohit saving prices touches many rows: send one email per purohit per 2 minutes
  if tg_table_name = 'priest_poojas' then
    v_key := 'priest_poojas:' || (v_row ->> 'priest_id');
    if exists (select 1 from public.notify_log where dedupe_key = v_key and created > now() - interval '2 minutes') then
      return null;
    end if;
  end if;

  -- keep the request small: drop images
  v_new := v_new - 'photo' - 'qr';
  v_old := v_old - 'photo' - 'qr';

  select net.http_post(
    url     := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-notify-secret', v_secret),
    body    := jsonb_build_object(
                 'table', tg_table_name, 'op', tg_op,
                 'record', v_new, 'old_record', v_old,
                 'actor_admin', public.is_admin(),
                 'actor', auth.uid()),
    timeout_milliseconds := 8000
  ) into v_rid;

  insert into public.notify_log (tbl, op, row_id, dedupe_key, request_id)
  values (tg_table_name, tg_op,
          coalesce(v_row ->> 'id', v_row ->> 'priest_id'), v_key, v_rid);
  return null;
exception when others then
  raise warning 'ss_notify failed for %: %', tg_table_name, sqlerrm;
  return null;
end $$;

-- Attach to the tables that matter
do $$ declare t text; begin
  foreach t in array array['members','priests','priest_poojas','bookings','orders','queries','reviews'] loop
    execute format('drop trigger if exists trg_ss_notify on public.%I', t);
    execute format('create trigger trg_ss_notify after insert or update or delete on public.%I
                    for each row execute function public.ss_notify()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
--  ONE-TIME SETUP: store the Edge Function address and a shared secret
--  in Supabase Vault (encrypted). Replace the two values, then run this
--  block. Use the SAME secret as NOTIFY_SECRET in Edge Function secrets.
-- ---------------------------------------------------------------------
-- do $$
-- declare
--   v_url    text := 'https://YOUR-PROJECT-REF.supabase.co/functions/v1/notify';
--   v_secret text := 'PASTE-A-LONG-RANDOM-SECRET-HERE';
--   v_id uuid;
-- begin
--   select id into v_id from vault.secrets where name = 'ss_notify_url';
--   if v_id is null then perform vault.create_secret(v_url, 'ss_notify_url');
--   else perform vault.update_secret(v_id, v_url); end if;
--   select id into v_id from vault.secrets where name = 'ss_notify_secret';
--   if v_id is null then perform vault.create_secret(v_secret, 'ss_notify_secret');
--   else perform vault.update_secret(v_id, v_secret); end if;
-- end $$;

-- To check delivery later:
--   select * from public.notify_log order by id desc limit 20;
--   select id, status_code, content from net._http_response order by id desc limit 20;

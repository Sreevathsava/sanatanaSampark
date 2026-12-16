-- =====================================================================
-- Sanatana Sampark · 09_id_numbers.sql
-- New member IDs:  SS-M-00001, SS-M-00002, …
-- New purohit IDs: SS-P-00001, SS-P-00002, …
-- Run once in Supabase → SQL Editor. Safe to run again (the counters
-- keep their place). Members and purohits who already exist keep their
-- current IDs.
-- =====================================================================

create sequence if not exists public.ss_member_no  start 1;
create sequence if not exists public.ss_priest_no  start 1;

-- Never go backwards: continue after the highest number already used
-- (in the tables or handed out earlier), so a number is never given twice.
do $$
declare m bigint; p bigint;
begin
  select greatest(coalesce((select max(substring(id from '^SS-M-(\d+)$')::bigint) from public.members), 0),
                  (select case when is_called then last_value else 0 end from public.ss_member_no)) into m;
  select greatest(coalesce((select max(substring(id from '^SS-P-(\d+)$')::bigint) from public.priests), 0),
                  (select case when is_called then last_value else 0 end from public.ss_priest_no)) into p;
  if m > 0 then perform setval('public.ss_member_no', m, true); end if;
  if p > 0 then perform setval('public.ss_priest_no', p, true); end if;
end $$;

-- Gives the next number. A logged-in person can get one only while they have
-- no member/purohit profile yet (that is, during registration); admins always can.
create or replace function public.next_ss_id(p_kind text)
returns text
language plpgsql volatile security definer
set search_path = public
as $$
begin
  if p_kind = 'M' and (public.is_admin() or (auth.uid() is not null and public.my_member_id() is null)) then
    return 'SS-M-' || lpad(nextval('public.ss_member_no')::text, 5, '0');
  elsif p_kind = 'P' and (public.is_admin() or (auth.uid() is not null and public.my_priest_id() is null)) then
    return 'SS-P-' || lpad(nextval('public.ss_priest_no')::text, 5, '0');
  end if;
  return null;
end $$;

revoke all on function public.next_ss_id(text) from public, anon;
grant execute on function public.next_ss_id(text) to authenticated;

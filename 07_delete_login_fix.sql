-- =====================================================================
--  Sanatana Sampark – fix: "number is already registered" after the
--  admin deleted a member or purohit.
--
--  Why: every member/purohit has (1) a profile row in public.members /
--  public.priests and (2) a login in Supabase Auth (auth.users) named
--  <mobile>@member.sanatanasampark.in or <mobile>@priest.sanatanasampark.in.
--  Deleting from Admin removed only (1), so the login blocked re-registering.
--
--  This script:
--   A. removes leftover logins that no longer have a profile (one-time clean-up)
--   B. from now on, deleting a member/purohit in Admin also deletes their login
--  Only website logins (…@member/@priest.sanatanasampark.in) are ever touched –
--  your admin login is never deleted. Run once in the SQL Editor; safe to re-run.
-- =====================================================================

-- A. One-time clean-up of orphan logins (like the number you deleted today)
delete from auth.users u
 where u.email like '%@member.sanatanasampark.in'
   and not exists (select 1 from public.members m where m.user_id = u.id);

delete from auth.users u
 where u.email like '%@priest.sanatanasampark.in'
   and not exists (select 1 from public.priests p where p.user_id = u.id);

-- B. Delete the login together with the profile from now on
create or replace function public.delete_login_with_profile() returns trigger
language plpgsql security definer set search_path = public, auth as $$
declare v_domain text := case when tg_table_name = 'members' then '@member.sanatanasampark.in'
                              else '@priest.sanatanasampark.in' end;
begin
  if old.user_id is not null then
    delete from auth.users where id = old.user_id and email like '%' || v_domain;
  end if;
  return old;
exception when others then
  -- never block the admin's delete; the clean-up in part A can be re-run later
  raise warning 'Could not delete login for %: %', old.id, sqlerrm;
  return old;
end $$;

drop trigger if exists trg_delete_login_members on public.members;
create trigger trg_delete_login_members after delete on public.members
  for each row execute function public.delete_login_with_profile();

drop trigger if exists trg_delete_login_priests on public.priests;
create trigger trg_delete_login_priests after delete on public.priests
  for each row execute function public.delete_login_with_profile();

-- Check: should return 0 rows
select email from auth.users u
 where (u.email like '%@member.sanatanasampark.in' and not exists (select 1 from public.members m where m.user_id = u.id))
    or (u.email like '%@priest.sanatanasampark.in' and not exists (select 1 from public.priests p where p.user_id = u.id));

-- =====================================================================
-- Sanatana Sampark · 08_visitors.sql
-- Site visitor counter shown in Admin → Dashboard → "Site visitors".
-- Run once in Supabase → SQL Editor (after 01–07). Safe to run again.
-- Anyone can add a page view; only admins can read the numbers.
-- No names, phone numbers or IP addresses are stored, only a random
-- browser id, the page, the referring website and mobile/desktop.
-- =====================================================================

create table if not exists public.visits (
  id      bigint generated always as identity primary key,
  ts      timestamptz not null default now(),
  vid     text not null check (vid ~ '^[a-z0-9]{12,32}$'),
  page    text not null check (length(page) between 1 and 60),
  ref     text check (ref is null or length(ref) <= 100),
  device  text check (device in ('mobile', 'desktop'))
);
create index if not exists visits_ts_idx on public.visits (ts);

alter table public.visits enable row level security;

drop policy if exists ss_visits_insert on public.visits;
create policy ss_visits_insert on public.visits for insert to anon, authenticated
  with check (ts between now() - interval '2 minutes' and now() + interval '2 minutes');

drop policy if exists ss_visits_admin_read on public.visits;
create policy ss_visits_admin_read on public.visits for select to authenticated using (public.is_admin());

drop policy if exists ss_visits_admin_delete on public.visits;
create policy ss_visits_admin_delete on public.visits for delete to authenticated using (public.is_admin());

grant insert on public.visits to anon, authenticated;
grant select, delete on public.visits to authenticated;

-- Numbers for the admin dashboard (days counted in India time).
create or replace function public.visit_stats()
returns json
language plpgsql stable security definer
set search_path = public
as $$
declare
  d0 date := (now() at time zone 'Asia/Kolkata')::date;
  r  json;
begin
  if not public.is_admin() then
    return null;
  end if;
  with v as (select *, (ts at time zone 'Asia/Kolkata')::date as day from public.visits),
       m as (select * from v where day > d0 - 30)
  select json_build_object(
    'today', (select json_build_object('views', count(*), 'visitors', count(distinct vid)) from v where day = d0),
    'week',  (select json_build_object('views', count(*), 'visitors', count(distinct vid)) from v where day > d0 - 7),
    'month', (select json_build_object('views', count(*), 'visitors', count(distinct vid)) from m),
    'all',   (select json_build_object('views', count(*), 'visitors', count(distinct vid)) from v),
    'daily', (select json_agg(json_build_object('day', to_char(g.d, 'YYYY-MM-DD'), 'views', coalesce(x.views, 0), 'visitors', coalesce(x.visitors, 0)) order by g.d)
                from generate_series(d0 - 13, d0, interval '1 day') as g(d)
                left join (select day, count(*) views, count(distinct vid) visitors from v where day > d0 - 14 group by day) x on x.day = g.d::date),
    'pages',   (select coalesce(json_agg(t), '[]') from (select page as name, count(*) as views from m group by page order by 2 desc limit 8) t),
    'refs',    (select coalesce(json_agg(t), '[]') from (select ref as name, count(*) as views from m where ref is not null group by ref order by 2 desc limit 6) t),
    'devices', (select coalesce(json_agg(t), '[]') from (select device as name, count(*) as views from m where device is not null group by device order by 2 desc) t)
  ) into r;
  return r;
end $$;

revoke all on function public.visit_stats() from public, anon;
grant execute on function public.visit_stats() to authenticated;

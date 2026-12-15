-- =====================================================================
--  Sanatana Sampark – Supabase database
--  Powered by Sri Rama Disha Digital Solutions
--
--  Run this whole file once in Supabase → SQL Editor → New query → Run.
--  It is safe to re-run: tables use IF NOT EXISTS, functions and policies
--  are replaced. Seed data is in a separate file (02_seed.sql).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. TABLES
-- ---------------------------------------------------------------------

-- People who can manage everything (add your own auth user id here, see step 7)
create table if not exists public.admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Single row of site settings (membership fee, UPI, delivery …)
create table if not exists public.settings (
  id              int primary key default 1 check (id = 1),
  fee             numeric not null default 251,
  validity        int not null default 365,          -- membership days
  upi             text not null default '',
  payee           text not null default 'Sri Rama Disha Digital Solutions',
  qr              text not null default '',          -- uploaded QR image (data URL)
  courier         numeric not null default 100,
  porter          text not null default 'Porter charges as per actual distance, paid on delivery',
  referral_reward numeric not null default 0,
  updated_at      timestamptz not null default now()
);

create table if not exists public.poojas (
  id        text primary key,                         -- e.g. 'ganapathi-homa'
  name      text not null,
  name_kn   text,
  cat       text not null default 'Pooja',            -- Pooja / Homa / Samskara / Vrata / Shanti / Pitru
  dur       text,
  base      numeric not null default 0,               -- suggested dakshina
  descr     text,
  descr_kn  text,
  sort      int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.pooja_items (
  pooja_id  text not null references public.poojas(id) on delete cascade,
  pos       int  not null,
  name      text not null,
  qty_label text,
  price     numeric not null default 0,
  primary key (pooja_id, pos)
);

create table if not exists public.members (
  id                 text primary key,
  user_id            uuid unique references auth.users(id) on delete set null,
  name               text not null,
  phone              text not null unique check (phone ~ '^[6-9][0-9]{9}$'),
  wa                 text,
  email              text,
  address            text,
  area               text,
  city               text,
  pincode            text,
  lat                double precision,
  lng                double precision,
  map_link           text,
  code               text unique,                      -- referral code
  referred_by        text,                             -- referral code of the inviter
  gotra              text,
  family             jsonb not null default '[]',      -- [{name, rel, nak, rashi}]
  daily_panchang     boolean not null default false,   -- WhatsApp panchanga opt-in
  membership_status  text not null default 'Pending payment'
                     check (membership_status in ('Pending payment','Payment submitted','active','Payment not received')),
  membership_utr     text,
  membership_paid_on timestamptz,
  membership_amount  numeric,
  membership_till    timestamptz,
  joined             timestamptz not null default now()
);

create table if not exists public.priests (
  id            text primary key,
  user_id       uuid unique references auth.users(id) on delete set null,
  name          text not null,
  phone         text unique check (phone ~ '^[6-9][0-9]{9}$'),
  wa            text,
  email         text,
  yob           text check (yob ~ '^(19|20)[0-9]{2}$'),
  photo         text,                                  -- small JPEG data URL
  area          text,
  city          text,
  pincode       text,
  lat           double precision,
  lng           double precision,
  map_link      text,
  languages     text,
  experience    int not null default 0,
  sampradaya    text,
  qualification text,
  about         text,
  status        text not null default 'pending' check (status in ('pending','approved','blocked')),
  verified      boolean not null default false,
  radius_km     int not null default 15,
  online        boolean not null default false,        -- performs online e-puja
  unavailable   jsonb not null default '[]',           -- ["2027-01-15", …]
  sample        boolean not null default false,
  joined        timestamptz not null default now()
);

create table if not exists public.priest_poojas (
  priest_id text not null references public.priests(id) on delete cascade,
  pooja_id  text not null references public.poojas(id)  on delete cascade,
  price     numeric not null default 0,
  primary key (priest_id, pooja_id)
);

create table if not exists public.kundalis (
  id         text primary key,
  member_id  text not null references public.members(id) on delete cascade,
  name       text,
  birth_date date,
  birth_time text,
  place      text,
  rashi      int, nak int, pada int, lagna int,
  created    timestamptz not null default now()
);

create table if not exists public.bookings (
  id          text primary key,
  member_id   text references public.members(id) on delete set null,
  priest_id   text references public.priests(id) on delete set null,
  pooja_id    text references public.poojas(id)  on delete set null,
  date        date,
  time        text,
  address     text,
  area        text,
  notes       text,
  mode        text not null default 'At home',           -- At home / At temple / Online e-puja
  samagri     text not null default 'Member arranges',   -- Member arranges / Purohit brings / Order kit
  gotra       text,
  family      jsonb,
  price       numeric not null default 0,
  status      text not null default 'Requested'
              check (status in ('Requested','Accepted by purohit','Confirmed','Completed','Declined by purohit','Cancelled')),
  admin_note  text,
  priest_note text,
  payout      text not null default 'Pending' check (payout in ('Pending','Paid')),
  created     timestamptz not null default now()
);

create table if not exists public.orders (
  id        text primary key,
  member_id text references public.members(id) on delete set null,
  sub       numeric not null default 0,
  ship      numeric not null default 0,
  total     numeric not null default 0,
  mode      text,                                         -- Courier / Porter
  address   text,
  utr       text,
  status    text not null default 'Payment submitted'
            check (status in ('Payment submitted','Payment verified','Packed','Dispatched','Delivered','Cancelled')),
  awb       text,                                         -- tracking number
  created   timestamptz not null default now()
);

create table if not exists public.order_items (
  order_id  text not null references public.orders(id) on delete cascade,
  pos       int  not null,
  pooja_id  text,
  name      text not null,
  qty_label text,
  price     numeric not null default 0,
  qty       int not null default 1 check (qty > 0),
  primary key (order_id, pos)
);

create table if not exists public.queries (
  id         text primary key,
  by_type    text not null default 'guest',              -- guest / member / priest
  user_ref   text,                                       -- member or priest id
  user_id    uuid default auth.uid(),
  name       text,
  phone      text,
  subject    text,
  msg        text not null,
  reply      text,
  status     text not null default 'Open',
  created    timestamptz not null default now(),
  replied_on timestamptz
);

create table if not exists public.reviews (
  id        text primary key,
  priest_id text not null references public.priests(id) on delete cascade,
  member_id text references public.members(id) on delete set null,
  user_id   uuid default auth.uid(),
  name      text,
  rating    int not null check (rating between 1 and 5),
  text      text,
  hidden    boolean not null default false,
  created   timestamptz not null default now()
);

create table if not exists public.gita_verses (
  ref     text primary key,          -- '2.47'
  sa      text not null,
  en      text not null,
  kn      text,
  builtin boolean not null default false
);

create table if not exists public.baby_names (
  id      text primary key,
  name    text not null,
  gender  text not null check (gender in ('B','G')),
  meaning text,
  builtin boolean not null default false
);

create table if not exists public.custom_events (     -- matha dates & local utsavas
  id         text primary key,
  date       date not null,
  name       text not null,
  descr      text,
  sampradaya text not null default 'All',             -- All / Smartha / Madhva / Sri Vaishnava
  kind       text not null default 'festival',
  created    timestamptz not null default now()
);

create index if not exists bookings_member_idx on public.bookings(member_id);
create index if not exists bookings_priest_idx on public.bookings(priest_id);
create index if not exists orders_member_idx   on public.orders(member_id);
create index if not exists reviews_priest_idx  on public.reviews(priest_id);
create index if not exists priests_status_idx  on public.priests(status);
create index if not exists events_date_idx     on public.custom_events(date);

-- ---------------------------------------------------------------------
-- 2. HELPER FUNCTIONS
-- ---------------------------------------------------------------------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
$$;

create or replace function public.my_member_id() returns text
language sql stable security definer set search_path = public as $$
  select id from public.members where user_id = auth.uid()
$$;

create or replace function public.my_priest_id() returns text
language sql stable security definer set search_path = public as $$
  select id from public.priests where user_id = auth.uid()
$$;

create or replace function public.is_active_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members
                 where user_id = auth.uid() and membership_status = 'active'
                   and (membership_till is null or membership_till > now()))
$$;

-- Admin, Supabase dashboard / SQL editor, or service role: may change anything.
-- (SECURITY INVOKER on purpose: current_user is the real caller.)
create or replace function public.is_privileged() returns boolean
language sql stable as $$
  select public.is_admin() or current_user not in ('anon', 'authenticated')
$$;

-- Who is logged in? Used by the website after login.
create or replace function public.whoami() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('is_admin', public.is_admin(),
                           'member_id', public.my_member_id(),
                           'priest_id', public.my_priest_id())
$$;

-- Names of friends who joined with my referral code
create or replace function public.my_referrals() returns table(name text, joined timestamptz)
language sql stable security definer set search_path = public as $$
  select m.name, m.joined from public.members m
  where m.referred_by is not null
    and m.referred_by = (select code from public.members where user_id = auth.uid())
  order by m.joined desc
$$;

-- A purohit added by the admin (no login yet) links the profile to the account
-- they just created. Only works when the login email matches the phone number.
create or replace function public.claim_priest(p_phone text, p_yob text) returns text
language plpgsql security definer set search_path = public as $$
declare v_id text;
begin
  if coalesce(auth.jwt() ->> 'email', '') <> p_phone || '@priest.sanatanasampark.in' then
    return null;
  end if;
  update public.priests set user_id = auth.uid()
   where phone = p_phone and yob = p_yob and user_id is null
  returning id into v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------------
-- 3. GUARD TRIGGERS – stop users changing fields only the admin may change
-- ---------------------------------------------------------------------
create or replace function public.guard_members() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  if public.is_privileged() then return new; end if;
  if tg_op = 'INSERT' then
    new.user_id := auth.uid();
    new.membership_status := 'Pending payment';
    new.membership_till := null; new.membership_amount := null;
    new.membership_utr := null; new.membership_paid_on := null;
    if new.code is null or new.code = '' then
      new.code := 'SS' || right(new.phone, 4) || upper(substr(md5(random()::text), 1, 2));
    end if;
    return new;
  end if;
  new.id := old.id; new.user_id := old.user_id; new.phone := old.phone;
  new.code := old.code; new.referred_by := old.referred_by; new.joined := old.joined;
  new.membership_till := old.membership_till;
  if new.membership_status = 'Payment submitted' and old.membership_status <> 'active' then
    new.membership_amount := (select fee from public.settings where id = 1);
    new.membership_paid_on := now();
  else
    new.membership_status := old.membership_status; new.membership_utr := old.membership_utr;
    new.membership_amount := old.membership_amount; new.membership_paid_on := old.membership_paid_on;
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_members on public.members;
create trigger trg_guard_members before insert or update on public.members
  for each row execute function public.guard_members();

create or replace function public.guard_priests() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  if public.is_privileged() then return new; end if;
  if tg_op = 'INSERT' then
    new.user_id := auth.uid(); new.status := 'pending'; new.verified := false; new.sample := false;
    return new;
  end if;
  new.id := old.id; new.user_id := old.user_id; new.phone := old.phone; new.yob := old.yob;
  new.status := old.status; new.verified := old.verified; new.sample := old.sample; new.joined := old.joined;
  return new;
end $$;
drop trigger if exists trg_guard_priests on public.priests;
create trigger trg_guard_priests before insert or update on public.priests
  for each row execute function public.guard_priests();

create or replace function public.guard_bookings() returns trigger
language plpgsql security invoker set search_path = public as $$
declare v_status text;
begin
  if public.is_privileged() then return new; end if;
  if tg_op = 'INSERT' then
    new.status := 'Requested'; new.payout := 'Pending'; new.admin_note := null; new.priest_note := null;
    new.price := coalesce((select price from public.priest_poojas
                           where priest_id = new.priest_id and pooja_id = new.pooja_id), 0);
    if exists (select 1 from public.priests_public where id = new.priest_id
               and unavailable ? to_char(new.date, 'YYYY-MM-DD')) then
      raise exception 'The purohit is not available on this date';
    end if;
    return new;
  end if;
  v_status := new.status;
  new := old;                                           -- everything else stays as it was
  if old.priest_id = public.my_priest_id()
     and v_status in ('Accepted by purohit','Declined by purohit','Completed') then
    new.status := v_status;
    new.priest_note := 'Updated by purohit ' || to_char(now(), 'DD Mon YYYY');
  elsif old.member_id = public.my_member_id() and v_status = 'Cancelled' and old.status = 'Requested' then
    new.status := 'Cancelled';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_bookings on public.bookings;
create trigger trg_guard_bookings before insert or update on public.bookings
  for each row execute function public.guard_bookings();

create or replace function public.guard_orders() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  if public.is_privileged() then return new; end if;
  new.status := 'Payment submitted'; new.awb := null;
  new.ship := case when new.mode = 'Courier' then (select courier from public.settings where id = 1) else 0 end;
  new.total := coalesce(new.sub, 0) + new.ship;
  return new;
end $$;
drop trigger if exists trg_guard_orders on public.orders;
create trigger trg_guard_orders before insert on public.orders
  for each row execute function public.guard_orders();

create or replace function public.guard_queries() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  if public.is_privileged() then return new; end if;
  new.user_id := auth.uid(); new.reply := null; new.status := 'Open'; new.replied_on := null;
  return new;
end $$;
drop trigger if exists trg_guard_queries on public.queries;
create trigger trg_guard_queries before insert on public.queries
  for each row execute function public.guard_queries();

create or replace function public.guard_reviews() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  if public.is_privileged() then return new; end if;
  new.user_id := auth.uid(); new.hidden := false;
  new.name := coalesce((select split_part(name, ' ', 1) from public.members where id = new.member_id), new.name);
  return new;
end $$;
drop trigger if exists trg_guard_reviews on public.reviews;
create trigger trg_guard_reviews before insert on public.reviews
  for each row execute function public.guard_reviews();

-- ---------------------------------------------------------------------
-- 4. PUBLIC VIEW OF PUROHITS (no phone, WhatsApp, email or birth year;
--    location rounded to about 1 km)
-- ---------------------------------------------------------------------
create or replace view public.priests_public as
  select id, name, photo, area, city, pincode,
         round(lat::numeric, 2)::double precision as lat,
         round(lng::numeric, 2)::double precision as lng,
         languages, experience, sampradaya, qualification, about, status,
         verified, radius_km, online, unavailable, sample, joined
  from public.priests where status = 'approved';

-- ---------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY
-- ---------------------------------------------------------------------
alter table public.admins        enable row level security;
alter table public.settings      enable row level security;
alter table public.poojas        enable row level security;
alter table public.pooja_items   enable row level security;
alter table public.members       enable row level security;
alter table public.priests       enable row level security;
alter table public.priest_poojas enable row level security;
alter table public.kundalis      enable row level security;
alter table public.bookings      enable row level security;
alter table public.orders        enable row level security;
alter table public.order_items   enable row level security;
alter table public.queries       enable row level security;
alter table public.reviews       enable row level security;
alter table public.gita_verses   enable row level security;
alter table public.baby_names    enable row level security;
alter table public.custom_events enable row level security;

do $$ declare r record; begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public' and policyname like 'ss_%' loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- admins: see own row
create policy ss_admins_read on public.admins for select using (user_id = auth.uid() or public.is_admin());

-- public catalogue: everyone reads, admin writes
create policy ss_settings_read  on public.settings      for select using (true);
create policy ss_settings_admin on public.settings      for all using (public.is_admin()) with check (public.is_admin());
create policy ss_poojas_read    on public.poojas        for select using (true);
create policy ss_poojas_admin   on public.poojas        for all using (public.is_admin()) with check (public.is_admin());
create policy ss_items_read     on public.pooja_items   for select using (true);
create policy ss_items_admin    on public.pooja_items   for all using (public.is_admin()) with check (public.is_admin());
create policy ss_gita_read      on public.gita_verses   for select using (true);
create policy ss_gita_admin     on public.gita_verses   for all using (public.is_admin()) with check (public.is_admin());
create policy ss_names_read     on public.baby_names    for select using (true);
create policy ss_names_admin    on public.baby_names    for all using (public.is_admin()) with check (public.is_admin());
create policy ss_events_read    on public.custom_events for select using (true);
create policy ss_events_admin   on public.custom_events for all using (public.is_admin()) with check (public.is_admin());

-- members: own row only (admin all)
create policy ss_members_read   on public.members for select using (user_id = auth.uid() or public.is_admin());
create policy ss_members_insert on public.members for insert with check (auth.uid() is not null);
create policy ss_members_update on public.members for update using (user_id = auth.uid() or public.is_admin());
create policy ss_members_delete on public.members for delete using (public.is_admin());

-- priests: full row only for themselves and admin (others use priests_public)
create policy ss_priests_read   on public.priests for select using (user_id = auth.uid() or public.is_admin());
create policy ss_priests_insert on public.priests for insert with check (auth.uid() is not null);
create policy ss_priests_update on public.priests for update using (user_id = auth.uid() or public.is_admin());
create policy ss_priests_delete on public.priests for delete using (public.is_admin());

-- prices: public; purohit edits own
create policy ss_pp_read  on public.priest_poojas for select using (true);
create policy ss_pp_write on public.priest_poojas for all
  using (priest_id = public.my_priest_id() or public.is_admin())
  with check (priest_id = public.my_priest_id() or public.is_admin());

-- kundalis: own
create policy ss_kundali_all on public.kundalis for all
  using (member_id = public.my_member_id() or public.is_admin())
  with check (member_id = public.my_member_id() or public.is_admin());

-- bookings: member sees own, purohit sees assigned, admin all
create policy ss_bookings_read on public.bookings for select
  using (member_id = public.my_member_id() or priest_id = public.my_priest_id() or public.is_admin());
create policy ss_bookings_insert on public.bookings for insert
  with check ((member_id = public.my_member_id() and public.is_active_member()) or public.is_admin());
create policy ss_bookings_update on public.bookings for update
  using (member_id = public.my_member_id() or priest_id = public.my_priest_id() or public.is_admin());
create policy ss_bookings_delete on public.bookings for delete using (public.is_admin());

-- orders: member places & sees own, admin manages
create policy ss_orders_read   on public.orders for select using (member_id = public.my_member_id() or public.is_admin());
create policy ss_orders_insert on public.orders for insert with check (member_id = public.my_member_id() or public.is_admin());
create policy ss_orders_admin  on public.orders for update using (public.is_admin());
create policy ss_orders_del    on public.orders for delete using (public.is_admin());
create policy ss_oi_read on public.order_items for select
  using (public.is_admin() or exists (select 1 from public.orders o where o.id = order_id and o.member_id = public.my_member_id()));
create policy ss_oi_insert on public.order_items for insert
  with check (public.is_admin() or exists (select 1 from public.orders o where o.id = order_id and o.member_id = public.my_member_id()));
create policy ss_oi_admin on public.order_items for update using (public.is_admin());
create policy ss_oi_del   on public.order_items for delete using (public.is_admin());

-- queries: anyone (even not logged in) can send; you see your own; admin answers
create policy ss_q_insert on public.queries for insert with check (true);
create policy ss_q_read   on public.queries for select using ((user_id is not null and user_id = auth.uid()) or public.is_admin());
create policy ss_q_admin  on public.queries for update using (public.is_admin());
create policy ss_q_del    on public.queries for delete using (public.is_admin());

-- reviews: public (unless hidden); only members with a completed booking can add
create policy ss_rv_read on public.reviews for select using (hidden = false or public.is_admin() or user_id = auth.uid());
create policy ss_rv_insert on public.reviews for insert with check (
  member_id = public.my_member_id()
  and exists (select 1 from public.bookings b where b.member_id = public.my_member_id()
              and b.priest_id = reviews.priest_id and b.status = 'Completed'));
create policy ss_rv_admin on public.reviews for update using (public.is_admin());
create policy ss_rv_del   on public.reviews for delete using (public.is_admin());

-- ---------------------------------------------------------------------
-- 6. GRANTS (Supabase roles)
-- ---------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select on all tables in schema public to anon, authenticated;
grant insert, update, delete on all tables in schema public to authenticated;
grant insert on public.queries to anon;
grant select on public.priests_public to anon, authenticated;
grant execute on function public.whoami(), public.my_referrals(), public.claim_priest(text, text),
  public.is_admin(), public.is_privileged(), public.my_member_id(), public.my_priest_id(), public.is_active_member() to anon, authenticated;

-- ---------------------------------------------------------------------
-- 7. MAKE YOURSELF ADMIN (after creating your admin user in
--    Authentication → Users → Add user, e.g. sriramadisha6@gmail.com)
-- ---------------------------------------------------------------------
-- insert into public.admins (user_id)
--   select id from auth.users where email = 'sriramadisha6@gmail.com'
--   on conflict do nothing;

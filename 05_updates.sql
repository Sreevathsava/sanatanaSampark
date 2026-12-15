-- =====================================================================
--  Sanatana Sampark – update 05 (Dec 2026)
--  • Member photo (for the member ID card)
--  • Delivery requests: member requests → admin shares itemized bill →
--    member pays and enters UTR → admin verifies and dispatches
--  • Bill = items + Courier/Porter charges + platform fee (5%, min ₹15)
--  Run after 01–04, BEFORE uploading the new index.html. Safe to re-run.
-- =====================================================================

-- 1. Member photo
alter table public.members add column if not exists photo text;

-- 2. Settings for delivery and platform fee
alter table public.settings add column if not exists porter_est   numeric not null default 80;   -- default Porter estimate (₹)
alter table public.settings add column if not exists platform_pct numeric not null default 5;    -- platform fee %
alter table public.settings add column if not exists platform_min numeric not null default 15;   -- minimum platform fee (₹)

-- 3. Orders: delivery location, notes, platform fee and the new statuses
alter table public.orders add column if not exists fee      numeric not null default 0;
alter table public.orders add column if not exists lat      double precision;
alter table public.orders add column if not exists lng      double precision;
alter table public.orders add column if not exists map_link text;
alter table public.orders add column if not exists notes    text;
alter table public.orders alter column status set default 'Requested';
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check check (status in
  ('Requested','Bill shared','Payment submitted','Payment verified','Packed','Dispatched','Delivered','Cancelled'));

-- Members may request delivery, and may only add their payment reference once
-- the bill is shared. Amounts are set by the admin.
create or replace function public.guard_orders() returns trigger
language plpgsql security invoker set search_path = public as $$
declare v_utr text;
begin
  if public.is_privileged() then
    new.total := coalesce(new.sub, 0) + coalesce(new.ship, 0) + coalesce(new.fee, 0);
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.status := 'Requested'; new.awb := null; new.utr := null;
    new.ship := 0; new.fee := 0; new.total := 0;      -- items amount kept for the admin's bill
    return new;
  end if;
  v_utr := new.utr;
  new := old;                                          -- nothing else can change
  if old.status = 'Bill shared' and coalesce(v_utr, '') <> '' then
    new.utr := v_utr; new.status := 'Payment submitted';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_orders on public.orders;
create trigger trg_guard_orders before insert or update on public.orders
  for each row execute function public.guard_orders();

drop policy if exists ss_orders_member_pay on public.orders;
create policy ss_orders_member_pay on public.orders for update
  using (member_id = public.my_member_id());

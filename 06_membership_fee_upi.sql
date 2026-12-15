-- =====================================================================
--  Sanatana Sampark – membership fee ₹501 and UPI ID for the payment QR
--  Run once in Supabase → SQL Editor. Safe to re-run.
-- =====================================================================
update public.settings
   set fee = 501,
       upi = '8904669001@idfcfirst',
       updated_at = now()
 where id = 1;

-- check
select fee, upi from public.settings where id = 1;

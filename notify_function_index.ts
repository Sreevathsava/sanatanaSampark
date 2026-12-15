// =====================================================================
//  Sanatana Sampark – "notify" Edge Function
//  Sends admin / member / purohit emails through Resend whenever the
//  database reports a change (see 03_notifications.sql).
//  Powered by Sri Rama Disha Digital Solutions
//
//  Secrets (Supabase → Edge Functions → Secrets):
//    RESEND_API_KEY   – from resend.com → API Keys
//    NOTIFY_SECRET    – same random text you stored in Vault
//    ADMIN_EMAIL      – sriramadisha6@gmail.com
//    MAIL_FROM        – Sanatana Sampark <noreply@sriramadisha.in>
//    SITE_URL         – the address where index.html is hosted
//    ADMIN_COPY_OWN_ACTIONS – optional; "true" = also email you about changes you make as admin
//  SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided automatically.
// =====================================================================

const env = (k: string, d = ""): string => {
  // deno-lint-ignore no-explicit-any
  const g: any = globalThis;
  return (g.Deno ? g.Deno.env.get(k) : g.process?.env?.[k]) ?? d;
};
const SB = () => env("SUPABASE_URL");
const KEY = () => env("SUPABASE_SERVICE_ROLE_KEY");
const ADMIN = () => env("ADMIN_EMAIL", "sriramadisha6@gmail.com");
const FROM = () => env("MAIL_FROM", "Sanatana Sampark <noreply@sriramadisha.in>");
const SITE = () => env("SITE_URL", "https://sriramadisha.in").replace(/\/$/, "");
const PHONE = "+91 63626 42994", WA = "916362642994", MAIL = "sriramadisha6@gmail.com";

// ---------- helpers ----------
// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;
const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
const inr = (n: unknown) => "₹" + Number(n || 0).toLocaleString("en-IN");
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (iso: unknown) => { if (!iso) return ""; const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number); return `${d} ${MON[m - 1]} ${y}`; };
const stamp = (iso?: unknown) => { const t = new Date(iso ? String(iso) : Date.now()); const i = new Date(t.getTime() + 5.5 * 3600000); const h = i.getUTCHours(); return `${i.getUTCDate()} ${MON[i.getUTCMonth()]} ${i.getUTCFullYear()}, ${(h % 12) || 12}:${String(i.getUTCMinutes()).padStart(2, "0")} ${h < 12 ? "AM" : "PM"} IST`; };
const wa = (phone: unknown, text = "") => phone ? `https://wa.me/91${String(phone).replace(/\D/g, "").slice(-10)}?text=${encodeURIComponent(text)}` : "";
const NAK = ["Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra", "Punarvasu", "Pushya", "Ashlesha", "Magha", "Purva Phalguni", "Uttara Phalguni", "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha", "Mula", "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta", "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada", "Revati"];
const famText = (f: unknown) => Array.isArray(f) && f.length ? f.map((x: Row) => x.name + (x.nak !== "" && x.nak != null && NAK[+x.nak] ? ` (${NAK[+x.nak]})` : "")).join(", ") : "";

async function get(table: string, col: string, val: unknown): Promise<Row | null> {
  if (val == null || val === "") return null;
  const r = await fetch(`${SB()}/rest/v1/${table}?${col}=eq.${encodeURIComponent(String(val))}&select=*`, { headers: { apikey: KEY(), Authorization: `Bearer ${KEY()}` } });
  if (!r.ok) return null; const a = await r.json(); return a[0] || null;
}
async function list(table: string, query: string): Promise<Row[]> {
  const r = await fetch(`${SB()}/rest/v1/${table}?${query}`, { headers: { apikey: KEY(), Authorization: `Bearer ${KEY()}` } });
  return r.ok ? await r.json() : [];
}

// ---------- email layout (same look as sriramadisha.in: navy #04080F + gold #C9961A) ----------
type Mail = { to: string; subject: string; title: string; hello?: string; intro: string; raw?: string; attachments?: { filename: string; content: string; content_id?: string }[]; rows?: [string, unknown][]; table?: { head: string[]; rows: unknown[][] }; cta?: { label: string; url: string }; cta2?: { label: string; url: string }; note?: string };
// Member ID card (navy + gold), photo embedded inline with cid:memberphoto
export function idCard(m: Row, kind = "member"): { html: string; attachments: { filename: string; content: string; content_id: string }[] } {
  const ph = String(m.photo || ""), mt = ph.match(/^data:image\/(\w+);base64,(.+)$/);
  const attachments = mt ? [{ filename: `member-photo.${mt[1] === "jpeg" ? "jpg" : mt[1]}`, content: mt[2], content_id: "memberphoto" }] : [];
  const pic = mt ? `<img src="cid:memberphoto" width="96" height="118" alt="" style="display:block;width:96px;height:118px;object-fit:cover;border-radius:8px;border:2px solid #C9961A">` : `<div style="width:96px;height:118px;border-radius:8px;background:#C9961A;color:#04080F;font:700 44px Georgia,serif;text-align:center;line-height:118px">${esc(String(m.name || "?")[0].toUpperCase())}</div>`;
  const row = (k: string, v: unknown) => `<div style="font-size:13px;line-height:1.7"><span style="color:#C9961A">${k}:</span> <b style="color:#ffffff">${esc(v)}</b></div>`;
  const html = `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;max-width:440px;margin:0 auto 20px;border-collapse:separate;border:3px solid #C9961A;border-radius:16px;background:#04080F;overflow:hidden">
<tr><td colspan="2" style="padding:12px 16px;text-align:center;border-bottom:3px solid #C9961A"><div style="color:#C9961A;font-size:11px">🪷 By the Grace of Sri Moola Rama &amp; Sri Raghavendra Swamy</div><div style="color:#ffffff;font:700 20px Georgia,serif;margin-top:4px">🪔 Sanatana Sampark</div></td></tr>
<tr><td colspan="2" style="padding:10px 16px 0;color:#C9961A;font:700 12px Arial,sans-serif;letter-spacing:1px">${kind === "priest" ? "PUROHIT ID CARD" : "MEMBER ID CARD"}</td></tr>
<tr><td style="padding:10px 12px 14px 16px;width:100px;vertical-align:top">${pic}</td><td style="padding:10px 16px 14px 4px;vertical-align:top"><div style="color:#ffffff;font:700 18px Georgia,serif;margin-bottom:4px">${esc(m.name)}</div>${kind === "priest" ? `${row("Purohit ID", m.id)}${row("Sampradaya", m.sampradaya || "–")}${row("Status", m.verified ? "✓ Verified" : "Approved")}${row("Since", m.joined ? day(m.joined) : "–")}` : `${row("Member ID", m.id)}${row("Mobile", m.phone)}${row("Valid till", m.membership_till ? day(m.membership_till) : "–")}${row("Member since", m.joined ? day(m.joined) : "–")}`}</td></tr>
<tr><td colspan="2" style="padding:8px 12px;background:#C9961A;color:#04080F;font:700 11px Arial,sans-serif;text-align:center">Powered by Sri Rama Disha Digital Solutions · ${PHONE}</td></tr></table>`;
  return { html, attachments };
}
export function layout(m: Mail): { html: string; text: string } {
  const rows = (m.rows || []).filter(r => r[1] !== "" && r[1] != null && r[1] !== "–");
  const btn = (c: { label: string; url: string }, alt = false) => `<a href="${esc(c.url)}" style="display:inline-block;background:${alt ? "#ffffff" : "#C9961A"};color:#04080F;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:8px;border:2px solid #C9961A;margin:4px 6px 4px 0">${esc(c.label)}</a>`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(m.subject)}</title></head>
<body style="margin:0;padding:0;background:#f3eee3;font-family:'Segoe UI',Roboto,Arial,sans-serif;color:#1f2430">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3eee3"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e6d9b8">
<tr><td style="background:#04080F;padding:22px 26px;text-align:center">
 <div style="color:#C9961A;font-size:12px;letter-spacing:.3px">🪷 By the Grace of Sri Moola Rama &amp; Sri Raghavendra Swamy</div>
 <div style="color:#ffffff;font-size:26px;font-weight:700;margin-top:8px;font-family:Georgia,'Times New Roman',serif">🪔 Sanatana Sampark</div>
 <div style="color:#C9961A;font-size:13px;margin-top:4px">Connecting devotees with learned purohits · Powered by Sri Rama Disha Digital Solutions</div>
</td></tr>
<tr><td style="height:4px;background:#C9961A;line-height:4px;font-size:0">&nbsp;</td></tr>
<tr><td style="padding:28px 26px 10px">
 <h1 style="margin:0 0 14px;font-size:22px;line-height:1.3;color:#04080F;font-family:Georgia,'Times New Roman',serif">${esc(m.title)}</h1>
 ${m.hello ? `<p style="margin:0 0 10px;font-size:16px">${esc(m.hello)}</p>` : ""}
 <p style="margin:0 0 18px;font-size:16px;line-height:1.6">${m.intro}</p>
 ${rows.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #eee3c8;border-radius:10px;overflow:hidden;margin-bottom:18px">${rows.map(([k, v], i) => `<tr style="background:${i % 2 ? "#fffdf7" : "#fbf6ea"}"><td style="padding:9px 12px;font-size:13px;color:#7a6a45;width:38%;vertical-align:top">${esc(k)}</td><td style="padding:9px 12px;font-size:14px;font-weight:600;vertical-align:top">${v && typeof v === "object" && "html" in (v as Row) ? (v as Row).html : esc(v)}</td></tr>`).join("")}</table>` : ""}
 ${m.table ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #eee3c8;margin-bottom:18px;font-size:13px"><tr style="background:#04080F;color:#C9961A">${m.table.head.map(h => `<th align="left" style="padding:8px 10px">${esc(h)}</th>`).join("")}</tr>${m.table.rows.map((r, i) => `<tr style="background:${i % 2 ? "#fffdf7" : "#ffffff"}">${r.map(c => `<td style="padding:7px 10px;border-top:1px solid #f0e6cc">${esc(c)}</td>`).join("")}</tr>`).join("")}</table>` : ""}
 ${m.raw || ""}
 ${m.cta || m.cta2 ? `<p style="margin:0 0 18px">${m.cta ? btn(m.cta) : ""}${m.cta2 ? btn(m.cta2, true) : ""}</p>` : ""}
 ${m.note ? `<p style="margin:0 0 18px;font-size:13px;color:#6b6457;line-height:1.5">${m.note}</p>` : ""}
 <p style="margin:0 0 22px;font-size:15px">Jai Sri Rama 🙏<br><b>Team Sanatana Sampark</b></p>
</td></tr>
<tr><td style="background:#04080F;padding:20px 26px;text-align:center;color:#c9ced8;font-size:12px;line-height:1.7">
 <div style="color:#C9961A">🪷 Sri Madhvantargata Moola Ramarpanamastu | Sri Raghavendraya Namaha 🪷</div>
 <div>📞 <a href="tel:+916362642994" style="color:#ffffff;text-decoration:none">${PHONE}</a> · ✉️ <a href="mailto:${MAIL}" style="color:#ffffff;text-decoration:none">${MAIL}</a> · <a href="https://wa.me/${WA}" style="color:#C9961A">WhatsApp us</a></div>
 <div>© ${new Date().getFullYear()} Sri Rama Disha Digital Solutions · Bengaluru, Karnataka</div>
</td></tr></table>
<div style="font-size:11px;color:#8a8273;margin-top:10px">You received this email because of activity on Sanatana Sampark.</div>
</td></tr></table></body></html>`;
  const strip = (s: string) => s.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&");
  const text = [m.title, m.hello || "", strip(m.intro), ...rows.map(([k, v]) => `${k}: ${strip(v && typeof v === "object" && "html" in (v as Row) ? (v as Row).html : String(v))}`), m.cta ? `${m.cta.label}: ${m.cta.url}` : "", m.note ? strip(m.note) : "", "", "Jai Sri Rama 🙏 – Team Sanatana Sampark", `${PHONE} · ${MAIL}`].filter(Boolean).join("\n");
  return { html, text };
}

// ---------- which emails to send for each change ----------
const LABEL: Row = { name: "Name", wa: "WhatsApp", email: "Email", address: "Address", area: "Area", city: "City", pincode: "Pincode", map_link: "Map location", lat: "Latitude", lng: "Longitude", gotra: "Gotra", family: "Family members", daily_panchang: "WhatsApp panchanga", languages: "Languages", experience: "Experience", sampradaya: "Sampradaya", qualification: "Qualification", about: "About", radius_km: "Travel radius (km)", online: "Online e-puja", unavailable: "Unavailable dates", price: "Dakshina", date: "Date", time: "Time", notes: "Notes", mode: "Where", samagri: "Samagri", admin_note: "Note from us", awb: "Tracking no." };
const show = (v: unknown) => v === true ? "Yes" : v === false ? "No" : Array.isArray(v) ? (v.length && typeof v[0] === "object" ? famText(v) : v.join(", ")) || "–" : v == null || v === "" ? "–" : String(v);
function diff(r: Row, o: Row, skip: string[]): [string, string][] {
  return Object.keys(LABEL).filter(k => k in r && !skip.includes(k) && JSON.stringify(r[k]) !== JSON.stringify(o[k])).map(k => [LABEL[k], `${show(o[k])} → ${show(r[k])}`]);
}

// deno-lint-ignore no-explicit-any
export async function plan(ev: any): Promise<Mail[]> {
  const T = ev.table, op = ev.op, r: Row = ev.record || {}, o: Row = ev.old_record || {}, byAdmin = !!ev.actor_admin && env("ADMIN_COPY_OWN_ACTIONS") !== "true"; // set the secret to "true" to also get emails for your own admin changes
  const ch = (k: string) => op === "UPDATE" && JSON.stringify(r[k]) !== JSON.stringify(o[k]);
  const out: Mail[] = [];
  const admin = (m: Omit<Mail, "to">) => out.push({ to: ADMIN(), ...m, subject: "[Admin] " + m.subject, cta: m.cta || { label: "Open admin panel", url: SITE() + "#admin" } });
  const user = (email: unknown, m: Omit<Mail, "to">) => { if (email && /@/.test(String(email))) out.push({ to: String(email), ...m }); };
  const site = SITE(), when = stamp();

  if (T === "members") {
    const who: [string, unknown][] = [["Member ID", r.id || o.id], ["Name", r.name || o.name], ["Mobile", r.phone || o.phone], ["WhatsApp", r.wa], ["Email", r.email], ["Area", [r.area, r.city, r.pincode].filter(Boolean).join(", ")], ["Referred by", r.referred_by], ["Time", when]];
    if (op === "INSERT") {
      const st = await get("settings", "id", 1);
      admin({ subject: `New member registered – ${r.name}`, title: "New member registered", intro: `A new member has joined Sanatana Sampark. Their membership fee of <b>${inr(st?.fee)}</b> is pending.`, rows: [...who, ["Map", r.map_link ? { html: `<a href="${esc(r.map_link)}">Open location</a>` } : ""], ["WhatsApp", wa(r.wa) ? { html: `<a href="${wa(r.wa, `Namaste ${r.name} 🙏 Welcome to Sanatana Sampark.`)}">Message ${esc(r.wa)}</a>` } : ""]] });
      user(r.email, { subject: "Welcome to Sanatana Sampark 🙏", title: "Welcome to Sanatana Sampark", hello: `Namaste ${r.name},`, intro: "Thank you for registering with Sanatana Sampark. You can now find learned purohits near you, order pooja samagri, and use the daily panchanga, muhurta finder and more.", rows: [["Member ID", r.id], ["Login (mobile number)", r.phone], ["Password", "The password you chose when registering"], ["Your referral code", r.code], ["Membership fee", inr(st?.fee) + " (valid " + (st?.validity || 365) + " days)"]], cta: { label: "Pay membership fee", url: site + "#membership" }, note: "Share your referral link with family and friends from My account. Forgot your password? Use “Forgot password?” on the login page." });
    } else if (op === "UPDATE") {
      if (ch("membership_status")) {
        const s = r.membership_status;
        if (s === "Payment submitted") {
          admin({ subject: `Membership payment to verify – ${r.name} (UTR ${r.membership_utr})`, title: "Membership payment submitted", intro: "Please check your UPI app for this payment and activate the membership from Admin → Members.", rows: [...who, ["Amount", inr(r.membership_amount)], ["UTR / reference", r.membership_utr]] });
          user(r.email, { subject: "We received your membership payment", title: "Payment received – under verification", hello: `Namaste ${r.name},`, intro: "Thank you! We have received your membership payment details. Our team will verify it and activate your membership shortly.", rows: [["Amount", inr(r.membership_amount)], ["UTR / reference", r.membership_utr], ["Submitted on", when]], cta: { label: "View membership", url: site + "#membership" } });
        } else if (s === "active") {
          if (!byAdmin) admin({ subject: `Membership activated – ${r.name}`, title: "Membership activated", intro: "This membership was activated.", rows: who });
          const full = (await get("members", "id", r.id)) || r, card = idCard(full);
          user(r.email, { subject: "Your Sanatana Sampark membership is active – your member ID card 🙏", title: "Membership activated", hello: `Namaste ${r.name},`, intro: "Your payment is verified and your membership is now <b>active</b>. Your member ID card is below – you can also download it any time from My account.", raw: card.html, attachments: card.attachments, rows: [["Member ID", r.id], ["Valid till", day(r.membership_till)]], cta: { label: "Book a purohit", url: site + "#priests" } });
        } else if (s === "Payment not received") {
          user(r.email, { subject: "We could not verify your membership payment", title: "Payment not verified", hello: `Namaste ${r.name},`, intro: "We could not find your membership payment with the reference you shared. Please check the UTR number and submit it again, or WhatsApp us a screenshot.", rows: [["UTR you entered", o.membership_utr]], cta: { label: "Submit again", url: site + "#membership" }, cta2: { label: "WhatsApp us", url: `https://wa.me/${WA}` } });
          if (!byAdmin) admin({ subject: `Membership payment rejected – ${r.name}`, title: "Membership payment marked not received", intro: "", rows: who });
        }
      }
      const d = diff(r, o, []);
      if (d.length && !byAdmin) admin({ subject: `Member profile updated – ${r.name}`, title: "Member profile updated", intro: `<b>${esc(r.name)}</b> (${esc(r.id)}) changed their profile.`, rows: [...d, ["Mobile", r.phone], ["Time", when]] });
      if (ch("email") && r.email) user(r.email, { subject: "Your email is now linked to Sanatana Sampark", title: "Email updated", hello: `Namaste ${r.name},`, intro: "You will now receive booking, order and membership updates at this address." });
    } else if (op === "DELETE" && !byAdmin) admin({ subject: `Member removed – ${o.name}`, title: "Member removed", intro: "", rows: who });
  }

  if (T === "priests") {
    const who: [string, unknown][] = [["Purohit ID", r.id || o.id], ["Name", r.name || o.name], ["Mobile (private)", r.phone || o.phone], ["WhatsApp", r.wa || o.wa], ["Email", r.email], ["Year of birth", r.yob], ["Area", [r.area, r.city, r.pincode].filter(Boolean).join(", ")], ["Sampradaya", r.sampradaya], ["Languages", r.languages], ["Experience", r.experience != null ? r.experience + " years" : ""], ["Qualification", r.qualification], ["Online e-puja", r.online ? "Yes" : ""], ["Time", when]];
    if (op === "INSERT") {
      if (!byAdmin) admin({ subject: `New purohit registration – ${r.name}`, title: "New purohit registration – please verify", intro: "A purohit has registered. Please call them to verify, then approve the profile in Admin → Purohits.", rows: [...who, ["WhatsApp", wa(r.wa) ? { html: `<a href="${wa(r.wa, `Namaskara ${r.name} 🙏 Thank you for registering with Sanatana Sampark.`)}">Message ${esc(r.wa)}</a>` } : ""]] });
      user(r.email, { subject: "Namaskara – your Sanatana Sampark registration is received", title: "Registration received", hello: `Namaskara ${r.name},`, intro: "Thank you for registering as a purohit with Sanatana Sampark. Our team will call you to verify your details, after which your profile will be visible to devotees.", rows: [["Purohit ID", r.id], ["Login (mobile number)", r.phone], ["Password", "The password you chose when registering"]], cta: { label: "Open my dashboard", url: site + "#account" }, note: "Your phone number is never shown to devotees – all bookings come through our team." });
    } else if (op === "UPDATE") {
      if (ch("status") && r.status === "approved") {
        const fullP = (await get("priests", "id", r.id)) || r, pcard = idCard(fullP, "priest");
        user(r.email, { subject: "Your purohit profile is now live – your purohit ID card 🙏", title: "Profile approved", hello: `Namaskara ${r.name},`, intro: "Your profile is verified and now visible to devotees on Sanatana Sampark. Your purohit ID card is below – you can also download it any time from your dashboard. Keep your poojas, dakshina and unavailable dates up to date.", raw: pcard.html, attachments: pcard.attachments, cta: { label: "View my public profile", url: site + "#priest-" + r.id } });
        if (!byAdmin) admin({ subject: `Purohit approved – ${r.name}`, title: "Purohit approved", intro: "", rows: who });
      }
      if (ch("status") && r.status === "blocked" && !byAdmin) admin({ subject: `Purohit blocked – ${r.name}`, title: "Purohit blocked", intro: "", rows: who });
      if (ch("verified") && r.verified) user(r.email, { subject: "You now have the ✓ Verified badge", title: "Verified purohit", hello: `Namaskara ${r.name},`, intro: "Your profile now shows the <b>✓ Verified</b> badge, which helps devotees choose you with confidence." });
      if (ch("user_id") && r.user_id && !o.user_id) admin({ subject: `Purohit claimed their profile – ${r.name}`, title: "Purohit login linked", intro: "This purohit created a login and linked it to the profile you added.", rows: who });
      const d = diff(r, o, []); if (ch("photo")) d.push(["Photo", "Updated"]);
      if (d.length && !byAdmin) admin({ subject: `Purohit profile updated – ${r.name}`, title: "Purohit profile updated", intro: `<b>${esc(r.name)}</b> (${esc(r.id)}) changed their profile.`, rows: [...d, ["Time", when]] });
    } else if (op === "DELETE" && !byAdmin) admin({ subject: `Purohit removed – ${o.name}`, title: "Purohit removed", intro: "", rows: who });
  }

  if (T === "priest_poojas" && !byAdmin) {
    const pid = r.priest_id || o.priest_id, p = await get("priests", "id", pid);
    const offs = await list("priest_poojas", `priest_id=eq.${encodeURIComponent(pid)}&select=price,poojas(name)`);
    admin({ subject: `Purohit updated poojas & dakshina – ${p?.name || pid}`, title: "Poojas & dakshina updated", intro: `<b>${esc(p?.name || pid)}</b> changed the poojas they perform or their dakshina. Current list:`, table: { head: ["Pooja", "Dakshina"], rows: offs.map((x: Row) => [x.poojas?.name || "", inr(x.price)]) } });
  }

  if (T === "bookings") {
    const b = op === "DELETE" ? o : r;
    const [m, p, pj] = await Promise.all([get("members", "id", b.member_id), get("priests", "id", b.priest_id), get("poojas", "id", b.pooja_id)]);
    const pn = pj?.name || b.pooja_id, when2 = `${day(b.date)}${b.time ? ", " + b.time : ""}`;
    const info: [string, unknown][] = [["Booking ID", b.id], ["Pooja", pn], ["Date & time", when2], ["Purohit", p?.name], ["Where", b.mode], ["Samagri", b.samagri], ["Venue", b.address], ["Dakshina", inr(b.price)], ["Status", b.status]];
    const forMember = (rows: [string, unknown][], st = b.status) => /^(Confirmed|Completed)$/.test(st) ? rows : rows.filter(x => x[0] !== "Dakshina");
    const adminRows: [string, unknown][] = [...info, ["Devotee", m ? `${m.name} · ${m.phone}` : ""], ["Devotee email", m?.email], ["Purohit mobile", p?.phone], ["Gotra", b.gotra], ["Sankalpa", famText(b.family)], ["Notes", b.notes], ["Time", when]];
    if (op === "INSERT") {
      admin({ subject: `New booking ${b.id} – ${pn} on ${day(b.date)}`, title: "New booking request", intro: "Please confirm with the purohit and update the booking status.", rows: [...adminRows, ["WhatsApp purohit", p?.wa ? { html: `<a href="${wa(p.wa, `Namaskara ${p.name}, new booking request ${b.id}: ${pn} on ${when2} at ${b.area || ""}. Please confirm. – Sanatana Sampark`)}">Message ${esc(p.name)}</a>` } : ""]] });
      user(m?.email, { subject: `Booking request received – ${pn}`, title: "Booking request received", hello: `Namaste ${m?.name || ""},`, intro: "Thank you! We have received your booking request. Our team will confirm the purohit, date and dakshina with you shortly.", rows: forMember(info), cta: { label: "Track my booking", url: site + "#account" } });
    } else if (op === "UPDATE") {
      if (ch("status")) {
        const s = r.status;
        const msg: Row = { "Accepted by purohit": ["The purohit has accepted your request", "The purohit has accepted your booking. Our team will call you to confirm the final details."], "Confirmed": ["Your booking is confirmed 🙏", "Your pooja is confirmed. The purohit will arrive at the scheduled time. Please keep the samagri and sankalpa details ready."], "Completed": ["Pooja completed – please share your review", "We hope the pooja went well. Your review helps other devotees choose the right purohit."], "Declined by purohit": ["The purohit is not available", "The purohit is unable to take this booking. Our team will suggest another purohit – or you can choose one yourself."], "Cancelled": ["Your booking is cancelled", "This booking has been cancelled. If this was a mistake, please contact us."] };
        if (msg[s]) user(m?.email, { subject: `${msg[s][0]} – ${pn}`, title: msg[s][0], hello: `Namaste ${m?.name || ""},`, intro: msg[s][1], rows: forMember([...info, ["Note from us", r.admin_note]], s), cta: s === "Completed" ? { label: "Write a review", url: site + "#priest-" + r.priest_id } : s === "Declined by purohit" ? { label: "Find another purohit", url: site + "#priests" } : { label: "View booking", url: site + "#account" }, cta2: { label: "WhatsApp us", url: `https://wa.me/${WA}?text=${encodeURIComponent("About booking " + r.id)}` } });
        if (s === "Confirmed") user(p?.email, { subject: `Booking confirmed – ${pn} on ${day(r.date)}`, title: "New confirmed pooja", hello: `Namaskara ${p?.name || ""},`, intro: "A pooja booking has been confirmed for you. Devotee details are below.", rows: [...info, ["Devotee", m ? `${m.name} · ${m.phone}` : ""], ["Gotra", r.gotra], ["Sankalpa", famText(r.family)], ["Notes", r.notes]], cta: { label: "Open my dashboard", url: site + "#account" } });
        if (!byAdmin) admin({ subject: `Booking ${r.id}: ${o.status} → ${s}`, title: `Booking status changed to “${s}”`, intro: s === "Cancelled" ? "The devotee cancelled this request." : "The purohit updated this booking.", rows: adminRows });
      }
      if (ch("payout") && r.payout === "Paid") user(p?.email, { subject: `Dakshina paid – booking ${r.id}`, title: "Dakshina paid", hello: `Namaskara ${p?.name || ""},`, intro: `We have paid your dakshina of <b>${inr(r.price)}</b> for this pooja. Dhanyavadagalu 🙏`, rows: info });
      if (ch("admin_note") && r.admin_note && !ch("status")) user(m?.email, { subject: `Update on your booking – ${pn}`, title: "Update on your booking", hello: `Namaste ${m?.name || ""},`, intro: esc(r.admin_note), rows: forMember(info), cta: { label: "View booking", url: site + "#account" } });
      if (ch("date") || ch("time") || ch("priest_id") || ch("price")) {
        const d = diff(r, o, ["admin_note"]); if (ch("priest_id")) d.push(["Purohit", p?.name || r.priest_id]);
        if (byAdmin) user(m?.email, { subject: `Booking details changed – ${pn}`, title: "Your booking details were updated", hello: `Namaste ${m?.name || ""},`, intro: "We updated your booking as discussed:", rows: forMember([...d, ...info]) });
        else admin({ subject: `Booking ${r.id} details changed`, title: "Booking details changed", intro: "", rows: [...d, ...adminRows] });
      }
    } else if (op === "DELETE" && !byAdmin) admin({ subject: `Booking deleted – ${o.id}`, title: "Booking deleted", intro: "", rows: adminRows });
  }

  if (T === "orders") {
    const x = op === "DELETE" ? o : r;
    if (op === "INSERT") await new Promise(res => setTimeout(res, 4000)); // items are saved right after the order
    const [m, items, st] = await Promise.all([get("members", "id", x.member_id), list("order_items", `order_id=eq.${encodeURIComponent(x.id)}&select=*&order=pos`), get("settings", "id", 1)]);
    const billed = !["Requested"].includes(x.status) && Number(x.total) > 0;
    const plain = { head: ["Item", "Qty", "Sets"], rows: items.map((i: Row) => [i.name, i.qty_label, i.qty]) };
    const bill = { head: ["Item", "Qty", "Sets", "Amount"], rows: [...items.map((i: Row) => [i.name, i.qty_label, i.qty, inr(i.price * i.qty)]), ["Items total", "", "", inr(x.sub)], [`${x.mode || "Delivery"} charges`, "", "", inr(x.ship)], [`Platform fee`, "", "", inr(x.fee)], ["TOTAL", "", "", inr(x.total)]] };
    const map = x.map_link || (x.lat ? `https://www.google.com/maps?q=${x.lat},${x.lng}` : "");
    const base: [string, unknown][] = [["Order ID", x.id], ["Delivery by", x.mode], ["Delivery address", x.address], ["Map location", map ? { html: `<a href="${esc(map)}">Open location</a>` } : ""], ["Notes", x.notes], ["Status", x.status], ["Tracking no.", x.awb]];
    const payHow = `Please pay <b>${inr(x.total)}</b>${st?.upi ? ` by UPI to <b>${esc(st.upi)}</b>` : ""} and enter the UPI transaction ID (UTR) in My account → Orders, or reply on WhatsApp with the payment screenshot. Your order is dispatched once the payment is verified.`;
    if (op === "INSERT") {
      const est = items.reduce((t: number, i: Row) => t + i.price * i.qty, 0);
      admin({ subject: `New delivery request ${x.id} – prepare bill (${x.mode})`, title: "New pooja items delivery request", intro: `Please prepare the itemized bill (items + ${esc(x.mode)} charges + platform fee) in Admin → Orders and share it with the member.`, rows: [...base, ["Member", m ? `${m.name} · ${m.phone}` : ""], ["Member email", m?.email], ["Catalogue total", inr(est)], ["Time", when]], table: { head: ["Item", "Qty", "Sets", "Amount"], rows: items.map((i: Row) => [i.name, i.qty_label, i.qty, inr(i.price * i.qty)]) } });
      user(m?.email, { subject: `Delivery request received – ${x.id}`, title: "We received your delivery request", hello: `Namaste ${m?.name || ""},`, intro: `Thank you! We will share the itemized bill (items + ${esc(x.mode)} charges + platform fee) with you on WhatsApp and email. Please pay only after you receive the bill.`, rows: base, table: plain, cta: { label: "Track my request", url: site + "#account" } });
    } else if (op === "UPDATE" && (ch("status") || ch("awb"))) {
      if (x.status === "Bill shared") {
        user(m?.email, { subject: `Your itemized bill – order ${x.id} (${inr(x.total)})`, title: "Your itemized bill", hello: `Namaste ${m?.name || ""},`, intro: payHow, rows: base, table: bill, cta: { label: "Enter payment details", url: site + "#account" }, cta2: { label: "WhatsApp us", url: `https://wa.me/${WA}?text=${encodeURIComponent("Payment for order " + x.id)}` } });
      } else {
        const txt: Row = { "Payment submitted": "Thank you! We are verifying your payment.", "Payment verified": "Your payment is verified. We are preparing your order.", "Packed": "Your order is packed and will be dispatched soon.", "Dispatched": "Your order is on its way!" + (x.awb ? ` Tracking number: <b>${esc(x.awb)}</b>.` : ""), "Delivered": "Your order has been delivered. May your pooja be blessed 🙏", "Cancelled": "Your order has been cancelled. If you have paid, we will contact you about the refund." };
        if (txt[x.status]) user(m?.email, { subject: `Order ${x.id}: ${x.status}`, title: `Order ${x.status.toLowerCase()}`, hello: `Namaste ${m?.name || ""},`, intro: txt[x.status], rows: [...base, ...(billed ? [["Bill total", inr(x.total)] as [string, unknown]] : [])], table: billed ? bill : plain, cta: { label: "View my orders", url: site + "#account" } });
      }
      if (!byAdmin) admin({ subject: x.status === "Payment submitted" ? `Payment to verify – order ${x.id} (UTR ${x.utr})` : `Order ${x.id}: ${o.status} → ${x.status}`, title: x.status === "Payment submitted" ? "Order payment submitted – please verify" : "Order status changed", intro: "", rows: [...base, ["Member", m ? `${m.name} · ${m.phone}` : ""], ["Bill total", billed ? inr(x.total) : ""], ["UTR / reference", x.utr], ["Time", when]], table: billed ? bill : plain });
    } else if (op === "DELETE" && !byAdmin) admin({ subject: `Order deleted – ${o.id}`, title: "Order deleted", intro: "", rows: base });
  }

  if (T === "queries") {
    const q = op === "DELETE" ? o : r;
    const sub = q.by_type === "member" ? await get("members", "id", q.user_ref) : q.by_type === "priest" ? await get("priests", "id", q.user_ref) : null;
    const info: [string, unknown][] = [["Query ID", q.id], ["From", `${q.name || ""} · ${q.phone || ""} (${q.by_type})`], ["Email", sub?.email], ["Subject", q.subject], ["Message", q.msg]];
    if (op === "INSERT") {
      admin({ subject: `New query – ${q.subject} (${q.name})`, title: "New query received", intro: "Please reply from Admin → Queries, or on WhatsApp.", rows: [...info, ["Reply on WhatsApp", q.phone ? { html: `<a href="${wa(q.phone, `Namaste ${q.name}, regarding your query (${q.subject}): `)}">Message ${esc(q.phone)}</a>` } : ""], ["Time", when]] });
      user(sub?.email, { subject: `We received your query – ${q.subject}`, title: "We received your query", hello: `Namaste ${q.name || ""},`, intro: "Thank you for writing to us. Our team will respond shortly.", rows: info.slice(3) });
    } else if (op === "UPDATE" && ch("reply") && r.reply) {
      admin({ subject: `Query answered – ${q.subject} (${q.name})`, title: "Query answered", intro: "This reply was saved and sent to the person (if they have an email).", rows: [...info, ["Reply", r.reply], ["Time", when]], cta: { label: "Also send on WhatsApp", url: wa(q.phone, `Namaste ${q.name}, regarding your query (${q.subject}): ${r.reply} – Sanatana Sampark`) || SITE() + "#admin" } });
      user(sub?.email, { subject: `Reply to your query – ${q.subject}`, title: "We have replied to your query", hello: `Namaste ${q.name || ""},`, intro: `<b>Your question:</b> ${esc(q.msg)}<br><br><b>Our reply:</b> ${esc(r.reply)}`, cta: { label: "View in My account", url: site + "#contact" } });
    }
  }

  if (T === "reviews" && op === "INSERT") {
    const p = await get("priests", "id", r.priest_id), stars = "★".repeat(r.rating) + "☆".repeat(5 - r.rating);
    admin({ subject: `New review ${stars} for ${p?.name || r.priest_id}`, title: "New review", intro: "A member reviewed a purohit. You can hide it from Admin → Reviews if needed.", rows: [["Purohit", p?.name], ["Rating", stars], ["Review", r.text], ["By", r.name], ["Time", when]] });
    user(p?.email, { subject: `You received a ${r.rating}-star review`, title: "New review on your profile", hello: `Namaskara ${p?.name || ""},`, intro: `A devotee shared feedback about your pooja.`, rows: [["Rating", stars], ["Review", r.text]], cta: { label: "View my profile", url: site + "#priest-" + r.priest_id } });
  }
  return out;
}

async function send(m: Mail): Promise<string> {
  const { html, text } = layout(m);
  const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json" }, body: JSON.stringify({ from: FROM(), to: [m.to], reply_to: ADMIN(), subject: m.subject, html, text, ...(m.attachments?.length ? { attachments: m.attachments } : {}) }) });
  return `${m.to}: ${r.status}${r.ok ? "" : " " + (await r.text()).slice(0, 200)}`;
}

export async function handle(req: Request): Promise<Response> {
  if (req.method !== "POST") return new Response("ok");
  if (!env("NOTIFY_SECRET") || req.headers.get("x-notify-secret") !== env("NOTIFY_SECRET")) return new Response("forbidden", { status: 401 });
  try {
    const ev = await req.json(), mails = await plan(ev), sent: string[] = [];
    for (const m of mails) sent.push(await send(m));
    console.log(ev.table, ev.op, sent);
    return new Response(JSON.stringify({ sent }), { headers: { "Content-Type": "application/json" } });
  } catch (e) { console.error(e); return new Response(String(e), { status: 500 }); }
}

// deno-lint-ignore no-explicit-any
const g: any = globalThis;
if (g.Deno?.serve) g.Deno.serve(handle);

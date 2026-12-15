// =====================================================================
//  Sanatana Sampark – "account" Edge Function
//  Forgot-password links and admin password resets.
//  Powered by Sri Rama Disha Digital Solutions
//
//  Uses the same secrets as "notify": RESEND_API_KEY, ADMIN_EMAIL,
//  MAIL_FROM, SITE_URL. SUPABASE_URL, SUPABASE_ANON_KEY and
//  SUPABASE_SERVICE_ROLE_KEY are provided automatically.
//  In the function's settings, turn OFF "Verify JWT" – it checks callers itself.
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
// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (iso: unknown) => { if (!iso) return ""; const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number); return `${d} ${MON[m - 1]} ${y}`; };
const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));

type Mail = { to: string; subject: string; title: string; hello?: string; intro: string; raw?: string; attachments?: { filename: string; content: string; content_id?: string }[]; rows?: [string, unknown][]; table?: { head: string[]; rows: unknown[][] }; cta?: { label: string; url: string }; cta2?: { label: string; url: string }; note?: string };
// Member ID card (navy + gold), photo embedded inline with cid:memberphoto
function idCard(m: Row, kind = "member"): { html: string; attachments: { filename: string; content: string; content_id: string }[] } {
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
function layout(m: Mail): { html: string; text: string } {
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

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map(x => x.toString(16).padStart(2, "0")).join("");
const sha = async (s: string) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
const token = () => hex(crypto.getRandomValues(new Uint8Array(24)));
const svc = () => ({ apikey: KEY(), Authorization: `Bearer ${KEY()}`, "Content-Type": "application/json" });
const tbl = (k: string) => k === "priest" ? "priests" : "members";

async function rest(path: string, init: RequestInit = {}): Promise<Row[]> {
  const r = await fetch(`${SB()}/rest/v1/${path}`, { ...init, headers: { ...svc(), Prefer: "return=representation", ...(init.headers || {}) } });
  if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`);
  const t = await r.text(); return t ? JSON.parse(t) : [];
}
async function setPassword(uid: string, pw: string): Promise<boolean> {
  // all website passwords are stored with the "ss" prefix (keeps short legacy passwords valid)
  const r = await fetch(`${SB()}/auth/v1/admin/users/${uid}`, { method: "PUT", headers: svc(), body: JSON.stringify({ password: "ss" + pw }) });
  return r.ok;
}
async function callerIsAdmin(req: Request): Promise<boolean> {
  const auth = req.headers.get("Authorization") || ""; if (!auth.startsWith("Bearer ")) return false;
  const r = await fetch(`${SB()}/rest/v1/rpc/is_admin`, { method: "POST", headers: { apikey: env("SUPABASE_ANON_KEY"), Authorization: auth, "Content-Type": "application/json" }, body: "{}" });
  return r.ok && (await r.json()) === true;
}
async function mail(to: string, m: { subject: string; title: string; hello?: string; intro: string; cta?: { label: string; url: string }; note?: string; raw?: string; rows?: [string, unknown][]; attachments?: { filename: string; content: string; content_id?: string }[] }) {
  const { html, text } = layout({ to, ...m });
  const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json" }, body: JSON.stringify({ from: FROM(), to: [to], reply_to: ADMIN(), subject: m.subject, html, text, ...(m.attachments?.length ? { attachments: m.attachments } : {}) }) });
  return r.ok;
}
const pwProblem = (p: unknown) => typeof p !== "string" || p.length < 8 ? "Password must be at least 8 characters" : p.length > 72 ? "Password is too long" : "";
const TEMP = ["Rama", "Ganga", "Tulasi", "Kamala", "Surya", "Chandra", "Kaveri", "Shanti"];

export async function handle(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ ok: false }, 405);
  let b: Row; try { b = await req.json(); } catch { return json({ ok: false, error: "Bad request" }, 400); }
  try {
    // 1. Forgot password → email a one-time link (same reply whether or not the number exists)
    if (b.action === "request_reset") {
      const kind = b.kind === "priest" ? "priest" : "member", phone = String(b.phone || "").replace(/\D/g, "").slice(-10);
      if (!/^[6-9]\d{9}$/.test(phone)) return json({ ok: false, error: "Enter a valid mobile number" }, 400);
      const since = new Date(Date.now() - 3600000).toISOString();
      const recent = await rest(`password_resets?phone=eq.${phone}&created=gt.${encodeURIComponent(since)}&select=id`);
      if (recent.length >= 3) return json({ ok: true });                       // quietly rate-limit: 3 per hour
      const [p] = await rest(`${tbl(kind)}?phone=eq.${phone}&select=id,name,email,user_id`);
      if (!p || !p.user_id || !p.email) { await rest("password_resets", { method: "POST", body: JSON.stringify({ kind, phone, ref_id: p?.id || null }) }); return json({ ok: true }); }
      const t = token();
      await rest("password_resets", { method: "POST", body: JSON.stringify({ kind, phone, ref_id: p.id, user_id: p.user_id, token_hash: await sha(t), expires: new Date(Date.now() + 3600000).toISOString() }) });
      await mail(p.email, { subject: "Set a new password – Sanatana Sampark", title: "Set a new password", hello: `Namaste ${p.name},`, intro: "We received a request to reset your Sanatana Sampark password. Tap the button below to choose a new one. The link works once, for <b>1 hour</b>.", cta: { label: "Set new password", url: `${SITE()}#reset-${t}` }, note: "If you did not ask for this, you can ignore this email – your password stays the same." });
      return json({ ok: true });
    }
    // 2. Link opened → save the new password
    if (b.action === "do_reset") {
      const bad = pwProblem(b.password); if (bad) return json({ ok: false, error: bad }, 400);
      if (!/^[a-f0-9]{32,}$/.test(String(b.token || ""))) return json({ ok: false, error: "This link is not valid" }, 400);
      const now = new Date().toISOString();
      const [r] = await rest(`password_resets?token_hash=eq.${await sha(b.token)}&used=is.false&expires=gt.${encodeURIComponent(now)}&select=*`);
      if (!r) return json({ ok: false, error: "This link has expired or was already used. Please request a new one." }, 400);
      if (!await setPassword(r.user_id, b.password)) return json({ ok: false, error: "Could not save the password. Please try again." }, 500);
      await rest(`password_resets?id=eq.${r.id}`, { method: "PATCH", body: JSON.stringify({ used: true }) });
      const [p] = await rest(`${tbl(r.kind)}?id=eq.${encodeURIComponent(r.ref_id)}`, { method: "PATCH", body: JSON.stringify({ pw_custom: true }) });
      if (p?.email) await mail(p.email, { subject: "Your password was changed", title: "Password changed", hello: `Namaste ${p.name},`, intro: "Your Sanatana Sampark password was just changed. If this was not you, please WhatsApp us immediately.", cta: { label: "Log in", url: `${SITE()}#login-${r.kind}` } });
      return json({ ok: true, kind: r.kind });
    }
    // 3. Admin gives someone a temporary password
    if (b.action === "admin_reset") {
      if (!await callerIsAdmin(req)) return json({ ok: false, error: "Only the admin can do this" }, 403);
      const kind = b.kind === "priest" ? "priest" : "member";
      const [p] = await rest(`${tbl(kind)}?id=eq.${encodeURIComponent(String(b.id || ""))}&select=id,name,email,user_id`);
      if (!p) return json({ ok: false, error: "Not found" }, 404);
      if (!p.user_id) return json({ ok: false, error: `${p.name} has not created a login yet` }, 400);
      const temp = TEMP[crypto.getRandomValues(new Uint8Array(1))[0] % TEMP.length] + "-" + (1000 + (crypto.getRandomValues(new Uint16Array(1))[0] % 9000));
      if (!await setPassword(p.user_id, temp)) return json({ ok: false, error: "Could not reset the password" }, 500);
      await rest(`${tbl(kind)}?id=eq.${encodeURIComponent(p.id)}`, { method: "PATCH", body: JSON.stringify({ pw_custom: false }) });
      if (p.email) await mail(p.email, { subject: "Your password was reset by our team", title: "Password reset", hello: `Namaste ${p.name},`, intro: "Our team has reset your Sanatana Sampark password as requested. You will receive the temporary password on WhatsApp. Please set your own password after logging in (My account → Profile)." });
      return json({ ok: true, temp });
    }
    // 4. Email the ID card (member or purohit themselves, or the admin for anyone)
    if (b.action === "email_id_card") {
      const kind = b.kind === "priest" ? "priest" : "member";
      const auth = req.headers.get("Authorization") || "";
      const u = await fetch(`${SB()}/auth/v1/user`, { headers: { apikey: env("SUPABASE_ANON_KEY"), Authorization: auth } });
      const uid = u.ok ? (await u.json())?.id : null;
      const [m] = await rest(`${tbl(kind)}?id=eq.${encodeURIComponent(String(b.id || ""))}&select=*`);
      if (!m) return json({ ok: false, error: "Not found" }, 404);
      if (!(uid && m.user_id === uid) && !await callerIsAdmin(req)) return json({ ok: false, error: "Please log in again" }, 403);
      if (!m.email) return json({ ok: false, error: "No email is saved" }, 400);
      if (kind === "member" && m.membership_status !== "active") return json({ ok: false, error: "The ID card is available once membership is active" }, 400);
      if (kind === "priest" && m.status !== "approved") return json({ ok: false, error: "The ID card is available once the profile is approved" }, 400);
      const card = idCard(m, kind);
      const sent = await mail(m.email, { subject: `Your Sanatana Sampark ${kind === "priest" ? "purohit" : "member"} ID card 🪔`, title: `Your ${kind === "priest" ? "purohit" : "member"} ID card`, hello: `${kind === "priest" ? "Namaskara" : "Namaste"} ${m.name},`, intro: kind === "priest" ? "Here is your Sanatana Sampark purohit ID card. Please carry it when you visit devotees for a pooja." : "Here is your Sanatana Sampark member ID card. Please show it when you meet our purohits or contact our team.", raw: card.html, attachments: card.attachments, cta: { label: kind === "priest" ? "Open my dashboard" : "Open My account", url: `${SITE()}#account` } });
      return json(sent ? { ok: true } : { ok: false, error: "Could not send the email right now" }, sent ? 200 : 500);
    }
    return json({ ok: false, error: "Unknown action" }, 400);
  } catch (e) { console.error(e); return json({ ok: false, error: "Something went wrong. Please try again." }, 500); }
}

// deno-lint-ignore no-explicit-any
const g: any = globalThis;
if (g.Deno?.serve) g.Deno.serve(handle);

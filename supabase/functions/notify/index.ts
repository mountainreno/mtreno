// MTreno — emails you when a customer first opens an estimate, change order or invoice link,
// and emails + texts you when they approve or decline an estimate or change order.
// Called by approve.html right after the customer signs (body: {t: <link token>}), and by the app's
// Settings → "Send me a test alert" (body: {action: 'test'}, signed in).
// Sends through your connected Google account (Gmail API, send-only permission) using the refresh token
// the google-calendar function already keeps. Texts go to your phone's email-to-text address.
// Secrets needed (same as google-calendar): GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const APP = 'https://estimates.mountainrenovationandrepair.com/';

// Same totals math as common.js
const num = (v: unknown) => { const n = parseFloat(String(v ?? '').replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; };
// deno-lint-ignore no-explicit-any
function total(r: any) {
  let lab = 0, mat = 0, oth = 0;
  // deno-lint-ignore no-explicit-any
  (r.items || []).forEach((i: any) => { const a = num(i.qty) * num(i.rate); if (i.cat === 'Labor') lab += a; else if (i.cat === 'Material') mat += a; else oth += a; });
  const lm = r.markupOn === 'both' ? num(r.laborMarkup === undefined || r.laborMarkup === '' ? r.markup : r.laborMarkup) : 0;
  const mkM = mat * num(r.markup) / 100, mkL = (lab + oth) * lm / 100, sub = lab + mat + mkM + mkL + oth, disc = Math.min(num(r.discount), sub);
  const base = r.taxMatOnly ? Math.max(0, mat + mkM - (sub ? disc * (mat + mkM) / sub : 0)) : sub - disc;
  return sub - disc + base * num(r.tax) / 100;
}
const money = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const b64url = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const hdr = (s: string) => '=?UTF-8?B?' + btoa(String.fromCharCode(...new TextEncoder().encode(s))) + '?=';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  let key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!key) { try { const k = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}'); key = k.default || Object.values(k)[0] || ''; } catch (_) { /* ignore */ } }
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, key as string);
  const cid = Deno.env.get('GOOGLE_CLIENT_ID'), secret = Deno.env.get('GOOGLE_CLIENT_SECRET');
  if (!cid || !secret) return json({ error: 'server_not_setup' }, 500);
  const { t, action } = await req.json().catch(() => ({}));

  let owner = '', subject = '', body = '', sms = '';
  if (action === 'test') {
    const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const { data: { user } } = await admin.auth.getUser(jwt);
    if (!user) return json({ error: 'not_signed_in' }, 401);
    owner = user.id;
    subject = 'MTreno test alert';
    body = 'This is a test. When a customer approves or declines an estimate or change order, you will get an alert like this one.\n\n' + APP;
    sms = 'MTreno test alert: approvals will show up here.';
  } else if (action === 'viewed') {
    if (typeof t !== 'string' || t.length < 20) return json({ error: 'bad_link' }, 400);
    const { data: rows } = await admin.from('records').select('owner, id, kind, data').in('kind', ['est', 'co', 'inv']).eq('data->>token', t).limit(1);
    const rec = rows && rows[0];
    if (!rec) return json({ error: 'not_found' }, 404);
    const d = rec.data || {};
    if (d.viewedAt) return json({ ok: true, skipped: 'already_viewed' });
    if (rec.kind !== 'inv' && !['Draft', 'Sent'].includes(d.status)) return json({ ok: true, skipped: 'already_answered' });
    const { data: claimed } = await admin.from('records').update({ data: { ...d, viewedAt: new Date().toISOString() } })
      .eq('owner', rec.owner).eq('id', rec.id).is('data->>viewedAt', null).select('id');
    if (!claimed || !claimed.length) return json({ ok: true, skipped: 'already_viewed' });
    owner = rec.owner;
    const { data: cu } = await admin.from('records').select('data').eq('owner', owner).eq('id', d.cust || '').maybeSingle();
    const who = (cu && cu.data && cu.data.name) || 'Your customer';
    const word = rec.kind === 'co' ? 'change order' : rec.kind === 'inv' ? 'invoice' : 'estimate';
    const when = new Date().toLocaleString('en-US', { timeZone: 'America/Denver', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    subject = `👀 ${who} opened ${word} ${d.no} · ${money(total(d))}`;
    body = `${who} opened ${word} ${d.no}${d.title ? ' (' + d.title + ')' : ''} on ${when} (Mountain time).` +
      (rec.kind === 'inv' ? '' : ' They haven\'t signed yet — you\'ll get another email when they do.') + `\n\nOpen it in MTreno: ${APP}#${rec.id}`;
    sms = ''; // views are email-only
  } else {
    if (typeof t !== 'string' || t.length < 20) return json({ error: 'bad_link' }, 400);
    const { data: rows } = await admin.from('records').select('owner, id, kind, data').in('kind', ['est', 'co']).eq('data->>token', t).limit(1);
    const rec = rows && rows[0];
    if (!rec) return json({ error: 'not_found' }, 404);
    const d = rec.data || {};
    if (!['Approved', 'Declined'].includes(d.status)) return json({ ok: false, skipped: 'not_answered' });
    if (d.notifiedAt) return json({ ok: true, skipped: 'already_sent' });
    // claim it first so a double tap can't send twice
    const { data: claimed } = await admin.from('records').update({ data: { ...d, notifiedAt: new Date().toISOString() } })
      .eq('owner', rec.owner).eq('id', rec.id).is('data->>notifiedAt', null).select('id');
    if (!claimed || !claimed.length) return json({ ok: true, skipped: 'already_sent' });
    owner = rec.owner;
    const { data: cu } = await admin.from('records').select('data').eq('owner', owner).eq('id', d.cust || '').maybeSingle();
    const who = (cu && cu.data && cu.data.name) || d.signedBy || 'Your customer';
    const word = rec.kind === 'co' ? 'Change order' : 'Estimate', ok = d.status === 'Approved', amt = money(total(d));
    subject = `${ok ? '✅ Approved' : '❌ Declined'}: ${word} ${d.no} · ${who} · ${amt}`;
    body = `${who} ${ok ? 'approved and signed' : 'declined'} ${word.toLowerCase()} ${d.no}${d.title ? ' (' + d.title + ')' : ''} for ${amt}.` +
      (d.signedBy ? `\nSigned by: ${d.signedBy}` : '') + (d.customerMessage ? `\n\nTheir message:\n${d.customerMessage}` : '') +
      `\n\nOpen it in MTreno: ${APP}#${rec.id}`;
    sms = `MTreno: ${who} ${ok ? 'APPROVED' : 'declined'} ${word.toLowerCase()} ${d.no} (${amt})${d.customerMessage ? ' - "' + String(d.customerMessage).slice(0, 60) + '"' : ''}`;
  }

  const { data: st } = await admin.from('records').select('data').eq('owner', owner).eq('id', 'settings').maybeSingle();
  const s = (st && st.data) || {};
  const email = String(s.notifyEmail || s.email || '').trim(), text = sms ? String(s.notifySms || '').trim() : '';
  if (!email && !text) return json({ error: 'no_address' }, 400);

  const { data: tok } = await admin.from('google_tokens').select('refresh_token').eq('owner', owner).maybeSingle();
  if (!tok) return json({ error: 'not_connected' }, 400);
  const tr = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: cid, client_secret: secret, refresh_token: tok.refresh_token, grant_type: 'refresh_token' }) });
  const td = await tr.json().catch(() => ({}));
  if (!tr.ok) return json({ error: td.error === 'invalid_grant' ? 'not_connected' : (td.error || 'token_failed') }, 400);
  if (!String(td.scope || '').includes('gmail.send')) return json({ error: 'no_scope' }, 400);

  const send = async (addr: string, subj: string, text: string) => {
    const raw = [`To: ${addr}`, ...(subj ? [`Subject: ${hdr(subj)}`] : []), 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: 8bit', '', text].join('\r\n');
    const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', { method: 'POST',
      headers: { Authorization: 'Bearer ' + td.access_token, 'Content-Type': 'application/json' }, body: JSON.stringify({ raw: b64url(raw) }) });
    if (!r.ok) console.error('gmail send failed', addr, r.status, await r.text().catch(() => ''));
    return r.ok;
  };
  const sentTo: string[] = [];
  if (email && await send(email, subject, body)) sentTo.push('your email');
  if (text && await send(text, '', sms)) sentTo.push('your phone');
  if (!sentTo.length) return json({ error: 'send_failed' }, 502);
  return json({ ok: true, sentTo });
});

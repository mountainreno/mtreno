// MTreno — keeps Google Calendar connected.
// Stores the Google "refresh token" server-side (table google_tokens, no client access)
// and hands the app a fresh 1-hour access token whenever it asks.
// Secrets needed: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are built in).
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  let key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!key) { try { const k = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}'); key = k.default || Object.values(k)[0] || ''; } catch (_) { /* ignore */ } }
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, key as string);
  const cid = Deno.env.get('GOOGLE_CLIENT_ID'), secret = Deno.env.get('GOOGLE_CLIENT_SECRET');
  if (!cid || !secret) return json({ error: 'server_not_setup' }, 500);
  const { action, code, redirect_uri, state } = await req.json().catch(() => ({}));

  // 'finish' runs on /oauth.html in whatever browser Google returned to (may not be signed in to MTreno).
  // The one-time 'state' made by 'start' says whose account it is.
  if (action === 'finish') {
    if (!code || !state) return json({ error: 'missing_code' }, 400);
    const { data: p } = await admin.from('google_pending').select('owner, created_at').eq('state', state).maybeSingle();
    await admin.from('google_pending').delete().eq('state', state);
    if (!p || Date.now() - new Date(p.created_at).getTime() > 15 * 60000) return json({ error: 'expired' }, 400);
    const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: cid, client_secret: secret, code, grant_type: 'authorization_code', redirect_uri: 'https://estimates.mountainrenovationandrepair.com/oauth.html' }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return json({ error: d.error_description || d.error || 'exchange_failed' }, 400);
    if (!d.refresh_token) { const { data: old } = await admin.from('google_tokens').select('owner').eq('owner', p.owner).maybeSingle(); if (!old) return json({ error: 'no_refresh_token' }, 400); }
    else await admin.from('google_tokens').upsert({ owner: p.owner, refresh_token: d.refresh_token, updated_at: new Date().toISOString() });
    return json({ ok: true });
  }

  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: { user } } = await admin.auth.getUser(jwt);
  if (!user) return json({ error: 'not_signed_in' }, 401);

  if (action === 'start') {
    const st = crypto.randomUUID() + crypto.randomUUID();
    await admin.from('google_pending').delete().lt('created_at', new Date(Date.now() - 3600000).toISOString());
    const { error } = await admin.from('google_pending').insert({ state: st, owner: user.id });
    if (error) { console.error('start insert failed', error); return json({ error: 'start_failed: ' + error.message }, 500); }
    return json({ state: st });
  }
  const okRedirect = (u: string) => u === 'postmessage' || /^https:\/\/estimates\.mountainrenovationandrepair\.com\/oauth\.html$/.test(u) || /^http:\/\/localhost(:\d+)?\/oauth\.html$/.test(u);

  const google = async (body: Record<string, string>) => {
    const r = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: cid, client_secret: secret, ...body }),
    });
    return { ok: r.ok, d: await r.json().catch(() => ({})) };
  };
  const row = async () => (await admin.from('google_tokens').select('refresh_token').eq('owner', user.id).maybeSingle()).data;

  if (action === 'exchange') {
    if (!code) return json({ error: 'missing_code' }, 400);
    const ru = redirect_uri || 'postmessage';
    if (!okRedirect(ru)) return json({ error: 'bad_redirect' }, 400);
    const { ok, d } = await google({ code, grant_type: 'authorization_code', redirect_uri: ru });
    if (!ok) return json({ error: d.error_description || d.error || 'exchange_failed' }, 400);
    if (d.refresh_token) await admin.from('google_tokens').upsert({ owner: user.id, refresh_token: d.refresh_token, updated_at: new Date().toISOString() });
    else if (!(await row())) return json({ error: 'no_refresh_token' }, 400);
    return json({ access_token: d.access_token, expires_in: d.expires_in });
  }
  if (action === 'token') {
    const r = await row();
    if (!r) return json({ error: 'not_connected' }, 404);
    const { ok, d } = await google({ refresh_token: r.refresh_token, grant_type: 'refresh_token' });
    if (!ok) {
      if (d.error === 'invalid_grant') { await admin.from('google_tokens').delete().eq('owner', user.id); return json({ error: 'not_connected' }, 404); }
      return json({ error: d.error_description || d.error || 'refresh_failed' }, 400);
    }
    return json({ access_token: d.access_token, expires_in: d.expires_in });
  }
  if (action === 'disconnect') {
    const r = await row();
    if (r) await fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(r.refresh_token), { method: 'POST' }).catch(() => {});
    await admin.from('google_tokens').delete().eq('owner', user.id);
    return json({ ok: true });
  }
  return json({ error: 'unknown_action' }, 400);
});

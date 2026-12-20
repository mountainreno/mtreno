{
const {esc, money, num, today, addDays, fmtD, calc, custLines} = window.MRR;
const $ = s => document.querySelector(s);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const token = () => (crypto.randomUUID ? crypto.randomUUID() : uid() + uid()).replace(/-/g, '');
const DEF = {company:'Mountain Renovation and Repair', address:'653 W Crimson Loop, Nampa, ID 83686', phone:'(208) 929-8377', email:'mountainrenovationandrepair@gmail.com', website:'mountainrenovationandrepair.com', license:'8571191', tax:0, markup:0, deposit:0, validDays:30, dueDays:14, taxMatOnly:false,
  payPlan:'50/50', terms:'This estimate is valid for 30 days. Any change to the scope of work will be quoted separately before work begins.', payInfo:'', logo:''};
const cfg = window.MRR_CONFIG || {};
const sb = window.supabase && cfg.supabaseUrl && !cfg.supabaseUrl.startsWith('PASTE') ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;
let me = null, S = {settings:{...DEF}, recs:{}}, loaded = false, draft = null, dirty = false, saveT = null, filt = 'All', q = '';
const recs = k => Object.entries(S.recs).filter(([, r]) => r.kind === k).map(([id, r]) => ({...r, id}));
const set = () => ({...DEF, ...S.settings});
const PLANS = () => (window.MRR_TERMS || {plans:{}}).plans;
// Fill an estimate's terms, deposit and payment steps from a saved plan ('40/40/20', '50/50' or 'custom')
function applyPlan(d, key, s = set()) { const p = PLANS()[key]; d.payPlan = key;
  if (p) { d.terms = MRR_TERMS.fill(s['terms_' + key.replace(/\//g, '')] || p.text, s); d.deposit = p.deposit; d.paySteps = p.steps; }
  else { d.terms = s.terms; d.paySteps = null; } return d; }
const custName = id => (S.recs[id] && S.recs[id].name) || '';
const SOURCES = ['Referral','Family / Friends','Google','Website','Facebook','HomeAdvisor','Angi','Thumbtack','Nextdoor','Craigslist','Home Depot','Flyers / Marketing','Repeat customer','Other'];
const srcOpts = v => `<option value="">— Choose —</option>` + SOURCES.concat(v && !SOURCES.some(x => x.toLowerCase() === String(v).toLowerCase()) ? [v] : []).map(o => `<option ${String(o).toLowerCase() === String(v || '').toLowerCase() ? 'selected' : ''}>${esc(o)}</option>`).join('');
const approveUrl = t => new URL('approve.html?t=' + t, location.href).href;
// Email-to-text addresses for alert texts to your own phone
const CARRIERS = [['verizon','Verizon','vtext.com'],['tmobile','T-Mobile','tmomail.net'],['uscellular','UScellular','email.uscc.net'],['cricket','Cricket','mms.cricketwireless.net'],['boost','Boost Mobile','sms.myboostmobile.com'],['metro','Metro by T-Mobile','mymetropcs.com'],['fi','Google Fi','msg.fi.google.com'],['visible','Visible','vzwpix.com'],['att','AT&T (not supported)','']];
const smsAddr = (ph, k) => { const d = String(ph || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''), c = CARRIERS.find(x => x[0] === k); return d.length === 10 && c && c[2] ? d + '@' + c[2] : ''; };

/* ---------- data ---------- */
const amtStr = v => (Math.round(v * 100) / 100).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
async function load() {
  $('#sync').textContent = 'Syncing…';
  const {data, error} = await sb.from('records').select('id,kind,data');
  if (error) { $('#sync').textContent = 'Offline — showing last data'; return; }
  const r = {}; let st = null;
  data.forEach(d => { if (d.id === 'settings') st = d.data; else r[d.id] = {...d.data, kind: d.kind}; });
  S.recs = r; S.settings = {...DEF, ...(st || {})};
  $('#sync').textContent = 'Saved to your account';
  if (!st || (!st.logo && !st.noLogo)) ensureSettings(st);
  else if (!st.noTax) dropSalesTax();
  const first = !loaded; loaded = true; if (window.__stuck) clearTimeout(window.__stuck);
  const h = location.hash.slice(1) || 'home';
  if (first || (['home','estimates','invoices','customers','workorders','calendar','todos','jobs','plans'].includes(h) && !document.activeElement?.matches('input,textarea,select'))) route();
  else if (draft && S.recs[draft.id] && !dirty) { // pick up a customer's online approval
    const srv = S.recs[draft.id]; if (srv.status !== draft.status || srv.signedBy !== draft.signedBy) { draft = null; route(); }
  }
}
/* Sales tax is no longer charged. One-time cleanup: zero the tax on anything not yet signed or paid.
   Approved/declined estimates and change orders, and invoices with payments, keep what the customer agreed to. */
function dropSalesTax() {
  Object.entries(S.recs).forEach(([id, r]) => { if (!num(r.tax)) return;
    const open = (r.kind === 'est' || r.kind === 'co') ? ['Draft','Sent'].includes(r.status) : r.kind === 'inv' ? !(r.payments || []).some(p => num(p.amount)) : false;
    if (open) put(id, {...r, tax: 0, taxMatOnly: false, updated: new Date().toISOString()}); });
  put('settings', {...set(), tax: 0, taxMatOnly: false, noTax: true});
}
async function ensureSettings(st) { // first run: save company details + bundled logo so PDFs and customer pages show them
  let logo = (st && st.logo) || '';
  if (!logo) { try { logo = await new Promise((ok, no) => { const img = new Image(); img.onload = () => { const k = Math.min(1, 480 / img.width); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); ok(c.toDataURL('image/jpeg', .9)); }; img.onerror = no; img.src = 'logo.png'; }); } catch (e) { logo = ''; } }
  await put('settings', {...DEF, ...(st || {}), logo}); if (!set().noTax) dropSalesTax();
  if ((location.hash.slice(1) || 'home') === 'settings') settings();
}
const queues = {};
function put(id, data) {
  if (id === 'settings') S.settings = data; else if (data === null) delete S.recs[id]; else S.recs[id] = data;
  const op = () => data === null
    ? sb.from('records').delete().eq('owner', me.id).eq('id', id)
    : sb.from('records').upsert({owner: me.id, id, kind: id === 'settings' ? 'settings' : data.kind, data, updated_at: new Date().toISOString()}, {onConflict: 'owner,id'});
  const p = (queues[id] || Promise.resolve()).then(op).then(({error}) => { if (error) throw error; }).catch(() => toast('Could not save — check your connection and try again.'));
  queues[id] = p; return p;
}

/* ---------- auth ---------- */
function loginView(msg) {
  $('#nav').hidden = true;
  if (!sb) { $('#app').innerHTML = `<div class="card login"><h1>Almost ready</h1><p>This app isn’t connected to its database yet. Add your Supabase project details to <b>config.js</b>.</p></div>`; return; }
  $('#app').innerHTML = `<div class="card login"><h1>Sign in</h1>
   <form id="pf" class="sec"><label for="le">Email</label><input id="le" type="email" autocomplete="username" required value="${esc(localStorage.getItem('mrr-email') || '')}">
   <div class="sec"><label for="lp">Password</label><div class="row" style="flex-wrap:nowrap"><input id="lp" type="password" autocomplete="current-password" autocapitalize="off" autocorrect="off" spellcheck="false"><button type="button" class="btn sm" id="eye">Show</button></div></div>
   <button class="btn pri sec" style="width:100%">Sign in</button></form>
   <p class="note sec">No password yet? <button class="btn ghost sm" id="ml" style="padding:0;min-height:0;text-decoration:underline">Email me a sign-in link instead</button> — open that email on this same device. Once you’re in, set a password under Settings.</p>
   <p class="note sec" id="lm">${esc(msg || '')}</p></div>`;
  $('#eye').onclick = () => { const p = $('#lp'); p.type = p.type === 'password' ? 'text' : 'password'; $('#eye').textContent = p.type === 'password' ? 'Show' : 'Hide'; };
  const em = () => { const v = $('#le').value.trim(); try { localStorage.setItem('mrr-email', v); } catch (x) {} return v; };
  $('#pf').onsubmit = async e => { e.preventDefault(); if (!$('#lp').value) { $('#lm').textContent = 'Type your password, or use the email link below.'; return; }
    $('#lm').textContent = 'Signing in…';
    const {error} = await sb.auth.signInWithPassword({email: em(), password: $('#lp').value});
    $('#lm').textContent = !error ? '' : /invalid login credentials/i.test(error.message) ? 'That email and password don’t match (passwords are case-sensitive). Tap Show to check what you typed, or use the email link and set a new password in Settings.' : 'Could not sign in: ' + error.message; };
  $('#ml').onclick = async () => { if (!$('#le').checkValidity()) { $('#le').reportValidity(); return; } $('#lm').textContent = 'Sending…';
    const {error} = await sb.auth.signInWithOtp({email: em(), options: {emailRedirectTo: location.origin + location.pathname, shouldCreateUser: false}});
    $('#lm').textContent = error ? (/rate limit/i.test(error.message) ? 'Too many sign-in emails in the last hour. Wait a bit, or sign in with your password.' : 'Could not send the link: ' + error.message) : 'Email sent. Open it on this device and click “Sign in”.'; };
}
async function boot() {
  if (!sb) return loginView();
  sb.auth.onAuthStateChange((ev, s) => {
    if (s && s.user) { if (!me || me.id !== s.user.id) { me = s.user; $('#nav').hidden = false; setTimeout(load, 0); } }
    else { me = null; loaded = false; S = {settings:{...DEF}, recs:{}}; loginView(); }
  });
  const stuck = window.__stuck = setTimeout(() => { if (!loaded) $('#app').innerHTML = `<div class="card login"><h1>Still loading…</h1><p class="note">This is taking longer than it should. Check your internet connection, then try again.</p><button class="btn pri sec" style="width:100%" id="rl">Try again</button><button class="btn ghost sec" style="width:100%" id="so">Sign out and sign in again</button></div>`, $('#rl') && ($('#rl').onclick = () => location.reload()), $('#so') && ($('#so').onclick = () => { try { Object.keys(localStorage).filter(k => k.startsWith('sb-')).forEach(k => localStorage.removeItem(k)); } catch (e) {} location.reload(); }); }, 12000);
  const {data:{session}} = await Promise.race([sb.auth.getSession(), new Promise(r => setTimeout(() => r({data:{session:null}}), 8000))]);
  if (!session) { clearTimeout(stuck); loginView(); }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && me && !dirty) load(); });
}

/* ---------- routing ---------- */
const views = {home, estimates, invoices, customers, settings, workorders};
function route() {
  if (!loaded) return;
  const h = location.hash.slice(1) || 'home';
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + (h.startsWith('calc') ? 'calc' : h.startsWith('j-') ? 'jobs' : h.startsWith('v-i-') ? 'invoices' : h.startsWith('v-') ? 'estimates' : h.startsWith('w-') ? 'workorders' : h.startsWith('e-') || h.startsWith('o-') ? 'estimates' : h.startsWith('i-') ? 'invoices' : h.startsWith('c-') ? 'customers' : h.startsWith('k-') ? 'contractors' : h.startsWith('p-') ? 'plans' : h)));
  $('#coName').textContent = set().company || 'Estimates & invoices';
  { const L = $('#hdLogo'), src = set().logo; if (L) { if (src && L.getAttribute('src') !== src) L.src = src; L.hidden = !src; } }
  coSync();
  if (h.startsWith('e-') || h.startsWith('i-') || h.startsWith('o-')) return editor(h);
  if (h.startsWith('c-')) return custEditor(h);
  if (h.startsWith('k-')) return subEditor(h);
  if (h.startsWith('w-')) return woEditor(h);
  if (h.startsWith('v-')) return previewView(h.slice(2));
  if (h.startsWith('j-')) return jobView(h.slice(2));
  if (h.startsWith('p-')) return window.MTPlans ? MTPlans.editor(h) : home();
  if (h === 'calc' || h.startsWith('calc-')) return calculator(h.slice(5));
  (views[h] || home)();
  scrollTo(0, 0);
  const on = document.querySelector('nav a.on'); if (on && on.scrollIntoView) on.scrollIntoView({block: 'nearest', inline: 'center'});
}
addEventListener('hashchange', () => { if (dirty) flush(); draft = null; dirty = false; route(); });

/* ---------- dashboard & lists ---------- */
function invStatus(r) { const c = calc(r); if (c.total > 0 && c.bal <= 0.004) return 'Paid'; if (r.due && r.due < today()) return 'Overdue'; return c.paid > 0 ? 'Partial' : 'Unpaid'; }
const nextNo = (k, p) => { const n = recs(k).map(r => parseInt(String(r.no).replace(/\D/g, '')) || 0); return p + String((n.length ? Math.max(...n) : 0) + 1).padStart(4, '0'); };
function home() {
  const es = recs('est'), iv = recs('inv'), m = today().slice(0, 7);
  const open = es.filter(e => e.status === 'Draft' || e.status === 'Sent');
  const appr = es.filter(e => e.status === 'Approved' && !billed(e));
  const unpaid = iv.filter(i => invStatus(i) !== 'Paid');
  const coll = iv.flatMap(i => i.payments || []).filter(p => (p.date || '').startsWith(m)).reduce((a, p) => a + num(p.amount), 0);
  const sum = a => a.reduce((s, r) => s + calc(r).total, 0);
  const won = es.filter(e => e.status === 'Approved').length, dec = es.filter(e => e.status === 'Declined').length;
  const fresh = es.concat(recs('co')).filter(e => e.respondedAt && e.respondedAt.slice(0, 10) >= addDays(today(), -7));
  $('#app').innerHTML = `<div class="row"><h1>Dashboard</h1><span class="sp"></span><button class="btn pri" id="newE">+ New estimate</button></div>
  ${fresh.length ? `<div class="banner" style="border-color:var(--ok);background:color-mix(in srgb,var(--ok) 12%,var(--pad))">${fresh.map(e => `<div><a href="#${esc(e.id)}"><b>${esc(e.no)}</b></a> was <b>${esc(e.status.toLowerCase())}</b> online by ${esc(e.signedBy || custName(e.cust) || 'the customer')} · ${esc(fmtD(e.respondedAt))}</div>`).join('')}</div>` : ''}
  <div class="kpis">
   <div class="kpi go" data-goto="estimates:Open"><small>Open estimates</small><b>${money(sum(open))}</b><em>${open.length} draft or sent</em></div>
   <div class="kpi go" data-goto="estimates:Approved"><small>Approved, not invoiced</small><b>${money(sum(appr))}</b><em>${appr.length} ready to bill</em></div>
   <div class="kpi go" data-goto="invoices:Unpaid"><small>Unpaid invoices</small><b>${money(unpaid.reduce((s, r) => s + calc(r).bal, 0))}</b><em>${unpaid.length} open · ${unpaid.filter(i => invStatus(i) === 'Overdue').length} overdue</em></div>
   <div class="kpi go" data-goto="invoices:Paid this month"><small>Collected this month</small><b>${money(coll)}</b><em>Win rate ${won + dec ? Math.round(won / (won + dec) * 100) + '%' : '—'}</em></div>
  </div>
  ${typeof perfCard === 'function' ? perfCard() : ''}
  ${jobsCard()}
  <div class="card"><div class="row"><h2>Recent estimates</h2><span class="sp"></span><a href="#estimates">See all</a></div>${estTable(es.sort((a, b) => (b.updated || '').localeCompare(a.updated || '')).slice(0, 6))}</div>
  ${unpaid.length ? `<div class="card sec"><h2>Waiting on payment</h2>${invTable(unpaid)}</div>` : ''}
  ${srcCard()}`;
  $('#newE').onclick = () => newEstimate(); bindRows(); bindGoto();
}
function srcCard() {
  const cs = recs('cust'); if (!cs.length) return '';
  const by = {}; cs.forEach(c => { const k = c.source || 'Not recorded'; by[k] = by[k] || {n: 0, won: 0}; by[k].n++; });
  doneJobs().forEach(j => { const k = (S.recs[j.cust] || {}).source || 'Not recorded'; by[k] = by[k] || {n: 0, won: 0}; by[k].won += j.value; });
  const rows = Object.entries(by).sort((a, b) => b[1].won - a[1].won || b[1].n - a[1].n); const max = Math.max(1, ...rows.map(r => r[1].won));
  return `<div class="card sec"><h2>Where your work comes from</h2><p class="note">Completed work by how the customer found you. Set the source on each customer.</p><table class="sec"><tbody>${rows.map(([k, v]) => `<tr class="click go" data-goto="customers:${esc(k)}"><td style="width:34%">${esc(k)}<div class="note">${v.n} customer${v.n === 1 ? '' : 's'}</div></td><td><div style="height:10px;border-radius:5px;background:var(--navy2);width:${Math.max(2, v.won / max * 100)}%"></div></td><td class="num" style="width:22%">${money(v.won)}</td></tr>`).join('')}</tbody></table></div>`;
}
/* A–Z by customer name, then by number */
const byCust = (x, y) => (custName(x.cust) || '\uffff').localeCompare(custName(y.cust) || '\uffff', 'en', {sensitivity: 'base'}) || String(x.no || '').localeCompare(String(y.no || ''), 'en', {numeric: true});
/* Sort choice per list (remembered on this device) */
const SORTS = {'name-az': 'Customer A → Z', 'name-za': 'Customer Z → A', 'no-asc': 'Number low → high', 'no-desc': 'Number high → low'};
const sortOf = list => { try { return localStorage.getItem('mt_sort_' + list) || 'name-az'; } catch (e) { return 'name-az'; } };
const sortCmp = list => { const s = sortOf(list), byNo = (x, y) => String(x.no || '').localeCompare(String(y.no || ''), 'en', {numeric: true});
  return s === 'name-za' ? (x, y) => byCust(y, x) : s === 'no-asc' ? byNo : s === 'no-desc' ? (x, y) => byNo(y, x) : byCust; };
const sortSel = list => `<label class="sortsel">Sort <select data-sort="${list}">${Object.entries(SORTS).map(([k, l]) => `<option value="${k}" ${sortOf(list) === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`;
function bindSort(redraw) { document.querySelectorAll('[data-sort]').forEach(s => s.onchange = () => { try { localStorage.setItem('mt_sort_' + s.dataset.sort, s.value); } catch (e) {} redraw(); }); }
const billed = e => !!(e.invoiceId || e.billedInMarkate);
const estStatus = e => billed(e) ? 'Invoiced' : e.status === 'Sent' && e.viewedAt ? 'Viewed' : e.status;
const cosFor = estId => recs('co').filter(c => c.estId === estId).sort((a, b) => (a.no || '').localeCompare(b.no || ''));
const approvedCOs = estId => cosFor(estId).filter(c => c.status === 'Approved');
const revisedTotal = estId => calc(S.recs[estId] || {}).total + approvedCOs(estId).reduce((a, c) => a + calc(c).total, 0);
// Turn approved change orders into invoice lines (keeps the same customer-facing prices)
function coLines(cos, inv) {
  const out = []; const imf = 1 + num(inv.markup) / 100, ilf = 1 + MRR.labMk(inv) / 100;
  cos.forEach(c => { const mf = 1 + num(c.markup) / 100, lf = 1 + MRR.labMk(c) / 100;
    (c.items || []).filter(i => i.desc || num(i.rate)).forEach(i => out.push({cat: i.cat, desc: `${c.no}: ${i.desc || i.cat}`, qty: i.qty, unit: i.unit, rate: Math.round(num(i.rate) * (i.cat === 'Material' ? mf / imf : lf / ilf) * 100) / 100}));
    if (num(c.discount)) out.push({cat:'Other', desc: `${c.no}: discount`, qty: 1, unit: '', rate: -num(c.discount)}); });
  return out;
}
function convertToInvoice(h) {
  const s = set(), id = 'i-' + uid(), src = S.recs[h];
  const iv = {...JSON.parse(JSON.stringify(src)), kind:'inv', no: nextNo('inv', 'INV-'), estId: h, date: today(), due: addDays(today(), num(s.dueDays) || 14), payments: [], updated: new Date().toISOString()};
  ['status','valid','invoiceId','token','signature','signedBy','respondedAt','customerMessage','woId'].forEach(k => delete iv[k]);
  const cos = approvedCOs(h).filter(c => !c.invoiceId); iv.items = iv.items.concat(coLines(cos, iv)); cos.forEach(c => put(c.id, {...S.recs[c.id], invoiceId: id}));
  put(id, iv); put(h, {...S.recs[h], invoiceId: id}); toast('Invoice ' + iv.no + ' created'); return id;
}
/* Approved change orders flow into the job's existing work order as new tasks */
const coTasks = c => (c.items || []).filter(i => i.desc && i.cat !== 'Material').flatMap(i => { const ds = String(i.notes || '').split('\n').map(t => t.replace(/^[-•*]\s*/, '').trim()).filter(Boolean); return ds.length ? ds.map(t => ({text: `${c.no}: ${i.desc} — ${t}`, done: false, co: c.id})) : [{text: `${c.no}: ${i.desc}`, done: false, co: c.id}]; });
const coMats = c => (c.items || []).filter(i => i.desc && i.cat === 'Material').map(i => `${c.no}: ${i.desc}${num(i.qty) !== 1 ? ' × ' + num(i.qty) + ' ' + (i.unit || '') : ''}`);
function coSync() {
  recs('wo').forEach(w => { if (!w.estId || !S.recs[w.estId]) return; if (draft && draft.id === w.id && dirty) return;
    const ap = approvedCOs(w.estId).map(c => c.id);
    if (!Array.isArray(w.coSynced)) { const {id, ...d} = w; put(id, {...d, coSynced: ap}); return; } // existing jobs: start tracking from now
    const add = ap.filter(x => !w.coSynced.includes(x)); if (!add.length) return;
    const cos = add.map(x => S.recs[x] && {...S.recs[x], id: x}).filter(Boolean), {id, ...d} = w;
    const mats = cos.flatMap(coMats);
    put(id, {...d, tasks: (d.tasks || []).concat(...cos.map(coTasks)), materials: [d.materials, ...mats].filter(Boolean).join('\n'), coSynced: w.coSynced.concat(add), coNew: cos.map(c => c.no).join(', '), updated: new Date().toISOString()});
    if (draft && draft.id === id) draft = null; });
}
function newChangeOrder(estId, fromWo) {
  const e = S.recs[estId]; if (!e) return; const id = 'o-' + uid();
  put(id, {kind:'co', fromWo: fromWo || '', no: nextNo('co', 'CO-'), estId, cust: e.cust, title:'', reason:'', days:'', addr: e.addr, date: today(), status:'Draft',
    items:[{cat:'Labor', desc:'', qty:1, unit:'job', rate:0}], markup: e.markup, markupOn: e.markupOn, laborMarkup: e.laborMarkup, tax: 0, taxMatOnly: false, deposit: 0, discount: 0,
    terms: 'This change order becomes part of the original agreement once signed. All other terms of estimate ' + (e.no || '') + ' remain unchanged.', notes:'', created: today(), updated: new Date().toISOString()});
  location.hash = id;
}
function estTable(a) { if (!a.length) return `<div class="empty">No estimates yet. Tap <b>+ New estimate</b> to write your first one.</div>`;
  return `<table class="list"><thead><tr><th>Estimate</th><th>Customer</th><th class="hm">Date</th><th>Status</th><th class="num">Total</th></tr></thead><tbody>${a.map(e => `<tr class="click" data-go="#${esc(e.id)}"><td><b>${esc(e.no)}</b><div class="note">${esc(e.title || '')}</div></td><td>${esc(custName(e.cust) || '—')}</td><td class="hm">${esc(fmtD(e.date))}</td><td><span class="pill p-${esc(e.invoiceId ? 'Approved' : e.status)}">${esc(estStatus(e))}</span></td><td class="num">${money(calc(e).total)}</td></tr>`).join('')}</tbody></table>`; }
function invTable(a) { if (!a.length) return `<div class="empty">No invoices yet. Approve an estimate, then tap <b>Convert to invoice</b>.</div>`;
  return `<table class="list"><thead><tr><th>Invoice</th><th>Customer</th><th class="hm">Due</th><th>Status</th><th class="num">Total</th><th class="num">Balance</th></tr></thead><tbody>${a.map(i => { const s = invStatus(i), c = calc(i); return `<tr class="click" data-go="#${esc(i.id)}"><td><b>${esc(i.no)}</b><div class="note">${esc(i.title || '')}</div></td><td>${esc(custName(i.cust) || '—')}</td><td class="hm">${esc(fmtD(i.due))}</td><td><span class="pill p-${s}">${s}</span></td><td class="num">${money(c.total)}</td><td class="num"><b>${money(c.bal)}</b></td></tr>`; }).join('')}</tbody></table>`; }
function bindRows() { document.querySelectorAll('[data-go]').forEach(r => r.onclick = () => location.hash = r.dataset.go); }
function estimates() {
  const st = ['All','Open','Draft','Sent','Approved','Declined','Invoiced'];
  let a = recs('est').sort(sortCmp('est'));
  if (filt === 'Invoiced') a = a.filter(billed); else if (filt === 'Open') a = a.filter(e => ['Draft','Sent'].includes(e.status)); else if (filt !== 'All') a = a.filter(e => e.status === filt && !billed(e));
  if (q) a = a.filter(e => (e.no + ' ' + e.title + ' ' + custName(e.cust) + ' ' + e.addr).toLowerCase().includes(q.toLowerCase()));
  $('#app').innerHTML = `<div class="row"><h1>Estimates</h1><span class="sp"></span><button class="btn pri" id="newE">+ New estimate</button></div>
  <div class="row sec"><div class="chips">${st.map(s => `<button class="chip ${s === filt ? 'on' : ''}" data-f="${s}">${s === 'Approved' ? 'Approved · not invoiced' : s === 'Open' ? 'Open (draft or sent)' : s}</button>`).join('')}</div><span class="sp"></span>${sortSel('est')}<input id="q" placeholder="Search customer, job, number" value="${esc(q)}" style="max-width:300px"></div>
  <div class="card sec">${estTable(a)}</div>`;
  $('#newE').onclick = () => newEstimate(); bindRows(); bindSort(estimates);
  document.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { filt = b.dataset.f; estimates(); });
  const qi = $('#q'); qi.oninput = () => { q = qi.value; clearTimeout(qi.t); qi.t = setTimeout(() => { estimates(); const n = $('#q'); n.focus(); n.setSelectionRange(q.length, q.length); }, 250); };
}
let ifilt = 'All';
function invoices() {
  const m = today().slice(0, 7), all = recs('inv').sort(sortCmp('inv'));
  const F = {All: () => true, Unpaid: i => invStatus(i) !== 'Paid', Overdue: i => invStatus(i) === 'Overdue', Paid: i => invStatus(i) === 'Paid', 'Paid this month': i => (i.payments || []).some(p => (p.date || '').startsWith(m)), 'Ask for review': reviewDue};
  const a = all.filter(F[ifilt] || F.All);
  const tot = ifilt === 'Paid this month' ? a.reduce((s, i) => s + (i.payments || []).filter(p => (p.date || '').startsWith(m)).reduce((x, p) => x + num(p.amount), 0), 0) : ifilt === 'Unpaid' || ifilt === 'Overdue' ? a.reduce((s, i) => s + calc(i).bal, 0) : a.reduce((s, i) => s + calc(i).total, 0);
  $('#app').innerHTML = `<div class="row"><h1>Invoices</h1></div><p class="note">Invoices are made from approved estimates. Open an approved estimate and tap “Convert to invoice”.</p>
   <div class="row sec"><div class="chips">${Object.keys(F).map(k => `<button class="chip ${k === ifilt ? 'on' : ''}" data-if="${k}">${k} <span style="opacity:.7">${all.filter(F[k]).length}</span></button>`).join('')}</div><span class="sp"></span>${sortSel('inv')}<b>${ifilt === 'Unpaid' || ifilt === 'Overdue' ? 'Balance due' : ifilt === 'Paid this month' ? 'Collected' : 'Total'}: ${money(tot)}</b></div>
   <div class="card sec">${invTable(a)}</div>`; bindRows();
  document.querySelectorAll('[data-if]').forEach(b => b.onclick = () => { ifilt = b.dataset.if; invoices(); }); bindSort(invoices);
}
/* Dashboard shortcuts: data-goto="estimates:Open" etc. */
function bindGoto() { document.querySelectorAll('[data-goto]').forEach(el => { el.setAttribute('role', 'link'); el.tabIndex = 0;
  const go = () => { const [v, f] = el.dataset.goto.split(':'); if (v === 'estimates') { filt = f || 'All'; q = ''; } if (v === 'invoices') ifilt = f || 'All'; if (v === 'workorders') wf = f || 'Active'; if (v === 'jobs') window.__jobYr = f || window.__jobYr; if (v === 'customers') cq = f === 'Not recorded' ? '' : (f || '');
    if (location.hash.slice(1) === v) route(); else location.hash = v; };
  el.onclick = go; el.onkeydown = e => { if (e.key === 'Enter') go(); }; }); }
let cq = '';
function customers() {
  const a = recs('cust').sort((x, y) => (x.name || '').localeCompare(y.name || '')).filter(c => !cq || [c.name, c.phone, c.email, c.addr, c.source].join(' ').toLowerCase().includes(cq.toLowerCase()));
  $('#app').innerHTML = `<div class="row"><h1>Customers</h1><span class="sp"></span><button class="btn pri" id="newC">+ Add customer</button></div>
  <div class="row sec"><input id="cq" placeholder="Search name, phone, email, town" value="${esc(cq)}" style="max-width:360px"><span class="note">${recs('cust').length} customers</span></div>
  <div class="card sec">${a.length ? `<table class="list"><thead><tr><th>Name</th><th class="hm">Phone</th><th class="hm">Email</th><th class="hm">Source</th><th class="num">Estimates</th></tr></thead><tbody>${a.map(c => `<tr class="click" data-go="#${esc(c.id)}"><td><b>${esc(c.name)}</b><div class="note">${esc(c.addr || '')}</div></td><td class="hm">${esc(c.phone || '')}</td><td class="hm">${esc(c.email || '')}</td><td class="hm">${esc(c.source || '')}</td><td class="num">${recs('est').filter(e => e.cust === c.id).length}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">No customers yet. Add one here, or right from a new estimate.</div>'}</div>`;
  const qi = $('#cq'); qi.oninput = () => { cq = qi.value; clearTimeout(qi.t); qi.t = setTimeout(() => { customers(); const n = $('#cq'); n.focus(); n.setSelectionRange(cq.length, cq.length); }, 250); };
  bindRows(); $('#newC').onclick = () => { const id = 'c-' + uid(); put(id, {kind:'cust', name:'New customer', created: today()}); location.hash = id; };
}
function custEditor(h) {
  const c = S.recs[h]; if (!c) { location.hash = 'customers'; return; }
  const es = recs('est').filter(e => e.cust === h);
  $('#app').innerHTML = `<div class="row"><a class="btn ghost" href="#customers">← Customers</a></div>
  <div class="card sec"><h2>Customer</h2><div class="grid2 sec">
  ${[['name','Name','text'],['phone','Phone','tel'],['email','Email','email'],['addr','Address','text']].map(([k, l, t]) => `<div><label for="c_${k}">${l}</label><input id="c_${k}" type="${t}" data-k="${k}" value="${esc(c[k] || '')}"></div>`).join('')}
  <div><label for="c_source">How they found you</label><select id="c_source" data-k="source">${srcOpts(c.source)}</select></div>
  </div><div class="sec"><label for="c_notes">Notes</label><textarea id="c_notes" data-k="notes">${esc(c.notes || '')}</textarea></div>
  <div class="row sec"><span class="note" id="cs">Changes save automatically</span><span class="sp"></span>${c.phone ? `<a class="btn" href="tel:${esc(c.phone.replace(/[^0-9+]/g, ''))}">Call</a>` : ''}<button class="btn" id="cdel">Delete</button><button class="btn pri" id="ce">+ Estimate</button></div></div>
  <div class="card sec"><h2>Estimates</h2>${estTable(es)}</div>`;
  bindRows();
  document.querySelectorAll('[data-k]').forEach(i => i[i.tagName === 'SELECT' ? 'onchange' : 'oninput'] = () => { clearTimeout(i.t); i.t = setTimeout(() => { const n = {...S.recs[h]}; document.querySelectorAll('[data-k]').forEach(x => n[x.dataset.k] = x.value); put(h, n); $('#cs').textContent = 'Saved'; }, i.tagName === 'SELECT' ? 0 : 700); });
  $('#ce').onclick = () => newEstimate(h);
  $('#cdel').onclick = () => ask(es.length ? 'This customer has estimates. Delete the customer anyway? Their estimates stay, without a customer name.' : 'Delete this customer?', () => { put(h, null); location.hash = 'customers'; });
}

/* ---------- text boxes grow to fit what you type ---------- */
function fit(t) { if (!t || !t.offsetParent) return; t.style.height = 'auto'; t.style.height = (t.scrollHeight + 2) + 'px'; }
function fitAll() { requestAnimationFrame(() => document.querySelectorAll('#app textarea').forEach(fit)); }
document.addEventListener('input', e => { if (e.target.tagName === 'TEXTAREA') fit(e.target); });
window.addEventListener('hashchange', () => setTimeout(fitAll, 60));
window.addEventListener('resize', () => fitAll());

/* ---------- photos (Supabase Storage, bucket "photos") ---------- */
function shrinkImage(file, max = 1600) {
  return new Promise((ok, no) => { const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      c.toBlob(b => b ? ok(b) : no(new Error('Could not read that photo')), 'image/jpeg', 0.82); };
    img.onerror = () => { URL.revokeObjectURL(url); no(new Error('That file isn’t a photo this device can read')); }; img.src = url; });
}
const photoGrid = (ph, edit) => (ph || []).map((p, i) => `<figure class="ph "><a href="${esc(p.url)}" target="_blank" rel="noopener" data-lb="${i}"><img src="${esc(p.url)}" alt="${esc(p.cap || 'Job photo')}" loading="lazy"></a>
  ${edit ? `<textarea rows="1" data-pcap="${i}" placeholder="Caption — what needs work here?" aria-label="Photo caption">${esc(p.cap || '')}</textarea>
  <div class="row ph-act"><label class="ph-show"><input type="checkbox" data-pcust="${i}" ${p.cust ? 'checked' : ''}> Show customer</label><span class="sp"></span><button class="btn ghost sm" data-pdel="${i}" aria-label="Remove photo">Remove</button></div>`
  : p.cap ? `<figcaption>${esc(p.cap)}</figcaption>` : ''}</figure>`).join('');
function photoEditor(d, id, ch) {
  const draw = () => { const g = $('#phGrid'); if (!g) return; g.innerHTML = photoGrid(d.photos, true) || '<p class="note" style="margin:0">No photos yet. Tap <b>+ Add photos</b> to take a picture or choose from your phone.</p>';
    g.querySelectorAll('[data-pcap]').forEach(t => { fit(t); t.oninput = () => { d.photos[t.dataset.pcap].cap = t.value; fit(t); ch(); }; });
    g.querySelectorAll('[data-pcust]').forEach(c => c.onchange = () => { d.photos[c.dataset.pcust].cust = c.checked; c.closest('.ph').classList.toggle('priv', !c.checked); ch(); });
    g.querySelectorAll('[data-pdel]').forEach(b => b.onclick = () => { const p = d.photos[b.dataset.pdel]; d.photos.splice(+b.dataset.pdel, 1); draw(); ch(); flush();
      if (p && p.path) sb.storage.from('photos').remove([p.path]).catch(() => {}); }); };
  draw();
  const inp = $('#ph_in'); if (!inp) return;
  inp.onchange = async () => { const files = [...inp.files]; inp.value = ''; if (!files.length) return; d.photos = d.photos || [];
    const lbl = document.querySelector('label[for="ph_in"]'); let n = 0;
    for (const f of files) { n++; if (lbl) lbl.textContent = `Uploading ${n} of ${files.length}…`;
      try { const blob = await shrinkImage(f); const path = `${me.id}/${id}/${uid()}.jpg`;
        const {error} = await sb.storage.from('photos').upload(path, blob, {contentType: 'image/jpeg', upsert: false}); if (error) throw error;
        const url = sb.storage.from('photos').getPublicUrl(path).data.publicUrl; d.photos.push({path, url, cap: '', cust: false, added: new Date().toISOString()}); draw(); ch(); }
      catch (e) { toast('Photo not added: ' + (e.message || e)); } }
    if (lbl) lbl.textContent = '+ Add photos'; flush(); toast(files.length === 1 ? 'Photo added' : files.length + ' photos added'); };
}
async function imgData(url) { const b = await fetch(url).then(r => { if (!r.ok) throw new Error('img'); return r.blob(); }); return new Promise(ok => { const fr = new FileReader(); fr.onload = () => { const im = new Image(); im.onload = () => ok({src: fr.result, w: im.width, h: im.height}); im.src = fr.result; }; fr.readAsDataURL(b); }); }

/* ---------- Google review requests ---------- */
// A paid invoice is due for a review request if we haven't asked yet, or asked once 7+ days ago with no review back.
function reviewDue(i) { if (i.kind !== 'inv' || invStatus(i) !== 'Paid' || i.reviewDone) return false; const a = i.reviewAsks || [];
  if (!a.length) return true; if (a.length >= 2) return false; return (Date.now() - new Date(a[0] + 'T12:00:00')) / 864e5 >= 7; }
const REVIEW_MSG = 'Hi {name}, thanks again for choosing {company} for your {job}. If you’re happy with how it turned out, a quick Google review would mean a lot to a small local business like ours: {link}';
const REVIEW_REMIND = 'Hi {name}, just a friendly reminder from {company}. If you have a minute, we’d really appreciate a quick Google review of your {job}: {link} Thank you!';
function reviewRequest(id) {
  const d = S.recs[id], s = set(), link = String(s.reviewLink || '').trim();
  if (!link) { modal(`<h2>Add your Google review link first</h2><p class="note">In your Google Business Profile, tap <b>Ask for reviews</b> (or “Get more reviews”) and copy the link. Paste it in Settings → Google reviews.</p><div class="row sec"><a class="btn pri" href="#settings" data-close>Go to Settings</a><span class="sp"></span><button class="btn ghost" data-close>Close</button></div>`); return; }
  const cu = S.recs[d.cust] || {}, nm = (cu.name || '').split(' ')[0] || 'there', again = (d.reviewAsks || []).length > 0;
  const job = (d.title || '').trim() ? d.title.trim().replace(/^./, c => c.toLowerCase()) : 'project';
  const text = String((again ? s.reviewRemind : s.reviewMsg) || (again ? REVIEW_REMIND : REVIEW_MSG)).replace(/\{name\}/g, nm).replace(/\{company\}/g, s.company || '').replace(/\{job\}/g, job).replace(/\{link\}/g, link);
  const mark = () => { const r = {...S.recs[id]}; const a = r.reviewAsks || []; if (a[a.length - 1] !== today()) r.reviewAsks = [...a, today()]; r.updated = new Date().toISOString(); put(id, r); };
  const asks = d.reviewAsks || [];
  modal(`<h2>${again ? 'Review reminder' : 'Ask'} ${esc(cu.name || 'customer')} for a Google review</h2>
   <p class="note">${asks.length ? 'Asked ' + asks.map(x => esc(fmtD(x))).join(' and ') + '. ' : ''}Edit the message if you like, then send it. Text usually gets the best response. Google doesn’t allow offering anything in return for a review.</p>
   <textarea id="rt" style="min-height:120px">${esc(text)}</textarea>
   <div class="row sec" style="flex-wrap:wrap">
    ${cu.phone ? `<a class="btn pri" id="rvS" href="#">Text ${esc(nm)}</a>` : ''}
    ${cu.email ? `<a class="btn ${cu.phone ? '' : 'pri'}" id="rvE" href="#">Email</a>` : ''}
    <button class="btn" id="rvC">Copy</button><span class="sp"></span>
    <button class="btn ghost" id="rvD">${d.reviewDone ? 'Undo “review received”' : 'They left a review ✓'}</button><button class="btn ghost" data-close>Close</button></div>
   ${!cu.phone && !cu.email ? '<p class="note">This customer has no phone or email saved. Copy the message, or add their contact info on the customer page.</p>' : ''}`);
  const msg = () => $('#rt').value;
  if ($('#rvS')) $('#rvS').onclick = e => { e.preventDefault(); mark(); location.href = `sms:${cu.phone.replace(/[^0-9+]/g, '')}?&body=${encodeURIComponent(msg())}`; toast('Review request marked as sent'); };
  if ($('#rvE')) $('#rvE').onclick = e => { e.preventDefault(); mark(); location.href = `mailto:${cu.email}?subject=${encodeURIComponent('Thank you from ' + s.company)}&body=${encodeURIComponent(msg())}`; toast('Review request marked as sent'); };
  $('#rvC').onclick = () => { mark(); navigator.clipboard.writeText(msg()).then(() => toast('Copied — marked as sent'), () => $('#rt').select()); };
  $('#rvD').onclick = () => { const r = {...S.recs[id], reviewDone: !d.reviewDone, updated: new Date().toISOString()}; put(id, r); $('#layer').innerHTML = ''; toast(r.reviewDone ? 'Nice! Marked as reviewed' : 'Unmarked'); if (location.hash === '#v-' + id) previewView(id); };
}

/* ---------- preview & send ---------- */
function sendLink(id) {
  const d = {...S.recs[id]}, co = d.kind === 'co', inv = d.kind === 'inv';
  if (!d.cust) { toast('Choose a customer first'); return; }
  if (!d.token) d.token = token();
  if (inv) { if (!d.sent) d.sent = today(); } else if (d.status === 'Draft') { d.status = 'Sent'; d.sent = today(); }
  d.updated = new Date().toISOString(); put(id, d);
  const s = set(), c = calc(d), nm = (custName(d.cust) || '').split(' ')[0], url = approveUrl(d.token);
  const text = inv ? `Hi ${nm || 'there'}, this is ${s.company}. Here is your invoice ${d.no}${d.title ? ' for ' + d.title : ''}. Balance due: ${money(c.bal)}${d.due ? ' by ' + fmtD(d.due) : ''}. You can view and download it here: ${url} Thank you for your business!`
    : co ? `Hi ${nm || 'there'}, this is ${s.company}. We found something on the job that needs a change: ${d.title || 'see details'}. Change order ${d.no} is ${money(c.total)}${num(d.days) ? ' and adds ' + num(d.days) + ' day' + (num(d.days) === 1 ? '' : 's') + ' to the schedule' : ''}. Please review and approve it here: ${url}`
    : `Hi ${nm || 'there'}, this is ${s.company}. Here is your estimate ${d.no}${d.title ? ' for ' + d.title : ''}: ${money(c.total)}. You can review and approve it here: ${url}`;
  const cu = S.recs[d.cust] || {};
  modal(`<h2>Send to ${esc(cu.name || 'customer')}</h2><p class="note">${inv ? 'They open the link to see the invoice, what’s been paid, the balance and how to pay. They can save or print it from there.' : `They open the link, review the ${co ? 'change order' : 'estimate'} you just previewed, and sign to approve. You’ll get an email when they open it, and an email and text when they sign.`}</p>
   <textarea id="mt" style="min-height:120px">${esc(text)}</textarea>
   <div class="row sec" style="flex-wrap:wrap">
    ${cu.phone ? `<a class="btn pri" href="sms:${esc(cu.phone.replace(/[^0-9+]/g, ''))}?&body=${encodeURIComponent(text)}">Text ${esc(nm || 'customer')}</a>` : ''}
    ${cu.email ? `<a class="btn ${cu.phone ? '' : 'pri'}" href="mailto:${esc(cu.email)}?subject=${encodeURIComponent((inv ? 'Invoice ' : co ? 'Change order ' : 'Your estimate ') + d.no + ' from ' + s.company)}&body=${encodeURIComponent(text)}">Email</a>` : ''}
    <button class="btn" id="cp">Copy</button><span class="sp"></span><button class="btn ghost" data-close>Close</button></div>`);
  $('#cp').onclick = () => navigator.clipboard.writeText($('#mt').value).then(() => toast('Copied'), () => { $('#mt').select(); });
}
function previewView(id) {
  const r = S.recs[id]; if (!r) { location.hash = 'estimates'; return; }
  const d = {...r, id}, inv = d.kind === 'inv', co = d.kind === 'co', par = co ? (S.recs[d.estId] || {}) : null, s = set(), cu = S.recs[d.cust] || {}, c = calc(d);
  const word = inv ? 'Invoice' : co ? 'Change Order' : 'Estimate';
  const prior = co ? approvedCOs(d.estId).filter(x => x.id !== id).reduce((a, x) => a + calc(x).total, 0) : 0, orig = co ? calc(par).total : 0;
  const canSend = inv || ['Draft','Sent'].includes(d.status);
  $('#app').innerHTML = `<div class="row pv-bar"><a class="btn ghost" href="#${esc(id)}">← Back to edit</a><span class="sp"></span>
    <button class="btn" id="pdf">Download PDF</button>${inv && invStatus(d) === 'Paid' ? `<button class="btn${reviewDue(d) ? ' pri' : ''}" id="rev">${d.reviewDone ? 'Review received ✓' : (d.reviewAsks || []).length ? 'Send review reminder' : '⭐ Request review'}</button>` : ''}${canSend ? `<button class="btn pri" id="send">${d.token && (!inv || d.sent) ? 'Resend to customer' : 'Send to customer'}</button>` : ''}</div>
  ${d.status === 'Draft' ? `<div class="draftbar"><b>Draft — not sent yet.</b> This is exactly what ${esc(cu.name || 'your customer')} will see. Check it over, then tap <b>Send to customer</b>. Your draft is saved; nothing goes out until you send it.</div>` : `<div class="draftbar" style="border-color:var(--line);background:var(--pad)">Preview of ${esc(d.no)} · status: <b>${esc(inv ? invStatus(d) : d.status)}</b>${d.sent ? ' · sent ' + esc(fmtD(d.sent)) : ''}${d.viewedAt ? ' · <b>customer viewed it ' + esc(fmtD(String(d.viewedAt).slice(0, 10))) + '</b>' : d.sent ? ' · not opened yet' : ''}</div>`}
  <div class="paper">
   <div class="hd"><div class="row" style="flex-wrap:nowrap">${s.logo ? `<img src="${esc(s.logo)}" alt="">` : ''}<div><b style="font-family:Archivo;font-size:18px;color:var(--navy2)">${esc(s.company)}</b><div class="note">${esc([s.phone, s.email].filter(Boolean).join(' · '))}${s.license ? ' · License #' + esc(s.license) : ''}</div></div></div>
    <div style="text-align:right"><h2 style="color:var(--navy2);font-size:24px">${word.toUpperCase()}</h2><div class="note">${esc(d.no)}</div></div></div>
   <div class="grid3 sec"><div><small class="note">${inv ? 'Bill to' : 'Prepared for'}</small><div><b>${esc(cu.name || '—')}</b></div><div class="note">${esc([cu.phone, cu.email].filter(Boolean).join(' · '))}</div></div>
    <div><small class="note">Job</small><div>${esc(co ? (par.title || '') : (d.title || ''))}</div><div class="note">${esc(d.addr || (par && par.addr) || '')}</div>${co ? `<div class="note">Changes estimate ${esc(par.no || '')}</div>` : ''}</div>
    <div><small class="note">Details</small><div>Date: ${esc(fmtD(d.date))}</div><div class="note">${inv ? (d.due ? 'Due ' + esc(fmtD(d.due)) : '') : co ? 'Schedule: ' + (num(d.days) ? (num(d.days) > 0 ? '+' : '') + num(d.days) + ' days' : 'no change') : (d.valid ? 'Valid until ' + esc(fmtD(d.valid)) : '')}</div></div></div>
   ${co ? `<div class="card sec"><h3>${esc(d.title || 'Change to the work')}</h3>${d.reason ? `<p style="white-space:pre-wrap">${esc(d.reason)}</p>` : ''}</div>` : ''}
   ${MRR.itemsHTML(d) || '<p class="note sec">No line items yet.</p>'}
   ${(d.photos || []).some(p => p.cust) ? `<div class="card sec"><h3 class="doc-h">Photos</h3><div class="ph-grid ph-view">${photoGrid(d.photos.filter(p => p.cust), false)}</div></div>` : ''}
   <div class="sec" style="max-width:340px;margin-left:auto">
    <div class="tl"><span>Subtotal</span><span>${money(c.sub)}</span></div>${c.disc ? `<div class="tl"><span>Discount</span><span>−${money(c.disc)}</span></div>` : ''}
    ${c.tax ? `<div class="tl"><span>Sales tax</span><span>${money(c.tax)}</span></div>` : ''}
    <div class="tl b" style="font-size:19px"><span>${co ? 'This change' : 'Total'}</span><span>${money(c.total)}</span></div>
    ${co ? `<div class="tl sec"><span>Original estimate</span><span>${money(orig)}</span></div>${prior ? `<div class="tl"><span>Previously approved changes</span><span>${money(prior)}</span></div>` : ''}<div class="tl b"><span>New contract total</span><span>${money(orig + prior + c.total)}</span></div>` : ''}
    ${!inv && !co ? MRR.schedule(d, c).map(([l, p, a], i) => `<div class="tl" ${i ? '' : 'style="margin-top:8px"'}><span>${esc(l)} (${p}%)</span><span>${money(a)}</span></div>`).join('') : ''}
    ${inv ? (d.payments || []).map(p => `<div class="tl"><span>Paid ${esc(fmtD(p.date))}${p.method ? ' · ' + esc(p.method) : ''}</span><span>−${money(p.amount)}</span></div>`).join('') + `<div class="tl b"><span>Balance due</span><span>${money(c.bal)}</span></div>` : ''}
   </div>
   ${d.notes ? `<div class="sec"><h3>Notes</h3><p style="white-space:pre-wrap">${esc(d.notes)}</p></div>` : ''}
   ${d.terms ? `<div class="sec"><h3>Terms</h3><p style="white-space:pre-wrap;font-size:14px">${esc(d.terms)}</p></div>` : ''}
   ${inv && s.payInfo ? `<div class="sec"><h3>How to pay</h3><p style="white-space:pre-wrap">${esc(s.payInfo)}</p></div>` : ''}
   ${!inv ? `<div class="card sec" style="background:var(--soft)"><b>${d.status === 'Approved' ? 'Approved' + (d.signedBy ? ' by ' + esc(d.signedBy) : '') : 'Approve this ' + word.toLowerCase()}</b><p class="note">${d.status === 'Approved' ? esc(fmtD(d.approved || d.respondedAt)) : 'Your customer types their name and signs here when they open the link.'}</p>${d.signature ? `<img src="${esc(d.signature)}" alt="Signature" style="max-height:60px;background:#fff">` : ''}</div>` : ''}
  </div>`;
  $('#pdf').onclick = () => pdf(d);
  if ($('#rev')) $('#rev').onclick = () => reviewRequest(id);
  if ($('#send')) $('#send').onclick = () => { sendLink(id); setTimeout(() => { if ((location.hash.slice(1)) === 'v-' + id) { const keep = $('#layer').innerHTML; previewView(id); $('#layer').innerHTML = keep; rebindModal(); } }, 0); };
}
function rebindModal() { const l = $('#layer'); l.querySelectorAll('[data-close]').forEach(b => b.onclick = () => l.innerHTML = ''); const m = l.querySelector('.modal'); if (m) m.onclick = e => { if (e.target.classList.contains('modal')) l.innerHTML = ''; }; const cp = $('#cp'); if (cp) cp.onclick = () => navigator.clipboard.writeText($('#mt').value).then(() => toast('Copied'), () => $('#mt').select()); }

/* ---------- work orders ---------- */
const WO_ST = ['New','Scheduled','Started','Completed','Closed'];
const woWhen = w => w.sched ? fmtD(w.sched) + (w.time ? ' · ' + w.time : '') : 'Not scheduled';
function jobsCard() {
  const act = recs('wo').filter(w => ['Scheduled','Started'].includes(w.status)).sort((a, b) => (a.sched || '9').localeCompare(b.sched || '9'));
  const unsched = recs('wo').filter(w => w.status === 'New').length;
  if (!act.length && !unsched) return '';
  return `<div class="card sec" style="margin-bottom:18px"><div class="row"><h2>Upcoming jobs</h2><span class="sp"></span><a href="#workorders">All work orders</a></div>
   ${act.length ? `<table class="list sec"><tbody>${act.slice(0, 6).map(w => `<tr class="click" data-go="#${esc(w.id)}"><td><b>${esc(woWhen(w))}</b><div class="note">${esc(w.no)} · ${esc(w.title || '')}</div></td><td>${esc(custName(w.cust))}<div class="note">${esc(w.addr || '')}</div></td><td class="num"><span class="pill p-${esc(w.status)}">${esc(w.status)}</span></td></tr>`).join('')}</tbody></table>` : ''}
   ${unsched ? `<p class="note sec"><a href="#calendar" data-goto="calendar">${unsched} new work order${unsched > 1 ? 's' : ''} waiting to be scheduled →</a></p>` : ''}</div>`;
}
function newWorkOrder(estId) {
  const e = S.recs[estId]; if (!e) return; const id = 'w-' + uid();
  const lines = (e.items || []).concat(...approvedCOs(estId).map(c => (c.items || []).map(i => ({...i, desc: c.no + ': ' + (i.desc || i.cat)}))));
  const tasks = lines.filter(i => i.desc && i.cat !== 'Material').flatMap(i => { const ds = String(i.notes || '').split('\n').map(t => t.replace(/^[-•*]\s*/, '').trim()).filter(Boolean); return ds.length ? ds.map(t => ({text: i.desc + ' — ' + t, done: false})) : [{text: i.desc, done: false}]; });
  const mats = lines.filter(i => i.desc && i.cat === 'Material').map(i => i.desc + (num(i.qty) !== 1 ? ' × ' + num(i.qty) + ' ' + (i.unit || '') : '')).join('\n');
  put(id, {kind:'wo', no: nextNo('wo', 'WO-'), estId, cust: e.cust, title: e.title || '', addr: e.addr || (S.recs[e.cust] || {}).addr || '', status:'New', priority:'Standard', sched:'', time:'', crew:'', tasks, materials: mats, notes:'', created: today(), updated: new Date().toISOString()});
  put(estId, {...S.recs[estId], woId: id}); location.hash = id;
}
let wf = 'Active';
function workorders() {
  const all = recs('wo'), view = window.__woView || 'table', q = (window.__woQ || '').toLowerCase();
  const tabs = ['Active'].concat(WO_ST);
  let a = wf === 'Active' ? all.filter(w => w.status !== 'Closed') : wf === 'All' ? all : all.filter(w => w.status === wf);
  if (q) a = a.filter(w => [w.no, w.title, custName(w.cust), w.addr, w.crew].join(' ').toLowerCase().includes(q));
  a = a.sort(sortCmp('wo'));
  const cols = WO_ST.slice(0, 4);
  const prog = w => { const t = w.tasks || [], d = t.filter(x => x.done).length; return t.length ? `<div class="wo-prog"><div class="bar"><i style="width:${Math.round(d / t.length * 100)}%"></i></div><span>${d}/${t.length}</span></div>` : '<span class="note">—</span>'; };
  const table = `<div class="card sec wo-table"><table class="list"><thead><tr><th>Work order</th><th>Customer</th><th class="hm">Address</th><th>Scheduled</th><th class="hm">Crew</th><th class="hm">Tasks</th><th>Status</th></tr></thead><tbody>
    ${a.map(w => { const c = S.recs[w.cust] || {}; return `<tr class="click" data-go="#${esc(w.id)}"><td><b>${esc(w.no)}</b><div class="note">${esc(w.title || '')}</div></td>
      <td><b>${esc(custName(w.cust) || '—')}</b>${c.phone ? `<div class="note">${esc(c.phone)}</div>` : ''}</td><td class="hm">${esc(w.addr || c.addr || '')}</td>
      <td>${w.sched ? `<b>${esc(fmtD(w.sched))}</b>${w.time ? `<div class="note">${esc(w.time)}</div>` : ''}` : '<span class="note">Not scheduled</span>'}</td>
      <td class="hm">${esc(w.crew || '—')}</td><td class="hm">${prog(w)}</td>
      <td><span class="pill p-${esc(w.status)}">${esc(w.status)}</span>${w.priority && w.priority !== 'Standard' ? ` <span class="pill p-${esc(w.priority)}">${esc(w.priority)}</span>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="7" class="empty">No work orders here.</td></tr>'}</tbody></table></div>`;
  const board = `<div class="wo-cols sec">${cols.map(c => `<div><h3>${c} <span class="note">${a.filter(w => w.status === c).length}</span></h3>${a.filter(w => w.status === c).map(w => `<div class="wo-card wc-${esc(w.status)}" data-go="#${esc(w.id)}"><b>${esc(custName(w.cust) || '—')}</b>${w.priority && w.priority !== 'Standard' ? ` <span class="pill p-${esc(w.priority)}">${esc(w.priority)}</span>` : ''}<div class="note">${esc(w.no)} · ${esc(w.title || '')}</div><div class="note">${esc(woWhen(w))}${w.crew ? ' · ' + esc(w.crew) : ''}</div>${(w.tasks || []).length ? `<div class="note">${(w.tasks || []).filter(t => t.done).length}/${w.tasks.length} tasks done</div>` : ''}</div>`).join('') || '<p class="note">None</p>'}</div>`).join('')}</div>`;
  $('#app').innerHTML = `<div class="row"><h1>Work orders</h1><span class="sp"></span><div class="seg">${[['table','Table'],['board','Board']].map(([k, l]) => `<button class="${view === k ? 'on' : ''}" data-view="${k}">${l}</button>`).join('')}</div></div>
  <div class="row sec"><div class="chips">${tabs.concat('All').map(t => `<button class="chip ${t === wf ? 'on' : ''}" data-wf="${t}">${t} <span style="opacity:.7">${t === 'Active' ? all.filter(w => w.status !== 'Closed').length : t === 'All' ? all.length : all.filter(w => w.status === t).length}</span></button>`).join('')}</div><span class="sp"></span>${sortSel('wo')}<input id="woq" placeholder="Search customer, job, address…" value="${esc(window.__woQ || '')}" style="max-width:280px"></div>
  ${!all.length ? `<div class="card sec empty">No work orders yet. Open an approved estimate and tap <b>Create work order</b>.</div>` : view === 'board' && wf === 'Active' ? board : table}`;
  bindRows(); bindSort(workorders); document.querySelectorAll('[data-wf]').forEach(b => b.onclick = () => { wf = b.dataset.wf; workorders(); });
  document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => { window.__woView = b.dataset.view; if (b.dataset.view === 'board') wf = 'Active'; workorders(); });
  const qi = $('#woq'); qi.oninput = () => { clearTimeout(qi.t); qi.t = setTimeout(() => { window.__woQ = qi.value; workorders(); const n = $('#woq'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
}
function woEditor(h) {
  const r = S.recs[h]; if (!r) { location.hash = 'workorders'; return; }
  if (!draft || draft.id !== h) draft = {...JSON.parse(JSON.stringify(r)), id: h};
  const w = draft, cu = S.recs[w.cust] || {}, est = S.recs[w.estId] || {};
  const inv = est.invoiceId && S.recs[est.invoiceId];
  const maps = w.addr ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(w.addr) : '';
  $('#app').innerHTML = `<div class="row"><a class="btn ghost" href="#workorders">← Work orders</a><span class="sp"></span><span class="note" id="sv">Saved</span></div>
  <div class="row sec"><h1>${esc(w.no)}</h1>${w.estId && est.no ? `<a class="pill" href="#${esc(w.estId)}">From ${esc(est.no)}</a>` : ''}${inv ? `<a class="pill p-Approved" href="#${esc(est.invoiceId)}">Invoiced · ${esc(inv.no)}</a>` : ''}</div>
  <div class="ed sec"><div>
   <div class="card"><h2>${esc(cu.name || '—')}</h2><p class="note">${esc(w.title || '')}</p>
    <div class="row sec">${cu.phone ? `<a class="btn" href="tel:${esc(cu.phone.replace(/[^0-9+]/g, ''))}">Call ${esc(cu.phone)}</a><a class="btn" href="sms:${esc(cu.phone.replace(/[^0-9+]/g, ''))}">Text</a>` : ''}${maps ? `<a class="btn" href="${esc(maps)}" target="_blank" rel="noopener">Directions</a>` : ''}</div>
    <div class="grid2 sec"><div><label for="w_addr">Job address</label><input id="w_addr" data-w="addr" value="${esc(w.addr)}"></div><div><label for="w_title">Job</label><input id="w_title" data-w="title" value="${esc(w.title)}"></div></div>
   </div>
   <div class="card sec"><div class="row"><h2>Tasks</h2><span class="sp"></span><span class="note" id="tcount"></span></div><div id="tasks" class="sec"></div><button class="btn sm sec" id="addT">+ Task</button></div>
   ${w.estId && S.recs[w.estId] ? (() => { const cs = cosFor(w.estId); return `<div class="card sec"><div class="row"><h2>Change orders</h2><span class="sp"></span><button class="btn sm dark" id="woCO">+ Change order</button></div>
    ${w.coNew ? `<div class="banner sec">Approved by the customer: <b>${esc(w.coNew)}</b>. Its work was added to the tasks above. <button class="btn ghost sm" id="coOk">OK</button></div>` : ''}
    ${cs.length ? `<table class="list sec"><tbody>${cs.map(c => `<tr class="click" data-go="#${esc(c.id)}"><td><b>${esc(c.no)}</b><div class="note">${esc(c.title || 'Untitled change')}</div></td><td><span class="pill p-${esc(c.status)}">${esc(c.status === 'Sent' ? 'Waiting on customer' : c.status)}</span></td><td class="num">${money(calc(c).total)}</td></tr>`).join('')}</tbody></table>
      <div class="sec" style="max-width:360px;margin-left:auto"><div class="tl"><span>Original estimate</span><span>${money(calc(est).total)}</span></div><div class="tl"><span>Approved changes</span><span>${money(approvedCOs(w.estId).reduce((a, c) => a + calc(c).total, 0))}</span></div><div class="tl b"><span>Revised contract</span><span>${money(revisedTotal(w.estId))}</span></div></div>`
    : '<p class="note sec">Something changed on the job? Add a change order, preview it and send it to the customer to sign. Once they approve, its work is added to this work order\'s tasks.</p>'}</div>`; })() : ''}
   ${est && (est.photos || []).length ? `<div class="card sec"><div class="row"><h2>Job photos</h2><span class="sp"></span><a href="#${esc(w.estId)}">From ${esc(est.no)}</a></div><div class="ph-grid ph-view sec">${photoGrid(est.photos, false)}</div></div>` : ''}
   <div class="card sec"><div class="grid2"><div><label for="w_mat">Materials to bring / order</label><textarea id="w_mat" data-w="materials" style="min-height:110px">${esc(w.materials || '')}</textarea></div><div><label for="w_notes">Notes for the crew (gate code, pets, parking…)</label><textarea id="w_notes" data-w="notes" style="min-height:110px">${esc(w.notes || '')}</textarea></div></div></div>
  </div>
  <div class="rail"><div class="card">
   <label>Status</label><div class="status" style="flex-wrap:wrap">${WO_ST.map(s => `<button data-ws="${s}" class="${w.status === s ? 'on' : ''}" style="min-width:33%">${s}</button>`).join('')}</div>
   <div class="grid2 sec"><div><label for="w_sched">Scheduled date</label><input type="date" id="w_sched" data-w="sched" value="${esc(w.sched)}"></div><div><label for="w_time">Arrival time</label><input id="w_time" data-w="time" value="${esc(w.time)}" placeholder="8–10 am"></div>
    <div><label for="w_crew">Crew / assigned to</label><input id="w_crew" data-w="crew" value="${esc(w.crew)}" placeholder="Oleg, Kostya"></div><div><label for="w_pr">Priority</label><select id="w_pr" data-w="priority">${['Standard','High','Urgent'].map(p => `<option ${w.priority === p ? 'selected' : ''}>${p}</option>`).join('')}</select></div></div>
   ${w.started ? `<p class="note sec">Started ${esc(fmtD(w.started))}</p>` : ''}${w.completed ? `<p class="note">Completed ${esc(fmtD(w.completed))}</p>` : ''}
   <div class="sec" style="display:grid;gap:8px">
    <button class="btn pri" id="pdf">Work order PDF (no prices)</button>
    ${w.estId && S.recs[w.estId] ? `<a class="btn" href="#j-${esc(w.estId)}">Job costs &amp; to-dos</a>` : ''}
    ${w.estId && S.recs[w.estId] ? (inv ? `<a class="btn" href="#${esc(est.invoiceId)}">Open invoice ${esc(inv.no)}</a>` : `<button class="btn dark" id="winv">${w.status === 'Completed' ? 'Create invoice' : 'Create invoice now'}</button>`) : ''}
    <button class="btn ghost" id="del" style="color:var(--bad)">Delete work order</button>
   </div></div></div></div>`;
  const ch = () => { dirty = true; $('#sv').textContent = 'Saving…'; clearTimeout(saveT); saveT = setTimeout(flush, 800); };
  const drawTasks = () => { const t = w.tasks || [];
    $('#tasks').innerHTML = t.length ? t.map((x, i) => `<div class="task ${x.done ? 'done' : ''}"><input type="checkbox" data-td="${i}" ${x.done ? 'checked' : ''} aria-label="Done"><div style="flex:1"><textarea class="tx" data-tt="${i}" rows="1" style="min-height:40px">${esc(x.text)}</textarea></div><button class="btn ghost sm" data-tr="${i}" aria-label="Remove task">✕</button></div>`).join('') : '<p class="note">No tasks yet.</p>';
    $('#tcount').textContent = t.length ? t.filter(x => x.done).length + ' of ' + t.length + ' done' : '';
    document.querySelectorAll('[data-td]').forEach(c => c.onchange = () => { t[c.dataset.td].done = c.checked; c.closest('.task').classList.toggle('done', c.checked); $('#tcount').textContent = t.filter(x => x.done).length + ' of ' + t.length + ' done'; ch(); });
    document.querySelectorAll('[data-tt]').forEach(c => { c.style.height = 'auto'; c.style.height = Math.max(40, c.scrollHeight + 2) + 'px'; c.oninput = () => { t[c.dataset.tt].text = c.value; c.style.height = 'auto'; c.style.height = c.scrollHeight + 2 + 'px'; ch(); }; });
    document.querySelectorAll('[data-tr]').forEach(b => b.onclick = () => { t.splice(+b.dataset.tr, 1); drawTasks(); ch(); }); };
  drawTasks(); loadLibs().catch(() => { libs = null; });
  $('#addT').onclick = () => { w.tasks = w.tasks || []; w.tasks.push({text:'', done:false}); drawTasks(); ch(); const all = document.querySelectorAll('[data-tt]'); all[all.length - 1].focus(); };
  document.querySelectorAll('[data-w]').forEach(i => i[i.tagName === 'SELECT' ? 'onchange' : 'oninput'] = () => { w[i.dataset.w] = i.value; if (['sched','time','crew'].includes(i.dataset.w) && typeof gSyncSoon === 'function') setTimeout(() => gSyncSoon(h), 300); if (i.dataset.w === 'sched' && i.value && w.status === 'New') { w.status = 'Scheduled'; flush(); woEditor(h); return; } ch(); });
  document.querySelectorAll('[data-ws]').forEach(b => b.onclick = () => { w.status = b.dataset.ws; if (w.status === 'Started' && !w.started) w.started = today(); if (w.status === 'Completed' && !w.completed) w.completed = today(); flush(); woEditor(h); });
  $('#pdf').onclick = () => woPdf(w);
  if ($('#woCO')) $('#woCO').onclick = () => { flush(); draft = null; newChangeOrder(w.estId, h); };
  if ($('#coOk')) $('#coOk').onclick = () => { w.coNew = ''; flush(); woEditor(h); };
  bindRows();
  if ($('#winv')) $('#winv').onclick = () => { flush(); draft = null; const id = convertToInvoice(w.estId); location.hash = id; };
  $('#del').onclick = () => ask(`Delete ${w.no}? This can’t be undone.`, () => { clearTimeout(saveT); dirty = false; draft = null; if (est.woId === h) put(w.estId, {...S.recs[w.estId], woId: ''}); put(h, null); location.hash = 'workorders'; });
}
async function woPdf(w) {
  flush(); const btn = $('#pdf'), label = btn.textContent; btn.disabled = true; btn.textContent = 'Preparing PDF…';
  try {
    await loadLibs(); const {jsPDF} = window.jspdf; const doc = new jsPDF({unit:'pt', format:'letter', compress:true});
    const s = set(), W = 612, M = 40, cu = S.recs[w.cust] || {};
    let x = M, lh = 0;
    if (s.logo) { try { const ip = doc.getImageProperties(s.logo); lh = 52; let lw = lh * ip.width / ip.height; if (lw > 130) { lw = 130; lh = lw * ip.height / ip.width; } doc.addImage(s.logo, 'JPEG', M, 26, lw, lh, undefined, 'FAST'); x = M + lw + 16; } catch (e) { lh = 0; } }
    doc.setTextColor(31, 58, 95); doc.setFont('helvetica', 'bold'); doc.setFontSize(lh ? 12 : 18); doc.text(s.company || '', x, lh ? 40 : 46);
    doc.setTextColor(70); doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.text([s.phone, s.email].filter(Boolean).join('  ·  '), x, lh ? 54 : 62);
    doc.setTextColor(31, 58, 95); doc.setFont('helvetica', 'bold'); doc.setFontSize(22); doc.text('WORK ORDER', W - M, 44, {align:'right'});
    doc.setTextColor(70); doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.text([w.no || '', w.priority && w.priority !== 'Standard' ? 'Priority: ' + w.priority : ''].filter(Boolean), W - M, 60, {align:'right'});
    doc.setDrawColor(31, 58, 95); doc.setLineWidth(2); doc.line(M, 92, W - M, 92); doc.setLineWidth(1);
    let y = 116; doc.setFontSize(8); doc.setTextColor(110); doc.text('CUSTOMER', M, y); doc.text('JOB SITE', 230, y); doc.text('SCHEDULE', 430, y);
    doc.setTextColor(20); doc.setFontSize(10);
    doc.text([cu.name, cu.phone].filter(Boolean).length ? [cu.name, cu.phone].filter(Boolean) : ['—'], M, y + 15);
    doc.text(doc.splitTextToSize([w.addr, w.title].filter(Boolean).join('\n') || '—', 185), 230, y + 15);
    doc.text([w.sched ? fmtD(w.sched) : 'Not scheduled', w.time, w.crew ? 'Crew: ' + w.crew : ''].filter(Boolean), 430, y + 15);
    y += 70;
    const head = t => { if (y > 700) { doc.addPage(); y = 60; } doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(31, 58, 95); doc.text(t, M, y); y += 16; doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(20); };
    head('TASKS');
    (w.tasks || []).forEach(t => { const ls = doc.splitTextToSize(t.text || '', W - 2 * M - 22); if (y + ls.length * 13 > 750) { doc.addPage(); y = 60; } doc.setDrawColor(90); doc.rect(M, y - 9, 10, 10); if (t.done) { doc.line(M + 2, y - 4, M + 4.5, y - 1); doc.line(M + 4.5, y - 1, M + 9, y - 8); } doc.text(ls, M + 20, y); y += ls.length * 13 + 6; });
    if (!(w.tasks || []).length) { doc.text('—', M, y); y += 16; }
    const para = (h2, t) => { if (!t) return; y += 8; head(h2); const ls = doc.splitTextToSize(t, W - 2 * M); if (y + ls.length * 13 > 760) { doc.addPage(); y = 60; } doc.text(ls, M, y); y += ls.length * 13; };
    para('MATERIALS', w.materials); para('NOTES FOR THE CREW', w.notes);
    if (y > 650) { doc.addPage(); y = 60; } y += 40; doc.setFontSize(9.5); doc.text('Work completed to my satisfaction:', M, y); y += 36;
    doc.setDrawColor(120); doc.line(M, y, M + 280, y); doc.line(M + 320, y, W - M, y); doc.setFontSize(8); doc.setTextColor(110); doc.text('Customer signature', M, y + 12); doc.text('Date', M + 320, y + 12);
    const pages = doc.getNumberOfPages(); for (let i = 1; i <= pages; i++) { doc.setPage(i); doc.setFontSize(8); doc.setTextColor(140); doc.text(`${s.company} · ${w.no} · Page ${i} of ${pages}`, W / 2, 780, {align:'center'}); }
    const name = `${w.no} ${custName(w.cust) || ''}`.trim().replace(/[^\w\- ]+/g, '') + '.pdf';
    const blob = doc.output('blob'), file = new File([blob], name, {type:'application/pdf'}), url = URL.createObjectURL(blob);
    if (matchMedia('(pointer:coarse)').matches) {
      modal(`<h2>${esc(w.no)} PDF is ready</h2><div style="display:grid;gap:8px" class="sec">${navigator.canShare && navigator.canShare({files:[file]}) ? '<button class="btn pri" id="shr">Share / save PDF</button>' : ''}<a class="btn" href="${url}" target="_blank" rel="noopener">Open PDF</a><button class="btn ghost" data-close>Close</button></div>`);
      const sh = $('#shr'); if (sh) sh.onclick = () => navigator.share({files:[file], title: name}).catch(() => {});
    } else { const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); }
  } catch (e) { toast('Could not make the PDF — check your connection and try again'); }
  finally { const b = $('#pdf'); if (b) { b.disabled = false; b.textContent = label; } }
}

/* ---------- editor ---------- */
function newEstimate(cust) {
  const s = set(), id = 'e-' + uid();
  put(id, applyPlan({kind:'est', no: nextNo('est', 'EST-'), cust: cust || '', title:'', addr: cust ? (S.recs[cust]?.addr || '') : '', date: today(), valid: addDays(today(), num(s.validDays) || 30), status:'Draft',
    items:[{cat:'Labor', desc:'', qty:1, unit:'job', rate:0}, {cat:'Material', desc:'', qty:1, unit:'ea', rate:0}], markup: s.markup, markupOn: s.markupOn || 'mat', laborMarkup: s.laborMarkup, tax: 0, taxMatOnly: false, deposit: s.deposit, discount:0, terms: s.terms, notes:'', created: today(), updated: new Date().toISOString()}, s.payPlan || 'custom', s));
  location.hash = id;
}
function editor(h) {
  const r = S.recs[h]; if (!r) { location.hash = h.startsWith('i-') ? 'invoices' : 'estimates'; return; }
  if (!draft || draft.id !== h) draft = {...JSON.parse(JSON.stringify(r)), id: h};
  const d = draft, inv = d.kind === 'inv', co = d.kind === 'co', par = co ? (S.recs[d.estId] || {}) : null, cs = recs('cust').sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  const back = co ? (d.fromWo && S.recs[d.fromWo] ? `<a class="btn ghost" href="#${esc(d.fromWo)}">← ${esc(S.recs[d.fromWo].no || 'Work order')}</a>` : `<a class="btn ghost" href="#${esc(d.estId)}">← ${esc(par.no || 'Estimate')}</a>`) : `<a class="btn ghost" href="#${inv ? 'invoices' : 'estimates'}">← ${inv ? 'Invoices' : 'Estimates'}</a>`;
  const myCOs = !inv && !co ? cosFor(h) : [], invEst = inv && d.estId ? d.estId : null;
  const unbilled = invEst ? approvedCOs(invEst).filter(c => !c.invoiceId) : [];
  $('#app').innerHTML = `<div class="row">${back}<span class="sp"></span><span class="note" id="sv">Saved</span>${!inv ? `<button class="btn" id="calcTop" title="Price a job by size and add the line items here">🧮 Estimator</button>` : ''}${!inv && !co ? `<button class="btn" id="planTop" title="Sketch the floor plan and see it in 3D">📐 Plan</button>` : ''}<button class="btn pri" id="pvTop" title="See it exactly as your customer will">👁 Preview</button></div>
  <div class="row sec"><h1>${esc(d.no)}</h1>${d.viewedAt && (inv || d.status === 'Sent') ? `<span class="pill p-Sent" title="${esc(new Date(d.viewedAt).toLocaleString())}">Viewed ${esc(fmtD(String(d.viewedAt).slice(0, 10)))}</span>` : ''}${inv ? `<span class="pill p-${invStatus(d)}" id="ist">${invStatus(d)}</span>` : ''}${d.invoiceId ? `<a class="pill p-Approved" href="#${esc(d.invoiceId)}">Invoiced · open invoice</a>` : ''}${!d.invoiceId && d.billedInMarkate ? '<span class="pill p-Approved">Invoiced in Markate</span>' : ''}${d.markate ? '<span class="pill" title="Imported from Markate">From Markate</span>' : ''}${d.estId && S.recs[d.estId] ? `<a class="pill" href="#${esc(d.estId)}">${co ? 'Change order for' : 'From'} ${esc(S.recs[d.estId].no)}</a>` : ''}${co && d.invoiceId && S.recs[d.invoiceId] ? `<a class="pill p-Approved" href="#${esc(d.invoiceId)}">Billed on ${esc(S.recs[d.invoiceId].no)}</a>` : ''}</div>
  ${unbilled.length ? `<div class="banner sec"><b>${unbilled.length} approved change order${unbilled.length > 1 ? 's' : ''} not on this invoice yet</b> (${unbilled.map(c => esc(c.no)).join(', ')}, ${money(unbilled.reduce((a, c) => a + calc(c).total, 0))}). <button class="btn sm dark" id="addCO" style="margin-left:8px">Add to invoice</button></div>` : ''}
  ${!inv && d.respondedAt ? `<div class="banner signed sec" style="${d.status === 'Approved' ? 'border-color:var(--ok);background:color-mix(in srgb,var(--ok) 12%,var(--pad))' : ''}"><b>${esc(d.status)} online</b> by ${esc(d.signedBy || 'customer')} on ${esc(fmtD(d.respondedAt))}${d.customerMessage ? `<div>“${esc(d.customerMessage)}”</div>` : ''}${d.signature ? `<div><img src="${esc(d.signature)}" alt="Customer signature"></div>` : ''}</div>` : ''}
  <div class="ed sec"><div class="ed-main">
   ${co ? `<div class="card"><div class="grid2">
     <div><label>Customer · job</label><div style="padding:10px 0"><b>${esc(custName(d.cust) || '—')}</b> · ${esc(par.title || par.no || '')}</div></div>
     <div><label for="f_date">Date</label><input type="date" id="f_date" data-f="date" value="${esc(d.date)}"></div>
     <div><label for="f_title">What’s changing</label><input id="f_title" data-f="title" value="${esc(d.title)}" placeholder="Replace rotted subfloor under tub"></div>
     <div><label for="f_days">Schedule impact (days, 0 if none)</label><input id="f_days" data-f="days" inputmode="numeric" value="${esc(d.days)}" placeholder="2"></div>
    </div><div class="sec"><label for="f_reason">Reason for the change (printed)</label><textarea id="f_reason" data-f="reason" placeholder="Found water damage under the old tub once it was removed.">${esc(d.reason)}</textarea></div></div>` : `<div class="card"><div class="grid2">
     <div><label for="f_cust">Customer</label><select id="f_cust"><option value="">Choose a customer…</option>${cs.map(c => `<option value="${esc(c.id)}" ${c.id === d.cust ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}<option value="__new">+ New customer…</option></select></div>
     <div><label for="f_title">Job / scope title</label><input id="f_title" data-f="title" value="${esc(d.title)}" placeholder="Master bathroom remodel"></div>
     <div><label for="f_addr">Job address</label><input id="f_addr" data-f="addr" value="${esc(d.addr)}"></div>
     <div class="grid2"><div><label for="f_date">${inv ? 'Invoice date' : 'Date'}</label><input type="date" id="f_date" data-f="date" value="${esc(d.date)}"></div>
     <div><label for="f_v">${inv ? 'Due date' : 'Valid until'}</label><input type="date" id="f_v" data-f="${inv ? 'due' : 'valid'}" value="${esc(inv ? d.due : d.valid)}"></div></div>
    </div>
    <div id="newc" class="grid2 sec" hidden><div><label for="n_name">New customer name</label><input id="n_name"></div><div><label for="n_phone">Phone</label><input id="n_phone" type="tel"></div><div><label for="n_email">Email</label><input id="n_email" type="email"></div><div><label for="n_addr">Address</label><input id="n_addr"></div><div><label for="n_src">How they found you</label><select id="n_src">${srcOpts('')}</select></div><div style="align-self:end"><button class="btn dark" id="n_save">Add customer</button></div></div>
   </div>`}
   <div class="card sec sec-card sec-lab"><div class="row"><h2>${co ? 'Change — ' : ''}Labor &amp; services</h2><span class="sp"></span><button class="btn sm" data-add="Labor">+ Labor</button><button class="btn sm" data-add="Other">+ Other service</button></div>
    <table class="items sec"><thead><tr><th>Description</th><th>Type</th><th>Qty</th><th>Unit</th><th>Rate</th><th class="num">Amount</th><th></th></tr></thead><tbody id="rowsS"></tbody></table>
    <div class="sub-row"><span>Labor &amp; services subtotal</span><span id="subS"></span></div><p class="note" id="mkNoteS" style="text-align:right"></p></div>
   <div class="card sec sec-card sec-mat"><div class="row"><h2>${co ? 'Change — ' : ''}Materials</h2><span class="sp"></span><button class="btn sm" data-add="Material">+ Material</button></div>
    <table class="items sec"><thead><tr><th>Description</th><th>Type</th><th>Qty</th><th>Unit</th><th>Your cost</th><th class="num">Amount</th><th></th></tr></thead><tbody id="rowsM"></tbody></table>
    <div class="sub-row"><span>Materials subtotal</span><span id="subM"></span></div><p class="note" id="mkNote" style="text-align:right"></p></div>
   <div class="card sec photos-card"><div class="row"><h2>Photos</h2><span class="sp"></span><label class="btn sm pri" for="ph_in">+ Add photos</label><input type="file" id="ph_in" accept="image/*" multiple hidden></div>
    <p class="note">Photos are <b>just for you</b> (and your crew on the work order). Customers never see them unless you tick <b>Show customer</b> on a photo.</p><div id="phGrid" class="ph-grid"></div></div>
   <div class="card sec after-rail">${!inv && !co ? `<div class="sec" style="margin-top:0"><label for="f_plan">Terms &amp; payment schedule</label><select id="f_plan">${[...Object.entries(PLANS()).map(([k, p]) => [k, p.label]), ['custom', 'Custom — my own terms']].map(([k, l]) => `<option value="${esc(k)}" ${(d.payPlan || 'custom') === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
    ${MRR.schedule(d).length ? `<div class="note" style="margin-top:6px">${MRR.schedule(d).map(([l, p, a]) => `${esc(l)}: <b>${p}%</b> (${money(a)})`).join(' · ')}</div>` : ''}</div>` : ''}<div class="grid2"><div><label for="f_terms">Terms (printed)</label><textarea id="f_terms" data-f="terms">${esc(d.terms)}</textarea></div><div><label for="f_notes">Notes to customer (printed)</label><textarea id="f_notes" data-f="notes">${esc(d.notes)}</textarea></div></div></div>
   ${!inv && !co && (d.status === 'Approved' || myCOs.length) ? `<div class="card sec after-rail"><div class="row"><h2>Change orders</h2><span class="sp"></span>${d.status === 'Approved' ? '<button class="btn sm dark" id="newCO">+ Change order</button>' : ''}</div>
    ${myCOs.length ? `<table class="list sec"><tbody>${myCOs.map(c => `<tr class="click" data-go="#${esc(c.id)}"><td><b>${esc(c.no)}</b><div class="note">${esc(c.title || '')}</div></td><td><span class="pill p-${esc(c.status)}">${esc(c.status)}</span></td><td class="num">${money(calc(c).total)}</td></tr>`).join('')}</tbody></table>
    <div class="sec" style="max-width:360px;margin-left:auto"><div class="tl"><span>Original estimate</span><span>${money(calc(d).total)}</span></div><div class="tl"><span>Approved changes</span><span>${money(approvedCOs(h).reduce((a, c) => a + calc(c).total, 0))}</span></div><div class="tl b"><span>Revised contract</span><span>${money(revisedTotal(h))}</span></div></div>`
    : `<p class="note sec">Something different on the job? Add a change order — the customer approves and signs it just like an estimate.</p>`}</div>` : ''}
   ${inv ? `<div class="card sec after-rail"><div class="row"><h2>Payments</h2><span class="sp"></span><button class="btn sm dark" id="addPay">+ Record payment</button></div><table class="sec"><tbody id="pays"></tbody></table></div>` : ''}
  </div>
  <div class="rail"><div class="card">
   <div class="note">${inv ? 'Balance due' : co ? 'Change amount' : 'Estimate total'}</div><div class="total" id="big"></div>
   <div id="tot" class="sec"></div>
   <div class="grid2 sec">
    <div style="grid-column:1/-1"><label>Apply markup to</label><div class="status" id="mkOn">${[['mat','Materials only'],['both','Labor &amp; materials']].map(([v, l]) => `<button data-mo="${v}" class="${(d.markupOn || 'mat') === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    <div><label for="f_mk">Material markup %</label><input id="f_mk" data-f="markup" inputmode="decimal" value="${esc(d.markup)}"></div>
    ${d.markupOn === 'both' ? `<div><label for="f_lmk">Labor markup %</label><input id="f_lmk" data-f="laborMarkup" inputmode="decimal" value="${esc(d.laborMarkup === undefined || d.laborMarkup === '' ? d.markup : d.laborMarkup)}"></div>` : ''}
    <div><label for="f_disc">Discount $</label><input id="f_disc" data-f="discount" inputmode="decimal" value="${esc(d.discount)}"></div>
    ${co ? '' : `<div><label for="f_dep">Deposit %</label><input id="f_dep" data-f="deposit" inputmode="decimal" value="${esc(d.deposit)}"></div>`}
   </div>
   ${inv ? '' : `<div class="sec"><label>Status</label><div class="status">${['Draft','Sent','Approved','Declined'].map(s => `<button data-st="${s}" class="${d.status === s ? 'on' : ''}">${s}</button>`).join('')}</div></div>`}
   <div class="sec" style="display:grid;gap:8px">
    ${inv ? `<button class="btn pri" id="link">${d.sent ? 'Preview &amp; resend invoice' : 'Preview &amp; send invoice'}</button>` : !['Draft','Sent'].includes(d.status) ? '' : `<button class="btn pri" id="link">${d.token ? 'Preview &amp; resend' : 'Preview &amp; send'}</button>`}
    <button class="btn ${!inv && !['Draft','Sent'].includes(d.status) ? 'pri' : ''}" id="pv">Preview</button>
    ${!inv && d.status === 'Draft' ? '<button class="btn" id="svd">Save draft</button>' : ''}
    <button class="btn" id="pdf">Download PDF</button>
    ${(!inv && !co && d.status === 'Approved') || (inv && d.estId && S.recs[d.estId]) ? `<a class="btn" href="#j-${esc(inv ? d.estId : h)}">Job costs &amp; to-dos</a>` : ''}
    ${!inv && !co && d.status === 'Approved' ? `<button class="btn dark" id="mkWO">${recs('wo').some(w => w.estId === h) ? 'Open work order' : 'Create work order'}</button>` : ''}
    ${!inv && !co && d.status === 'Approved' && !d.invoiceId ? '<button class="btn dark" id="conv">Convert to invoice</button>' : ''}
    ${inv ? '<button class="btn" id="msg">Copy payment reminder</button>' : co ? '' : '<button class="btn" id="dup">Duplicate</button>'}
    <button class="btn ghost" id="del" style="color:var(--bad)">Delete ${inv ? 'invoice' : co ? 'change order' : 'estimate'}</button>
   </div>
   <p class="note">${co ? 'Use a negative amount for credits (work removed). ' : ''}Markup is built into the prices the customer sees — they see one price per line, never the markup.</p>
  </div></div></div>`;
  drawRows(); drawTot(); if (inv) drawPays(); loadLibs().catch(() => { libs = null; });
  const ch = () => { dirty = true; $('#sv').textContent = 'Saving…'; drawTot(); clearTimeout(saveT); saveT = setTimeout(flush, 800); };
  document.querySelectorAll('[data-f]').forEach(i => i.oninput = () => { d[i.dataset.f] = i.value; if (i.dataset.f === 'deposit' && d.paySteps) { d.paySteps = null; d.payPlan = 'custom'; if ($('#f_plan')) $('#f_plan').value = 'custom'; } ch(); });
  if ($('#f_plan')) $('#f_plan').onchange = e => { const k = e.target.value;
    const go = () => { applyPlan(d, k); flush(); editor(h); toast(k === 'custom' ? 'Switched to your own terms' : 'Terms set to ' + k + ' payment schedule'); };
    if (k !== 'custom' && d.terms && d.terms.trim() && !PLANS()[d.payPlan]) ask('Replace the terms on this estimate with the ' + k + ' terms and conditions?', go, () => { e.target.value = d.payPlan || 'custom'; }, 'Replace terms'); else go(); };
  document.querySelectorAll('[data-mo]').forEach(b => b.onclick = () => { d.markupOn = b.dataset.mo; if (d.markupOn === 'both' && (d.laborMarkup === undefined || d.laborMarkup === '')) d.laborMarkup = d.markup; flush(); editor(h); });
  if ($('#f_cust')) $('#f_cust').onchange = e => { if (e.target.value === '__new') { $('#newc').hidden = false; $('#n_name').focus(); return; } $('#newc').hidden = true; d.cust = e.target.value; if (!d.addr && S.recs[d.cust]?.addr) { d.addr = S.recs[d.cust].addr; $('#f_addr').value = d.addr; } ch(); };
  if ($('#n_save')) $('#n_save').onclick = () => { const n = $('#n_name').value.trim(); if (!n) { $('#n_name').focus(); return; } const id = 'c-' + uid();
    put(id, {kind:'cust', name: n, phone: $('#n_phone').value, email: $('#n_email').value, addr: $('#n_addr').value, source: $('#n_src').value, created: today()});
    d.cust = id; if (!d.addr) d.addr = $('#n_addr').value; flush(); editor(h); };
  document.querySelectorAll('[data-add]').forEach(b => b.onclick = () => { d.items.push({cat: b.dataset.add, desc:'', qty:1, unit: b.dataset.add === 'Labor' ? 'hr' : 'ea', rate:0}); drawRows(); ch(); const ins = document.querySelectorAll((b.dataset.add === 'Material' ? '#rowsM' : '#rowsS') + ' .d textarea.desc'); if (ins.length) ins[ins.length - 1].focus(); });
  document.querySelectorAll('[data-st]').forEach(b => b.onclick = () => { d.status = b.dataset.st; if (d.status === 'Approved' && !d.approved) d.approved = today(); if (d.status === 'Sent' && !d.sent) d.sent = today(); flush(); editor(h); });
  $('#pdf').onclick = () => pdf(d);
  bindRows();
  if ($('#newCO')) $('#newCO').onclick = () => { flush(); newChangeOrder(h); };
  if ($('#addCO')) $('#addCO').onclick = () => { d.items = d.items.concat(coLines(unbilled, d)); unbilled.forEach(c => put(c.id, {...S.recs[c.id], invoiceId: h})); flush(); toast('Change orders added to ' + d.no); editor(h); };
  if ($('#link')) $('#link').onclick = () => { if (!d.cust) { toast('Choose a customer first'); return; } flush(); location.hash = 'v-' + h; };
  $('#pv').onclick = () => { flush(); location.hash = 'v-' + h; };
  $('#pvTop').onclick = () => { flush(); location.hash = 'v-' + h; };
  if ($('#calcTop')) $('#calcTop').onclick = () => { flush(); draft = null; location.hash = 'calc-' + h; };
  if ($('#planTop')) $('#planTop').onclick = () => { flush(); const pl = recs('plan').filter(p => p.estId === h).sort((a, b) => (b.updated || '').localeCompare(a.updated || ''))[0];
    if (pl && window.MTPlans) MTPlans.openProject(h); else if (window.MTPlans) MTPlans.newPlanModal({name: 'Existing layout', cust: d.cust, estId: h}); };
  photoEditor(d, h, ch);
  if ($('#svd')) $('#svd').onclick = () => { flush(); toast('Draft saved — nothing was sent'); };
  if ($('#msg')) $('#msg').onclick = () => { const c = calc(d), s = set(), nm = (custName(d.cust) || '').split(' ')[0];
    const t = `Hi ${nm || 'there'}, this is ${s.company}. A friendly reminder that invoice ${d.no}${d.title ? ' for ' + d.title : ''} has a balance of ${money(c.bal)}${d.due ? ', due ' + fmtD(d.due) : ''}. ${s.payInfo || ''} Thank you!`.replace(/\s+/g, ' ').trim();
    navigator.clipboard.writeText(t).then(() => toast('Reminder copied — paste it into a text or email'), () => modal(`<h2>Copy this message</h2><textarea style="min-height:140px" readonly>${esc(t)}</textarea><div class="row sec"><span class="sp"></span><button class="btn" data-close>Close</button></div>`)); };
  if ($('#conv')) $('#conv').onclick = () => { flush(); draft = null; const id = convertToInvoice(h); location.hash = id; };
  if ($('#mkWO')) $('#mkWO').onclick = () => { flush(); const ex = recs('wo').find(w => w.estId === h); if (ex) location.hash = ex.id; else newWorkOrder(h); };
  if ($('#dup')) $('#dup').onclick = () => { flush(); const id = 'e-' + uid(), src = JSON.parse(JSON.stringify(S.recs[h]));
    ['invoiceId','approved','sent','token','signature','signedBy','respondedAt','customerMessage'].forEach(k => delete src[k]);
    put(id, {...src, no: nextNo('est', 'EST-'), status:'Draft', date: today(), valid: addDays(today(), num(set().validDays) || 30), updated: new Date().toISOString()}); location.hash = id; };
  $('#del').onclick = () => ask(`Delete ${d.no}? This can’t be undone.`, () => { clearTimeout(saveT); dirty = false; draft = null;
    if (inv && d.estId && S.recs[d.estId]) put(d.estId, {...S.recs[d.estId], invoiceId: ''}); put(h, null); location.hash = co ? d.estId : inv ? 'invoices' : 'estimates'; });
  if (inv) $('#addPay').onclick = () => { d.payments = d.payments || []; d.payments.push({date: today(), amount: Math.max(0, Math.round(calc(d).bal * 100) / 100), method: 'Zelle'}); drawPays(); ch(); };

  function drawRows() {
    const row = (it, i) => `<tr>
     <td class="d"><textarea class="desc" rows="1" data-i="${i}" data-k="desc" placeholder="${it.cat === 'Material' ? 'LVP flooring, 7in plank' : it.cat === 'Labor' ? 'Demo and install vanity' : 'Dump fee'}" aria-label="Description">${esc(it.desc)}</textarea>
</td>
     <td><select data-i="${i}" data-k="cat" aria-label="Type">${['Labor','Other','Material'].map(c => `<option value="${c}" ${c === it.cat ? 'selected' : ''}>${c === 'Other' ? 'Other service' : c}</option>`).join('')}</select></td>
     <td><input data-i="${i}" data-k="qty" inputmode="decimal" value="${esc(it.qty)}" aria-label="Quantity" style="width:72px"></td>
     <td><input data-i="${i}" data-k="unit" value="${esc(it.unit)}" aria-label="Unit" style="width:64px"></td>
     <td><input data-i="${i}" data-k="rate" inputmode="decimal" value="${esc(it.rate)}" aria-label="Rate" style="width:96px"></td>
     <td class="num amt"><input class="amt-in" id="a${i}" data-amt="${i}" inputmode="decimal" value="${amtStr(num(it.qty) * num(it.rate))}" aria-label="Amount" title="Type a total — the rate is worked out for you"></td>
     <td class="x"><button class="btn ghost sm" data-rm="${i}" aria-label="Remove line">✕</button></td></tr>
     <tr class="det-row"><td colspan="7"><textarea class="det" data-i="${i}" data-k="notes" placeholder="Description — one per line, e.g. Remove old shower / Clean floors and walls" aria-label="Description details">${esc(it.notes || '')}</textarea></td></tr>`;
    const idx = d.items.map((it, i) => [it, i]);
    $('#rowsS').innerHTML = idx.filter(([it]) => it.cat !== 'Material').map(([it, i]) => row(it, i)).join('') || '<tr><td colspan="7" class="note" style="padding:12px 4px">No labor yet — tap + Labor.</td></tr>';
    $('#rowsM').innerHTML = idx.filter(([it]) => it.cat === 'Material').map(([it, i]) => row(it, i)).join('') || '<tr><td colspan="7" class="note" style="padding:12px 4px">No materials yet — tap + Material.</td></tr>';
    document.querySelectorAll('#rowsS [data-i], #rowsM [data-i]').forEach(x => { const ev = x.tagName === 'SELECT' ? 'onchange' : 'oninput'; x[ev] = () => { const it = d.items[x.dataset.i]; it[x.dataset.k] = x.value; if (x.dataset.k === 'cat') { drawRows(); ch(); return; } const a = $('#a' + x.dataset.i); if (a) a.value = amtStr(num(it.qty) * num(it.rate)); ch(); }; });
    // Type the line total directly: the rate is worked out from it (rate = amount ÷ qty)
    document.querySelectorAll('[data-amt]').forEach(x => {
      x.oninput = () => { const i = x.dataset.amt, it = d.items[i], amt = num(String(x.value).replace(/[$,\s]/g, ''));
        let q = num(it.qty); if (!q) { q = 1; it.qty = '1'; const qi = document.querySelector(`[data-i="${i}"][data-k="qty"]`); if (qi) qi.value = '1'; }
        const r = Math.round(amt / q * 10000) / 10000; it.rate = String(r);
        const ri = document.querySelector(`[data-i="${i}"][data-k="rate"]`); if (ri) ri.value = it.rate; ch(); };
      x.onfocus = () => x.select();
      x.onblur = () => { const it = d.items[x.dataset.amt]; if (it) x.value = amtStr(num(it.qty) * num(it.rate)); }; });
    document.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { d.items.splice(+b.dataset.rm, 1); drawRows(); ch(); });
    fitAll();
  }
  function drawTot() { const c = calc(d);
    if ($('#subS')) { $('#subS').textContent = money(c.lab + c.oth); $('#subM').textContent = money(c.mat);
      $('#mkNote').textContent = c.mkM ? `Customer sees materials at ${money(c.mat + c.mkM)} (your ${num(d.markup)}% markup is built into each price).` : '';
      $('#mkNoteS').textContent = c.mkL ? `Customer sees labor & services at ${money(c.lab + c.oth + c.mkL)} (your ${MRR.labMk(d)}% markup is built into each price).` : ''; }
    $('#big').textContent = money(inv ? c.bal : c.total);
    $('#tot').innerHTML = `<div class="tl"><span>Labor &amp; services</span><span>${money(c.lab + c.oth + c.mkL)}</span></div>${c.mkL ? `<div class="tl int"><span>incl. markup</span><span>${money(c.mkL)}</span></div>` : ''}<div class="tl"><span>Materials</span><span>${money(c.mat + c.mkM)}</span></div>
    ${c.mkM ? `<div class="tl int"><span>incl. markup</span><span>${money(c.mkM)}</span></div>` : ''}
    ${c.disc ? `<div class="tl"><span>Discount</span><span>−${money(c.disc)}</span></div>` : ''}${c.tax ? `<div class="tl"><span>Sales tax</span><span>${money(c.tax)}</span></div>` : ''}
    <div class="tl b"><span>Total</span><span>${money(c.total)}</span></div>
    ${!inv && !co ? MRR.schedule(d, c).map(([l, p, a]) => `<div class="tl"><span>${esc(l)} (${p}%)</span><span>${money(a)}</span></div>`).join('') : ''}
    ${inv ? `<div class="tl"><span>Paid</span><span>${money(c.paid)}</span></div>` : ''}`;
    if (co) $('#tot').innerHTML += `<div class="tl int sec"><span>Contract before this change</span><span>${money(revisedTotal(d.estId) - (d.status === 'Approved' ? c.total : 0))}</span></div><div class="tl int"><span>Contract with this change</span><span>${money(revisedTotal(d.estId) - (d.status === 'Approved' ? c.total : 0) + c.total)}</span></div>`;
    if (inv && $('#ist')) { const s = invStatus(d); $('#ist').className = 'pill p-' + s; $('#ist').textContent = s; } }
  function drawPays() { const p = d.payments || [];
    $('#pays').innerHTML = p.length ? p.map((x, i) => `<tr><td><input type="date" data-p="${i}" data-k="date" value="${esc(x.date)}" aria-label="Payment date"></td><td><select data-p="${i}" data-k="method" aria-label="Method">${['Zelle','Check','Cash','Card','Other'].map(m => `<option ${m === x.method ? 'selected' : ''}>${m}</option>`).join('')}</select></td><td><input data-p="${i}" data-k="amount" inputmode="decimal" value="${esc(x.amount)}" aria-label="Amount"></td><td class="x"><button class="btn ghost sm" data-rp="${i}" aria-label="Remove payment">✕</button></td></tr>`).join('') : '<tr><td class="empty">No payments recorded yet.</td></tr>';
    document.querySelectorAll('[data-p]').forEach(x => { const ev = x.tagName === 'SELECT' ? 'onchange' : 'oninput'; x[ev] = () => { d.payments[x.dataset.p][x.dataset.k] = x.value; ch(); }; });
    document.querySelectorAll('[data-rp]').forEach(b => b.onclick = () => { d.payments.splice(+b.dataset.rp, 1); drawPays(); ch(); }); }
}
function flush() { clearTimeout(saveT); if (!draft) return; const {id, ...data} = draft; data.updated = new Date().toISOString(); put(id, data); dirty = false; const s = $('#sv'); if (s) s.textContent = 'Saved'; }

/* ---------- settings ---------- */
function settings() {
  const s = set();
  const f = (k, l, t = 'text', x = '') => `<div><label for="s_${k}">${l}</label><input id="s_${k}" data-s="${k}" type="${t}" value="${esc(s[k])}" ${x}></div>`;
  $('#app').innerHTML = `<h1>Settings</h1><p class="note">These print on every estimate and invoice. Changes save automatically.</p>
  <div class="card sec"><h2>Company</h2><div class="grid2 sec">${f('company','Company name')}${f('phone','Phone','tel')}${f('email','Email','email')}${f('website','Website')}${f('address','Address')}${f('license','Contractor license #')}</div>
  <div class="row sec">${s.logo ? `<img class="logo" src="${esc(s.logo)}" alt="Company logo">` : ''}<div><label for="s_logo">Logo (PNG or JPG)</label><input type="file" id="s_logo" accept="image/png,image/jpeg"></div>${s.logo ? '<button class="btn sm" id="rmLogo">Remove logo</button>' : ''}</div></div>
  <div class="card sec"><h2>Defaults for new estimates</h2><div class="grid3 sec"><div><label for="s_mo">Apply markup to</label><select id="s_mo" data-s="markupOn">${[['mat','Materials only'],['both','Labor & materials']].map(([v, l]) => `<option value="${v}" ${(s.markupOn || 'mat') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>${f('markup','Material markup %','text','inputmode="decimal"')}${f('laborMarkup','Labor markup %','text','inputmode="decimal"')}${f('deposit','Deposit %','text','inputmode="decimal"')}${f('validDays','Estimates valid (days)','text','inputmode="numeric"')}${f('dueDays','Invoices due in (days)','text','inputmode="numeric"')}</div>
  <div class="sec"><label for="s_plan">Default terms &amp; payment schedule for new estimates</label><select id="s_plan" data-s="payPlan">${[...Object.entries(PLANS()).map(([k, p]) => [k, p.label]), ['custom', 'Custom — my own terms (below)']].map(([k, l]) => `<option value="${esc(k)}" ${(s.payPlan || 'custom') === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
  ${Object.entries(PLANS()).map(([k, p]) => `<details class="sec"><summary><b>${esc(k)} terms &amp; conditions</b> <span class="note">— tap to view or edit</span></summary><textarea data-s="terms_${k.replace(/\//g, '')}" style="min-height:260px">${esc(MRR_TERMS.fill(s['terms_' + k.replace(/\//g, '')] || p.text, s))}</textarea><button class="btn sm sec" type="button" data-reset="${esc(k)}">Restore standard ${esc(k)} terms</button></details>`).join('')}
  <div class="sec"><label for="s_terms">Custom terms (used when “Custom” is chosen)</label><textarea id="s_terms" data-s="terms">${esc(s.terms)}</textarea></div>
  <div class="sec"><label for="s_pay">How to pay (printed on invoices)</label><textarea id="s_pay" data-s="payInfo" placeholder="For example: Zelle to (208) 929-8377, or check payable to Mountain Renovation and Repair">${esc(s.payInfo)}</textarea></div></div>
  <div class="card sec"><h2>Alerts when a customer responds</h2><p class="note">MTreno emails and texts you the moment a customer approves (or declines) an estimate or change order. It sends from your connected Google account.</p>
   <div class="grid3 sec">${f('notifyEmail','Email alerts to','email','placeholder="' + esc(s.email || me?.email || '') + '"')}${f('notifyPhone','Text alerts to (cell #)','tel')}
    <div><label for="s_nc">Cell carrier</label><select id="s_nc" data-s="notifyCarrier"><option value="">— Choose —</option>${CARRIERS.map(([k, l]) => `<option value="${k}" ${s.notifyCarrier === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div></div>
   <p class="note" id="ncNote">${s.notifyCarrier === 'att' ? 'AT&amp;T no longer delivers email-to-text messages. You’ll still get the email alert.' : ''}</p>
   <div class="row sec" style="flex-wrap:wrap"><button class="btn" id="gMail">${s.gMail ? 'Reconnect Google' : 'Turn on alerts (connect Google)'}</button><button class="btn" id="nTest">Send me a test alert</button><span class="note" id="nSt">${s.gMail ? 'Google is connected for alerts ✓' : ''}</span></div></div>
  <div class="card sec"><h2>Google reviews</h2><p class="note">When an invoice is paid, open it and tap <b>⭐ Request review</b>. Invoices → <b>Ask for review</b> lists paid jobs you haven’t asked yet, plus one reminder a week later. Get the link from your Google Business Profile → <b>Ask for reviews</b>.</p>
   <div class="sec">${f('reviewLink','Your Google review link','url','placeholder="https://g.page/r/…/review"')}</div>
   <div class="sec"><label for="s_rm">Review request message</label><textarea id="s_rm" data-s="reviewMsg">${esc(s.reviewMsg || REVIEW_MSG)}</textarea></div>
   <div class="sec"><label for="s_rr">Reminder message (sent once, a week later)</label><textarea id="s_rr" data-s="reviewRemind">${esc(s.reviewRemind || REVIEW_REMIND)}</textarea></div>
   <p class="note">{name} = customer’s first name, {job} = invoice title, {company} = your company name, {link} = your review link.</p></div>
  <div class="card sec"><div class="row"><div><h2>Account</h2><div class="note">Signed in as ${esc(me?.email || '')}</div></div><span class="sp"></span><button class="btn" id="out">Sign out</button></div>
  <form id="pw" class="grid2 sec" autocomplete="on"><input type="email" autocomplete="username" value="${esc(me?.email || '')}" hidden><div><label for="np">New password (sign in on any device with it)</label><input id="np" type="password" autocomplete="new-password" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="At least 8 characters"></div><div><label for="np2">Type it again</label><input id="np2" type="password" autocomplete="new-password" autocapitalize="off" autocorrect="off" spellcheck="false"></div><label class="row" style="font-size:14px;color:var(--ink)"><input type="checkbox" id="npv" style="width:auto;min-height:0"> Show password</label><div><button class="btn dark" style="width:100%">Set password</button></div></form></div>`;
  const sv = () => { const n = {...set()}; document.querySelectorAll('[data-s]').forEach(x => n[x.dataset.s] = x.value); n.notifySms = smsAddr(n.notifyPhone, n.notifyCarrier); put('settings', n); toast('Settings saved');
    $('#ncNote').innerHTML = n.notifyCarrier === 'att' ? 'AT&amp;T no longer delivers email-to-text messages. You’ll still get the email alert.' : ''; };
  $('#s_nc').onchange = sv;
  // Show whether Google is connected and allowed to send alert emails
  (async () => { const st = $('#nSt'), gb = $('#gMail'); if (!st) return; st.textContent = 'Checking Google connection…';
    let ok = false; try { ok = await gEnsure(); } catch (e) {}
    if (!$('#nSt')) return;
    if (!ok) { st.innerHTML = '<b style="color:var(--bad)">Google not connected</b> — tap “Turn on alerts”.'; gb.textContent = 'Turn on alerts (connect Google)'; return; }
    let sc = ''; try { const r = await fetch('https://oauth2.googleapis.com/tokeninfo?access_token=' + encodeURIComponent(G.token)); sc = (await r.json()).scope || ''; } catch (e) {}
    if (!$('#nSt')) return;
    if (/gmail\.send/.test(sc)) { st.innerHTML = '<b style="color:var(--ok, #1a7f37)">✓ Google connected — alerts are on</b>'; gb.textContent = 'Reconnect Google'; gb.classList.add('ghost'); }
    else if (sc) { st.innerHTML = '<b style="color:var(--bad)">Connected, but email permission is missing</b> — tap “Turn on alerts” and check every box.'; gb.textContent = 'Turn on alerts (allow email)'; gb.classList.add('pri'); }
    else st.textContent = 'Google connected ✓'; })();
  $('#gMail').onclick = async () => { if (!gCid()) { toast('Set up Google first: Calendar → Connect Google'); return; }
    try { const m = await gConnectServer(true, 'settings'); if (m === 'unavailable') toast('The Google helper isn’t installed on the server yet'); } catch (e) { toast(e.message); } };
  $('#nTest').onclick = async () => { const b = $('#nTest'); b.disabled = true; $('#nSt').textContent = 'Sending…';
    if (!String(set().notifyEmail || '').trim() && !String(set().email || '').trim() && me?.email) { await put('settings', {...set(), notifyEmail: me.email}); $('#s_notifyEmail').value = me.email; }
    let r = {}; try { const {data, error} = await sb.functions.invoke('super-handler', {body: {action: 'test'}}); if (error) { try { r = await error.context.json(); } catch (e) { r = {error: 'not_installed'}; } } else r = data || {}; } catch (e) { r = {error: 'failed'}; }
    b.disabled = false;
    if (r.ok) { $('#nSt').textContent = 'Test sent to ' + r.sentTo.join(' and ') + ' ✓'; put('settings', {...set(), gMail: true}); }
    else $('#nSt').textContent = ({no_scope: 'Google needs permission to send — tap “Turn on alerts” and allow it.', not_connected: 'Connect Google first (button on the left).', no_address: 'Add an email or cell number above first.', not_installed: 'The alerts helper (super-handler) isn’t installed on Supabase yet.'})[r.error] || ('Could not send: ' + (r.error || 'unknown error'));
    $('#nSt').textContent += ' (' + new Date().toLocaleTimeString([], {hour: 'numeric', minute: '2-digit', second: '2-digit'}) + (r.error ? ' · ' + r.error : '') + ')'; };
  document.querySelectorAll('[data-s]').forEach(i => i.oninput = () => { clearTimeout(i.t); i.t = setTimeout(sv, 800); });
  $('#s_logo').onchange = e => { const fl = e.target.files[0]; if (!fl) return; const img = new Image(); img.onload = () => { const k = Math.min(1, 480 / img.width, 240 / img.height); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); put('settings', {...set(), logo: c.toDataURL('image/jpeg', .9), noLogo: false}).then(settings); }; img.src = URL.createObjectURL(fl); };
  if ($('#rmLogo')) $('#rmLogo').onclick = () => put('settings', {...set(), logo: '', noLogo: true}).then(settings);
  document.querySelectorAll('[data-reset]').forEach(b => b.onclick = () => { const k = b.dataset.reset; const t = b.previousElementSibling; t.value = MRR_TERMS.fill(PLANS()[k].text, set()); sv(); fit(t); });
  document.querySelectorAll('details').forEach(x => x.ontoggle = () => fitAll());
  $('#out').onclick = () => sb.auth.signOut();
  $('#npv').onchange = e => { $('#np').type = $('#np2').type = e.target.checked ? 'text' : 'password'; };
  $('#pw').onsubmit = async e => { e.preventDefault(); const v = $('#np').value; if (v.length < 8) { toast('Use at least 8 characters'); return; } if (v !== $('#np2').value) { toast('The two passwords don’t match'); return; }
    const btn = e.submitter || $('#pw button'); btn.disabled = true; btn.textContent = 'Saving…';
    const {error} = await sb.auth.updateUser({password: v}); btn.disabled = false; btn.textContent = 'Set password';
    if (error) modal(`<h2>Password not saved</h2><p>${esc(error.message)}</p><div class="row"><span class="sp"></span><button class="btn" data-close>OK</button></div>`);
    else { $('#np').value = $('#np2').value = ''; modal(`<h2>Password saved ✓</h2><p>Sign in on your other devices with <b>${esc(me?.email || '')}</b> and this password. Passwords are case-sensitive.</p><div class="row"><span class="sp"></span><button class="btn pri" data-close>OK</button></div>`); } };
}

/* ---------- PDF ---------- */
let libs = null;
const loadLibs = () => libs || (libs = new Promise((ok, no) => { const a = document.createElement('script'); a.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'; a.onload = () => { const b = document.createElement('script'); b.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js'; b.onload = ok; b.onerror = no; document.head.appendChild(b); }; a.onerror = no; document.head.appendChild(a); }));
async function pdf(d) {
  flush(); const btn = $('#pdf'), label = btn.textContent; btn.disabled = true; btn.textContent = 'Preparing PDF…';
  try {
    await loadLibs(); const {jsPDF} = window.jspdf; const doc = new jsPDF({unit:'pt', format:'letter', compress:true});
    const s = set(), c = calc(d), inv = d.kind === 'inv', co = d.kind === 'co', par = co ? (S.recs[d.estId] || {}) : null, W = 612, M = 40, cu = S.recs[d.cust] || {};
    let x = M, lh = 0;
    if (s.logo) { try { const ip = doc.getImageProperties(s.logo); lh = 62; let lw = lh * ip.width / ip.height; if (lw > 150) { lw = 150; lh = lw * ip.height / ip.width; } doc.addImage(s.logo, 'JPEG', M, 26, lw, lh, undefined, 'FAST'); x = M + lw + 16; } catch (e) { lh = 0; } }
    doc.setTextColor(31, 58, 95); doc.setFont('helvetica', 'bold'); doc.setFontSize(lh ? 12 : 18); doc.text(s.company || '', x, lh ? 40 : 46);
    doc.setTextColor(70); doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
    doc.text([[s.phone, s.email].filter(Boolean).join('  ·  '), [s.website, s.license ? 'License #' + s.license : ''].filter(Boolean).join('  ·  ')].filter(Boolean), x, lh ? 54 : 62);
    doc.setTextColor(31, 58, 95); doc.setFont('helvetica', 'bold'); doc.setFontSize(22); doc.text(inv ? 'INVOICE' : co ? 'CHANGE ORDER' : 'ESTIMATE', W - M, 44, {align:'right'});
    doc.setTextColor(70); doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.text(d.no || '', W - M, 60, {align:'right'});
    doc.setDrawColor(31, 58, 95); doc.setLineWidth(2); doc.line(M, 100, W - M, 100); doc.setLineWidth(1); doc.setTextColor(20);
    let y = 126; doc.setFontSize(8); doc.setTextColor(110); doc.text(inv ? 'BILL TO' : 'PREPARED FOR', M, y); doc.text('JOB', 250, y); doc.text('DETAILS', 430, y);
    doc.setTextColor(20); doc.setFontSize(10);
    const bt = [cu.name, cu.phone, cu.email].filter(Boolean); doc.text(bt.length ? bt : ['—'], M, y + 15);
    doc.text(doc.splitTextToSize((co ? [par.title, d.addr || par.addr] : [d.title, d.addr]).filter(Boolean).join('\n') || '—', 165), 250, y + 15);
    doc.text(co ? ['Date: ' + fmtD(d.date), 'For estimate ' + (par.no || ''), 'Schedule: ' + (num(d.days) ? (num(d.days) > 0 ? '+' : '') + num(d.days) + ' day' + (Math.abs(num(d.days)) === 1 ? '' : 's') : 'no change')] : ['Date: ' + fmtD(d.date), inv ? (d.due ? 'Due: ' + fmtD(d.due) : '') : (d.valid ? 'Valid until: ' + fmtD(d.valid) : '')].filter(Boolean), 430, y + 15);
    if (co && d.title) { doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.text(doc.splitTextToSize('Change: ' + d.title, W - 2 * M), M, y + 62); doc.setFont('helvetica', 'normal'); }
    const groups = MRR.sections(custLines(d)); if (!groups.length) groups.push(['Description', []]);
    let ty = y + (co && d.title ? 80 : 70);
    groups.forEach(([gname, gl], gi) => { const rows = gl.map(l => [l.desc + (l.notes ? '\n' + l.notes.split('\n').filter(Boolean).map(t => '   - ' + t.replace(/^[-•*]\s*/, '')).join('\n') : ''), String(l.qty), l.unit, money(l.rate), money(l.amt)]);
    doc.autoTable({startY: ty, head:[[gname,'Qty','Unit','Rate','Amount']], body: rows.length ? rows : [['—','','','','']], margin:{left:M, right:M}, showFoot:'lastPage',
      foot: gl.length ? [[{content: gname + ' subtotal', colSpan: 4, styles:{halign:'right'}}, {content: money(gl.reduce((a, l) => a + l.amt, 0)), styles:{halign:'right'}}]] : undefined, footStyles:{fillColor:[238,241,245], textColor:20, fontStyle:'bold', fontSize:9.5},
      headStyles:{fillColor:[31,58,95], fontSize:9}, styles:{fontSize:9.5, cellPadding:6}, columnStyles:{1:{halign:'right', cellWidth:44}, 2:{cellWidth:44}, 3:{halign:'right', cellWidth:76}, 4:{halign:'right', cellWidth:86}}, alternateRowStyles:{fillColor:[245,247,250]}});
    ty = doc.lastAutoTable.finalY + 12; });
    y = doc.lastAutoTable.finalY + 16;
    const line = (l, v, b) => { if (y > 720) { doc.addPage(); y = 60; } doc.setFont('helvetica', b ? 'bold' : 'normal'); doc.setFontSize(b ? 12 : 10); doc.text(l, W - M - 150, y); doc.text(v, W - M, y, {align:'right'}); y += b ? 20 : 16; };
    line('Subtotal', money(c.sub)); if (c.disc) line('Discount', '-' + money(c.disc)); if (c.tax) line('Sales tax (' + num(d.tax) + '%)', money(c.tax));
    doc.setDrawColor(200); doc.line(W - M - 150, y - 8, W - M, y - 8); line(co ? 'This change' : 'Total', money(c.total), true);
    if (co) { const prior = approvedCOs(d.estId).filter(x => x.id !== d.id).reduce((a, x) => a + calc(x).total, 0), orig = calc(par).total;
      y += 4; line('Original estimate', money(orig)); if (prior) line('Previously approved changes', money(prior)); line('This change', money(c.total)); doc.setDrawColor(200); doc.line(W - M - 150, y - 8, W - M, y - 8); line('New contract total', money(orig + prior + c.total), true); }
    if (!inv && !co) MRR.schedule(d, c).forEach(([l, p, a]) => line(l + ' (' + p + '%)', money(a)));
    if (inv) { (d.payments || []).forEach(p => line('Paid ' + fmtD(p.date) + (p.method ? ' · ' + p.method : ''), '-' + money(p.amount))); line('Balance due', money(c.bal), true); }
    y += 10; const para = (h, t) => { if (!t) return; const ls = doc.splitTextToSize(t, W - 2 * M); if (y + 30 + ls.length * 12 > 760) { doc.addPage(); y = 60; } doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(110); doc.text(h, M, y); doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(20); doc.text(ls, M, y + 14); y += 24 + ls.length * 12; };
    if (co) para('REASON FOR CHANGE', d.reason); para('NOTES', d.notes);
    const phs = (d.photos || []).filter(p => p.cust);
    if (phs.length) { y += 8; if (y > 640) { doc.addPage(); y = 60; } doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(31, 58, 95); doc.text('PHOTOS', M, y); y += 10; doc.setFont('helvetica', 'normal'); doc.setTextColor(20);
      const cw = (W - 2 * M - 16) / 2; let col = 0, rowH = 0;
      for (const p of phs) { let im; try { im = await imgData(p.url); } catch (e) { continue; }
        const iw = cw, ih = Math.min(220, iw * im.h / im.w), dw = ih * im.w / im.h; const cap = p.cap ? doc.splitTextToSize(p.cap, cw) : [];
        const need = ih + 8 + cap.length * 11 + 10; if (col === 0 && y + need > 760) { doc.addPage(); y = 60; }
        const x = M + col * (cw + 16); try { doc.addImage(im.src, 'JPEG', x + (cw - dw) / 2, y, dw, ih, undefined, 'FAST'); } catch (e) {}
        doc.setFontSize(9); if (cap.length) doc.text(cap, x, y + ih + 12); rowH = Math.max(rowH, need);
        if (col === 1) { y += rowH; rowH = 0; col = 0; } else col = 1; }
      if (col === 1) y += rowH; }
    para('TERMS', d.terms); if (inv) para('HOW TO PAY', s.payInfo);
    if (!inv) { if (y > 650) { doc.addPage(); y = 60; } y += 16; doc.setFontSize(9.5); doc.setTextColor(20); doc.text(co ? 'By signing below, I approve this change order, including its price and schedule changes.' : 'By signing below, I approve this estimate and authorize the work described above.', M, y); y += 40;
      if (d.signature && d.status === 'Approved') { try { doc.addImage(d.signature, 'PNG', M, y - 38, 150, 36, undefined, 'FAST'); } catch (e) {} doc.setFontSize(9); doc.text((d.signedBy || '') + ' · signed online', M + 160, y - 8); doc.text(fmtD(d.approved || d.respondedAt), M + 330, y - 8); }
      doc.setDrawColor(120); doc.line(M, y, M + 280, y); doc.line(M + 320, y, W - M, y); doc.setFontSize(8); doc.setTextColor(110); doc.text('Customer signature', M, y + 12); doc.text('Date', M + 320, y + 12); }
    const pages = doc.getNumberOfPages(); for (let i = 1; i <= pages; i++) { doc.setPage(i); doc.setFontSize(8); doc.setTextColor(140); doc.text(`${s.company} · ${d.no} · Page ${i} of ${pages}`, W / 2, 780, {align:'center'}); }
    const name = `${d.no} ${custName(d.cust) || ''}`.trim().replace(/[^\w\- ]+/g, '') + '.pdf';
    const blob = doc.output('blob'), file = new File([blob], name, {type:'application/pdf'});
    const url = URL.createObjectURL(blob);
    if (matchMedia('(pointer:coarse)').matches) { // phones: a tap is needed to share or open the file
      modal(`<h2>${esc(d.no)} PDF is ready</h2><p class="note">Share it straight to Messages, Mail or Files, or open it to view and save.</p>
       <div style="display:grid;gap:8px" class="sec">${navigator.canShare && navigator.canShare({files:[file]}) ? '<button class="btn pri" id="shr">Share / save PDF</button>' : ''}
       <a class="btn ${navigator.canShare && navigator.canShare({files:[file]}) ? '' : 'pri'}" href="${url}" target="_blank" rel="noopener">Open PDF</a><button class="btn ghost" data-close>Close</button></div>`);
      const sh = $('#shr'); if (sh) sh.onclick = () => navigator.share({files:[file], title: name}).catch(err => { if (err && err.name !== 'AbortError') toast('Sharing isn’t available — use Open PDF'); });
    } else { const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); }
  } catch (e) { toast('Could not make the PDF — check your connection and try again'); }
  finally { const b = $('#pdf'); if (b) { b.disabled = false; b.textContent = label; } }
}

/* ---------- ui bits ---------- */
function toast(t) { const e = document.createElement('div'); e.className = 'toast'; e.textContent = t; document.body.appendChild(e); setTimeout(() => e.remove(), 2600); }
function modal(html) { $('#layer').innerHTML = `<div class="modal"><div class="card">${html}</div></div>`; $('#layer').querySelectorAll('[data-close]').forEach(b => b.onclick = () => $('#layer').innerHTML = ''); $('#layer .modal').onclick = e => { if (e.target.classList.contains('modal')) $('#layer').innerHTML = ''; }; }
function ask(t, yes, no, label = 'Delete') { const del = label === 'Delete'; modal(`<h2>${del ? 'Are you sure?' : 'Please confirm'}</h2><p>${esc(t)}</p><div class="row"><span class="sp"></span><button class="btn" id="no">Cancel</button><button class="btn pri" id="yes" ${del ? 'style="background:var(--bad);border-color:var(--bad)"' : ''}>${esc(label)}</button></div>`);
  $('#yes').onclick = () => { $('#layer').innerHTML = ''; yes(); }; $('#no').onclick = () => { $('#layer').innerHTML = ''; if (no) no(); }; }
addEventListener('pagehide', () => { if (dirty) flush(); });
if ('serviceWorker' in navigator) {
  const hadSW = !!navigator.serviceWorker.controller; let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadSW && !reloaded && !dirty) { reloaded = true; location.reload(); } }); // new version installed: load it
  navigator.serviceWorker.register('sw.js', {updateViaCache: 'none'}).then(r => r.update()).catch(() => {});
}
/* MTreno — Calendar (with two-way Google Calendar sync), To-do list, and business performance chart.
   Loaded after app.js; uses its helpers (S, recs, put, uid, esc, money, num, today, addDays, fmtD, calc, custName, toast, modal, set). */

/* =========================================================================
   Business performance chart (dashboard)
   ========================================================================= */
function monthKeys(n) { const out = []; const d = new Date(today() + 'T12:00'); d.setDate(1); for (let i = n - 1; i >= 0; i--) { const x = new Date(d); x.setMonth(d.getMonth() - i); out.push(x.toISOString().slice(0, 7)); } return out; }
const monLabel = k => new Date(k + '-15T12:00').toLocaleDateString('en-US', {month: 'short'});
/* Finished jobs = work orders marked Completed or Closed. One job per estimate (latest completion date), valued at the
   estimate total plus approved change orders; a work order with no estimate is valued at its invoice. */
function doneJobs() {
  const out = {};
  recs('wo').filter(w => ['Completed','Closed'].includes(w.status)).forEach(w => {
    const d = (w.completed || w.updated || w.created || '').slice(0, 10); if (!d) return;
    const key = w.estId && S.recs[w.estId] ? w.estId : w.id;
    let val = 0, cust = w.cust;
    if (key === w.estId) { val = revisedTotal(w.estId); cust = S.recs[w.estId].cust || cust; }
    else { const inv = recs('inv').find(i => i.woId === w.id); val = inv ? calc(inv).total : 0; }
    if (!out[key] || d > out[key].date) out[key] = {key, date: d, value: val, cust};
  });
  return Object.values(out);
}
function perfData(n = 12) {
  const keys = monthKeys(n), won = Object.fromEntries(keys.map(k => [k, 0])), got = Object.fromEntries(keys.map(k => [k, 0])), jobs = Object.fromEntries(keys.map(k => [k, 0]));
  doneJobs().forEach(j => { const k = j.date.slice(0, 7); if (k in won) { won[k] += j.value; jobs[k]++; } });
  recs('inv').forEach(i => (i.payments || []).forEach(p => { const k = (p.date || '').slice(0, 7); if (k in got) got[k] += num(p.amount); }));
  return keys.map(k => ({k, won: won[k], got: got[k], jobs: jobs[k]}));
}
function perfCard() {
  const d = perfData(12), max = Math.max(1, ...d.flatMap(x => [x.won, x.got]));
  const nice = (() => { const p = Math.pow(10, Math.floor(Math.log10(max))); return Math.ceil(max / p) * p; })();
  const yr = today().slice(0, 4), ytd = { won: 0, got: 0, jobs: 0 };
  doneJobs().filter(j => j.date.startsWith(yr)).forEach(j => { ytd.won += j.value; ytd.jobs++; });
  recs('inv').forEach(i => (i.payments || []).forEach(p => { if ((p.date || '').startsWith(yr)) ytd.got += num(p.amount); }));
  const W = 720, H = 240, L = 54, B = 26, T = 10, cw = (W - L - 8) / d.length, bw = Math.min(16, cw / 3);
  const y = v => T + (H - T - B) * (1 - v / nice);
  const grid = [0, .25, .5, .75, 1].map(f => `<line x1="${L}" x2="${W - 4}" y1="${y(nice * f)}" y2="${y(nice * f)}" class="pg"/><text x="${L - 6}" y="${y(nice * f) + 4}" text-anchor="end" class="pt">${nice * f >= 1000 ? '$' + Math.round(nice * f / 1000) + 'k' : '$' + Math.round(nice * f)}</text>`).join('');
  const bars = d.map((x, i) => { const cx = L + cw * i + cw / 2;
    return `<g><title>${monLabel(x.k)} ${x.k.slice(0, 4)} — Completed work ${money(x.won)} (${x.jobs} job${x.jobs === 1 ? '' : 's'}) · Collected ${money(x.got)}</title>
      <rect x="${cx - bw - 1}" y="${y(x.won)}" width="${bw}" height="${Math.max(0, H - B - y(x.won))}" rx="3" class="pb1"/>
      <rect x="${cx + 1}" y="${y(x.got)}" width="${bw}" height="${Math.max(0, H - B - y(x.got))}" rx="3" class="pb2"/>
      <text x="${cx}" y="${H - 8}" text-anchor="middle" class="pt">${monLabel(x.k)}</text></g>`; }).join('');
  const best = d.reduce((a, x) => x.won > a.won ? x : a, d[0]);
  return `<div class="card sec perf"><div class="row"><h2>Business performance</h2><span class="sp"></span>
    <span class="lg"><i class="pb1"></i>Completed work</span><span class="lg"><i class="pb2"></i>Collected</span></div>
    <div class="grid3 sec perf-kpi"><div class="go" data-goto="jobs:${yr}"><small>Completed work in ${yr}</small><b>${money(ytd.won)}</b><em>${ytd.jobs} job${ytd.jobs === 1 ? '' : 's'} finished</em></div>
      <div class="go" data-goto="invoices:Paid"><small>Collected in ${yr}</small><b>${money(ytd.got)}</b><em>payments recorded</em></div>
      <div class="go" data-goto="jobs:${yr}"><small>Average job</small><b>${money(ytd.jobs ? ytd.won / ytd.jobs : 0)}</b><em>${best.won ? 'Best month: ' + monLabel(best.k) : 'last 12 months'}</em></div></div>
    <svg viewBox="0 0 ${W} ${H}" class="perf-svg" role="img" aria-label="Completed work and money collected by month, last 12 months">${grid}${bars}</svg>
    <p class="note">Last 12 months. Completed work counts a job when its work order is marked Completed or Closed (estimate plus approved change orders), in the month it was finished — estimates alone aren’t counted. Collected counts payments recorded on invoices.</p></div>`;
}

/* =========================================================================
   To-do list — per job (approved estimates / invoices) + General
   ========================================================================= */
const todosFor = job => recs('todo').filter(t => (t.job || '') === job).sort((a, b) => (a.done - b.done) || (a.due || '9').localeCompare(b.due || '9') || (a.created || '').localeCompare(b.created || ''));
function jobLabel(id) { const r = S.recs[id]; if (!r) return 'Job'; return `${custName(r.cust) || 'Customer'} — ${r.title || r.no}`; }
function todos() {
  const show = window.__todoShow || 'open', sel = window.__todoJob;
  const jobs = recs('est').filter(e => e.status === 'Approved').map(e => ({id: e.id, e, items: todosFor(e.id), wo: e.woId && S.recs[e.woId]}))
    .filter(j => j.items.some(t => !t.done) || !(j.wo && ['Completed','Closed'].includes(j.wo.status)) || show === 'all' || j.id === sel)
    .sort((a, b) => (b.items.filter(t => !t.done).length - a.items.filter(t => !t.done).length) || (b.e.approved || b.e.date || '').localeCompare(a.e.approved || a.e.date || ''));
  const custs = recs('cust').map(c => ({id: c.id, name: c.name || 'Customer', sub: 'Customer', items: todosFor(c.id)})).filter(c => c.items.some(t => !t.done) || (show === 'all' && c.items.length) || c.id === sel);
  const side = [{id: '', name: 'General', sub: 'Not tied to a job', items: todosFor('')}, ...jobs.map(j => ({id: j.id, name: custName(j.e.cust) || j.e.no, sub: `${j.e.no} · ${j.e.title || ''}`, items: j.items})), ...custs];
  const cur = sel === undefined ? null : side.find(x => x.id === sel) || null;
  const openCount = recs('todo').filter(t => !t.done).length;
  const row = x => { const o = x.items.filter(t => !t.done).length, late = x.items.some(t => !t.done && t.due && t.due < today());
    return `<button class="td-job ${cur && cur.id === x.id ? 'on' : ''} ${x.id ? '' : 'gen'}" data-pick="${esc(x.id)}"><span class="td-n"><b>${esc(x.name)}</b><span class="note">${esc(x.sub)}</span></span>${o ? `<span class="td-c ${late ? 'late' : ''}">${o}</span>` : ''}</button>`; };
  let main = '<div class="td-empty"><h2>Pick a job</h2><p class="note">Choose a job on the left to see and add its to-dos.</p></div>';
  if (cur) { const it = todosFor(cur.id).filter(t => show === 'all' || !t.done || t.doneAt === today()); const e = cur.id && S.recs[cur.id];
    main = `<div class="row"><button class="btn ghost sm td-back" data-pick="__back">← All jobs</button></div>
      <div class="row"><div><h2>${esc(cur.name)}</h2><div class="note">${esc(cur.sub)}${e && e.kind === 'est' ? ` · <a href="#j-${esc(cur.id)}">Job costs</a> · <a href="#${esc(cur.id)}">Estimate</a>` : e ? ` · <a href="#${esc(cur.id)}">Customer page</a>` : ''}</div></div><span class="sp"></span>
        <div class="chips">${[['open','Open'],['all','Show done']].map(([k, l]) => `<button class="chip ${show === k ? 'on' : ''}" data-show="${k}">${l}</button>`).join('')}</div></div>
      <form class="row todo-add sec" data-add="${esc(cur.id)}"><input placeholder="Add a task…" aria-label="New task"><input type="date" aria-label="Due date" style="max-width:170px"><button class="btn sm pri">Add</button></form>
      <div class="todo-l sec">${it.map(t => `<div class="todo ${t.done ? 'done' : ''} ${!t.done && t.due && t.due < today() ? 'late' : ''}">
        <input type="checkbox" data-td="${esc(t.id)}" ${t.done ? 'checked' : ''} aria-label="Done">
        <textarea rows="1" data-tx="${esc(t.id)}" aria-label="Task">${esc(t.text)}</textarea>
        <input type="date" data-tdue="${esc(t.id)}" value="${esc(t.due || '')}" aria-label="Due date">
        <button class="btn ghost sm" data-tdel="${esc(t.id)}" aria-label="Delete task">✕</button></div>`).join('') || '<p class="note">No open tasks. Add one above.</p>'}</div>`; }
  $('#app').innerHTML = `<div class="row"><h1>To-do</h1><span class="sp"></span><span class="note">${openCount} open task${openCount === 1 ? '' : 's'}</span><button class="btn pri" id="tdNew">+ Add to-do</button></div>
    <div class="td-wrap ${cur ? 'picked' : ''}"><div class="card td-side">${row(side[0])}${jobs.length ? `<div class="td-h">Projects</div>${side.slice(1, 1 + jobs.length).map(row).join('')}` : ''}${custs.length ? `<div class="td-h">Customers</div>${side.slice(1 + jobs.length).map(row).join('')}` : ''}</div><div class="card td-main">${main}</div></div>`;
  document.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { window.__todoJob = b.dataset.pick === '__back' ? undefined : b.dataset.pick; todos(); if (window.__todoJob !== undefined) { const f = document.querySelector('.td-main form input'); if (f && innerWidth > 760) f.focus(); scrollTo(0, 0); } });
  $('#tdNew').onclick = () => newTodoModal(cur ? cur.id : '');
  bindTodos(todos);
}
/* Add a to-do and choose which job or customer it belongs to */
function newTodoModal(pre) {
  const ests = recs('est').filter(e => e.status === 'Approved').sort((a, b) => (custName(a.cust) || '').localeCompare(custName(b.cust) || ''));
  const cs = recs('cust').sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  const o = (v, l) => `<option value="${esc(v)}" ${v === pre ? 'selected' : ''}>${esc(l)}</option>`;
  modal(`<h2>New to-do</h2>
    <div class="sec"><label for="nt_for">For which project or customer?</label><select id="nt_for">${o('', 'General (not tied to a job)')}
      ${ests.length ? `<optgroup label="Projects (approved estimates)">${ests.map(e => o(e.id, `${custName(e.cust) || 'Customer'} — ${e.title || e.no} (${e.no})`)).join('')}</optgroup>` : ''}
      ${cs.length ? `<optgroup label="Customers">${cs.map(c => o(c.id, c.name || 'Customer')).join('')}</optgroup>` : ''}</select></div>
    <div class="sec"><label for="nt_tx">Task</label><textarea id="nt_tx" rows="2" placeholder="What needs to be done?"></textarea></div>
    <div class="sec"><label for="nt_due">Due date (optional)</label><input type="date" id="nt_due"></div>
    <div class="row sec"><span class="sp"></span><button class="btn" data-close>Cancel</button><button class="btn pri" id="nt_ok">Add to-do</button></div>`);
  setTimeout(() => $('#nt_tx').focus(), 30);
  $('#nt_ok').onclick = () => { const tx = $('#nt_tx').value.trim(); if (!tx) { $('#nt_tx').focus(); return; } const job = $('#nt_for').value;
    put('t-' + uid(), {kind: 'todo', job, text: tx, due: $('#nt_due').value, done: false, created: new Date().toISOString()});
    $('#layer').innerHTML = ''; window.__todoJob = job; todos(); toast('To-do added'); };
}
function bindTodos(redraw) {
  const save = (id, patch) => { const t = {...S.recs[id], ...patch, updated: new Date().toISOString()}; put(id, t); };
  document.querySelectorAll('[data-show]').forEach(b => b.onclick = () => { window.__todoShow = b.dataset.show; redraw(); });
  document.querySelectorAll('[data-td]').forEach(c => c.onchange = () => { save(c.dataset.td, {done: c.checked, doneAt: c.checked ? today() : ''}); c.closest('.todo').classList.toggle('done', c.checked); });
  document.querySelectorAll('[data-tx]').forEach(t => { fit(t); t.oninput = () => { clearTimeout(t.k); t.k = setTimeout(() => save(t.dataset.tx, {text: t.value}), 600); }; });
  document.querySelectorAll('[data-tdue]').forEach(i => i.onchange = () => save(i.dataset.tdue, {due: i.value}));
  document.querySelectorAll('[data-tdel]').forEach(b => b.onclick = () => { put(b.dataset.tdel, null); redraw(); });
  document.querySelectorAll('form[data-add]').forEach(f => f.onsubmit = e => { e.preventDefault(); const [tx, du] = f.querySelectorAll('input'); if (!tx.value.trim()) return;
    put('t-' + uid(), {kind: 'todo', job: f.dataset.add, text: tx.value.trim(), due: du.value, done: false, created: new Date().toISOString()}); redraw();
    const nf = document.querySelector(`form[data-add="${CSS.escape(f.dataset.add)}"] input`); if (nf) nf.focus(); });
}
/* Small to-do panel inside an estimate / invoice / work order */
function jobTodosCard(jobId) {
  if (!jobId || !S.recs[jobId]) return '';
  const it = todosFor(jobId);
  return `<div class="card sec todo-g" data-job="${esc(jobId)}"><div class="row"><h2>To-do for this job</h2><span class="sp"></span><a href="#todos">All to-dos</a></div>
    <div class="todo-l">${it.map(t => `<div class="todo ${t.done ? 'done' : ''}"><input type="checkbox" data-td="${esc(t.id)}" ${t.done ? 'checked' : ''} aria-label="Done"><textarea rows="1" data-tx="${esc(t.id)}" aria-label="Task">${esc(t.text)}</textarea><input type="date" data-tdue="${esc(t.id)}" value="${esc(t.due || '')}" aria-label="Due date"><button class="btn ghost sm" data-tdel="${esc(t.id)}" aria-label="Delete task">✕</button></div>`).join('')}</div>
    <form class="row todo-add" data-add="${esc(jobId)}"><input placeholder="Add a task for this job…" aria-label="New task"><input type="date" aria-label="Due date" style="max-width:170px"><button class="btn sm pri">Add</button></form></div>`;
}

/* =========================================================================
   Google Calendar (two-way) — browser-only OAuth via Google Identity Services
   ========================================================================= */
const G = { token: null, exp: 0, client: null, loading: null };
try { const s = JSON.parse(localStorage.getItem('mt_gtok') || 'null'); if (s && s.exp > Date.now() + 60000) { G.token = s.token; G.exp = s.exp; } } catch (e) {}
const gReady = () => G.token && G.exp > Date.now() + 30000;
/* Google only hands browser apps a 1-hour pass. With the server helper (Supabase function "google-calendar")
   MTreno keeps a long-term Google pass on the server and fetches a fresh hour whenever it needs one — no reconnecting. */
const gSrv = () => !!set().gServer;
// gmail.send lets the server email/text you when a customer approves (it can only send, never read your mail)
const GFN = 'google-calendar', G_SCOPE = 'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/gmail.send';
function gSetTok(d) { G.token = d.access_token; G.exp = Date.now() + (d.expires_in || 3600) * 1000; try { localStorage.setItem('mt_gtok', JSON.stringify({token: G.token, exp: G.exp})); } catch (e) {} }
async function gFn(body) { // -> {data} or {err: 'code'}
  try { const {data, error} = await sb.functions.invoke(GFN, {body});
    if (!error) return {data};
    let b = {}; try { b = await error.context.json(); } catch (e) {}
    return {err: b.error || (error.context && error.context.status === 404 ? 'missing' : 'failed')};
  } catch (e) { return {err: 'failed'}; } }
async function gEnsure() {
  if (gReady()) return true; if (!gSrv()) return false;
  if (!G.srvBusy) G.srvBusy = gFn({action: 'token'}).then(r => { if (r.data) gSetTok(r.data); else if (r.err === 'not_connected') put('settings', {...set(), gServer: false}); }).finally(() => { G.srvBusy = null; });
  await G.srvBusy; return gReady();
}
/* Connect with a long-term pass: trip to Google and back through /oauth.html, which finishes on the server
   (works even if your phone opens Google in another browser or app). */
async function gConnectServer(force, back) {
  const probe = await gFn({action: 'token'});
  if (probe.data && !force) { gSetTok(probe.data); put('settings', {...set(), gServer: true, googleConnected: true}); return 'done'; }
  if (!probe.data && probe.err !== 'not_connected') return 'unavailable'; // helper not installed -> old 1-hour sign-in
  const st = await gFn({action: 'start'}); if (!st.data || !st.data.state) throw new Error('Could not start the Google connection (' + (st.err || 'unknown') + '). Try again in a minute.');
  const q = new URLSearchParams({client_id: gCid(), redirect_uri: 'https://estimates.mountainrenovationandrepair.com/oauth.html', response_type: 'code', scope: G_SCOPE, access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state: st.data.state, login_hint: set().googleEmail || set().email || ''});
  put('settings', {...set(), gServer: true, googleConnected: true});
  try { localStorage.setItem('mt_gback', back || 'calendar'); } catch (e) {}
  location.href = 'https://accounts.google.com/o/oauth2/v2/auth?' + q; return 'redirect';
}
/* Coming back to the app (or after connecting on another device): pick up the server pass */
let gChk = 0;
async function gRecheck() { if (!loaded || !gCid() || gReady() || Date.now() - gChk < 20000) return; gChk = Date.now();
  const r = await gFn({action: 'token'}); if (r.data) { gSetTok(r.data); if (!gSrv()) put('settings', {...set(), gServer: true, googleConnected: true}); if (location.hash === '#calendar') { calendar(); calRefresh(true); } }
  else if (r.err === 'not_connected') gChk = Date.now() + 10 * 60000;
  if (r.err === 'not_connected' && gSrv()) { put('settings', {...set(), gServer: false}); if (location.hash === '#calendar') calendar(); } }
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(gRecheck, 800); });
addEventListener('hashchange', () => { if (location.hash === '#calendar') setTimeout(gRecheck, 300); });
setInterval(gRecheck, 15000); setTimeout(gRecheck, 2500);
const gCid = () => (set().googleClientId || '').trim();
function gLoad() { if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve(); if (G.loading) return G.loading;
  G.loading = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.onload = ok; s.onerror = () => { G.loading = null; no(new Error('Could not load Google sign-in')); }; document.head.appendChild(s); }); return G.loading; }
async function gConnect(silent) {
  if (!gCid()) throw new Error('Google Calendar is not set up yet.');
  await gLoad();
  return new Promise((ok, no) => {
    G.client = google.accounts.oauth2.initTokenClient({client_id: gCid(), scope: G_SCOPE, hint: (set().googleEmail || set().email || ''),
      callback: r => { if (r.error) return no(new Error(r.error_description || r.error)); G.token = r.access_token; G.exp = Date.now() + (r.expires_in || 3600) * 1000;
        try { localStorage.setItem('mt_gtok', JSON.stringify({token: G.token, exp: G.exp})); } catch (e) {}
        put('settings', {...set(), googleConnected: true}); ok(); },
      error_callback: e => no(new Error(e && e.type === 'popup_closed' ? 'Google sign-in was closed.' : 'Google sign-in failed.'))});
    G.client.requestAccessToken({prompt: silent ? '' : (set().googleConnected ? 'select_account' : 'select_account consent'), hint: (set().googleEmail || set().email || '')});
  });
}
async function gApi(path, opt = {}) {
  if (!gReady() && !(await gEnsure())) throw new Error('not-connected');
  const r = await fetch('https://www.googleapis.com/calendar/v3/' + path, {...opt, headers: {Authorization: 'Bearer ' + G.token, 'Content-Type': 'application/json', ...(opt.headers || {})}});
  if (r.status === 401) { G.token = null; G.exp = 0; localStorage.removeItem('mt_gtok'); if (!opt._retry && await gEnsure()) return gApi(path, {...opt, _retry: true}); throw new Error('not-connected'); }
  if (r.status === 204) return null;
  const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error((j.error && j.error.message) || ('Google Calendar error ' + r.status)); e.status = r.status; throw e; } return j;
}
const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Denver';
function parseTime(t) { const m = String(t || '').trim().toLowerCase().match(/^(\d{1,2})(?::(\d{2}))?\s*(a|p)?\.?m?\.?/); if (!m) return null;
  let h = +m[1], mi = +(m[2] || 0); if (m[3] === 'p' && h < 12) h += 12; if (m[3] === 'a' && h === 12) h = 0; if (!m[3] && h >= 1 && h <= 6) h += 12; if (h > 23 || mi > 59) return null;
  return String(h).padStart(2, '0') + ':' + String(mi).padStart(2, '0'); }
const plusHours = (date, hm, n) => { const d = new Date(date + 'T' + hm + ':00'); d.setHours(d.getHours() + n); return d.toISOString().slice(0, 10) + 'T' + d.toTimeString().slice(0, 5) + ':00'; };
function woEvent(w) {
  const c = S.recs[w.cust] || {}, hm = parseTime(w.time), e = S.recs[w.estId] || {};
  const lines = [`${w.no}${e.no ? ' · ' + e.no : ''} — ${w.title || e.title || ''}`, c.phone ? 'Phone: ' + c.phone : '', w.crew ? 'Crew: ' + w.crew : '', '', ...(w.tasks || []).filter(t => !t.done).slice(0, 15).map(t => '☐ ' + t.text), '', 'Open in MTreno: ' + location.origin + '/#' + w.id];
  const ev = {summary: `${custName(w.cust) || 'Job'} — ${w.title || e.title || w.no}`, location: w.addr || c.addr || '', description: lines.filter((x, i, a) => x || a[i - 1]).join('\n'),
    extendedProperties: {private: {mtrenoId: w.id}}, colorId: '6'};
  if (hm) { ev.start = {dateTime: w.sched + 'T' + hm + ':00', timeZone: TZ}; ev.end = {dateTime: plusHours(w.sched, hm, num(w.hours) || 2), timeZone: TZ}; }
  else { ev.start = {date: w.sched}; ev.end = {date: addDays(w.sched, 1)}; }
  return ev;
}
/* Push one work order to Google (create / update / delete). Quiet unless asked. */
async function gSyncWO(id, loud) {
  const w = S.recs[id]; if (!w || !gCid()) return;
  if (!gReady() && !(await gEnsure())) { if (loud) toast('Connect Google Calendar on the Calendar tab first'); return; }
  try {
    if (!w.sched || w.status === 'Closed' && !w.gcalId) { if (w.gcalId && !w.sched) { await gApi('calendars/primary/events/' + encodeURIComponent(w.gcalId), {method: 'DELETE'}).catch(() => {}); put(id, {...S.recs[id], gcalId: ''}); } return; }
    const body = JSON.stringify(woEvent(w)); let ev;
    if (w.gcalId) ev = await gApi('calendars/primary/events/' + encodeURIComponent(w.gcalId), {method: 'PATCH', body}).catch(e => e.status === 404 || e.status === 410 ? null : Promise.reject(e));
    if (!ev) ev = await gApi('calendars/primary/events', {method: 'POST', body});
    put(id, {...S.recs[id], gcalId: ev.id, gcalSynced: new Date().toISOString()});
    if (loud) toast('Saved to Google Calendar');
  } catch (e) { if (e.message !== 'not-connected') toast('Google Calendar: ' + e.message); }
}
let gSyncT = {};
function gSyncSoon(id) { clearTimeout(gSyncT[id]); gSyncT[id] = setTimeout(() => gSyncWO(id), 1500); }
/* Pull: Google → MTreno. If a job's event was moved in Google Calendar, move the work order too. */
function gPullMoves(events) {
  let moved = 0;
  events.forEach(ev => { const id = ev.extendedProperties && ev.extendedProperties.private && ev.extendedProperties.private.mtrenoId; const w = id && S.recs[id]; if (!w || w.kind !== 'wo') return;
    if (ev.status === 'cancelled') return;
    const date = ev.start.date || (ev.start.dateTime || '').slice(0, 10), hm = ev.start.dateTime ? ev.start.dateTime.slice(11, 16) : '';
    const cur = parseTime(w.time) || '';
    if (date && (date !== w.sched || (hm && hm !== cur))) { const nt = hm ? new Date('2000-01-01T' + hm).toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'}).toLowerCase() : w.time;
      put(id, {...w, sched: date, time: hm ? nt : w.time, gcalId: ev.id, status: w.status === 'New' ? 'Scheduled' : w.status, updated: new Date().toISOString()}); moved++; } });
  if (moved) toast(moved + ' job' + (moved === 1 ? '' : 's') + ' updated from Google Calendar');
}

/* =========================================================================
   Calendar view
   ========================================================================= */
let calMonth = null, gEvents = {}, gErr = '';
async function gFetchMonth(ym) {
  const a = new Date(ym + '-01T00:00'); a.setDate(a.getDate() - 7); const b = new Date(ym + '-01T00:00'); b.setMonth(b.getMonth() + 1); b.setDate(b.getDate() + 7);
  const j = await gApi(`calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=2500&timeMin=${encodeURIComponent(a.toISOString())}&timeMax=${encodeURIComponent(b.toISOString())}`);
  gEvents[ym] = j.items || []; gPullMoves(gEvents[ym]); return gEvents[ym];
}
function calItems(ym) {
  const out = {}; const add = (d, it) => { if (!d) return; (out[d] = out[d] || []).push(it); };
  recs('wo').filter(w => w.sched && w.status !== 'Closed').forEach(w => add(w.sched, {t: 'job', label: (w.time ? w.time + ' ' : '') + (custName(w.cust) || w.no), sub: w.title || w.no, href: '#' + w.id, cls: 'c-job c-' + w.status, synced: !!w.gcalId}));
  recs('inv').filter(i => i.due && invStatus(i) !== 'Paid').forEach(i => add(i.due, {t: 'due', label: 'Due: ' + (custName(i.cust) || i.no), sub: i.no + ' · ' + money(calc(i).bal), href: '#' + i.id, cls: 'c-due'}));
  recs('est').filter(e => ['Sent'].includes(e.status) && e.valid).forEach(e => add(e.valid, {t: 'exp', label: 'Estimate expires: ' + (custName(e.cust) || e.no), sub: e.no, href: '#' + e.id, cls: 'c-exp'}));
  recs('todo').filter(t => t.due && !t.done).forEach(t => add(t.due, {t: 'todo', label: '☐ ' + t.text, sub: t.job ? jobLabel(t.job) : 'General', href: '#todos', cls: 'c-todo'}));
  (gEvents[ym] || []).filter(ev => ev.status !== 'cancelled' && !(ev.extendedProperties && ev.extendedProperties.private && ev.extendedProperties.private.mtrenoId)).forEach(ev => {
    const d = ev.start.date || (ev.start.dateTime || '').slice(0, 10), tm = ev.start.dateTime ? new Date(ev.start.dateTime).toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'}).toLowerCase() : '';
    if (ev.start.date && ev.end && ev.end.date) { let x = ev.start.date; while (x < ev.end.date) { add(x, {t: 'g', label: ev.summary || '(busy)', sub: 'Google Calendar', href: ev.htmlLink, ext: true, cls: 'c-g'}); x = addDays(x, 1); } }
    else add(d, {t: 'g', label: (tm ? tm + ' ' : '') + (ev.summary || '(busy)'), sub: 'Google Calendar' + (ev.location ? ' · ' + ev.location : ''), href: ev.htmlLink, ext: true, cls: 'c-g'}); });
  return out;
}
function calendar() {
  calMonth = calMonth || today().slice(0, 7);
  const ym = calMonth, first = new Date(ym + '-01T12:00'), startDow = first.getDay(), dim = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const items = calItems(ym), tdy = today(), cid = gCid(), conn = gReady() || gSrv();
  const cells = []; for (let i = 0; i < startDow; i++) cells.push(null); for (let d = 1; d <= dim; d++) cells.push(ym + '-' + String(d).padStart(2, '0')); while (cells.length % 7) cells.push(null);
  const it = x => `<a class="ci ${x.cls}" href="${esc(x.href)}" ${x.ext ? 'target="_blank" rel="noopener"' : ''} title="${esc(x.label + ' — ' + x.sub)}">${esc(x.label)}</a>`;
  const listDays = Object.keys(items).filter(d => d.startsWith(ym)).sort();
  const unsched = recs('wo').filter(w => !w.sched && ['New','Scheduled'].includes(w.status));
  $('#app').innerHTML = `<div class="row"><h1>Calendar</h1><span class="sp"></span>
    ${cid ? (conn ? `<span class="pill p-Approved">Google Calendar connected</span>${gSrv() ? '' : '<button class="btn sm pri" id="gConn" title="Stop asking me to reconnect">Keep me connected</button>'}<button class="btn sm" id="gSyncAll">Sync jobs</button>` : `<button class="btn pri" id="gConn">Connect Google Calendar</button>`) + `<button class="btn ghost sm" id="gSetup">Change Client ID</button>` : `<button class="btn" id="gSetup">Set up Google Calendar</button>`}
    <button class="btn pri" id="calNew">+ Event</button></div>
    ${gErr ? `<div class="banner">${esc(gErr)}</div>` : ''}
    <div class="row sec cal-nav"><button class="btn sm" data-m="-1" aria-label="Previous month">‹</button><h2 style="min-width:190px;text-align:center">${first.toLocaleDateString('en-US', {month: 'long', year: 'numeric'})}</h2><button class="btn sm" data-m="1" aria-label="Next month">›</button><button class="btn sm ghost" data-m="0">Today</button><span class="sp"></span>
      <span class="lg"><i class="c-job"></i>Jobs</span><span class="lg"><i class="c-todo"></i>To-dos</span><span class="lg"><i class="c-due"></i>Invoices due</span>${conn ? '<span class="lg"><i class="c-g"></i>Google</span>' : ''}</div>
    <div class="cal card"><div class="cal-h">${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d => `<div>${d}</div>`).join('')}</div>
      <div class="cal-g">${cells.map(d => d ? `<div class="cd ${d === tdy ? 'today' : ''} ${d < tdy ? 'past' : ''}" data-day="${d}"><span class="dn">${+d.slice(8)}</span>${(items[d] || []).slice(0, 4).map(it).join('')}${(items[d] || []).length > 4 ? `<span class="more">+${items[d].length - 4} more</span>` : ''}</div>` : '<div class="cd off"></div>').join('')}</div></div>
    <div class="cal-list sec">${listDays.length ? listDays.map(d => `<div class="card sec ${d === tdy ? 'today' : ''}"><h3>${fmtD(d)}${d === tdy ? ' · Today' : ''}</h3>${items[d].map(x => `<a class="cl ${x.cls}" href="${esc(x.href)}" ${x.ext ? 'target="_blank" rel="noopener"' : ''}><b>${esc(x.label)}</b><span class="note">${esc(x.sub)}</span></a>`).join('')}</div>`).join('') : '<p class="note">Nothing scheduled this month.</p>'}</div>
    ${unsched.length ? `<div class="card sec"><h2>Jobs waiting for a date</h2>${unsched.map(w => `<div class="row" style="padding:8px 0;border-bottom:1px solid var(--line)"><a href="#${esc(w.id)}"><b>${esc(custName(w.cust) || w.no)}</b></a><span class="note">${esc(w.no)} · ${esc(w.title || '')}</span><span class="sp"></span><input type="date" data-sched="${esc(w.id)}" style="max-width:170px" aria-label="Schedule ${esc(w.no)}"></div>`).join('')}</div>` : ''}`;
  document.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { const m = +b.dataset.m; if (!m) calMonth = today().slice(0, 7); else { const d = new Date(ym + '-15T12:00'); d.setMonth(d.getMonth() + m); calMonth = d.toISOString().slice(0, 7); } calendar(); calRefresh(); });
  document.querySelectorAll('.cd[data-day]').forEach(c => c.ondblclick = () => newEventModal(c.dataset.day));
  document.querySelectorAll('[data-sched]').forEach(i => i.onchange = () => { const w = S.recs[i.dataset.sched]; put(i.dataset.sched, {...w, sched: i.value, status: w.status === 'New' ? 'Scheduled' : w.status, updated: new Date().toISOString()}); gSyncSoon(i.dataset.sched); calendar(); });
  $('#calNew').onclick = () => newEventModal(tdy >= ym ? (tdy.startsWith(ym) ? tdy : ym + '-01') : ym + '-01');
  if ($('#gSetup')) $('#gSetup').onclick = gSetupModal;
  if ($('#gConn')) $('#gConn').onclick = async () => { gErr = ''; try { const m = gCid() ? await gConnectServer() : 'unavailable'; if (m === 'redirect') return; if (m === 'unavailable') await gConnect(); toast('Google Calendar connected'); await calRefresh(true); } catch (e) { gErr = e.message; calendar(); } };
  if ($('#gSyncAll')) $('#gSyncAll').onclick = async () => { const ws = recs('wo').filter(w => w.sched && w.status !== 'Closed'); for (const w of ws) await gSyncWO(w.id); toast(ws.length + ' job' + (ws.length === 1 ? '' : 's') + ' synced to Google Calendar'); calRefresh(true); };
}
async function calRefresh(force) {
  if (!calMonth) return; if (!gReady() && !(await gEnsure())) { if (location.hash === '#calendar' && !gSrv()) calendar(); return; }
  if (gEvents[calMonth] && !force) return;
  try { await gFetchMonth(calMonth); gErr = ''; } catch (e) { gErr = e.message === 'not-connected' ? '' : 'Google Calendar: ' + e.message; }
  if ((location.hash.slice(1) || 'home') === 'calendar') calendar();
}
function newEventModal(day) {
  const jobs = recs('wo').filter(w => !['Closed'].includes(w.status));
  modal(`<h2>New event</h2>
    <div class="grid2 sec"><div><label for="ne_d">Date</label><input type="date" id="ne_d" value="${esc(day)}"></div><div><label for="ne_t">Time (optional)</label><input id="ne_t" placeholder="9:00 am"></div></div>
    <div class="sec"><label for="ne_k">What is it?</label><select id="ne_k"><option value="todo">To-do (saved in MTreno)</option>${jobs.length ? '<option value="job">Schedule a work order</option>' : ''}${gReady() || gSrv() ? '<option value="g">Google Calendar event (estimate visit, meeting…)</option>' : ''}</select></div>
    <div class="sec" id="ne_jw" hidden><label for="ne_j">Work order</label><select id="ne_j">${jobs.map(w => `<option value="${esc(w.id)}">${esc(w.no)} · ${esc(custName(w.cust))} — ${esc(w.title || '')}</option>`).join('')}</select></div>
    <div class="sec" id="ne_tw"><label for="ne_x">Title</label><input id="ne_x" placeholder="Estimate walk-through at the Smith house"></div>
    <div class="sec" id="ne_lw" hidden><label for="ne_l">Address (optional)</label><input id="ne_l"></div>
    <div class="row sec"><span class="sp"></span><button class="btn" data-close>Cancel</button><button class="btn pri" id="ne_go">Save</button></div>`);
  const k = $('#ne_k'), sync = () => { $('#ne_jw').hidden = k.value !== 'job'; $('#ne_tw').hidden = k.value === 'job'; $('#ne_lw').hidden = k.value !== 'g'; };
  k.onchange = sync; if (!gReady() && !gSrv() && !jobs.length) k.value = 'todo'; sync();
  $('#ne_go').onclick = async () => { const d = $('#ne_d').value, t = $('#ne_t').value.trim(), x = $('#ne_x').value.trim(); if (!d) { toast('Pick a date'); return; }
    if (k.value === 'todo') { if (!x) { toast('Add a title'); return; } put('t-' + uid(), {kind: 'todo', job: '', text: (t ? t + ' — ' : '') + x, due: d, done: false, created: new Date().toISOString()}); }
    else if (k.value === 'job') { const id = $('#ne_j').value, w = S.recs[id]; put(id, {...w, sched: d, time: t || w.time, status: w.status === 'New' ? 'Scheduled' : w.status, updated: new Date().toISOString()}); gSyncSoon(id); }
    else { if (!x) { toast('Add a title'); return; } const hm = parseTime(t); const ev = {summary: x, location: $('#ne_l').value.trim(), start: hm ? {dateTime: d + 'T' + hm + ':00', timeZone: TZ} : {date: d}, end: hm ? {dateTime: plusHours(d, hm, 1), timeZone: TZ} : {date: addDays(d, 1)}};
      try { await gApi('calendars/primary/events', {method: 'POST', body: JSON.stringify(ev)}); toast('Added to Google Calendar'); } catch (e) { toast('Google Calendar: ' + e.message); return; } }
    $('#layer').innerHTML = ''; calendar(); calRefresh(true); };
}
function gSetupModal() {
  modal(`<h2>Connect Google Calendar</h2>
    <p>Paste the <b>OAuth Client ID</b> from your Google Cloud project (it ends in <code>.apps.googleusercontent.com</code>). Claude can walk you through creating it.</p>
    <label for="g_cid">Client ID</label><input id="g_cid" value="${esc(gCid())}" placeholder="1234567890-abc123.apps.googleusercontent.com" autocomplete="off" spellcheck="false">
    <div class="row sec"><span class="sp"></span><button class="btn" data-close>Cancel</button><button class="btn pri" id="g_save">Save &amp; connect</button></div>`);
  $('#g_save').onclick = async () => { const v = ($('#g_cid').value.match(/[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com/i) || [''])[0]; if (!v) { toast('That doesn’t look like a Google Client ID — copy it again from Google Cloud'); return; }
    G.token = null; G.exp = 0; try { localStorage.removeItem('mt_gtok'); } catch (e) {}
    await put('settings', {...set(), googleClientId: v}); $('#layer').innerHTML = ''; gErr = '';
    try { await gConnect(); toast('Google Calendar connected'); await calRefresh(true); } catch (e) { gErr = e.message; } calendar(); };
}

/* =========================================================================
   Job costs — expenses per approved estimate / work order, with profit report
   ========================================================================= */
const EXP_CATS = ['Materials', 'Subcontractor / labor', 'Equipment rental', 'Permits & fees', 'Dump / disposal', 'Fuel / travel', 'Other'];
const expFor = job => recs('exp').filter(x => x.job === job).sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.created || '').localeCompare(a.created || ''));
function jobFin(id) {
  const e = S.recs[id] || {}, contract = revisedTotal(id), xs = expFor(id), cost = xs.reduce((a, x) => a + num(x.amount), 0);
  const invs = recs('inv').filter(i => i.estId === id || i.id === e.invoiceId), paid = invs.reduce((a, i) => a + calc(i).paid, 0);
  const byCat = {}; xs.forEach(x => byCat[x.cat || 'Other'] = (byCat[x.cat || 'Other'] || 0) + num(x.amount));
  return {e, contract, cost, profit: contract - cost, margin: contract ? (contract - cost) / contract * 100 : 0, paid, invs, xs, byCat};
}
const pct = v => (Math.round(v * 10) / 10).toFixed(1) + '%';
function jobs() {
  const yr = window.__jobYr || today().slice(0, 4);
  const list = recs('est').filter(e => e.status === 'Approved').filter(e => yr === 'all' || (e.approved || e.date || '').startsWith(yr))
    .map(e => ({...jobFin(e.id), id: e.id})).sort((a, b) => (b.e.approved || b.e.date || '').localeCompare(a.e.approved || a.e.date || ''));
  const T = list.reduce((a, j) => ({c: a.c + j.contract, x: a.x + j.cost, p: a.p + j.paid}), {c: 0, x: 0, p: 0});
  const yrs = [...new Set(recs('est').filter(e => e.status === 'Approved').map(e => (e.approved || e.date || '').slice(0, 4)).filter(Boolean))].sort().reverse();
  $('#app').innerHTML = `<div class="row"><h1>Job costs</h1><span class="sp"></span><div class="chips">${[...yrs, 'all'].map(y => `<button class="chip ${yr === y ? 'on' : ''}" data-yr="${y}">${y === 'all' ? 'All years' : y}</button>`).join('')}</div></div>
   <p class="note">Every approved job with its contract (including change orders), what you spent, and your profit. Open a job to log expenses.</p>
   <div class="kpis"><div class="kpi"><small>Contract value</small><b>${money(T.c)}</b><em>${list.length} jobs</em></div><div class="kpi"><small>Expenses</small><b>${money(T.x)}</b><em>logged on jobs</em></div>
    <div class="kpi"><small>Gross profit</small><b>${money(T.c - T.x)}</b><em>${T.c ? pct((T.c - T.x) / T.c * 100) + ' margin' : '—'}</em></div><div class="kpi"><small>Collected</small><b>${money(T.p)}</b><em>${money(Math.max(0, T.c - T.p))} still owed</em></div></div>
   <div class="card"><table class="list"><thead><tr><th>Job</th><th class="hm">Approved</th><th class="num">Contract</th><th class="num">Expenses</th><th class="num">Profit</th><th class="num hm">Margin</th></tr></thead><tbody>
   ${list.map(j => `<tr class="click" data-go="#j-${esc(j.id)}"><td><b>${esc(custName(j.e.cust) || j.e.no)}</b><div class="note">${esc(j.e.no)} · ${esc(j.e.title || '')}</div></td><td class="hm">${esc(fmtD((j.e.approved || j.e.date || '').slice(0, 10)))}</td><td class="num">${money(j.contract)}</td><td class="num">${j.cost ? money(j.cost) : '<span class="note">none yet</span>'}</td><td class="num"><b style="color:${j.profit < 0 ? 'var(--bad)' : 'var(--teal)'}">${money(j.profit)}</b></td><td class="num hm">${j.contract ? pct(j.margin) : '—'}</td></tr>`).join('') || '<tr><td colspan="6" class="note">No approved jobs for this period.</td></tr>'}</tbody></table></div>`;
  document.querySelectorAll('[data-yr]').forEach(b => b.onclick = () => { window.__jobYr = b.dataset.yr; jobs(); });
  document.querySelectorAll('[data-go]').forEach(r => r.onclick = () => location.hash = r.dataset.go);
}
function jobView(id) {
  const f = jobFin(id), e = f.e; if (!e.kind) { location.hash = 'jobs'; return; }
  const c = S.recs[e.cust] || {}, wos = recs('wo').filter(w => w.estId === id), cos = approvedCOs(id);
  const cats = Object.entries(f.byCat).sort((a, b) => b[1] - a[1]);
  $('#app').innerHTML = `<div class="row"><a class="btn ghost" href="#jobs">← Job costs</a><span class="sp"></span><button class="btn" id="jPdf">Download report (PDF)</button></div>
   <div class="row"><h1>${esc(custName(e.cust) || 'Job')}</h1><span class="pill">${esc(e.no)}</span></div>
   <p class="note">${esc(e.title || '')}${e.addr || c.addr ? ' · ' + esc(e.addr || c.addr) : ''} · <a href="#${esc(id)}">Open estimate</a>${wos.map(w => ` · <a href="#${esc(w.id)}">${esc(w.no)}</a>`).join('')}${f.invs.map(i => ` · <a href="#${esc(i.id)}">${esc(i.no)}</a>`).join('')}</p>
   <div class="kpis"><div class="kpi"><small>Contract</small><b>${money(f.contract)}</b><em>${cos.length ? `estimate ${money(calc(e).total)} + ${cos.length} change order${cos.length === 1 ? '' : 's'}` : 'estimate total'}</em></div>
    <div class="kpi"><small>Expenses</small><b>${money(f.cost)}</b><em>${f.xs.length} entr${f.xs.length === 1 ? 'y' : 'ies'}</em></div>
    <div class="kpi"><small>Gross profit</small><b style="color:${f.profit < 0 ? 'var(--bad)' : ''}">${money(f.profit)}</b><em>${pct(f.margin)} margin</em></div>
    <div class="kpi"><small>Collected</small><b>${money(f.paid)}</b><em>${money(Math.max(0, f.contract - f.paid))} still owed</em></div></div>
   <div class="ed"><div>
    <div class="card"><div class="row"><h2>Expenses</h2><span class="sp"></span></div>
     <form class="exp-add sec" id="xAdd"><div><label for="x_d">Date</label><input type="date" id="x_d" value="${today()}"></div><div><label for="x_v">Paid to</label><input id="x_v" placeholder="Home Depot, Oleg, TV Door & Trim…" list="x_vl"><datalist id="x_vl">${[...new Set([...recs('sub').map(k => k.name), ...recs('exp').map(x => x.vendor)].filter(Boolean))].map(v => `<option value="${esc(v)}">`).join('')}</datalist></div>
      <div><label for="x_c">Category</label><select id="x_c">${EXP_CATS.map(k => `<option>${k}</option>`).join('')}</select></div><div><label for="x_a">Amount</label><input id="x_a" inputmode="decimal" placeholder="0.00"></div>
      <div style="grid-column:1/-1"><label for="x_n">Note (optional)</label><input id="x_n" placeholder="What it was for"></div><div style="grid-column:1/-1"><button class="btn pri">+ Add expense</button></div></form>
     <table class="list sec"><thead><tr><th>Date</th><th>Paid to</th><th class="hm">Category</th><th class="num">Amount</th><th></th></tr></thead><tbody>
     ${f.xs.map(x => `<tr><td>${esc(fmtD(x.date))}</td><td><b>${esc(x.vendor || '—')}</b>${x.note ? `<div class="note">${esc(x.note)}</div>` : ''}${x.src && S.recs[x.src] ? `<div class="note">📄 from ${esc(S.recs[x.src].name)}</div>` : ''}${subOf(x) && S.recs[subOf(x)] ? `<div class="note"><a href="#${esc(subOf(x))}">👷 in ${esc(S.recs[subOf(x)].name || 'contractor')}'s payments</a></div>` : ''}<div class="note sm-only">${esc(x.cat)}</div></td><td class="hm">${esc(x.cat)}</td><td class="num">${money(x.amount)}</td><td class="x"><button class="btn ghost sm" data-xdel="${esc(x.id)}" aria-label="Delete expense">✕</button></td></tr>`).join('') || '<tr><td colspan="5" class="note">No expenses logged yet.</td></tr>'}
     </tbody>${f.xs.length ? `<tfoot><tr><td colspan="3"><b>Total expenses</b></td><td class="num"><b>${money(f.cost)}</b></td><td></td></tr></tfoot>` : ''}</table></div>
    ${jobFilesCard(id)}
    ${jobTodosCard(id)}
   </div><div class="rail"><div class="card"><h2>Profit &amp; loss</h2>
    <div class="tl sec"><span>Estimate</span><span>${money(calc(e).total)}</span></div>${cos.map(co => `<div class="tl"><span>${esc(co.no)}</span><span>${money(calc(co).total)}</span></div>`).join('')}
    <div class="tl b"><span>Contract total</span><span>${money(f.contract)}</span></div>
    ${cats.map(([k, v]) => `<div class="tl"><span>− ${esc(k)}</span><span>${money(v)}</span></div>`).join('')}
    <div class="tl b"><span>Gross profit</span><span style="color:${f.profit < 0 ? 'var(--bad)' : 'var(--teal)'}">${money(f.profit)}</span></div>
    <div class="tl"><span>Margin</span><span>${pct(f.margin)}</span></div>
    ${cats.length ? `<div class="bars sec">${cats.map(([k, v]) => `<div class="bar-r"><span>${esc(k)}</span><div class="bar"><i style="width:${Math.max(2, v / f.cost * 100)}%"></i></div><span class="num">${Math.round(v / f.cost * 100)}%</span></div>`).join('')}</div>` : ''}
    <div class="tl b sec"><span>Collected so far</span><span>${money(f.paid)}</span></div></div></div></div>`;
  $('#xAdd').onsubmit = ev => { ev.preventDefault(); const a = num($('#x_a').value); if (!a) { toast('Enter an amount'); return; }
    const vend = $('#x_v').value.trim(), sub = subFor(vend);
    put('x-' + uid(), {kind: 'exp', job: id, date: $('#x_d').value || today(), vendor: vend, ...(sub ? {sub} : {}), cat: $('#x_c').value, amount: a, note: $('#x_n').value.trim(), created: new Date().toISOString()}); jobView(id);
    toast(sub ? `Expense added — also under ${S.recs[sub].name || 'the contractor'}'s payments` : 'Expense added'); };
  $('#x_v').onchange = () => { if (subFor($('#x_v').value)) $('#x_c').value = 'Subcontractor / labor'; };
  document.querySelectorAll('[data-xdel]').forEach(b => b.onclick = () => ask('Delete this expense?', () => { put(b.dataset.xdel, null); jobView(id); }));
  bindTodos(() => jobView(id));
  bindJobFiles(id, () => jobView(id));
  $('#jPdf').onclick = () => jobPdf(id);
}
async function jobPdf(id) {
  try { await loadLibs(); } catch (e) { toast('Could not load the PDF tools — check your connection.'); return; }
  const f = jobFin(id), e = f.e, s = set(), {jsPDF} = window.jspdf, doc = new jsPDF({unit: 'pt', format: 'letter'}), M = 48;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.text('JOB FINANCIAL REPORT', M, 60);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.text([s.company || '', `${custName(e.cust)} · ${e.no} · ${e.title || ''}`, e.addr || '', 'Printed ' + fmtD(today())].filter(Boolean), M, 80);
  doc.autoTable({startY: 130, margin: {left: M, right: M}, head: [['Summary', '']], body: [['Contract (estimate + change orders)', money(f.contract)], ['Expenses', money(f.cost)], ['Gross profit', money(f.profit)], ['Margin', pct(f.margin)], ['Collected', money(f.paid)], ['Still owed', money(Math.max(0, f.contract - f.paid))]], columnStyles: {1: {halign: 'right'}}, headStyles: {fillColor: [31, 58, 95]}});
  const cats = Object.entries(f.byCat); if (cats.length) doc.autoTable({startY: doc.lastAutoTable.finalY + 16, margin: {left: M, right: M}, head: [['Expenses by category', 'Amount', '% of costs']], body: cats.map(([k, v]) => [k, money(v), Math.round(v / f.cost * 100) + '%']), columnStyles: {1: {halign: 'right'}, 2: {halign: 'right'}}, headStyles: {fillColor: [18, 165, 148]}});
  doc.autoTable({startY: doc.lastAutoTable.finalY + 16, margin: {left: M, right: M}, head: [['Date', 'Paid to', 'Category', 'Note', 'Amount']], body: f.xs.length ? f.xs.map(x => [fmtD(x.date), x.vendor || '', x.cat || '', x.note || '', money(x.amount)]) : [['', 'No expenses logged', '', '', '']], foot: f.xs.length ? [['', '', '', 'Total', money(f.cost)]] : undefined, columnStyles: {4: {halign: 'right'}}, headStyles: {fillColor: [242, 100, 48]}, footStyles: {fillColor: [238, 241, 245], textColor: 20, fontStyle: 'bold'}});
  const name = `${e.no} ${custName(e.cust)} - Job report.pdf`.replace(/[\\/:*?"<>|]/g, '');
  const blob = doc.output('blob'), url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* =========================================================================
   Job files — any file stored online per job (Supabase Storage, private bucket "files").
   Spreadsheets (.xlsx/.xls/.csv) can be read in the app and their costs pulled into Job costs.
   ========================================================================= */
const FILE_MAX = 50 * 1024 * 1024;
const filesFor = job => recs('file').filter(f => f.job === job).sort((a, b) => (b.added || '').localeCompare(a.added || ''));
const isSheet = n => /\.(xlsx|xlsm|xls|csv)$/i.test(n || '');
const fSize = b => b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
let xlsxLib = null;
const loadXlsx = () => xlsxLib || (xlsxLib = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; s.onload = ok; s.onerror = () => { xlsxLib = null; no(new Error('Could not load the spreadsheet reader — check your connection.')); }; document.head.appendChild(s); }));
function jobFilesCard(id) {
  const fs = filesFor(id);
  return `<div class="card"><div class="row"><h2>Files</h2><span class="sp"></span><label class="btn pri" for="fl_in" id="fl_lbl">+ Upload files</label><input type="file" id="fl_in" multiple hidden></div>
   <p class="note">Spreadsheets, PDFs, receipts, permits — stored online with your account, private to you. For a spreadsheet, tap <b>Pull costs</b> to bring its numbers into this job's expenses.</p>
   ${fs.length ? `<table class="list sec"><tbody>${fs.map(f => `<tr><td><b>${esc(f.name)}</b><div class="note">${fSize(f.size || 0)} · ${esc(fmtD((f.updatedAt || f.added || '').slice(0, 10)))}${f.pulled ? ` · ${f.pulled.n} cost${f.pulled.n === 1 ? '' : 's'} pulled, ${money(f.pulled.total)}` : ''}</div></td>
     <td class="x" style="white-space:nowrap">${isSheet(f.name) ? `<button class="btn sm" data-fview="${esc(f.id)}">${f.pulled ? 'Update costs' : 'Pull costs'}</button> ` : ''}<button class="btn ghost sm" data-fopen="${esc(f.id)}">Open</button> <button class="btn ghost sm" data-frep="${esc(f.id)}" title="Upload a newer version of this file">Replace</button> <button class="btn ghost sm" data-fdel="${esc(f.id)}" aria-label="Delete file">✕</button></td></tr>`).join('')}</tbody></table>` : '<p class="note sec">No files yet.</p>'}
   <input type="file" id="fl_rep" hidden></div>`;
}
async function fileUpload(file, job, keepId) {
  if (file.size > FILE_MAX) throw new Error(`${file.name} is over 50 MB`);
  const ext = (file.name.match(/\.[a-z0-9]{1,6}$/i) || [''])[0].toLowerCase(), path = `${me.id}/${job}/${uid()}${ext}`;
  const {error} = await sb.storage.from('files').upload(path, file, {contentType: file.type || 'application/octet-stream', upsert: false});
  if (error) throw new Error(/bucket not found/i.test(error.message) ? 'File storage isn’t set up yet — run supabase/files.sql in Supabase first.' : error.message);
  const now = new Date().toISOString();
  if (keepId) { const old = S.recs[keepId]; if (old.path) sb.storage.from('files').remove([old.path]).catch(() => {});
    await put(keepId, {...old, name: file.name, path, size: file.size, type: file.type, updatedAt: now}); return keepId; }
  const fid = 'f-' + uid(); await put(fid, {kind: 'file', job, name: file.name, path, size: file.size, type: file.type, added: now}); return fid;
}
function bindJobFiles(id, redraw) {
  const inp = $('#fl_in'); if (!inp) return;
  inp.onchange = async () => { const files = [...inp.files]; inp.value = ''; let n = 0, ok = 0, last = null;
    for (const f of files) { n++; $('#fl_lbl').textContent = `Uploading ${n} of ${files.length}…`;
      try { last = await fileUpload(f, id); ok++; } catch (e) { toast('Not uploaded: ' + (e.message || e)); } }
    redraw(); if (ok) toast(ok === 1 ? 'File uploaded' : ok + ' files uploaded');
    if (ok === 1 && files.length === 1 && isSheet(files[0].name)) sheetPull(last, redraw); };
  document.querySelectorAll('[data-fopen]').forEach(b => b.onclick = async () => { const f = S.recs[b.dataset.fopen];
    const w = window.open('', '_blank'); const {data, error} = await sb.storage.from('files').createSignedUrl(f.path, 3600, {download: f.name});
    if (error) { if (w) w.close(); toast('Could not open: ' + error.message); return; } if (w) w.location = data.signedUrl; else location.href = data.signedUrl; });
  document.querySelectorAll('[data-fview]').forEach(b => b.onclick = () => sheetPull(b.dataset.fview, redraw));
  document.querySelectorAll('[data-fdel]').forEach(b => b.onclick = () => { const f = S.recs[b.dataset.fdel], pulled = recs('exp').filter(x => x.src === b.dataset.fdel);
    ask(`Delete ${f.name}?${pulled.length ? ` The ${pulled.length} cost${pulled.length === 1 ? '' : 's'} pulled from it will be removed from this job too.` : ''}`, async () => {
      pulled.forEach(x => put(x.id, null)); if (f.path) await sb.storage.from('files').remove([f.path]).catch(() => {}); put(b.dataset.fdel, null); redraw(); toast('File deleted'); }); });
  const rep = $('#fl_rep'); let repId = null;
  document.querySelectorAll('[data-frep]').forEach(b => b.onclick = () => { repId = b.dataset.frep; rep.click(); });
  rep.onchange = async () => { const file = rep.files[0]; rep.value = ''; if (!file || !repId) return; const had = S.recs[repId].pulled;
    try { toast('Uploading…'); await fileUpload(file, id, repId); redraw(); toast('File replaced'); if (had && isSheet(file.name)) sheetPull(repId, redraw); }
    catch (e) { toast('Not replaced: ' + (e.message || e)); } };
}

/* ---- reading a spreadsheet and pulling its costs ---- */
const COLS = [['date', 'Date', /date|day|when/i], ['vendor', 'Paid to', /vendor|paid\s*to|payee|store|supplier|company|sub\b|contractor|who|from/i],
  ['note', 'Description', /desc|item|note|memo|detail|for\b|what|material|work|product/i], ['cat', 'Category', /cat|type|kind|class|account/i],
  ['amount', 'Amount', /^(?!.*paid\s*to)(?=.*(amount|amt|cost|total|price|paid|spent|expense|\$|sum|debit))/i]];
const AMT_STRICT = /^\s*(total|amount|amt|cost|price)\b/i;
function guessCat(t) { t = String(t || '').toLowerCase(); if (!t) return '';
  return /sub|labor|labour|contractor|wage|crew|helper|install/.test(t) ? 'Subcontractor / labor' : /rent|rental|equip|tool/.test(t) ? 'Equipment rental' : /permit|fee|inspect|license/.test(t) ? 'Permits & fees'
    : /dump|disposal|haul|trash|landfill/.test(t) ? 'Dump / disposal' : /fuel|gas|travel|mileage|diesel/.test(t) ? 'Fuel / travel' : /material|lumber|supply|supplies|home depot|\bhd\b|lowe|paint|sherwin|cost-?less|door|trim|tile|drywall|hardware|floor|cabinet|counter|appliance|fixture/.test(t) ? 'Materials' : ''; }
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function sheetDate(v) { if (v instanceof Date && !isNaN(v)) return ymd(new Date(v.getTime() + 3600000)); // spreadsheet dates can land a few seconds before midnight
  if (typeof v === 'number' && v > 20000 && v < 80000) return new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10);
  const d = new Date(String(v || '')); return isNaN(d) || !String(v || '').trim() ? '' : new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
const isMoney = v => typeof v === 'number' ? isFinite(v) : /^\s*\(?-?\$?\s*-?[\d,]+(\.\d+)?\)?\s*$/.test(String(v ?? ''));
const toAmt = v => { if (typeof v === 'number') return v; const s = String(v ?? ''); const n = num(s); return /^\s*\(.*\)\s*$/.test(s) ? -Math.abs(n) : n; };
const TOTAL_ROW = /^\s*(sub\s*-?\s*total|grand\s*total|net\s*total|total(\s*(cost|costs|expenses?|due))?|balance(\s*due)?|profit|advances?|net\s*expenses?\s*due)\s*:?\s*$/i;
// does column j hold mostly numbers in the table body (stops at the first Total line, so notes below the table don't count)
const numCol = (rows, hdr, j) => { let n = 0, t = 0; for (const r of rows.slice(hdr + 1, hdr + 300)) { if (r.some(c => typeof c === 'string' && TOTAL_ROW.test(c))) break; const v = r[j]; if (typeof v === 'number') n++; else if (typeof v === 'string' && v.trim()) t++; } return n > t; };
function guessMap(rows) {
  let best = 0, hdr = 0; rows.slice(0, 30).forEach((r, i) => { const sc = r.filter(c => typeof c === 'string' && COLS.some(([, , re]) => re.test(c))).length; if (sc > best) { best = sc; hdr = i; } });
  const h = rows[hdr] || [], width = Math.max(0, ...rows.slice(0, 200).map(r => r.length)), map = {hdr: best ? hdr : -1}, used = new Set();
  for (const [k, , re] of [COLS[4], COLS[0], COLS[1], COLS[3], COLS[2]]) { // amount first so "material cost" lands on amount
    let c = -1; if (k === 'amount') for (let j = 0; j < width; j++) if (typeof h[j] === 'string' && AMT_STRICT.test(h[j])) c = j; // rightmost Total/Amount column
    if (c < 0) for (let j = 0; j < width; j++) if (!used.has(j) && typeof h[j] === 'string' && re.test(h[j]) && (k === 'amount' || k === 'date' || !numCol(rows, hdr, j))) { c = j; break; }
    if (k === 'amount' && c < 0) { let bestN = 0; for (let j = 0; j < width; j++) { const n = rows.slice(hdr + 1).filter(r => typeof r[j] === 'number').length; if (n > bestN) { bestN = n; c = j; } } }
    map[k] = c; if (c >= 0) used.add(c); }
  return map;
}
function sheetRows(rows, m, defCat) {
  const out = [], H = m.hdr >= 0 ? rows[m.hdr] || [] : [], mapped = [m.date, m.vendor, m.note, m.cat, m.amount];
  // money columns per vendor/type (Labor, Home Depot, Cabinets, Misc…) that feed a Total column
  const spreadCols = H.map((hd, j) => j).filter(j => !mapped.includes(j) && typeof H[j] === 'string' && H[j].trim() && numCol(rows, m.hdr, j));
  rows.slice(m.hdr + 1).forEach((r, i) => { if (m.amount < 0) return; const raw = r[m.amount]; if (raw == null || raw === '' || !isMoney(raw)) return;
    const amount = Math.round(toAmt(raw) * 100) / 100; if (!amount) return;
    if (r.some(c => typeof c === 'string' && TOTAL_ROW.test(c))) return; // Total / Subtotal / Profit lines, wherever the label sits
    const txt = [m.vendor, m.note, m.cat].filter(c => c >= 0).map(c => String(r[c] ?? '')).join(' ') + ' ' + String(r[0] ?? '');
    if (/\b(sub\s*-?\s*total|total|balance|profit|contract|estimate|budget|income|deposit|payment received)\b/i.test(txt)) return;
    const catTxt = m.cat >= 0 ? String(r[m.cat] ?? '') : '', note = m.note >= 0 ? String(r[m.note] ?? '').trim() : '', who = m.vendor >= 0 ? String(r[m.vendor] ?? '').trim() : '';
    const rowCat = EXP_CATS.find(c => c.toLowerCase() === catTxt.trim().toLowerCase());
    const date = m.date >= 0 ? sheetDate(r[m.date]) : '', row = m.hdr + i + 2;
    const parts = spreadCols.filter(j => typeof r[j] === 'number' && r[j] !== 0), partSum = parts.reduce((a, j) => a + r[j], 0);
    if (parts.length && Math.abs(partSum - amount) < 0.01) { // split the row: one cost per column, so Home Depot isn't filed as labor
      parts.forEach(j => { const colHd = String(H[j]).trim(), person = /labor|labour|contractor|sub\b|crew|misc|other/i.test(colHd);
        const vendor = person ? (who || note) : colHd, n = person && !who ? '' : note;
        out.push({row, date, vendor, note: n, cat: rowCat || guessCat(colHd) || guessCat(catTxt) || guessCat(n + ' ' + vendor) || defCat, amount: Math.round(r[j] * 100) / 100}); });
      return; }
    const spread = parts[0] ?? -1, colHd = spread >= 0 ? String(H[spread]).trim() : '';
    const vendor = who || (colHd && !/labor|misc|other|contractor/i.test(colHd) ? colHd : '') || (colHd ? note : '');
    const cat = rowCat || guessCat(catTxt) || guessCat(colHd) || guessCat(note + ' ' + vendor) || defCat;
    out.push({row, date, vendor, note: vendor === note ? '' : note, cat, amount}); });
  return out;
}
async function sheetPull(fid, redraw) {
  const f = S.recs[fid]; if (!f) return;
  modal(`<h2>${esc(f.name)}</h2><p class="note">Reading the spreadsheet…</p>`);
  let wb; try { await loadXlsx(); const {data, error} = await sb.storage.from('files').download(f.path); if (error) throw error;
    wb = XLSX.read(await data.arrayBuffer(), {type: 'array', cellDates: true}); }
  catch (e) { modal(`<h2>Couldn’t read this file</h2><p>${esc(e.message || String(e))}</p><div class="row"><span class="sp"></span><button class="btn" data-close>Close</button></div>`); return; }
  const prev = f.map || {}; let sheet = wb.SheetNames.includes(prev.sheet) ? prev.sheet : wb.SheetNames[0], rows, m, view = 'costs';
  const load = (keep) => { rows = XLSX.utils.sheet_to_json(wb.Sheets[sheet], {header: 1, raw: true, defval: ''}); m = keep && prev.sheet === sheet && prev.amount != null && prev.v === 2 ? {...prev} : {...guessMap(rows), v: 2}; m.def = m.def || 'Materials'; };
  load(true);
  const colName = j => { const h = m.hdr >= 0 && rows[m.hdr] ? String(rows[m.hdr][j] ?? '').trim() : ''; return XLSX.utils.encode_col(j) + (h ? ' — ' + h : ''); };
  const draw = () => {
    const width = Math.max(1, ...rows.slice(0, 300).map(r => r.length)), items = sheetRows(rows, m, m.def), total = items.reduce((a, x) => a + x.amount, 0), old = recs('exp').filter(x => x.src === fid);
    const sel = (k, lbl) => `<div><label for="m_${k}">${lbl}</label><select id="m_${k}" data-m="${k}"><option value="-1">— none —</option>${Array.from({length: width}, (_, j) => `<option value="${j}" ${m[k] === j ? 'selected' : ''}>${esc(colName(j))}</option>`).join('')}</select></div>`;
    $('#layer .card').innerHTML = `<div class="row"><h2 style="margin:0">${esc(f.name)}</h2><span class="sp"></span><div class="chips"><button class="chip ${view === 'costs' ? 'on' : ''}" data-v="costs">Pull costs</button><button class="chip ${view === 'sheet' ? 'on' : ''}" data-v="sheet">View sheet</button></div></div>
     ${wb.SheetNames.length > 1 ? `<div class="sec"><label for="m_sheet">Sheet (tab)</label><select id="m_sheet">${wb.SheetNames.map(n => `<option ${n === sheet ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>` : ''}
     ${view === 'sheet' ? `<div class="sec" style="overflow:auto;max-height:60vh"><table class="list" style="font-size:13px"><tbody>${rows.slice(0, 300).map((r, i) => `<tr><td class="note">${i + 1}</td>${Array.from({length: width}, (_, j) => { const v = r[j]; return `<td${typeof v === 'number' ? ' class="num"' : ''}>${esc(v instanceof Date ? fmtD(sheetDate(v)) : typeof v === 'number' ? (Number.isInteger(v) ? String(v) : v.toFixed(2)) : String(v ?? ''))}</td>`; }).join('')}</tr>`).join('')}</tbody></table>${rows.length > 300 ? `<p class="note">Showing the first 300 of ${rows.length} rows.</p>` : ''}</div>
      <div class="row sec"><span class="sp"></span><button class="btn" data-close>Close</button></div>` : `
     <p class="note sec">Tell MTreno which columns hold what. It guessed from your headers — fix any that are wrong. Rows with no amount, and rows that say “total”, are skipped.</p>
     <div class="sec" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px">
      <div><label for="m_hdr">Header row</label><select id="m_hdr" data-m="hdr"><option value="-1">No header row</option>${rows.slice(0, 30).map((r, i) => `<option value="${i}" ${m.hdr === i ? 'selected' : ''}>Row ${i + 1}: ${esc(r.filter(c => c !== '').slice(0, 3).join(' · ').slice(0, 40))}</option>`).join('')}</select></div>
      ${sel('amount', 'Amount (required)')}${sel('date', 'Date')}${sel('vendor', 'Paid to')}${sel('note', 'Description')}${sel('cat', 'Category')}
      <div><label for="m_def">Category when unclear</label><select id="m_def">${EXP_CATS.map(c => `<option ${c === m.def ? 'selected' : ''}>${c}</option>`).join('')}</select></div></div>
     <div class="sec" style="overflow:auto;max-height:42vh"><table class="list" style="font-size:13px"><thead><tr><th>Row</th><th>Date</th><th>Paid to</th><th>Description</th><th>Category</th><th class="num">Amount</th></tr></thead><tbody>
      ${items.map(x => `<tr><td class="note">${x.row}</td><td>${esc(x.date ? fmtD(x.date) : '—')}</td><td>${esc(x.vendor || '—')}</td><td>${esc(x.note)}</td><td>${esc(x.cat)}</td><td class="num">${money(x.amount)}</td></tr>`).join('') || `<tr><td colspan="6" class="note">${m.amount < 0 ? 'Pick the Amount column above.' : 'No cost rows found with these settings.'}</td></tr>`}
      </tbody>${items.length ? `<tfoot><tr><td colspan="5"><b>${items.length} cost${items.length === 1 ? '' : 's'}</b></td><td class="num"><b>${money(total)}</b></td></tr></tfoot>` : ''}</table></div>
     ${old.length ? `<p class="note sec">This replaces the ${old.length} cost${old.length === 1 ? '' : 's'} (${money(old.reduce((a, x) => a + num(x.amount), 0))}) pulled from this file last time. Expenses you typed in by hand aren’t touched.</p>` : ''}
     <div class="row sec"><span class="sp"></span><button class="btn" data-close>Cancel</button><button class="btn pri" id="m_go" ${items.length ? '' : 'disabled'}>${old.length ? 'Update' : 'Add'} ${items.length} cost${items.length === 1 ? '' : 's'} to this job</button></div>`}`;
    const L = $('#layer');
    L.querySelectorAll('[data-close]').forEach(b => b.onclick = () => L.innerHTML = '');
    L.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { view = b.dataset.v; draw(); });
    const sh = $('#m_sheet'); if (sh) sh.onchange = () => { sheet = sh.value; load(false); draw(); };
    L.querySelectorAll('[data-m]').forEach(s => s.onchange = () => { m[s.dataset.m] = +s.value; draw(); });
    const df = $('#m_def'); if (df) df.onchange = () => { m.def = df.value; draw(); };
    const go = $('#m_go'); if (go) go.onclick = () => { const now = new Date().toISOString();
      old.forEach(x => put(x.id, null));
      items.forEach(x => { const sub = subFor(x.vendor); put('x-' + uid(), {kind: 'exp', job: f.job, src: fid, date: x.date || today(), vendor: x.vendor, ...(sub ? {sub} : {}), cat: x.cat, amount: x.amount, note: x.note, created: now}); });
      put(fid, {...S.recs[fid], map: {...m, sheet}, pulled: {n: items.length, total: Math.round(total * 100) / 100, at: now}});
      L.innerHTML = ''; redraw(); toast(`${items.length} cost${items.length === 1 ? '' : 's'} ${old.length ? 'updated' : 'added'} from ${f.name}`); };
  };
  draw();
}

/* =========================================================================
   Contractors / subs — contact + tax info (private; only you can read your records)
   ========================================================================= */
let kq = '';
const taxMask = v => { const d = String(v || '').replace(/\D/g, ''); return d ? '•••' + d.slice(-4) : ''; };
// which contractor an expense's "Paid to" means: full name or business name, or a first name only one contractor has
const nmz = v => String(v || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
let subCache = {key: '', at: 0, ks: [], map: new Map()};
function subFor(vendor) { const v = nmz(vendor); if (!v) return '';
  if (Date.now() - subCache.at > 300) { const ks = recs('sub'), key = ks.map(k => k.id + ':' + k.name + ':' + (k.company || '')).join('|');
    subCache = subCache.key === key ? {...subCache, at: Date.now()} : {key, at: Date.now(), ks, map: new Map()}; }
  if (subCache.map.has(v)) return subCache.map.get(v);
  const id = subMatch(subCache.ks, v); subCache.map.set(v, id); return id; }
function subMatch(ks, v) {
  const hit = ks.find(k => nmz(k.name) === v || (k.company && nmz(k.company) === v)); if (hit) return hit.id;
  if (!v.includes(' ')) { const firsts = ks.filter(k => nmz(k.name).split(' ')[0] === v); if (firsts.length === 1) return firsts[0].id; }
  return ''; }
const subOf = x => x.sub || subFor(x.vendor);
const subPays = k => recs('exp').filter(x => x.sub === k.id || (!x.sub && subFor(x.vendor) === k.id)).sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.created || '').localeCompare(a.created || ''));
const subPaid = (k, yr) => subPays(k).filter(x => !yr || (x.date || '').startsWith(yr)).reduce((a, x) => a + (+x.amount || 0), 0);
const payYears = list => [...new Set([today().slice(0, 4), ...list.map(x => (x.date || '').slice(0, 4)).filter(Boolean)])].sort().reverse();
function contractors() {
  const yrs = payYears(recs('sub').flatMap(subPays)), yr = window.__kYr && yrs.includes(window.__kYr) ? window.__kYr : yrs[0];
  const a = recs('sub').sort((x, y) => (x.name || '').localeCompare(y.name || '')).filter(k => !kq || [k.name, k.company, k.trade, k.phone, k.email, k.addr].join(' ').toLowerCase().includes(kq.toLowerCase()));
  $('#app').innerHTML = `<div class="row"><h1>Contractors</h1><span class="sp"></span><button class="btn pri" id="newK">+ Add contractor</button></div>
  <div class="row sec"><input id="kq" placeholder="Search name, trade, phone" value="${esc(kq)}" style="max-width:360px"><span class="note">${recs('sub').length} contractors</span><span class="sp"></span><label for="kYr" class="note">Totals for</label><select id="kYr" class="sortsel" style="width:auto;max-width:120px">${yrs.map(y => `<option ${y === yr ? 'selected' : ''}>${y}</option>`).join('')}</select><span class="note">Total paid: <b>${money(recs('sub').reduce((a, k) => a + subPaid(k, yr), 0))}</b></span></div>
  <div class="card sec">${a.length ? `<table class="list"><thead><tr><th>Name</th><th class="hm">Trade</th><th class="hm">Phone</th><th class="hm">Tax ID</th><th class="num">Paid ${yr}</th></tr></thead><tbody>${a.map(k => `<tr class="click" data-go="#${esc(k.id)}"><td><b>${esc(k.name)}</b>${k.company ? `<div class="note">${esc(k.company)}</div>` : ''}</td><td class="hm">${esc(k.trade || '')}</td><td class="hm">${esc(k.phone || '')}</td><td class="hm">${k.tin ? `${esc(k.tinType || 'EIN')} ${esc(taxMask(k.tin))}` : '<span class="note">Missing</span>'}</td><td class="num">${money(subPaid(k, yr))}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">No contractors yet. Add your subs, helpers and trades here.</div>'}</div>`;
  const qi = $('#kq'); qi.oninput = () => { kq = qi.value; clearTimeout(qi.t); qi.t = setTimeout(() => { contractors(); const n = $('#kq'); n.focus(); n.setSelectionRange(kq.length, kq.length); }, 250); };
  $('#kYr').onchange = () => { window.__kYr = $('#kYr').value; contractors(); };
  bindRows(); $('#newK').onclick = () => { const id = 'k-' + uid(); put(id, {kind: 'sub', name: '', created: today()}); location.hash = id; };
}
function subEditor(h) {
  const k = S.recs[h] && {...S.recs[h], id: h}; if (!k) { location.hash = 'contractors'; return; }
  const all = subPays(k), yrs = payYears(all), yr = window.__kYr && yrs.includes(window.__kYr) ? window.__kYr : yrs[0], xs = all.filter(x => (x.date || '').startsWith(yr));
  const jobsOpt = recs('est').filter(e => e.status === 'Approved').sort((a, b) => (custName(a.cust) || '').localeCompare(custName(b.cust) || ''));
  const f = (key, l, t = 'text', ph = '') => `<div><label for="k_${key}">${l}</label><input id="k_${key}" type="${t}" data-k="${key}" value="${esc(k[key] || '')}" placeholder="${esc(ph)}"></div>`;
  $('#app').innerHTML = `<div class="row"><a class="btn ghost" href="#contractors">← Contractors</a></div>
  <div class="card sec"><h2>Contractor</h2><div class="grid2 sec">
    ${f('name', 'Name', 'text', 'Full name')}${f('company', 'Business name')}${f('trade', 'Trade', 'text', 'Tile, drywall, plumbing…')}${f('phone', 'Phone', 'tel')}${f('email', 'Email', 'email')}${f('addr', 'Address', 'text', 'Street, city, state, ZIP')}
  </div></div>
  <div class="card sec"><h2>Tax info</h2><p class="note">For 1099s. Only you can see this. It never shows on estimates, invoices or anything sent to customers.</p><div class="grid2 sec">
    <div><label for="k_tinType">Tax ID type</label><select id="k_tinType" data-k="tinType">${['EIN', 'SSN'].map(t => `<option ${(k.tinType || 'EIN') === t ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div><label for="k_tin">EIN or Social Security number</label><div class="row" style="gap:6px;flex-wrap:nowrap"><input id="k_tin" type="password" data-k="tin" value="${esc(k.tin || '')}" autocomplete="off" inputmode="numeric" placeholder="${(k.tinType || 'EIN') === 'SSN' ? '123-45-6789' : '12-3456789'}"><button class="btn sm" id="k_show" type="button">Show</button></div></div>
    <div><label for="k_w9">W-9 on file</label><select id="k_w9" data-k="w9">${['', 'Yes', 'No'].map(t => `<option value="${t}" ${(k.w9 || '') === t ? 'selected' : ''}>${t || '—'}</option>`).join('')}</select></div>
  </div></div>
  <div class="card sec"><label for="k_notes">Notes</label><textarea id="k_notes" data-k="notes">${esc(k.notes || '')}</textarea>
  <div class="row sec"><span class="note" id="ks">Changes save automatically</span><span class="sp"></span>${k.phone ? `<a class="btn" href="tel:${esc(k.phone.replace(/[^0-9+]/g, ''))}">Call</a>` : ''}<button class="btn" id="kdel">Delete</button></div></div>
  <div class="card sec" id="kpay"><div class="row"><h2>Payments</h2><span class="sp"></span><label for="kpYr" class="note">Year</label><select id="kpYr" class="sortsel" style="width:auto;max-width:120px">${yrs.map(y => `<option ${y === yr ? 'selected' : ''}>${y}</option>`).join('')}</select></div>
    <div class="kp-tot sec"><div><span class="note">Paid in ${yr}</span><b>${money(subPaid(k, yr))}</b></div><div><span class="note">All time</span><b>${money(subPaid(k))}</b></div><div><span class="note">Payments in ${yr}</span><b>${xs.length}</b></div></div>
    <form class="exp-add sec" id="kpAdd"><div><label for="kp_d">Date paid</label><input type="date" id="kp_d" value="${today()}"></div><div><label for="kp_a">Amount</label><input id="kp_a" inputmode="decimal" placeholder="0.00"></div>
      <div><label for="kp_m">Paid by</label><select id="kp_m">${['Check', 'Cash', 'Zelle', 'Venmo', 'Bank transfer', 'Card', 'Other'].map(m => `<option>${m}</option>`).join('')}</select></div>
      <div><label for="kp_j">Job (optional)</label><select id="kp_j"><option value="">No job</option>${jobsOpt.map(e => `<option value="${esc(e.id)}">${esc(`${custName(e.cust) || 'Customer'} — ${e.title || e.no}`)}</option>`).join('')}</select></div>
      <div><label for="kp_n">Note</label><input id="kp_n" placeholder="Check #, what it was for…"></div><div class="x-go"><button class="btn pri">+ Add payment</button></div></form>
    <p class="note sec">Payments you add here with a job also show in that job's Job costs. Expenses in Job costs paid to "${esc(k.name || 'this name')}"${k.company ? ` or "${esc(k.company)}"` : ''} show here too, so you only enter them once.</p>
    ${xs.length ? `<table class="list sec"><thead><tr><th>Date</th><th>Job</th><th class="hm">Paid by</th><th class="hm">Note</th><th class="num">Amount</th><th></th></tr></thead><tbody>${xs.map(x => `<tr><td>${esc(fmtD(x.date))}</td><td>${x.job && S.recs[x.job] ? `<a href="#j-${esc(x.job)}">${esc(jobLabel(x.job))}</a>` : '—'}</td><td class="hm">${esc(x.method || '')}</td><td class="hm">${esc((x.note || '').replace(/\s*Imported from Work folder spreadsheet\.?/, ''))}</td><td class="num">${money(x.amount)}</td><td class="x"><button class="btn ghost sm" data-kpdel="${esc(x.id)}" aria-label="Delete payment">✕</button></td></tr>`).join('')}</tbody><tfoot><tr><td colspan="4"><b>Total ${yr}</b></td><td class="num"><b>${money(subPaid(k, yr))}</b></td><td></td></tr></tfoot></table>` : `<p class="note sec">No payments in ${yr} yet.</p>`}</div>`;
  bindRows(); fitAll();
  if (!k.name) $('#k_name').focus();
  $('#k_show').onclick = () => { const i = $('#k_tin'), sh = i.type === 'password'; i.type = sh ? 'text' : 'password'; $('#k_show').textContent = sh ? 'Hide' : 'Show'; };
  $('#k_tinType').addEventListener('change', () => { $('#k_tin').placeholder = $('#k_tinType').value === 'SSN' ? '123-45-6789' : '12-3456789'; });
  document.querySelectorAll('[data-k]').forEach(i => i[i.tagName === 'SELECT' ? 'onchange' : 'oninput'] = () => { clearTimeout(i.t); i.t = setTimeout(() => { const n = {...S.recs[h]}; document.querySelectorAll('[data-k]').forEach(x => n[x.dataset.k] = x.value); put(h, n); $('#ks').textContent = 'Saved'; }, i.tagName === 'SELECT' ? 0 : 700); });
  $('#kpYr').onchange = () => { window.__kYr = $('#kpYr').value; subEditor(h); };
  $('#kpAdd').onsubmit = e => { e.preventDefault(); const a = parseFloat(($('#kp_a').value || '').replace(/[$,]/g, '')); if (!(a > 0)) { $('#kp_a').focus(); return; }
    const kk = S.recs[h], d = $('#kp_d').value || today();
    put('x-' + uid(), {kind: 'exp', sub: h, job: $('#kp_j').value, date: d, vendor: kk.name || kk.company || 'Contractor', cat: 'Subcontractor / labor', amount: Math.round(a * 100) / 100, method: $('#kp_m').value, note: $('#kp_n').value.trim(), created: new Date().toISOString()});
    window.__kYr = d.slice(0, 4); subEditor(h); toast('Payment added'); setTimeout(() => { const c = $('#kpay'); if (c) c.scrollIntoView({block: 'start'}); }, 30); };
  document.querySelectorAll('[data-kpdel]').forEach(b => b.onclick = () => ask('Delete this payment? It is also removed from Job costs if it was linked to a job.', () => { put(b.dataset.kpdel, null); $('#layer').innerHTML = ''; subEditor(h); }));
  $('#kdel').onclick = () => ask('Delete this contractor? Their expenses in Job costs stay.', () => { put(h, null); location.hash = 'contractors'; });
}

/* =========================================================================
   Cost estimator — pick a job, enter sizes, get priced line items → estimate
   ========================================================================= */
const CALC = () => window.MRR_CALC;
let CS = null; // calculator state {job, v, fin, over, to}
function calcState(to) {
  const M = CALC(); if (!M) return null;
  if (!CS) { let saved = null; try { saved = JSON.parse(localStorage.getItem('mt_calc') || 'null'); } catch (e) {}
    CS = saved && M.jobs.some(j => j.id === saved.job) ? {...saved, over: {}} : {job: 'shower', v: {}, fin: 'standard', over: {}}; }
  CS.to = to || '';
  const job = M.jobs.find(j => j.id === CS.job) || M.jobs[0];
  job.inputs.forEach(i => { if (CS.v[job.id + ':' + i.k] === undefined) CS.v[job.id + ':' + i.k] = i.def; });
  return job;
}
const calcVals = job => { const v = {}; job.inputs.forEach(i => { const x = CS.v[job.id + ':' + i.k]; v[i.k] = i.type === 'yes' ? !!x : i.type === 'select' ? String(x) : num(x); }); return v; };
const calcSave = () => { try { localStorage.setItem('mt_calc', JSON.stringify({job: CS.job, v: CS.v, fin: CS.fin, mode: CS.mode})); } catch (e) {} };
function calcTotals(lines, est) {
  const s = est || set(), on = lines.filter(l => l.on), sum = c => on.filter(l => (c === 'Material') === (l.cat === 'Material')).reduce((a, l) => a + l.qty * l.rate, 0);
  const lab = sum('Labor'), mat = sum('Material'), mo = s.markupOn || 'mat', mkM = mat * num(s.markup) / 100, mkL = mo === 'both' ? lab * num(s.laborMarkup) / 100 : 0;
  return {lab, mat, mkM, mkL, total: lab + mat + mkM + mkL, cost: lab + mat};
}
function calcPast(job) {
  const kw = job.kw || [];
  return recs('est').filter(e => { const t = [e.title, ...(e.items || []).map(i => i.desc)].join(' ').toLowerCase(); return kw.some(k => t.includes(k)); })
    .map(e => ({...e, tot: calc(e).total})).filter(e => e.tot > 0).sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 6);
}
function calculator(to) {
  const M = CALC(); if (!M) { $('#app').innerHTML = '<div class="card"><p>The estimator is still loading — refresh the page.</p></div>'; return; }
  const job = calcState(to); if ((CS.mode || 'ai') === 'ai') return aiEstimator(to);
  const v = calcVals(job), book = set().priceBook || {}, tgt = to && S.recs[to] ? {...S.recs[to], id: to} : null;
  const lines = M.build(job, v, CS.fin, book, CS.over), T = calcTotals(lines, tgt), areaV = job.area ? v[job.area] : 0, past = calcPast(job);
  const cs = recs('cust').sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  const inp = i => { const val = CS.v[job.id + ':' + i.k], id = 'ci_' + i.k;
    if (i.type === 'yes') return `<label class="ci-yes"><input type="checkbox" id="${id}" data-ci="${i.k}" ${val ? 'checked' : ''}> ${esc(i.label)}</label>`;
    if (i.type === 'select') return `<div><label for="${id}">${esc(i.label)}</label><select id="${id}" data-ci="${i.k}">${i.opts.map(([a, b]) => `<option value="${esc(a)}" ${String(val) === a ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select></div>`;
    return `<div><label for="${id}">${esc(i.label)}</label><div class="ci-u"><input id="${id}" data-ci="${i.k}" inputmode="decimal" value="${esc(val)}"><span>${esc(i.unit || '')}</span></div></div>`; };
  const row = (l, i) => `<tr class="${l.on ? '' : 'off'}"><td class="x"><input type="checkbox" data-on="${l.key}" ${l.on ? 'checked' : ''} aria-label="Include ${esc(l.desc)}"></td>
    <td><b>${esc(l.desc)}</b>${l.saved ? ' <span class="pill p-Approved" title="Your saved price">your price</span>' : ''}</td>
    <td><input data-cq="${l.key}" inputmode="decimal" value="${esc(l.qty)}" aria-label="Quantity"></td><td class="note">${esc(l.unit)}</td>
    <td><input data-cr="${l.key}" inputmode="decimal" value="${esc(l.rate)}" aria-label="Rate"></td><td class="num">${money(l.qty * l.rate)}</td></tr>`;
  const sect = (cat, title) => { const ls = lines.filter(l => (cat === 'Material') === (l.cat === 'Material')); return `<tr class="ct-h"><td colspan="6">${title}</td></tr>${ls.map(row).join('')}`; };
  $('#app').innerHTML = `<div class="row"><div><h1>Cost estimator</h1><p class="note">Pick a job, enter the measurements, and adjust any price. Then turn it into an estimate.</p></div><span class="sp"></span>${tgt ? `<a class="btn ghost" href="#${esc(to)}">← Back to ${esc(tgt.no)}</a>` : ''}</div>
  ${calcTabs(to, 'calc')}
  <div class="ct-jobs sec">${M.jobs.map(j => `<button class="ct-job ${j.id === job.id ? 'on' : ''}" data-job="${j.id}"><span>${j.icon}</span>${esc(j.name)}</button>`).join('')}</div>
  <div class="ed sec"><div>
    <div class="card"><div class="row"><h2>${job.icon} ${esc(job.name)} — measurements</h2><span class="sp"></span><div class="seg" id="cfin">${Object.entries(M.FIN).map(([k, f]) => `<button data-fin="${k}" class="${CS.fin === k ? 'on' : ''}">${f.label}</button>`).join('')}</div></div>
      <div class="ci-grid sec">${job.inputs.map(inp).join('')}</div>
      <p class="note sec">Finish level changes material prices (Basic ×0.8, Premium ×1.6) and premium labor (×1.15). Items marked "your price" use prices you saved.</p></div>
    <div class="card sec"><div class="row"><h2>Line items</h2><span class="sp"></span><button class="btn sm" id="cReset">Reset quantities &amp; prices</button></div>
      <div class="ct-wrap"><table class="list ct sec"><thead><tr><th></th><th>Item</th><th>Qty</th><th>Unit</th><th>Rate</th><th class="num">Amount</th></tr></thead><tbody>${sect('Labor', 'Labor &amp; services')}${sect('Material', 'Materials (your cost)')}</tbody></table></div>
      <div class="row sec"><button class="btn sm" id="cBook">💾 Save these rates as my prices</button><span class="note">Next time, this job starts with your prices.</span></div></div>
    <div class="card sec"><h2>Compare with market prices</h2><p class="note">Homewyse shows what contractors typically charge. Enter your zip (e.g. 83686) and size on their page. Reference only — nothing is copied into MTreno.</p>
      <div class="row sec" style="flex-wrap:wrap;gap:8px">${(job.market || []).map(([l, u]) => `<a class="btn sm" href="${esc(u)}" target="_blank" rel="noopener">${esc(l)} ↗</a>`).join('')}</div></div>
  </div>
  <div class="rail"><div class="card"><div class="note">Customer price</div><div class="total">${money(T.total)}</div>
    ${areaV ? `<p class="note">${money(T.total / areaV)} per sq ft of ${esc((job.inputs.find(i => i.k === job.area) || {}).label || 'area').toLowerCase()}</p>` : ''}
    <div class="tl"><span>Labor &amp; services</span><span>${money(T.lab + T.mkL)}</span></div><div class="tl"><span>Materials</span><span>${money(T.mat + T.mkM)}</span></div>
    ${T.mkM || T.mkL ? `<div class="tl int"><span>incl. your markup</span><span>${money(T.mkM + T.mkL)}</span></div>` : ''}
    <div class="tl int"><span>Your cost (labor + materials)</span><span>${money(T.cost)}</span></div>
    <div class="tl b"><span>Total</span><span>${money(T.total)}</span></div>
    <p class="note sec">Markup: ${num((tgt || set()).markup)}% on ${(tgt || set()).markupOn === 'both' ? `materials, ${num((tgt || set()).laborMarkup)}% on labor` : 'materials'}${tgt ? ` (from ${esc(tgt.no)})` : ' (from Settings)'}.</p>
    ${tgt ? `<button class="btn pri sec" id="cAdd" style="width:100%">+ Add to ${esc(tgt.no)}</button>`
      : `<label for="cCust" class="sec">Customer</label><select id="cCust"><option value="">Choose later</option>${cs.map(c => `<option value="${esc(c.id)}">${esc(c.name || 'Customer')}</option>`).join('')}</select>
         <button class="btn pri sec" id="cNew" style="width:100%">Create estimate</button>`}
  </div>
  <div class="card sec"><h2>Your past ${esc(job.name.toLowerCase())} jobs</h2>${past.length ? past.map(e => `<a class="past" href="#${esc(e.id)}"><span><b>${esc(custName(e.cust) || 'Customer')}</b><br><span class="note">${esc(e.no)} · ${esc(fmtD(e.date))} · ${esc(e.status || '')}</span></span><b>${money(e.tot)}</b></a>`).join('') : '<p class="note">No similar estimates yet.</p>'}</div></div></div>`;
  // events
  bindTabs(to);
  document.querySelectorAll('[data-job]').forEach(b => b.onclick = () => { CS.job = b.dataset.job; CS.over = {}; calcSave(); calculator(to); });
  document.querySelectorAll('[data-fin]').forEach(b => b.onclick = () => { CS.fin = b.dataset.fin; Object.values(CS.over).forEach(o => delete o.r); calcSave(); calculator(to); });
  const redraw = (sel) => { calculator(to); const el = sel && document.querySelector(sel); if (el) { el.focus(); if (el.setSelectionRange && el.value != null) try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) {} } };
  let t; const later = (fn, sel) => { clearTimeout(t); t = setTimeout(() => { fn(); redraw(sel); }, 450); };
  document.querySelectorAll('[data-ci]').forEach(x => { const k = job.id + ':' + x.dataset.ci;
    if (x.type === 'checkbox' || x.tagName === 'SELECT') x.onchange = () => { CS.v[k] = x.type === 'checkbox' ? x.checked : x.value; CS.over = {}; calcSave(); calculator(to); };
    else x.oninput = () => later(() => { CS.v[k] = x.value; Object.values(CS.over).forEach(o => delete o.q); calcSave(); }, `[data-ci="${x.dataset.ci}"]`); });
  const ov = k => (CS.over[k] = CS.over[k] || {});
  document.querySelectorAll('[data-on]').forEach(x => x.onchange = () => { ov(x.dataset.on).off = !x.checked; calculator(to); });
  document.querySelectorAll('[data-cq]').forEach(x => x.oninput = () => later(() => { ov(x.dataset.cq).q = num(x.value); }, `[data-cq="${x.dataset.cq}"]`));
  document.querySelectorAll('[data-cr]').forEach(x => x.oninput = () => later(() => { ov(x.dataset.cr).r = num(x.value); }, `[data-cr="${x.dataset.cr}"]`));
  $('#cReset').onclick = () => { CS.over = {}; calculator(to); };
  $('#cBook').onclick = () => { const f = M.FIN[CS.fin], bk = {...(set().priceBook || {})}; let n = 0;
    lines.forEach(l => { const base = Math.round(l.rate / (l.mult || 1) * 100) / 100; if (Math.abs(base - l.def) > 0.004) { bk[l.bk] = base; n++; } else if (bk[l.bk] != null) { delete bk[l.bk]; n++; } });
    put('settings', {...set(), priceBook: bk}); Object.values(CS.over).forEach(o => delete o.r); toast(n ? `Saved ${n} price${n === 1 ? '' : 's'} for ${job.name}` + (f.mat !== 1 || f.lab !== 1 ? ` (as Standard prices)` : '') : 'Prices match the defaults — nothing to save'); calculator(to); };
  const items = () => lines.filter(l => l.on && l.qty > 0).map(l => ({cat: l.cat, desc: l.desc, qty: l.qty, unit: l.unit, rate: l.rate, notes: l.notes || ''}));
  if ($('#cNew')) $('#cNew').onclick = () => { const its = items(); if (!its.length) return toast('Turn on at least one line item');
    const cust = $('#cCust').value, s = set(), id = 'e-' + uid();
    put(id, applyPlan({kind: 'est', no: nextNo('est', 'EST-'), cust, title: job.name, addr: cust ? (S.recs[cust]?.addr || '') : '', date: today(), valid: addDays(today(), num(s.validDays) || 30), status: 'Draft',
      items: its, markup: s.markup, markupOn: s.markupOn || 'mat', laborMarkup: s.laborMarkup, tax: 0, taxMatOnly: false, deposit: s.deposit, discount: 0, terms: s.terms, notes: '', created: today(), updated: new Date().toISOString()}, s.payPlan, s));
    CS.over = {}; draft = null; location.hash = id; toast('Estimate created from the estimator'); };
  if ($('#cAdd')) $('#cAdd').onclick = () => { const its = items(); if (!its.length) return toast('Turn on at least one line item');
    const r = S.recs[to], keep = (r.items || []).filter(i => String(i.desc || '').trim() || num(i.rate));
    put(to, {...r, items: keep.concat(its), title: r.title || job.name, updated: new Date().toISOString()}); CS.over = {}; draft = null; location.hash = to; toast(`Added ${its.length} line items`); };
}

/* ---------- AI estimate: describe the job (+ photos) → Claude drafts priced line items ---------- */
const calcTabs = (to, mode) => `<div class="seg sec ai-tabs"><button data-mode="ai" class="${mode === 'ai' ? 'on' : ''}">✨ AI estimate</button><button data-mode="calc" class="${mode === 'calc' ? 'on' : ''}">📐 Calculator</button></div>`;
const bindTabs = to => document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { CS.mode = b.dataset.mode; calcSave(); calculator(to); });
function aiPriceList() {
  const M = CALC(), book = set().priceBook || {}, seen = new Set(), out = [];
  M.jobs.forEach(j => { const v = {}; j.inputs.forEach(i => v[i.k] = i.type === 'yes' ? true : i.type === 'select' ? String(i.def) : num(i.def) || 1);
    M.build(j, v, 'standard', book, {}).forEach(l => { const k = l.desc.toLowerCase(); if (seen.has(k)) return; seen.add(k); out.push(`${l.desc} | ${l.unit} | ${l.rate} | ${l.cat}${l.saved ? ' (my price)' : ''}`); }); });
  return out.join('\n');
}
function aiPast() {
  return recs('est').filter(e => (e.items || []).some(i => i.desc && num(i.rate))).sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 12)
    .map(e => `${e.no} — ${e.title || 'job'} (${e.status || ''}):\n` + (e.items || []).filter(i => i.desc).slice(0, 40).map(i => `  ${i.cat}: ${String(i.desc).slice(0, 90)} | ${i.qty} ${i.unit || ''} @ ${num(i.rate)}`).join('\n')).join('\n');
}
async function aiCall(body) {
  try { const {data, error} = await sb.functions.invoke('ai-estimate', {body});
    if (!error) return {data};
    let b = {}; try { b = await error.context.json(); } catch (e) {}
    const st = error.context && error.context.status;
    return {err: b.error || (st === 404 ? 'missing' : 'failed')};
  } catch (e) { return {err: 'failed'}; }
}
const aiErrText = e => e === 'server_not_setup' ? 'The AI isn’t switched on yet — the Anthropic API key still needs to be added in Supabase (Edge Functions → Secrets → ANTHROPIC_API_KEY).'
  : e === 'missing' ? 'The AI helper isn’t installed on the server yet.' : e === 'empty' ? 'Describe the job or add a photo first.'
  : /credit|billing|balance/i.test(e) ? 'Your Anthropic account is out of credit — add credit at console.anthropic.com.' : 'The AI couldn’t finish (' + e + '). Try again in a moment.';
function aiEstimator(to) {
  const tgt = to && S.recs[to] ? {...S.recs[to], id: to} : null, A = CS.ai || (CS.ai = {desc: '', photos: [], extra: ''}), res = A.res;
  const lines = res ? res.items.map((it, i) => ({...it, key: 'ai' + i, on: it.on !== false})) : [], T = calcTotals(lines, tgt);
  const cs = recs('cust').sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  const row = l => `<tr class="${l.on ? '' : 'off'}"><td class="x"><input type="checkbox" data-aon="${l.key}" ${l.on ? 'checked' : ''} aria-label="Include"></td>
    <td><input class="ai-desc" data-ad="${l.key}" value="${esc(l.desc)}" aria-label="Item">${l.notes ? `<div class="note ai-notes">${esc(l.notes).replace(/\n/g, ' · ')}</div>` : ''}</td>
    <td><input data-aq="${l.key}" inputmode="decimal" value="${esc(l.qty)}" aria-label="Quantity"></td><td class="note">${esc(l.unit)}</td>
    <td><input data-ar="${l.key}" inputmode="decimal" value="${esc(l.rate)}" aria-label="Rate"></td><td class="num">${money(num(l.qty) * num(l.rate))}</td></tr>`;
  const sect = (mat, title) => { const ls = lines.filter(l => (l.cat === 'Material') === mat); return ls.length ? `<tr class="ct-h"><td colspan="6">${title}</td></tr>${ls.map(row).join('')}` : ''; };
  $('#app').innerHTML = `<div class="row"><div><h1>Cost estimator</h1><p class="note">Describe the job in your own words — add photos if you have them — and the AI drafts a priced estimate using your prices. You review everything before it becomes an estimate.</p></div><span class="sp"></span>${tgt ? `<a class="btn ghost" href="#${esc(to)}">← Back to ${esc(tgt.no)}</a>` : ''}</div>
  ${calcTabs(to, 'ai')}
  <div class="ed sec"><div>
    <div class="card"><h2>✨ Describe the job</h2>
      <textarea id="aiDesc" rows="5" class="sec" placeholder="e.g. Tear out 5x8 hall bath tub surround and replace with tiled walk-in shower, 12x24 porcelain to ceiling, one niche, glass door. New 36&quot; vanity and toilet, LVP floor, paint. Customer supplies the vanity.">${esc(A.desc)}</textarea>
      <div class="row sec" style="flex-wrap:wrap;gap:8px"><label class="btn sm" for="aiPh">📷 Add photos</label><input type="file" id="aiPh" accept="image/*" multiple hidden>
        <div class="ai-ph">${A.photos.map((p, i) => `<span><img src="${p}" alt="Job photo ${i + 1}"><button data-aphx="${i}" aria-label="Remove photo">✕</button></span>`).join('')}</div>
        <span class="sp"></span><button class="btn pri" id="aiGo">${res ? '↻ Rebuild' : '✨ Build estimate with AI'}</button></div>
      <p class="note sec">Up to 4 photos. Each build costs a few cents on your Anthropic account. Photos are sent to the AI only for this draft and aren't saved.</p>
      <div id="aiMsg"></div></div>
    ${res ? `<div class="card sec"><div class="row"><h2>${esc(res.title || 'AI draft')}</h2><span class="sp"></span><span class="pill p-${res.confidence === 'High' ? 'Approved' : res.confidence === 'Low' ? 'Declined' : 'Sent'}">Confidence: ${esc(res.confidence || '—')}</span></div>
      ${res.summary ? `<p class="sec">${esc(res.summary)}</p>` : ''}
      <div class="ct-wrap"><table class="list ct sec"><thead><tr><th></th><th>Item</th><th>Qty</th><th>Unit</th><th>Rate</th><th class="num">Amount</th></tr></thead><tbody>${sect(false, 'Labor &amp; services')}${sect(true, 'Materials (your cost)')}</tbody></table></div>
      ${(res.assumptions || []).length ? `<h3 class="sec">What the AI assumed</h3><ul class="ai-list">${res.assumptions.map(a => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}
      ${(res.questions || []).length ? `<h3 class="sec">Confirm on site</h3><ul class="ai-list">${res.questions.map(a => `<li>${esc(a)}</li>`).join('')}</ul>
        <label for="aiExtra" class="sec">Answers or corrections (optional) — then Rebuild</label><textarea id="aiExtra" rows="2" placeholder="e.g. Shower is 60x32, keep existing valve, no niche">${esc(A.extra)}</textarea>` : ''}</div>` : ''}
  </div>
  <div class="rail"><div class="card"><div class="note">Customer price</div><div class="total">${money(T.total)}</div>
    <div class="tl"><span>Labor &amp; services</span><span>${money(T.lab + T.mkL)}</span></div><div class="tl"><span>Materials</span><span>${money(T.mat + T.mkM)}</span></div>
    ${T.mkM || T.mkL ? `<div class="tl int"><span>incl. your markup</span><span>${money(T.mkM + T.mkL)}</span></div>` : ''}
    <div class="tl int"><span>Your cost (labor + materials)</span><span>${money(T.cost)}</span></div><div class="tl b"><span>Total</span><span>${money(T.total)}</span></div>
    ${!res ? '<p class="note sec">Your draft will show here.</p>' : tgt ? `<button class="btn pri sec" id="aAdd" style="width:100%">+ Add to ${esc(tgt.no)}</button>`
      : `<label for="aCust" class="sec">Customer</label><select id="aCust"><option value="">Choose later</option>${cs.map(c => `<option value="${esc(c.id)}">${esc(c.name || 'Customer')}</option>`).join('')}</select><button class="btn pri sec" id="aNew" style="width:100%">Create estimate</button>`}
  </div></div></div>`;
  bindTabs(to);
  const sv = () => { A.desc = $('#aiDesc').value; if ($('#aiExtra')) A.extra = $('#aiExtra').value; };
  $('#aiDesc').oninput = sv; if ($('#aiExtra')) $('#aiExtra').oninput = sv;
  $('#aiPh').onchange = async e => { sv(); for (const f of [...e.target.files].slice(0, 4 - A.photos.length)) { try { const bl = await shrinkImage(f, 1280); A.photos.push(await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(bl); })); } catch (er) { toast(er.message); } } aiEstimator(to); };
  document.querySelectorAll('[data-aphx]').forEach(b => b.onclick = () => { sv(); A.photos.splice(+b.dataset.aphx, 1); aiEstimator(to); });
  $('#aiGo').onclick = async () => { sv(); if (!A.desc.trim() && !A.photos.length) { $('#aiMsg').innerHTML = `<p class="banner sec">${aiErrText('empty')}</p>`; return; }
    const btn = $('#aiGo'); btn.disabled = true; btn.textContent = 'Building… (about 30–60 seconds)'; $('#aiMsg').innerHTML = '';
    const s = set(), r = await aiCall({description: A.desc, extra: A.extra, photos: A.photos, priceList: aiPriceList(), past: aiPast(), company: s.company, location: s.address});
    if (!r.data) { btn.disabled = false; btn.textContent = res ? '↻ Rebuild' : '✨ Build estimate with AI'; $('#aiMsg').innerHTML = `<p class="banner sec">${esc(aiErrText(r.err))}</p>`; return; }
    const d = r.data; d.items = (d.items || []).map(it => ({cat: ['Labor', 'Material', 'Other'].includes(it.cat) ? it.cat : 'Labor', desc: String(it.desc || ''), notes: String(it.notes || ''), qty: Math.round(num(it.qty) * 100) / 100, unit: String(it.unit || 'ea'), rate: Math.round(num(it.rate) * 100) / 100}));
    A.res = d; aiEstimator(to); };
  const L = k => A.res.items[+k.slice(2)];
  document.querySelectorAll('[data-aon]').forEach(x => x.onchange = () => { L(x.dataset.aon).on = x.checked; aiEstimator(to); });
  let t; const later = (fn, sel) => { clearTimeout(t); t = setTimeout(() => { fn(); aiEstimator(to); const el = document.querySelector(sel); if (el) { el.focus(); try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) {} } }, 450); };
  document.querySelectorAll('[data-aq]').forEach(x => x.oninput = () => later(() => { L(x.dataset.aq).qty = num(x.value); }, `[data-aq="${x.dataset.aq}"]`));
  document.querySelectorAll('[data-ar]').forEach(x => x.oninput = () => later(() => { L(x.dataset.ar).rate = num(x.value); }, `[data-ar="${x.dataset.ar}"]`));
  document.querySelectorAll('[data-ad]').forEach(x => x.oninput = () => { L(x.dataset.ad).desc = x.value; });
  const items = () => lines.filter(l => l.on && num(l.qty) > 0 && l.desc.trim()).map(l => ({cat: l.cat, desc: A.res.items[+l.key.slice(2)].desc, qty: num(l.qty), unit: l.unit, rate: num(l.rate), notes: l.notes || ''}));
  if ($('#aNew')) $('#aNew').onclick = () => { const its = items(); if (!its.length) return toast('Turn on at least one line item');
    const cust = $('#aCust').value, s = set(), id = 'e-' + uid();
    put(id, applyPlan({kind: 'est', no: nextNo('est', 'EST-'), cust, title: A.res.title || '', addr: cust ? (S.recs[cust]?.addr || '') : '', date: today(), valid: addDays(today(), num(s.validDays) || 30), status: 'Draft',
      items: its, markup: s.markup, markupOn: s.markupOn || 'mat', laborMarkup: s.laborMarkup, tax: 0, taxMatOnly: false, deposit: s.deposit, discount: 0, terms: s.terms, notes: '', created: today(), updated: new Date().toISOString()}, s.payPlan, s));
    CS.ai = null; draft = null; location.hash = id; toast('Estimate created from the AI draft — review it before sending'); };
  if ($('#aAdd')) $('#aAdd').onclick = () => { const its = items(); if (!its.length) return toast('Turn on at least one line item');
    const r = S.recs[to], keep = (r.items || []).filter(i => String(i.desc || '').trim() || num(i.rate));
    put(to, {...r, items: keep.concat(its), title: r.title || A.res.title || '', updated: new Date().toISOString()}); CS.ai = null; draft = null; location.hash = to; toast(`Added ${its.length} line items`); };
}

/* =========================================================================
   Wire into the app
   ========================================================================= */
views.calendar = () => { calendar(); calRefresh(); };
views.todos = todos;
views.jobs = jobs;
views.contractors = contractors;
views.plans = () => window.MTPlans ? MTPlans.list() : home();
if (window.MTPlans) MTPlans.init({S: () => S, put, recs, custName, fmtD, money, toast, modal, ask, set, aiCall, aiErrText,
  // Open the AI estimate builder with a description already filled in (from a floor plan's takeoff)
  openAI: (desc, to) => { calcState(to || ''); CS.mode = 'ai'; CS.ai = {desc, photos: [], extra: ''}; calcSave(); draft = null; location.hash = to && S.recs[to] ? 'calc-' + to : 'calc'; }});

boot();
}

/* =========================================================================
   Address suggestions — type part of an address, pick it from the list
   (free OpenStreetMap search by Photon; nearby Treasure Valley results first)
   ========================================================================= */
const ADDR_FIELDS = ['c_addr', 'n_addr', 'k_addr', 'f_addr', 'w_addr'];
const US_ST = {Alabama:'AL',Alaska:'AK',Arizona:'AZ',Arkansas:'AR',California:'CA',Colorado:'CO',Connecticut:'CT',Delaware:'DE',Florida:'FL',Georgia:'GA',Hawaii:'HI',Idaho:'ID',Illinois:'IL',Indiana:'IN',Iowa:'IA',Kansas:'KS',Kentucky:'KY',Louisiana:'LA',Maine:'ME',Maryland:'MD',Massachusetts:'MA',Michigan:'MI',Minnesota:'MN',Mississippi:'MS',Missouri:'MO',Montana:'MT',Nebraska:'NE',Nevada:'NV','New Hampshire':'NH','New Jersey':'NJ','New Mexico':'NM','New York':'NY','North Carolina':'NC','North Dakota':'ND',Ohio:'OH',Oklahoma:'OK',Oregon:'OR',Pennsylvania:'PA','Rhode Island':'RI','South Carolina':'SC','South Dakota':'SD',Tennessee:'TN',Texas:'TX',Utah:'UT',Vermont:'VT',Virginia:'VA',Washington:'WA','West Virginia':'WV',Wisconsin:'WI',Wyoming:'WY','District of Columbia':'DC'};
function addrLine(p, typedNo) {
  const no = p.housenumber || (p.street || p.type === 'street' ? typedNo : ''), street = p.street || (p.type === 'street' ? p.name : '');
  const line1 = [no, street].filter(Boolean).join(' ') || p.name || '', city = p.city || p.town || p.village || p.district || p.county || '';
  return [line1, city, [US_ST[p.state] || p.state || '', p.postcode || ''].filter(Boolean).join(' ')].filter(Boolean).join(', ');
}
function addrAuto(inp) {
  if (inp.dataset.ac) return; inp.dataset.ac = '1'; inp.setAttribute('autocomplete', 'off');
  const box = document.createElement('div'); box.className = 'ac-list'; box.hidden = true; inp.insertAdjacentElement('afterend', box); inp.parentElement.classList.add('ac-wrap');
  let t, seq = 0, opts = [], hi = -1;
  const show = () => { box.innerHTML = opts.map((o, i) => `<button type="button" class="ac-opt ${i === hi ? 'on' : ''}" data-i="${i}">${esc(o)}</button>`).join('') + (opts.length ? '<div class="ac-foot">Addresses © OpenStreetMap</div>' : ''); box.hidden = !opts.length;
    box.querySelectorAll('[data-i]').forEach(b => b.onmousedown = e => { e.preventDefault(); pick(+b.dataset.i); }); };
  const pick = i => { if (!opts[i]) return; inp.value = opts[i]; opts = []; hi = -1; show(); inp.dispatchEvent(new Event('input', {bubbles: true})); inp.dispatchEvent(new Event('change', {bubbles: true})); };
  inp.addEventListener('input', e => { if (!e.isTrusted) return; clearTimeout(t); const q = inp.value.trim(); if (q.length < 4) { opts = []; show(); return; }
    t = setTimeout(async () => { const my = ++seq;
      try { const r = await fetch('https://photon.komoot.io/api/?' + new URLSearchParams({q, limit: '8', lang: 'en', lat: '43.58', lon: '-116.45'}) + '&layer=house&layer=street');
        const j = await r.json(); if (my !== seq) return; const no = (q.match(/^\s*(\d+[a-z]?)\b/i) || [])[1] || '';
        opts = [...new Set((j.features || []).filter(f => (f.properties || {}).countrycode === 'US').map(f => addrLine(f.properties, no)).filter(Boolean))].slice(0, 6); hi = -1; show(); }
      catch (err) { opts = []; show(); } }, 300); });
  inp.addEventListener('keydown', e => { if (box.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); hi = (hi + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length; show(); }
    else if (e.key === 'Enter' && hi >= 0) { e.preventDefault(); pick(hi); } else if (e.key === 'Escape') { opts = []; show(); } });
  inp.addEventListener('blur', () => setTimeout(() => { opts = []; show(); }, 150));
}
document.addEventListener('focusin', e => { if (e.target.tagName === 'INPUT' && ADDR_FIELDS.includes(e.target.id)) addrAuto(e.target); });

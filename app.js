{
const {esc, money, num, today, addDays, fmtD, calc, custLines} = window.MRR;
const $ = s => document.querySelector(s);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const token = () => (crypto.randomUUID ? crypto.randomUUID() : uid() + uid()).replace(/-/g, '');
const DEF = {company:'Mountain Renovation and Repair', address:'653 W Crimson Loop, Nampa, ID 83686', phone:'(208) 929-8377', email:'mountainrenovationandrepair@gmail.com', website:'mountainrenovationandrepair.com', license:'8571191', tax:6, markup:0, deposit:0, validDays:30, dueDays:14, taxMatOnly:true,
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

/* ---------- data ---------- */
async function load() {
  $('#sync').textContent = 'Syncing…';
  const {data, error} = await sb.from('records').select('id,kind,data');
  if (error) { $('#sync').textContent = 'Offline — showing last data'; return; }
  const r = {}; let st = null;
  data.forEach(d => { if (d.id === 'settings') st = d.data; else r[d.id] = {...d.data, kind: d.kind}; });
  S.recs = r; S.settings = {...DEF, ...(st || {})};
  $('#sync').textContent = 'Saved to your account';
  if (!st || (!st.logo && !st.noLogo)) ensureSettings(st);
  const first = !loaded; loaded = true; if (window.__stuck) clearTimeout(window.__stuck);
  const h = location.hash.slice(1) || 'home';
  if (first || (['home','estimates','invoices','customers','workorders'].includes(h) && !document.activeElement?.matches('input,textarea,select'))) route();
  else if (draft && S.recs[draft.id] && !dirty) { // pick up a customer's online approval
    const srv = S.recs[draft.id]; if (srv.status !== draft.status || srv.signedBy !== draft.signedBy) { draft = null; route(); }
  }
}
async function ensureSettings(st) { // first run: save company details + bundled logo so PDFs and customer pages show them
  let logo = (st && st.logo) || '';
  if (!logo) { try { logo = await new Promise((ok, no) => { const img = new Image(); img.onload = () => { const k = Math.min(1, 480 / img.width); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); ok(c.toDataURL('image/jpeg', .9)); }; img.onerror = no; img.src = 'logo.png'; }); } catch (e) { logo = ''; } }
  await put('settings', {...DEF, ...(st || {}), logo});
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
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + (h.startsWith('v-i-') ? 'invoices' : h.startsWith('v-') ? 'estimates' : h.startsWith('w-') ? 'workorders' : h.startsWith('e-') || h.startsWith('o-') ? 'estimates' : h.startsWith('i-') ? 'invoices' : h.startsWith('c-') ? 'customers' : h)));
  $('#coName').textContent = '· ' + (set().company || 'Estimates & invoices');
  if (h.startsWith('e-') || h.startsWith('i-') || h.startsWith('o-')) return editor(h);
  if (h.startsWith('c-')) return custEditor(h);
  if (h.startsWith('w-')) return woEditor(h);
  if (h.startsWith('v-')) return previewView(h.slice(2));
  (views[h] || home)();
  scrollTo(0, 0);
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
   <div class="kpi"><small>Open estimates</small><b>${money(sum(open))}</b><em>${open.length} draft or sent</em></div>
   <div class="kpi"><small>Approved, not invoiced</small><b>${money(sum(appr))}</b><em>${appr.length} ready to bill</em></div>
   <div class="kpi"><small>Unpaid invoices</small><b>${money(unpaid.reduce((s, r) => s + calc(r).bal, 0))}</b><em>${unpaid.length} open · ${unpaid.filter(i => invStatus(i) === 'Overdue').length} overdue</em></div>
   <div class="kpi"><small>Collected this month</small><b>${money(coll)}</b><em>Win rate ${won + dec ? Math.round(won / (won + dec) * 100) + '%' : '—'}</em></div>
  </div>
  ${jobsCard()}
  <div class="card"><div class="row"><h2>Recent estimates</h2><span class="sp"></span><a href="#estimates">See all</a></div>${estTable(es.sort((a, b) => (b.updated || '').localeCompare(a.updated || '')).slice(0, 6))}</div>
  ${unpaid.length ? `<div class="card sec"><h2>Waiting on payment</h2>${invTable(unpaid)}</div>` : ''}
  ${srcCard()}`;
  $('#newE').onclick = () => newEstimate(); bindRows();
}
function srcCard() {
  const cs = recs('cust'); if (!cs.length) return '';
  const by = {}; cs.forEach(c => { const k = c.source || 'Not recorded'; by[k] = by[k] || {n: 0, won: 0}; by[k].n++; });
  recs('est').filter(e => e.status === 'Approved').forEach(e => { const k = (S.recs[e.cust] || {}).source || 'Not recorded'; by[k] = by[k] || {n: 0, won: 0}; by[k].won += revisedTotal(e.id); });
  const rows = Object.entries(by).sort((a, b) => b[1].won - a[1].won || b[1].n - a[1].n); const max = Math.max(1, ...rows.map(r => r[1].won));
  return `<div class="card sec"><h2>Where your work comes from</h2><p class="note">Approved work by how the customer found you. Set the source on each customer.</p><table class="sec"><tbody>${rows.map(([k, v]) => `<tr><td style="width:34%">${esc(k)}<div class="note">${v.n} customer${v.n === 1 ? '' : 's'}</div></td><td><div style="height:10px;border-radius:5px;background:var(--navy2);width:${Math.max(2, v.won / max * 100)}%"></div></td><td class="num" style="width:22%">${money(v.won)}</td></tr>`).join('')}</tbody></table></div>`;
}
const billed = e => !!(e.invoiceId || e.billedInMarkate);
const estStatus = e => billed(e) ? 'Invoiced' : e.status;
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
function newChangeOrder(estId) {
  const e = S.recs[estId]; if (!e) return; const id = 'o-' + uid();
  put(id, {kind:'co', no: nextNo('co', 'CO-'), estId, cust: e.cust, title:'', reason:'', days:'', addr: e.addr, date: today(), status:'Draft',
    items:[{cat:'Labor', desc:'', qty:1, unit:'job', rate:0}], markup: e.markup, markupOn: e.markupOn, laborMarkup: e.laborMarkup, tax: e.tax, taxMatOnly: e.taxMatOnly, deposit: 0, discount: 0,
    terms: 'This change order becomes part of the original agreement once signed. All other terms of estimate ' + (e.no || '') + ' remain unchanged.', notes:'', created: today(), updated: new Date().toISOString()});
  location.hash = id;
}
function estTable(a) { if (!a.length) return `<div class="empty">No estimates yet. Tap <b>+ New estimate</b> to write your first one.</div>`;
  return `<table class="list"><thead><tr><th>Estimate</th><th>Customer</th><th class="hm">Date</th><th>Status</th><th class="num">Total</th></tr></thead><tbody>${a.map(e => `<tr class="click" data-go="#${esc(e.id)}"><td><b>${esc(e.no)}</b><div class="note">${esc(e.title || '')}</div></td><td>${esc(custName(e.cust) || '—')}</td><td class="hm">${esc(fmtD(e.date))}</td><td><span class="pill p-${esc(e.invoiceId ? 'Approved' : e.status)}">${esc(estStatus(e))}</span></td><td class="num">${money(calc(e).total)}</td></tr>`).join('')}</tbody></table>`; }
function invTable(a) { if (!a.length) return `<div class="empty">No invoices yet. Approve an estimate, then tap <b>Convert to invoice</b>.</div>`;
  return `<table class="list"><thead><tr><th>Invoice</th><th>Customer</th><th class="hm">Due</th><th>Status</th><th class="num">Balance</th></tr></thead><tbody>${a.map(i => { const s = invStatus(i); return `<tr class="click" data-go="#${esc(i.id)}"><td><b>${esc(i.no)}</b><div class="note">${esc(i.title || '')}</div></td><td>${esc(custName(i.cust) || '—')}</td><td class="hm">${esc(fmtD(i.due))}</td><td><span class="pill p-${s}">${s}</span></td><td class="num">${money(calc(i).bal)}</td></tr>`; }).join('')}</tbody></table>`; }
function bindRows() { document.querySelectorAll('[data-go]').forEach(r => r.onclick = () => location.hash = r.dataset.go); }
function estimates() {
  const st = ['All','Draft','Sent','Approved','Declined','Invoiced'];
  let a = recs('est').sort((x, y) => (y.no || '').localeCompare(x.no || ''));
  if (filt === 'Invoiced') a = a.filter(billed); else if (filt !== 'All') a = a.filter(e => e.status === filt && !billed(e));
  if (q) a = a.filter(e => (e.no + ' ' + e.title + ' ' + custName(e.cust) + ' ' + e.addr).toLowerCase().includes(q.toLowerCase()));
  $('#app').innerHTML = `<div class="row"><h1>Estimates</h1><span class="sp"></span><button class="btn pri" id="newE">+ New estimate</button></div>
  <div class="row sec"><div class="chips">${st.map(s => `<button class="chip ${s === filt ? 'on' : ''}" data-f="${s}">${s}</button>`).join('')}</div><span class="sp"></span><input id="q" placeholder="Search customer, job, number" value="${esc(q)}" style="max-width:300px"></div>
  <div class="card sec">${estTable(a)}</div>`;
  $('#newE').onclick = () => newEstimate(); bindRows();
  document.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { filt = b.dataset.f; estimates(); });
  const qi = $('#q'); qi.oninput = () => { q = qi.value; clearTimeout(qi.t); qi.t = setTimeout(() => { estimates(); const n = $('#q'); n.focus(); n.setSelectionRange(q.length, q.length); }, 250); };
}
function invoices() {
  const a = recs('inv').sort((x, y) => (y.no || '').localeCompare(x.no || ''));
  $('#app').innerHTML = `<div class="row"><h1>Invoices</h1></div><p class="note">Invoices are made from approved estimates. Open an approved estimate and tap “Convert to invoice”.</p><div class="card sec">${invTable(a)}</div>`; bindRows();
}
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

/* ---------- preview & send ---------- */
function sendLink(id) {
  const d = {...S.recs[id]}, co = d.kind === 'co';
  if (!d.cust) { toast('Choose a customer first'); return; }
  if (!d.token) d.token = token();
  if (d.status === 'Draft') { d.status = 'Sent'; d.sent = today(); }
  d.updated = new Date().toISOString(); put(id, d);
  const s = set(), c = calc(d), nm = (custName(d.cust) || '').split(' ')[0], url = approveUrl(d.token);
  const text = co ? `Hi ${nm || 'there'}, this is ${s.company}. We found something on the job that needs a change: ${d.title || 'see details'}. Change order ${d.no} is ${money(c.total)}${num(d.days) ? ' and adds ' + num(d.days) + ' day' + (num(d.days) === 1 ? '' : 's') + ' to the schedule' : ''}. Please review and approve it here: ${url}`
    : `Hi ${nm || 'there'}, this is ${s.company}. Here is your estimate ${d.no}${d.title ? ' for ' + d.title : ''}: ${money(c.total)}. You can review and approve it here: ${url}`;
  const cu = S.recs[d.cust] || {};
  modal(`<h2>Send to ${esc(cu.name || 'customer')}</h2><p class="note">They open the link, review the ${co ? 'change order' : 'estimate'} you just previewed, and sign to approve. You’ll see it in MTreno when they do.</p>
   <textarea id="mt" style="min-height:120px">${esc(text)}</textarea>
   <div class="row sec" style="flex-wrap:wrap">
    ${cu.phone ? `<a class="btn pri" href="sms:${esc(cu.phone.replace(/[^0-9+]/g, ''))}?&body=${encodeURIComponent(text)}">Text ${esc(nm || 'customer')}</a>` : ''}
    ${cu.email ? `<a class="btn ${cu.phone ? '' : 'pri'}" href="mailto:${esc(cu.email)}?subject=${encodeURIComponent((co ? 'Change order ' : 'Your estimate ') + d.no + ' from ' + s.company)}&body=${encodeURIComponent(text)}">Email</a>` : ''}
    <button class="btn" id="cp">Copy</button><span class="sp"></span><button class="btn ghost" data-close>Close</button></div>`);
  $('#cp').onclick = () => navigator.clipboard.writeText($('#mt').value).then(() => toast('Copied'), () => { $('#mt').select(); });
}
function previewView(id) {
  const r = S.recs[id]; if (!r) { location.hash = 'estimates'; return; }
  const d = {...r, id}, inv = d.kind === 'inv', co = d.kind === 'co', par = co ? (S.recs[d.estId] || {}) : null, s = set(), cu = S.recs[d.cust] || {}, c = calc(d);
  const word = inv ? 'Invoice' : co ? 'Change Order' : 'Estimate';
  const prior = co ? approvedCOs(d.estId).filter(x => x.id !== id).reduce((a, x) => a + calc(x).total, 0) : 0, orig = co ? calc(par).total : 0;
  const canSend = !inv && ['Draft','Sent'].includes(d.status);
  $('#app').innerHTML = `<div class="row pv-bar"><a class="btn ghost" href="#${esc(id)}">← Back to edit</a><span class="sp"></span>
    <button class="btn" id="pdf">Download PDF</button>${canSend ? `<button class="btn pri" id="send">${d.token ? 'Resend to customer' : 'Send to customer'}</button>` : ''}</div>
  ${d.status === 'Draft' ? `<div class="draftbar"><b>Draft — not sent yet.</b> This is exactly what ${esc(cu.name || 'your customer')} will see. Check it over, then tap <b>Send to customer</b>. Your draft is saved; nothing goes out until you send it.</div>` : `<div class="draftbar" style="border-color:var(--line);background:var(--pad)">Preview of ${esc(d.no)} · status: <b>${esc(inv ? invStatus(d) : d.status)}</b>${d.sent ? ' · sent ' + esc(fmtD(d.sent)) : ''}</div>`}
  <div class="paper">
   <div class="hd"><div class="row" style="flex-wrap:nowrap">${s.logo ? `<img src="${esc(s.logo)}" alt="">` : ''}<div><b style="font-family:Archivo;font-size:18px;color:var(--navy2)">${esc(s.company)}</b><div class="note">${esc(s.address || '')}</div><div class="note">${esc([s.phone, s.email].filter(Boolean).join(' · '))}${s.license ? ' · License #' + esc(s.license) : ''}</div></div></div>
    <div style="text-align:right"><h2 style="color:var(--navy2);font-size:24px">${word.toUpperCase()}</h2><div class="note">${esc(d.no)}</div></div></div>
   <div class="grid3 sec"><div><small class="note">${inv ? 'Bill to' : 'Prepared for'}</small><div><b>${esc(cu.name || '—')}</b></div><div class="note">${esc([cu.phone, cu.email].filter(Boolean).join(' · '))}</div></div>
    <div><small class="note">Job</small><div>${esc(co ? (par.title || '') : (d.title || ''))}</div><div class="note">${esc(d.addr || (par && par.addr) || '')}</div>${co ? `<div class="note">Changes estimate ${esc(par.no || '')}</div>` : ''}</div>
    <div><small class="note">Details</small><div>Date: ${esc(fmtD(d.date))}</div><div class="note">${inv ? (d.due ? 'Due ' + esc(fmtD(d.due)) : '') : co ? 'Schedule: ' + (num(d.days) ? (num(d.days) > 0 ? '+' : '') + num(d.days) + ' days' : 'no change') : (d.valid ? 'Valid until ' + esc(fmtD(d.valid)) : '')}</div></div></div>
   ${co ? `<div class="card sec"><h3>${esc(d.title || 'Change to the work')}</h3>${d.reason ? `<p style="white-space:pre-wrap">${esc(d.reason)}</p>` : ''}</div>` : ''}
   ${MRR.itemsHTML(d) || '<p class="note sec">No line items yet.</p>'}
   <div class="sec" style="max-width:340px;margin-left:auto">
    <div class="tl"><span>Subtotal</span><span>${money(c.sub)}</span></div>${c.disc ? `<div class="tl"><span>Discount</span><span>−${money(c.disc)}</span></div>` : ''}
    <div class="tl"><span>Sales tax</span><span>${money(c.tax)}</span></div>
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
   ${unsched ? `<p class="note sec">${unsched} new work order${unsched > 1 ? 's' : ''} waiting to be scheduled.</p>` : ''}</div>`;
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
  const all = recs('wo');
  const tabs = ['Active'].concat(WO_ST);
  let a = wf === 'Active' ? all.filter(w => w.status !== 'Closed') : all.filter(w => w.status === wf);
  a = a.sort((x, y) => WO_ST.indexOf(x.status) - WO_ST.indexOf(y.status) || (x.sched || '9').localeCompare(y.sched || '9'));
  const cols = WO_ST.slice(0, 4);
  $('#app').innerHTML = `<div class="row"><h1>Work orders</h1></div>
  <p class="note">Create a work order from any approved estimate. It carries the job’s tasks and materials — no prices — for you and your crew.</p>
  <div class="chips sec">${tabs.map(t => `<button class="chip ${t === wf ? 'on' : ''}" data-wf="${t}">${t} <span style="opacity:.7">${t === 'Active' ? all.filter(w => w.status !== 'Closed').length : all.filter(w => w.status === t).length}</span></button>`).join('')}</div>
  ${!all.length ? `<div class="card sec empty">No work orders yet. Open an approved estimate and tap <b>Create work order</b>.</div>`
   : wf === 'Active' ? `<div class="wo-cols sec">${cols.map(c => `<div><h3>${c} <span class="note">${a.filter(w => w.status === c).length}</span></h3>${a.filter(w => w.status === c).map(w => `<div class="wo-card wc-${esc(w.status)}" data-go="#${esc(w.id)}"><b>${esc(custName(w.cust) || '—')}</b>${w.priority && w.priority !== 'Standard' ? ` <span class="pill p-${esc(w.priority)}">${esc(w.priority)}</span>` : ''}<div class="note">${esc(w.no)} · ${esc(w.title || '')}</div><div class="note">${esc(woWhen(w))}${w.crew ? ' · ' + esc(w.crew) : ''}</div>${(w.tasks || []).length ? `<div class="note">${(w.tasks || []).filter(t => t.done).length}/${w.tasks.length} tasks done</div>` : ''}</div>`).join('') || '<p class="note">None</p>'}</div>`).join('')}</div>`
   : `<div class="card sec"><table class="list"><tbody>${a.map(w => `<tr class="click" data-go="#${esc(w.id)}"><td><b>${esc(w.no)}</b><div class="note">${esc(w.title || '')}</div></td><td>${esc(custName(w.cust))}</td><td class="hm">${esc(woWhen(w))}</td><td><span class="pill p-${esc(w.status)}">${esc(w.status)}</span></td></tr>`).join('') || '<tr><td class="empty">None</td></tr>'}</tbody></table></div>`}`;
  bindRows(); document.querySelectorAll('[data-wf]').forEach(b => b.onclick = () => { wf = b.dataset.wf; workorders(); });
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
   <div class="card sec"><div class="grid2"><div><label for="w_mat">Materials to bring / order</label><textarea id="w_mat" data-w="materials" style="min-height:110px">${esc(w.materials || '')}</textarea></div><div><label for="w_notes">Notes for the crew (gate code, pets, parking…)</label><textarea id="w_notes" data-w="notes" style="min-height:110px">${esc(w.notes || '')}</textarea></div></div></div>
  </div>
  <div class="rail"><div class="card">
   <label>Status</label><div class="status" style="flex-wrap:wrap">${WO_ST.map(s => `<button data-ws="${s}" class="${w.status === s ? 'on' : ''}" style="min-width:33%">${s}</button>`).join('')}</div>
   <div class="grid2 sec"><div><label for="w_sched">Scheduled date</label><input type="date" id="w_sched" data-w="sched" value="${esc(w.sched)}"></div><div><label for="w_time">Arrival time</label><input id="w_time" data-w="time" value="${esc(w.time)}" placeholder="8–10 am"></div>
    <div><label for="w_crew">Crew / assigned to</label><input id="w_crew" data-w="crew" value="${esc(w.crew)}" placeholder="Oleg, Kostya"></div><div><label for="w_pr">Priority</label><select id="w_pr" data-w="priority">${['Standard','High','Urgent'].map(p => `<option ${w.priority === p ? 'selected' : ''}>${p}</option>`).join('')}</select></div></div>
   ${w.started ? `<p class="note sec">Started ${esc(fmtD(w.started))}</p>` : ''}${w.completed ? `<p class="note">Completed ${esc(fmtD(w.completed))}</p>` : ''}
   <div class="sec" style="display:grid;gap:8px">
    <button class="btn pri" id="pdf">Work order PDF (no prices)</button>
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
  document.querySelectorAll('[data-w]').forEach(i => i[i.tagName === 'SELECT' ? 'onchange' : 'oninput'] = () => { w[i.dataset.w] = i.value; if (i.dataset.w === 'sched' && i.value && w.status === 'New') { w.status = 'Scheduled'; flush(); woEditor(h); return; } ch(); });
  document.querySelectorAll('[data-ws]').forEach(b => b.onclick = () => { w.status = b.dataset.ws; if (w.status === 'Started' && !w.started) w.started = today(); if (w.status === 'Completed' && !w.completed) w.completed = today(); flush(); woEditor(h); });
  $('#pdf').onclick = () => woPdf(w);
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
    items:[{cat:'Labor', desc:'', qty:1, unit:'job', rate:0}, {cat:'Material', desc:'', qty:1, unit:'ea', rate:0}], markup: s.markup, markupOn: s.markupOn || 'mat', laborMarkup: s.laborMarkup, tax: s.tax, taxMatOnly: s.taxMatOnly, deposit: s.deposit, discount:0, terms: s.terms, notes:'', created: today(), updated: new Date().toISOString()}, s.payPlan || 'custom', s));
  location.hash = id;
}
function editor(h) {
  const r = S.recs[h]; if (!r) { location.hash = h.startsWith('i-') ? 'invoices' : 'estimates'; return; }
  if (!draft || draft.id !== h) draft = {...JSON.parse(JSON.stringify(r)), id: h};
  const d = draft, inv = d.kind === 'inv', co = d.kind === 'co', par = co ? (S.recs[d.estId] || {}) : null, cs = recs('cust').sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  const back = co ? `<a class="btn ghost" href="#${esc(d.estId)}">← ${esc(par.no || 'Estimate')}</a>` : `<a class="btn ghost" href="#${inv ? 'invoices' : 'estimates'}">← ${inv ? 'Invoices' : 'Estimates'}</a>`;
  const myCOs = !inv && !co ? cosFor(h) : [], invEst = inv && d.estId ? d.estId : null;
  const unbilled = invEst ? approvedCOs(invEst).filter(c => !c.invoiceId) : [];
  $('#app').innerHTML = `<div class="row">${back}<span class="sp"></span><span class="note" id="sv">Saved</span></div>
  <div class="row sec"><h1>${esc(d.no)}</h1>${inv ? `<span class="pill p-${invStatus(d)}" id="ist">${invStatus(d)}</span>` : ''}${d.invoiceId ? `<a class="pill p-Approved" href="#${esc(d.invoiceId)}">Invoiced · open invoice</a>` : ''}${!d.invoiceId && d.billedInMarkate ? '<span class="pill p-Approved">Invoiced in Markate</span>' : ''}${d.markate ? '<span class="pill" title="Imported from Markate">From Markate</span>' : ''}${d.estId && S.recs[d.estId] ? `<a class="pill" href="#${esc(d.estId)}">${co ? 'Change order for' : 'From'} ${esc(S.recs[d.estId].no)}</a>` : ''}${co && d.invoiceId && S.recs[d.invoiceId] ? `<a class="pill p-Approved" href="#${esc(d.invoiceId)}">Billed on ${esc(S.recs[d.invoiceId].no)}</a>` : ''}</div>
  ${unbilled.length ? `<div class="banner sec"><b>${unbilled.length} approved change order${unbilled.length > 1 ? 's' : ''} not on this invoice yet</b> (${unbilled.map(c => esc(c.no)).join(', ')}, ${money(unbilled.reduce((a, c) => a + calc(c).total, 0))}). <button class="btn sm dark" id="addCO" style="margin-left:8px">Add to invoice</button></div>` : ''}
  ${!inv && d.respondedAt ? `<div class="banner signed sec" style="${d.status === 'Approved' ? 'border-color:var(--ok);background:color-mix(in srgb,var(--ok) 12%,var(--pad))' : ''}"><b>${esc(d.status)} online</b> by ${esc(d.signedBy || 'customer')} on ${esc(fmtD(d.respondedAt))}${d.customerMessage ? `<div>“${esc(d.customerMessage)}”</div>` : ''}${d.signature ? `<div><img src="${esc(d.signature)}" alt="Customer signature"></div>` : ''}</div>` : ''}
  <div class="ed sec"><div>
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
   <div class="card sec">${!inv && !co ? `<div class="sec" style="margin-top:0"><label for="f_plan">Terms &amp; payment schedule</label><select id="f_plan">${[...Object.entries(PLANS()).map(([k, p]) => [k, p.label]), ['custom', 'Custom — my own terms']].map(([k, l]) => `<option value="${esc(k)}" ${(d.payPlan || 'custom') === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
    ${MRR.schedule(d).length ? `<div class="note" style="margin-top:6px">${MRR.schedule(d).map(([l, p, a]) => `${esc(l)}: <b>${p}%</b> (${money(a)})`).join(' · ')}</div>` : ''}</div>` : ''}<div class="grid2"><div><label for="f_terms">Terms (printed)</label><textarea id="f_terms" data-f="terms">${esc(d.terms)}</textarea></div><div><label for="f_notes">Notes to customer (printed)</label><textarea id="f_notes" data-f="notes">${esc(d.notes)}</textarea></div></div></div>
   ${!inv && !co && (d.status === 'Approved' || myCOs.length) ? `<div class="card sec"><div class="row"><h2>Change orders</h2><span class="sp"></span>${d.status === 'Approved' ? '<button class="btn sm dark" id="newCO">+ Change order</button>' : ''}</div>
    ${myCOs.length ? `<table class="list sec"><tbody>${myCOs.map(c => `<tr class="click" data-go="#${esc(c.id)}"><td><b>${esc(c.no)}</b><div class="note">${esc(c.title || '')}</div></td><td><span class="pill p-${esc(c.status)}">${esc(c.status)}</span></td><td class="num">${money(calc(c).total)}</td></tr>`).join('')}</tbody></table>
    <div class="sec" style="max-width:360px;margin-left:auto"><div class="tl"><span>Original estimate</span><span>${money(calc(d).total)}</span></div><div class="tl"><span>Approved changes</span><span>${money(approvedCOs(h).reduce((a, c) => a + calc(c).total, 0))}</span></div><div class="tl b"><span>Revised contract</span><span>${money(revisedTotal(h))}</span></div></div>`
    : `<p class="note sec">Something different on the job? Add a change order — the customer approves and signs it just like an estimate.</p>`}</div>` : ''}
   ${inv ? `<div class="card sec"><div class="row"><h2>Payments</h2><span class="sp"></span><button class="btn sm dark" id="addPay">+ Record payment</button></div><table class="sec"><tbody id="pays"></tbody></table></div>` : ''}
  </div>
  <div class="rail"><div class="card">
   <div class="note">${inv ? 'Balance due' : co ? 'Change amount' : 'Estimate total'}</div><div class="total" id="big"></div>
   <div id="tot" class="sec"></div>
   <div class="grid2 sec">
    <div style="grid-column:1/-1"><label>Apply markup to</label><div class="status" id="mkOn">${[['mat','Materials only'],['both','Labor &amp; materials']].map(([v, l]) => `<button data-mo="${v}" class="${(d.markupOn || 'mat') === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    <div><label for="f_mk">Material markup %</label><input id="f_mk" data-f="markup" inputmode="decimal" value="${esc(d.markup)}"></div>
    ${d.markupOn === 'both' ? `<div><label for="f_lmk">Labor markup %</label><input id="f_lmk" data-f="laborMarkup" inputmode="decimal" value="${esc(d.laborMarkup === undefined || d.laborMarkup === '' ? d.markup : d.laborMarkup)}"></div>` : ''}
    <div><label for="f_tax">Sales tax %</label><input id="f_tax" data-f="tax" inputmode="decimal" value="${esc(d.tax)}"></div>
    <div><label for="f_disc">Discount $</label><input id="f_disc" data-f="discount" inputmode="decimal" value="${esc(d.discount)}"></div>
    ${co ? '' : `<div><label for="f_dep">Deposit %</label><input id="f_dep" data-f="deposit" inputmode="decimal" value="${esc(d.deposit)}"></div>`}
   </div>
   <label class="row sec" style="font-size:14px;color:var(--ink)"><input type="checkbox" id="f_tm" style="width:auto;min-height:0" ${d.taxMatOnly ? 'checked' : ''}> Tax materials only</label>
   ${inv ? '' : `<div class="sec"><label>Status</label><div class="status">${['Draft','Sent','Approved','Declined'].map(s => `<button data-st="${s}" class="${d.status === s ? 'on' : ''}">${s}</button>`).join('')}</div></div>`}
   <div class="sec" style="display:grid;gap:8px">
    ${inv || !['Draft','Sent'].includes(d.status) ? '' : `<button class="btn pri" id="link">${d.token ? 'Preview &amp; resend' : 'Preview &amp; send'}</button>`}
    <button class="btn ${inv || !['Draft','Sent'].includes(d.status) ? 'pri' : ''}" id="pv">Preview</button>
    ${!inv && d.status === 'Draft' ? '<button class="btn" id="svd">Save draft</button>' : ''}
    <button class="btn" id="pdf">${inv ? 'Send / download PDF' : 'Download PDF'}</button>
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
  $('#f_tm').onchange = e => { d.taxMatOnly = e.target.checked; ch(); };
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
     <td class="num amt" id="a${i}">${money(num(it.qty) * num(it.rate))}</td>
     <td class="x"><button class="btn ghost sm" data-rm="${i}" aria-label="Remove line">✕</button></td></tr>
     <tr class="det-row"><td colspan="7"><textarea class="det" data-i="${i}" data-k="notes" placeholder="Description — one per line, e.g. Remove old shower / Clean floors and walls" aria-label="Description details">${esc(it.notes || '')}</textarea></td></tr>`;
    const idx = d.items.map((it, i) => [it, i]);
    $('#rowsS').innerHTML = idx.filter(([it]) => it.cat !== 'Material').map(([it, i]) => row(it, i)).join('') || '<tr><td colspan="7" class="note" style="padding:12px 4px">No labor yet — tap + Labor.</td></tr>';
    $('#rowsM').innerHTML = idx.filter(([it]) => it.cat === 'Material').map(([it, i]) => row(it, i)).join('') || '<tr><td colspan="7" class="note" style="padding:12px 4px">No materials yet — tap + Material.</td></tr>';
    document.querySelectorAll('#rowsS [data-i], #rowsM [data-i]').forEach(x => { const ev = x.tagName === 'SELECT' ? 'onchange' : 'oninput'; x[ev] = () => { const it = d.items[x.dataset.i]; it[x.dataset.k] = x.value; if (x.dataset.k === 'cat') { drawRows(); ch(); return; } const a = $('#a' + x.dataset.i); if (a) a.textContent = money(num(it.qty) * num(it.rate)); ch(); }; });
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
    ${c.disc ? `<div class="tl"><span>Discount</span><span>−${money(c.disc)}</span></div>` : ''}<div class="tl"><span>Sales tax</span><span>${money(c.tax)}</span></div>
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
  <div class="card sec"><h2>Defaults for new estimates</h2><div class="grid3 sec">${f('tax','Sales tax %','text','inputmode="decimal"')}<div><label for="s_mo">Apply markup to</label><select id="s_mo" data-s="markupOn">${[['mat','Materials only'],['both','Labor & materials']].map(([v, l]) => `<option value="${v}" ${(s.markupOn || 'mat') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>${f('markup','Material markup %','text','inputmode="decimal"')}${f('laborMarkup','Labor markup %','text','inputmode="decimal"')}${f('deposit','Deposit %','text','inputmode="decimal"')}${f('validDays','Estimates valid (days)','text','inputmode="numeric"')}${f('dueDays','Invoices due in (days)','text','inputmode="numeric"')}</div>
  <label class="row sec" style="font-size:14px;color:var(--ink)"><input type="checkbox" id="s_tm" style="width:auto;min-height:0" ${s.taxMatOnly ? 'checked' : ''}> Charge sales tax on materials only</label>
  <div class="sec"><label for="s_plan">Default terms &amp; payment schedule for new estimates</label><select id="s_plan" data-s="payPlan">${[...Object.entries(PLANS()).map(([k, p]) => [k, p.label]), ['custom', 'Custom — my own terms (below)']].map(([k, l]) => `<option value="${esc(k)}" ${(s.payPlan || 'custom') === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
  ${Object.entries(PLANS()).map(([k, p]) => `<details class="sec"><summary><b>${esc(k)} terms &amp; conditions</b> <span class="note">— tap to view or edit</span></summary><textarea data-s="terms_${k.replace(/\//g, '')}" style="min-height:260px">${esc(MRR_TERMS.fill(s['terms_' + k.replace(/\//g, '')] || p.text, s))}</textarea><button class="btn sm sec" type="button" data-reset="${esc(k)}">Restore standard ${esc(k)} terms</button></details>`).join('')}
  <div class="sec"><label for="s_terms">Custom terms (used when “Custom” is chosen)</label><textarea id="s_terms" data-s="terms">${esc(s.terms)}</textarea></div>
  <div class="sec"><label for="s_pay">How to pay (printed on invoices)</label><textarea id="s_pay" data-s="payInfo" placeholder="For example: Zelle to (208) 929-8377, or check payable to Mountain Renovation and Repair">${esc(s.payInfo)}</textarea></div></div>
  <div class="card sec"><div class="row"><div><h2>Account</h2><div class="note">Signed in as ${esc(me?.email || '')}</div></div><span class="sp"></span><button class="btn" id="out">Sign out</button></div>
  <form id="pw" class="grid2 sec" autocomplete="on"><input type="email" autocomplete="username" value="${esc(me?.email || '')}" hidden><div><label for="np">New password (sign in on any device with it)</label><input id="np" type="password" autocomplete="new-password" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="At least 8 characters"></div><div><label for="np2">Type it again</label><input id="np2" type="password" autocomplete="new-password" autocapitalize="off" autocorrect="off" spellcheck="false"></div><label class="row" style="font-size:14px;color:var(--ink)"><input type="checkbox" id="npv" style="width:auto;min-height:0"> Show password</label><div><button class="btn dark" style="width:100%">Set password</button></div></form></div>`;
  const sv = () => { const n = {...set()}; document.querySelectorAll('[data-s]').forEach(x => n[x.dataset.s] = x.value); n.taxMatOnly = $('#s_tm').checked; put('settings', n); toast('Settings saved'); };
  document.querySelectorAll('[data-s]').forEach(i => i.oninput = () => { clearTimeout(i.t); i.t = setTimeout(sv, 800); }); $('#s_tm').onchange = sv;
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
    doc.text([s.address, [s.phone, s.email].filter(Boolean).join('  ·  '), [s.website, s.license ? 'License #' + s.license : ''].filter(Boolean).join('  ·  ')].filter(Boolean), x, lh ? 54 : 62);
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
    line('Subtotal', money(c.sub)); if (c.disc) line('Discount', '-' + money(c.disc)); line('Sales tax' + (num(d.tax) ? ' (' + num(d.tax) + '%)' : ''), money(c.tax));
    doc.setDrawColor(200); doc.line(W - M - 150, y - 8, W - M, y - 8); line(co ? 'This change' : 'Total', money(c.total), true);
    if (co) { const prior = approvedCOs(d.estId).filter(x => x.id !== d.id).reduce((a, x) => a + calc(x).total, 0), orig = calc(par).total;
      y += 4; line('Original estimate', money(orig)); if (prior) line('Previously approved changes', money(prior)); line('This change', money(c.total)); doc.setDrawColor(200); doc.line(W - M - 150, y - 8, W - M, y - 8); line('New contract total', money(orig + prior + c.total), true); }
    if (!inv && !co) MRR.schedule(d, c).forEach(([l, p, a]) => line(l + ' (' + p + '%)', money(a)));
    if (inv) { (d.payments || []).forEach(p => line('Paid ' + fmtD(p.date) + (p.method ? ' · ' + p.method : ''), '-' + money(p.amount))); line('Balance due', money(c.bal), true); }
    y += 10; const para = (h, t) => { if (!t) return; const ls = doc.splitTextToSize(t, W - 2 * M); if (y + 30 + ls.length * 12 > 760) { doc.addPage(); y = 60; } doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(110); doc.text(h, M, y); doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(20); doc.text(ls, M, y + 14); y += 24 + ls.length * 12; };
    if (co) para('REASON FOR CHANGE', d.reason); para('NOTES', d.notes); para('TERMS', d.terms); if (inv) para('HOW TO PAY', s.payInfo);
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
boot();
}

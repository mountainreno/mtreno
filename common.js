// Shared helpers for the app and the customer approval page
window.MRR = (() => {
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money = n => (Number(n) || 0).toLocaleString('en-US', {style:'currency', currency:'USD'});
  const num = v => { const n = parseFloat(String(v ?? '').replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; };
  const localISO = d => { const x = d || new Date(); return new Date(x.getTime() - x.getTimezoneOffset()*60000).toISOString().slice(0,10); };
  const today = () => localISO();
  const addDays = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return localISO(x); };
  const fmtD = d => d ? new Date(String(d).slice(0,10) + 'T12:00:00').toLocaleDateString('en-US', {month:'short', day:'numeric', year:'numeric'}) : '';
  // Markup on labor & services only when the estimate is set to mark up both
  const labMk = r => r.markupOn === 'both' ? num(r.laborMarkup === undefined || r.laborMarkup === '' ? r.markup : r.laborMarkup) : 0;
  function calc(r) {
    const it = r.items || []; let lab = 0, mat = 0, oth = 0;
    it.forEach(i => { const a = num(i.qty) * num(i.rate); if (i.cat === 'Labor') lab += a; else if (i.cat === 'Material') mat += a; else oth += a; });
    const mkM = mat * num(r.markup) / 100, mkL = (lab + oth) * labMk(r) / 100, mk = mkM + mkL; const sub = lab + mat + mk + oth; const disc = Math.min(num(r.discount), sub);
    const taxBase = r.taxMatOnly ? Math.max(0, mat + mkM - (sub ? disc * (mat + mkM) / sub : 0)) : sub - disc;
    const tax = taxBase * num(r.tax) / 100; const total = sub - disc + tax;
    const paid = (r.payments || []).reduce((a, p) => a + num(p.amount), 0);
    return {lab, mat, mk, mkM, mkL, oth, sub, disc, tax, total, dep: total * num(r.deposit) / 100, paid, bal: total - paid};
  }
  // Customer-facing lines: markup folded into material prices
  const custLines = r => { const mf = 1 + num(r.markup) / 100, lf = 1 + labMk(r) / 100;
    return (r.items || []).filter(i => i.desc || num(i.rate)).map(i => { const rate = num(i.rate) * (i.cat === 'Material' ? mf : lf); return {desc: i.desc || i.cat, notes: i.notes || '', cat: i.cat, qty: num(i.qty), unit: i.unit || '', rate, amt: rate * num(i.qty)}; }); };
  const sections = lines => [['Labor & Services', lines.filter(l => l.cat !== 'Material')], ['Materials', lines.filter(l => l.cat === 'Material')]].filter(g => g[1].length);
  // The customer-facing item tables (used by the approval page and the in-app preview)
  const itemsHTML = r => sections(custLines(r)).map(([g, gl]) => `<div class="card sec doc-sec"><h3 class="doc-h">${g}</h3><table class="list"><thead><tr><th>Description</th><th class="num hm">Qty</th><th class="num hm">Rate</th><th class="num">Amount</th></tr></thead><tbody>${gl.map(l => `<tr><td><b style="font-weight:600">${esc(l.desc)}</b>${l.notes ? `<div class="det-l">${esc(l.notes.split('\n').filter(Boolean).map(t => '• ' + t.replace(/^[-•*]\s*/, '')).join('\n'))}</div>` : ''}<div class="note">${esc(l.qty)} ${esc(l.unit)} × ${money(l.rate)}</div></td><td class="num hm">${esc(l.qty)} ${esc(l.unit)}</td><td class="num hm">${money(l.rate)}</td><td class="num">${money(l.amt)}</td></tr>`).join('')}</tbody></table>
    <div class="tl b doc-sub"><span>${g} subtotal</span><span>${money(gl.reduce((a, l) => a + l.amt, 0))}</span></div></div>`).join('');
  // Payment schedule rows: [label, percent, amount]. Uses the plan saved on the estimate, else the plain deposit %.
  const schedule = (r, c) => { const t = (c || calc(r)).total; const st = Array.isArray(r.paySteps) && r.paySteps.length ? r.paySteps : (num(r.deposit) ? [['Deposit to start', num(r.deposit)]] : []);
    return st.map(([l, p]) => [l, num(p), Math.round(t * num(p)) / 100]); };
  return {esc, money, num, today, addDays, fmtD, calc, labMk, custLines, sections, itemsHTML, schedule};
})();

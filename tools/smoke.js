/* Smoke test: open fernweh.html?smoke (locally or online). It runs on the demo data, so your own footprints are set aside and come back
   when it ends, and it shows a list of checks in the corner. window.SMOKE holds the result for scripts: {ok, pass, fail:[...]}.
   It does not open the system dialogs (files, location, install); those still need a person. */
(async () => {
  const sleep = t => new Promise(r => setTimeout(r, t)), out = [], errs = [];
  addEventListener('error', e => errs.push(String(e.message)));
  addEventListener('unhandledrejection', e => errs.push('promise: ' + String(e.reason)));
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:100000;max-width:340px;max-height:70vh;overflow:auto;padding:10px 12px;border-radius:14px;background:rgba(10,18,34,.92);color:#eaf0ff;font:12px/1.5 ui-monospace,Consolas,monospace';
  box.textContent = 'smoke test…'; document.body.appendChild(box);
  const show = () => { box.innerHTML = out.map(([n, ok, m]) => `<div style="color:${ok ? '#8fe0a8' : '#ff8a80'}">${ok ? '✓' : '✗'} ${n}${m ? ' — ' + String(m).replace(/</g, '&lt;') : ''}</div>`).join('') };
  const step = async (name, fn) => { const e0 = errs.length; try { const m = await fn(); out.push([name, errs.length === e0, errs.length > e0 ? errs.slice(e0).join('; ') : m || '']) } catch (e) { out.push([name, false, e && e.message || String(e)]) } show() };
  const must = (c, m) => { if (!c) throw new Error(m) };
  const tab = async t => { SEL = null; document.querySelector(`#tabs button[data-t=${t}]`).click(); await sleep(250) };
  const L0 = L;

  for (let i = 0; i < 40 && typeof C === 'undefined'; i++) await sleep(250);
  await sleep(1500);
  if (typeof OB !== 'undefined' && OB) obEnd();
  await sleep(600);
  if (!DEMO) demoStart();
  await sleep(800);

  await step('demo and tour', async () => { must(DEMO, 'demo did not start'); const n = TOUR().length; for (let i = 0; i < n; i++) { tourGo(i); await sleep(200) } tourEnd(); return n + ' steps' });
  await step('four tabs', async () => { for (const t of ['map', 'foot', 'stats', 'set']) await tab(t); return '' });
  await step('settings pages', async () => { for (const p of ['general', 'map', 'foot', 'bases', 'places', 'data', 'lab', 'about']) { SP = p; render(); await sleep(80) } SP = null; render(); return '' });
  await step('footprints views', async () => {
    await tab('foot');
    for (const z of ['l', 's', 'r']) { const b = el.querySelector(`[data-a=fsz][data-v=${z}]`); if (b) { b.click(); await sleep(80) } for (const g of ['country', 'cont', 'year', 'recent']) { const c = el.querySelector(`[data-a=fv][data-k=g][data-v=${g}]`); if (c) { c.click(); await sleep(60) } } }
    must(el.querySelectorAll('.tile,.li').length > 0, 'no footprints listed'); return el.querySelectorAll('.tile,.li').length + ' items'
  });
  await step('stats and year filter', async () => { await tab('stats'); const y = el.querySelector('[data-a=yrgo]'); if (y) { y.click(); await sleep(200) } YF = null; touch(); render(); return '' });
  await step('city pages', async () => { for (const k of Object.keys(S.v).slice(0, 6)) { open(+k); await sleep(200); must(el.querySelector('.dt'), 'no city page') } SEL = null; render(); return '' });
  await step('search, mark, date, delete', async () => {
    T = 'map'; QF = true; Q = 'Porto'; render(); await sleep(250);
    const r = el.querySelector('#res [data-a=open]'); must(r, 'no search result'); r.click(); await sleep(400);
    const id = SEL; const had = !!S.v[id]; if (!had) { el.querySelector('[data-a=mark]').click(); await sleep(250) }
    must(S.v[id], 'not marked'); const i = el.querySelector('input[data-di]'); i.value = '2020-02-02'; i.dispatchEvent(new Event('change', { bubbles: true })); await sleep(150);
    must(adates(S.v[id]).includes('2020-02-02'), 'date not set');
    if (!had) { const c0 = window.confirm; window.confirm = () => true; el.querySelector('.dfo [data-a=del]').click(); window.confirm = c0; await sleep(200); must(!S.v[id], 'not deleted') }
    Q = ''; QF = false; SEL = null; render(); return ''
  });
  await step('share card layouts', async () => {
    scOpen(); $('#sc').classList.add('on'); await sleep(300); let n = 0;
    for (const lay of ['std', 'poster', 'year']) for (const r of ['4:5', '1:1', '9:16']) { SC.o.lay = lay; SC.o.r = r; SC.y = lay === 'year' ? (yrList().slice().sort().pop() || null) : null; scPaint(); n++ }
    const b = await scBlob(); must(b && b.size > 1000, 'no image'); scClose(); await sleep(250); return n + ' cards'
  });
  await step('postcard styles', async () => { pcOpen(+Object.keys(S.v)[0]); await sleep(500); for (const st of PCST.map(x => x[0])) { PC.style = st; pcDraw() } pcClose(); await sleep(250); return PCST.length + ' styles' });
  await step('replay', async () => { rpStart(); await sleep(500); must(RP, 'no replay'); rpStop(); await sleep(200); must(!RP, 'replay did not stop'); return '' });
  await step('export JSON and CSV', async () => { const d = JSON.parse(toJSON()); must(d.cities.length >= VLA.length, 'cities missing'); must(toCSV().split('\n').length > VLA.length, 'csv short'); return d.cities.length + ' cities' });
  await step('date orders', async () => { const k = S.set.datef; const r = ['ymd', 'dmy', 'mdy'].map(f => { S.set.datef = f; return fmD('2024-04-01') }); S.set.datef = k; must(r.join() === '2024-04-01,01/04/2024,04/01/2024', r.join()); return '' });
  await step('future dates stay out of stats', async () => {
    // dates() counts a visit, adates() is every date: stats, routes and replay must use dates(), so a future stay changes nothing
    const k = Object.keys(S.v)[0], v0 = JSON.parse(JSON.stringify(S.v[k])), page = () => { SEL = null; T = 'stats'; CTY = ''; render(); return el.innerText };
    const before = page(), y = (+TDY.slice(0, 4) + 3) + '-05-01';
    S.v[k].x = [...(S.v[k].x || []), y]; S.v[k].e = { ...(S.v[k].e || {}), [y]: y.slice(0, 8) + '20' }; S.v[k].n = S.v[k].n || 'smoke';
    const after = page(); S.v[k] = v0; touch(); render();
    must(before === after, 'a future stay changed the stats page'); return ''
  });
  await step('English has no Chinese', async () => {
    $('#toast').classList.remove('show'); setv('lang', 'en'); await sleep(200); const bad = new Set, cjk = /[㐀-鿿]/;
    const scan = w => { const t = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while (n = t.nextNode()) { const p = n.parentElement; if (!p || !p.offsetParent || (p.closest('#toast') && !$('#toast').classList.contains('show')) || p.closest('#crl,.seg button[data-v=zh],button[data-v=zh],[data-ob=lang]')) continue; const x = n.textContent.trim(); if (x && cjk.test(x)) bad.add(w + ': ' + x.slice(0, 30)) } };
    for (const t of ['map', 'foot', 'stats', 'set']) { await tab(t); scan(t) }
    for (const p of ['general', 'map', 'foot', 'bases', 'places', 'data', 'lab', 'about']) { SP = p; render(); await sleep(60); scan(p) } SP = null;
    const k = +Object.keys(S.v)[0]; open(k); await sleep(250); scan('city'); SEL = null;
    setv('lang', L0); await sleep(150); render();
    must(!bad.size, [...bad].slice(0, 4).join(' | ')); return ''
  });
  await step('no errors in the console', async () => { must(!errs.length, errs.slice(0, 3).join('; ')); return '' });

  demoExit(); await sleep(400);
  const fail = out.filter(x => !x[1]).map(x => x[0] + (x[2] ? ': ' + x[2] : ''));
  window.SMOKE = { ok: !fail.length, pass: out.length - fail.length, fail };
  out.push([fail.length ? `${fail.length} of ${out.length} failed` : `all ${out.length} passed`, !fail.length, '']); show();
})();

/* Run the smoke test (tools/smoke.js) in headless Chromium and fail when a check fails:  node tools/smoke-run.js
   Needs Playwright (npm i --no-save playwright, then npx playwright install chromium). No server: files are served from disk
   through request interception, so it also works where opening a port is not allowed. Prints one line per failed check. */
const path = require('path'), fs = require('fs');
let pw; try { pw = require('playwright') } catch (e) { console.error('Playwright is not installed: npm i --no-save playwright && npx playwright install chromium'); process.exit(2) }
const root = path.join(__dirname, '..'), types = { html: 'text/html', js: 'text/javascript', json: 'application/json', webmanifest: 'application/manifest+json', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml', woff2: 'font/woff2', css: 'text/css' };
(async () => {
  const browser = await pw.chromium.launch(), ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } });
  await ctx.route('**/*', r => {
    const u = new URL(r.request().url());
    if (u.hostname !== 'fw.test') return r.fulfill({ status: 404, body: '' });
    const f = path.join(root, decodeURIComponent(u.pathname));
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, contentType: types[path.extname(f).slice(1)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto('http://fw.test/fernweh.html?smoke');
  let res = null;
  for (let i = 0; i < 240 && !res; i++) { await page.waitForTimeout(500); res = await page.evaluate(() => window.SMOKE || null) }
  await browser.close();
  if (!res) { console.error('smoke test did not finish in 2 minutes', errs.slice(0, 3).join('; ')); process.exit(1) }
  if (!res.ok) { console.error(`smoke: ${res.fail.length} failed, ${res.pass} passed`); res.fail.forEach(f => console.error('- ' + f)); process.exit(1) }
  console.log(`smoke: all ${res.pass} checks passed`);
})().catch(e => { console.error(e); process.exit(1) });

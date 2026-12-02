// Consent and tracker measurement (ePrivacy art. 5(3) / French LIL art. 82, GDPR art. 4(11), 7, 13; CNIL
// deliberations 2020-091 and 2020-092; EDPB cookie banner taskforce report, 18 Jan 2023).
//
//   node tools/consent.mjs --base https://example.org/ --pages index,contact --out DIR
//        [--first-party example.org,cdn.example.org] [--flow-page index] [--label live]
//        [--banner "css"] [--accept "css"] [--reject "css"] [--settings "css"] [--withdraw "css"] [--first-party-site 1]
//
// What it does, in a fresh browser profile each time (no cookies, no storage, no cache):
//  1. load:    every page on its own, no click. Everything stored or sent here happens WITHOUT consent, so each item
//              must be strictly necessary (exempt) or it is a breach.
//  2. reject:  on the flow page, click the banner's refuse button, then visit every page in the same profile.
//              Anything new compared with "load" (except the stored choice itself) happened AFTER a refusal.
//  3. accept:  same with the accept button. The difference with "reject" is what consent unlocks: it must all be
//              listed in the cookie/privacy notice.
//  4. withdraw: in the "accept" profile, open the choices again from the persistent link and refuse. What consent
//              unlocked must stop (no new requests to those hosts) and should be removed.
// Measured each time: cookies (with lifetime), localStorage/sessionStorage keys (never their values), IndexedDB,
// Cache Storage, service workers, every request with its host, calls to fingerprinting APIs and beacons, all frames.
// The banner itself: refuse on the first layer, as a button, same format as accept, pre-ticked boxes on the second
// layer, link to the policy, and a link to reopen the choices on every page.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { challenged } from './lib/page.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const req = createRequire(join(here, '..', 'package.json'));
const pw = req('playwright');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base'), pages = (arg('pages', 'index')).split(','), out = arg('out', join(here, '..', 'out'));
if (!base) { console.error('--base is required'); process.exit(2); }
const label = arg('label', new URL(base).hostname.replace(/[^a-z0-9.-]/gi, '_'));
const flowPage = arg('flow-page', pages[0]);
const sel = { banner: arg('banner'), accept: arg('accept'), reject: arg('reject'), settings: arg('settings'), withdraw: arg('withdraw') };
const firstParty = new Set([new URL(base).hostname, ...(arg('first-party', '').split(',').filter(Boolean))]);
const lists = JSON.parse(readFileSync(join(here, '..', 'data', 'trackers.json'), 'utf8'));
const url = p => /^https?:/.test(p) ? p : base + (p === 'index' ? (arg('index', 'index.html')) : p.includes('.') || p.endsWith('/') ? p : p + '.html');
mkdirSync(out, { recursive: true });

const siteOf = h => h.split('.').slice(-2).join('.');
const isFirst = h => firstParty.has(h) || [...firstParty].some(f => h.endsWith('.' + f)) || [...firstParty].some(f => siteOf(f) === siteOf(h) && arg('first-party-site', '0') === '1');
const match = (u, table) => { const x = new URL(u); const s = x.hostname + x.pathname; return Object.entries(table).find(([k]) => !k.startsWith('_') && (x.hostname === k || x.hostname.endsWith('.' + k) || s.startsWith(k)))?.[1] || null; };
const DAY = 86400;

// Recorded in every frame before any page script runs. Values are never kept, only the API, key and the script URL.
const instrument = () => {
  const log = api => { try { const st = (new Error().stack || '').split('\n').slice(2).map(l => (l.match(/(https?:\/\/[^\s)]+?)(?::\d+){1,2}\)?$/) || [])[1]).filter(Boolean); (window.__gdpr ||= []).push({ api, src: st[0] || 'inline' }); } catch (e) {} };
  const wrap = (o, n, api) => { const f = o && o[n]; if (typeof f !== 'function') return; o[n] = function (...a) { log(typeof api === 'function' ? api(a) : api); return f.apply(this, a); }; };
  wrap(HTMLCanvasElement.prototype, 'toDataURL', 'canvas.toDataURL');
  wrap(HTMLCanvasElement.prototype, 'toBlob', 'canvas.toBlob');
  wrap(CanvasRenderingContext2D.prototype, 'getImageData', 'canvas2d.getImageData');
  for (const P of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) if (P) { const g = P.prototype.getParameter; P.prototype.getParameter = function (p) { if (p === 0x9245 || p === 0x9246) log('webgl.debugRenderer'); return g.call(this, p); }; }
  for (const n of ['OfflineAudioContext', 'RTCPeerConnection']) if (window[n]) { const C = window[n]; const W = function (...a) { log(n); return new C(...a); }; W.prototype = C.prototype; window[n] = W; }
  wrap(Navigator.prototype, 'sendBeacon', a => 'sendBeacon ' + (() => { try { return new URL(a[0], location.href).hostname; } catch (e) { return '?'; } })());
  wrap(Navigator.prototype, 'getBattery', 'navigator.getBattery');
  const d = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie');
  if (d) Object.defineProperty(Document.prototype, 'cookie', { configurable: true, get() { return d.get.call(this); }, set(v) { log('document.cookie set ' + String(v).split('=')[0].trim()); return d.set.call(this, v); } });
  const si = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { log((this === window.localStorage ? 'localStorage' : 'sessionStorage') + '.setItem ' + k); return si.call(this, k, v); };
};

// Banner and controls, found by text in EN/FR/ES/DE, or by the CSS given on the command line.
const inspectBanner = (given) => {
  // Visible text first (what people read), accessible name as fallback. Refusal is tested before acceptance:
  // "Continue without accepting" contains "accept".
  const T = {
    reject: /\b(reject|refuse|decline|deny|refuser|rechazar|ablehnen)\b|continu\w* (without|sans|sin) acept|continu\w* (without|sans) accept|\bonly (essential|necessary)|necessary only|essentials? only|nur notwendige|solo (las )?necesarias/i,
    accept: /\b(accept|accepter|acepto|aceptar|akzeptieren|agree|allow( all)?|autoriser|j'accepte|got it|ok)\b/i,
    settings: /settings|preferences|manage|customi[sz]e|personnaliser|param[eè]tr|choices|choix|configurar|einstellungen|options/i,
  };
  const words = /cookie|consent|traceur|tracker|privacy|vie privée|confidentialit|rgpd|gdpr|privacidad|datenschutz/i;
  const vis = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05; };
  const floating = el => { for (let n = el; n && n !== document.body; n = n.parentElement) { const s = getComputedStyle(n); if (s.position === 'fixed' || s.position === 'sticky' || n.matches('dialog[open],[role=dialog],[role=alertdialog],[aria-modal=true]')) return true; } return false; };
  const name = el => ((el.innerText || el.value || '').trim() || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim();
  const ctl = el => el.matches('button,[role=button],input[type=button],input[type=submit],a[href]');
  let banner = null;
  if (given.banner) banner = document.querySelector(given.banner);
  if (!banner) {
    const c = [...document.querySelectorAll('dialog,[role=dialog],[role=alertdialog],[aria-modal],section,div,aside,form')].filter(el => vis(el) && floating(el) && words.test(el.innerText || '') && (el.innerText || '').length < 4000 && [...el.querySelectorAll('button,[role=button],a[href],input[type=button],input[type=submit]')].some(b => vis(b) && (T.accept.test(name(b)) || T.reject.test(name(b)) || T.settings.test(name(b)))));
    c.sort((a, b) => (a.innerText.length - b.innerText.length));
    banner = c.find(el => !c.some(o => o !== el && el.contains(o) && o.innerText.length > el.innerText.length * 0.8)) || c[0] || null;
  }
  if (!banner) return null;
  if (!banner.id) banner.setAttribute('data-gdpr-banner', '1');
  const bg = el => { for (let n = el; n; n = n.parentElement) { const c = getComputedStyle(n).backgroundColor; if (c && !/rgba\([^)]*,\s*0\)$/.test(c) && c !== 'transparent') return c; } return 'rgb(255, 255, 255)'; };
  const rgb = c => (c.match(/[\d.]+/g) || [0, 0, 0]).slice(0, 3).map(Number);
  const L = ([r, g, b]) => [r, g, b].map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const x = L(rgb(a)), y = L(rgb(b)); return +((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)).toFixed(2); };
  const desc = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); const own = s.backgroundColor; const filled = own && !/rgba\([^)]*,\s*0\)$/.test(own) && own !== 'transparent'; return { text: name(el).slice(0, 80), tag: el.tagName.toLowerCase(), asLink: el.matches('a[href]') && !el.matches('[role=button]'), w: Math.round(r.width), h: Math.round(r.height), area: Math.round(r.width * r.height), fontSize: s.fontSize, fontWeight: s.fontWeight, filled, color: s.color, background: bg(el), textContrast: ratio(s.color, bg(el)), border: s.borderTopWidth + ' ' + s.borderTopStyle, selector: given._sel?.(el) }; };
  const all = [...banner.querySelectorAll('button,[role=button],a[href],input[type=button],input[type=submit]')].filter(vis);
  const kind = b => T.reject.test(name(b)) ? 'reject' : T.accept.test(name(b)) ? 'accept' : T.settings.test(name(b)) ? 'settings' : null;
  const pick = k => (given[k] && document.querySelector(given[k])) || all.find(b => kind(b) === k);
  const found = {}; for (const k of ['accept', 'reject', 'settings']) { const el = pick(k); if (el) { el.setAttribute('data-gdpr-' + k, '1'); found[k] = desc(el); } }
  const r = banner.getBoundingClientRect();
  const boxes = [...banner.querySelectorAll('input[type=checkbox],[role=switch]')].filter(vis).map(i => ({ name: (i.labels?.[0]?.innerText || i.getAttribute('aria-label') || i.name || '').replace(/\s+/g, ' ').trim().slice(0, 80), checked: i.checked ?? i.getAttribute('aria-checked') === 'true', disabled: !!i.disabled || i.getAttribute('aria-disabled') === 'true' }));
  return {
    text: banner.innerText.replace(/\s+/g, ' ').trim().slice(0, 600),
    coverage: +((Math.min(r.width, innerWidth) * Math.min(r.height, innerHeight)) / (innerWidth * innerHeight)).toFixed(2),
    scrollLocked: getComputedStyle(document.documentElement).overflow === 'hidden' || getComputedStyle(document.body).overflow === 'hidden',
    policyLink: [...banner.querySelectorAll('a[href]')].map(a => ({ text: name(a).slice(0, 60), href: a.href })).filter(a => /privacy|confidentialit|cookie|donn[ée]es|privacidad|datenschutz|politique/i.test(a.text + ' ' + a.href)),
    controls: found, otherControls: all.filter(b => !b.hasAttribute('data-gdpr-accept') && !b.hasAttribute('data-gdpr-reject') && !b.hasAttribute('data-gdpr-settings')).map(b => name(b).slice(0, 60)).slice(0, 12),
    boxes,
  };
};

const reopenLink = (given) => {
  if (given.withdraw) { const el = document.querySelector(given.withdraw); if (el) { el.setAttribute('data-gdpr-withdraw', '1'); return { text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 60) }; } }
  const re = /cookie|privacy choices|privacy settings|consent|gérer (les |mes )?(cookies|traceurs|choix)|paramètres (des )?cookies|mes choix|préférences|configurar cookies|cookie-einstellungen/i;
  const vis = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const banner = document.querySelector('[data-gdpr-banner]');
  const cands = [...document.querySelectorAll('a[href],button,[role=button]')].filter(e => vis(e) && !(banner && banner.contains(e)));
  const txt = e => (e.innerText || e.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim();
  const strong = /(cookie|privacy|consent|traceurs?)\s*(settings|preferences|choices)|(manage|change|update|gérer|modifier)\s+(my\s+|mes\s+|les\s+)?(cookies?|consent|privacy|choix|traceurs|preferences)|paramètres (des )?cookies|préférences (de )?cookies|configurar cookies|cookie-einstellungen/i;
  const el = cands.find(e => strong.test(txt(e))) || cands.find(e => e.matches('button,[role=button]') && re.test(txt(e)));
  if (!el) return null; el.setAttribute('data-gdpr-withdraw', '1');
  return { text: (el.innerText || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 60), tag: el.tagName.toLowerCase(), href: el.getAttribute('href') };
};

const browser = await pw.chromium.launch({ executablePath: process.env.CHROME_PATH || '/bin/google-chrome', args: ['--no-sandbox'] });
const newCtx = async () => { const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: arg('locale', 'en-GB'), ignoreHTTPSErrors: arg('insecure', '0') === '1', serviceWorkers: 'allow' }); await c.addInitScript(instrument); return c; };

// One visit: load, wait, scroll to the end (lazy trackers), wait, collect everything.
async function visit(ctx, p, rec, { act } = {}) {
  const page = await ctx.newPage();
  const reqs = [];
  page.on('request', r => { try { const u = new URL(r.url()); if (!/^https?:$/.test(u.protocol)) return; reqs.push({ host: u.hostname, url: u.origin + u.pathname, type: r.resourceType(), frame: (() => { try { return new URL(r.frame().url()).hostname; } catch (e) { return ''; } })(), hasQueryId: /[?&](uid|cid|_ga|gclid|fbclid|fbp|sid|vid|visitor|user_?id|client_?id)=/i.test(u.search) }); } catch (e) {} });
  const setCookies = [];
  page.on('response', async r => { try { const h = await r.headerValue('set-cookie'); if (h) for (const line of h.split('\n')) setCookies.push({ host: new URL(r.url()).hostname, name: line.split('=')[0].trim(), attrs: line.split(';').slice(1).map(s => s.trim().split('=')[0].toLowerCase()) }); } catch (e) {} });
  let status = 0;
  try { const resp = await page.goto(url(p), { waitUntil: 'load', timeout: 60000 }); status = resp?.status() || 0; } catch (e) { rec.error = String(e.message).slice(0, 200); }
  await page.waitForTimeout(+arg('wait', 2500));
  rec.blocked = await challenged(page);   // a bot-protection page is not the site: reported, not measured
  if (act) await act(page);
  await page.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight * 0.8) { scrollTo(0, y); await new Promise(r => setTimeout(r, 120)); } scrollTo(0, 0); }).catch(() => {});
  await page.waitForTimeout(1500);
  const frames = [];
  for (const f of page.frames()) {
    const d = await f.evaluate(async () => {
      const keys = s => { try { return Object.keys(s).map(k => ({ key: k, bytes: (s.getItem(k) || '').length })); } catch (e) { return []; } };
      let idb = []; try { idb = (await indexedDB.databases()).map(d => d.name); } catch (e) {}
      let caches_ = []; try { caches_ = await caches.keys(); } catch (e) {}
      let sw = []; try { sw = (await navigator.serviceWorker.getRegistrations()).map(r => r.scope); } catch (e) {}
      return { origin: location.origin, local: keys(localStorage), session: keys(sessionStorage), idb, caches: caches_, sw, calls: window.__gdpr || [] };
    }).catch(() => null);
    if (d) frames.push(d);
  }
  const cookies = (await ctx.cookies()).map(c => ({ name: c.name, domain: c.domain.replace(/^\./, ''), path: c.path, days: c.expires > 0 ? +((c.expires - Date.now() / 1000) / DAY).toFixed(1) : 'session', httpOnly: c.httpOnly, secure: c.secure, sameSite: c.sameSite, thirdParty: !isFirst(c.domain.replace(/^\./, '')) }));
  Object.assign(rec, { page: p, status, cookies, frames, setCookies, requests: reqs });
  return page;
}

// Flatten a visit into comparable item keys.
function items(rec) {
  const s = new Set();
  rec.cookies?.forEach(c => s.add(`cookie ${c.domain} ${c.name}`));
  rec.frames?.forEach(f => { f.local.forEach(k => s.add(`localStorage ${f.origin} ${k.key}`)); f.session.forEach(k => s.add(`sessionStorage ${f.origin} ${k.key}`)); f.idb.forEach(n => s.add(`indexedDB ${f.origin} ${n}`)); f.caches.forEach(n => s.add(`cacheStorage ${f.origin} ${n}`)); f.sw.forEach(n => s.add(`serviceWorker ${n}`)); });
  return s;
}
const hosts = rec => new Set((rec.requests || []).filter(r => !isFirst(r.host)).map(r => r.host));
const diff = (a, b) => [...a].filter(x => !b.has(x));

function analyse(rec) {
  const third = [...hosts(rec)].map(h => ({ host: h, requests: rec.requests.filter(r => r.host === h).length, types: [...new Set(rec.requests.filter(r => r.host === h).map(r => r.type))], tracker: match('https://' + h + '/', lists.hosts) || rec.requests.filter(r => r.host === h).map(r => match(r.url, lists.hosts)).find(Boolean) || null, ipLeak: match('https://' + h + '/', lists.ipLeaks), idInQuery: rec.requests.some(r => r.host === h && r.hasQueryId) }));
  const calls = {}; for (const f of rec.frames || []) for (const c of f.calls) { const k = c.api.replace(/ .*/, '') + ' ← ' + (() => { try { return new URL(c.src).hostname; } catch (e) { return c.src; } })(); calls[k] = (calls[k] || 0) + 1; }
  const longCookies = (rec.cookies || []).filter(c => c.days !== 'session' && c.days > 395).map(c => `${c.domain} ${c.name} (${c.days} days)`);
  const fingerprint = Object.keys(calls).filter(k => /^(canvas\.toDataURL|webgl\.debugRenderer|OfflineAudioContext|navigator\.getBattery|RTCPeerConnection)/.test(k) && !firstParty.has(k.split(' ← ')[1]));
  return { items: [...items(rec)], thirdParty: third, trackers: third.filter(t => t.tracker), ipLeaks: third.filter(t => t.ipLeak), apiCalls: calls, cookiesOver13Months: longCookies, thirdPartyFingerprintingCalls: fingerprint, cookieFlags: (rec.cookies || []).filter(c => !c.secure || !c.sameSite || c.sameSite === 'None').map(c => `${c.domain} ${c.name}: secure=${c.secure} sameSite=${c.sameSite} httpOnly=${c.httpOnly}`) };
}

const report = { tool: 'consent.mjs', base, firstParty: [...firstParty], date: new Date().toISOString(), pages: {}, flow: {} };
const clean = r => { const { requests, setCookies, ...rest } = r; return { ...rest, requestCount: requests?.length || 0, setCookies }; };

// 1. Every page with no action.
for (const p of pages) {
  const ctx = await newCtx(); const rec = {};
  const page = await visit(ctx, p, rec);
  rec.banner = await page.evaluate(inspectBanner, sel).catch(e => ({ error: e.message }));
  rec.reopen = await page.evaluate(reopenLink, sel).catch(() => null);
  report.pages[p] = { ...clean(rec), analysis: analyse(rec) };
  await ctx.close();
}

// 2-4. Flows from the flow page.
const firstBanner = report.pages[flowPage]?.banner;
const click = async (page, which) => { const l = page.locator(sel[which] || `[data-gdpr-${which}]`).first(); if (!(await l.count())) return false; await l.click({ timeout: 5000 }).catch(() => l.evaluate(e => e.click())); await page.waitForTimeout(1500); return true; };
const clickFromBanner = async (page, which) => { await page.evaluate(inspectBanner, sel).catch(() => null); return click(page, which); };
for (const mode of ['reject', 'accept']) {
  if (!firstBanner) break;
  const ctx = await newCtx(); const recs = {}; let clicked = false, viaSettings = false;
  const first = {}; const page = await visit(ctx, flowPage, first, { act: async pg => { clicked = await clickFromBanner(pg, mode); if (!clicked && mode === 'reject' && await clickFromBanner(pg, 'settings')) { viaSettings = true; clicked = await clickFromBanner(pg, 'reject'); } } });
  await page.close();
  for (const p of pages) { const r = {}; const pg = await visit(ctx, p, r); r.bannerAgain = !!(await pg.evaluate(inspectBanner, sel).catch(() => null)); recs[p] = r; await pg.close(); }
  const all = new Set(), hs = new Set(); for (const r of Object.values(recs)) { items(r).forEach(i => all.add(i)); hosts(r).forEach(h => hs.add(h)); }
  report.flow[mode] = { clicked, viaSettings, bannerShownAgainOn: Object.entries(recs).filter(([, r]) => r.bannerAgain).map(([p]) => p), items: [...all], thirdPartyHosts: [...hs], pages: Object.fromEntries(Object.entries(recs).map(([p, r]) => [p, analyse(r)])) };
  if (mode === 'accept' && clicked) {
    // 4. Withdraw: reopen from the persistent link and refuse.
    const pg = await ctx.newPage(); await pg.goto(url(flowPage), { waitUntil: 'load' }); await pg.waitForTimeout(1500);
    const link = await pg.evaluate(reopenLink, sel).catch(() => null);
    let reopened = false, refused = false;
    if (link) { await click(pg, 'withdraw'); reopened = !!(await pg.evaluate(inspectBanner, sel).catch(() => null)); refused = reopened && (await click(pg, 'reject') || (await clickFromBanner(pg, 'settings') && await clickFromBanner(pg, 'reject'))); }
    await pg.close();
    const after = {}; for (const p of pages) { const r = {}; const x = await visit(ctx, p, r); await x.close(); after[p] = r; }
    const left = new Set(), hs2 = new Set(); for (const r of Object.values(after)) { items(r).forEach(i => left.add(i)); hosts(r).forEach(h => hs2.add(h)); }
    report.flow.withdraw = { link, reopened, refused, itemsLeft: [...left], thirdPartyHostsAfter: [...hs2] };
  }
  await ctx.close();
}
await browser.close();

// Verdict helpers: what an auditor must look at.
const load = new Set(Object.values(report.pages).flatMap(p => p.analysis.items));
const loadHosts = new Set(Object.values(report.pages).flatMap(p => p.analysis.thirdParty.map(t => t.host)));
const f = report.flow;
const unlocked = f.accept ? diff(new Set(f.accept.items), new Set(f.reject?.items || load)) : [];
const unlockedHosts = f.accept ? diff(new Set(f.accept.thirdPartyHosts), new Set(f.reject?.thirdPartyHosts || loadHosts)) : [];
const b = firstBanner;
report.findings = {
  storedWithoutConsent: [...load],
  thirdPartyWithoutConsent: [...loadHosts],
  trackersWithoutConsent: Object.entries(report.pages).flatMap(([p, r]) => r.analysis.trackers.map(t => `${p}: ${t.host} (${t.tracker})`)),
  ipLeaksWithoutConsent: [...new Set(Object.values(report.pages).flatMap(r => r.analysis.ipLeaks.map(t => `${t.host} (${t.ipLeak})`)))],
  thirdPartyFingerprinting: [...new Set(Object.values(report.pages).flatMap(r => r.analysis.thirdPartyFingerprintingCalls))],
  cookiesOver13Months: [...new Set(Object.values(report.pages).flatMap(r => r.analysis.cookiesOver13Months))],
  newAfterReject: f.reject ? diff(new Set(f.reject.items), load) : null,
  newHostsAfterReject: f.reject ? diff(new Set(f.reject.thirdPartyHosts), loadHosts) : null,
  unlockedByConsent: unlocked, hostsUnlockedByConsent: unlockedHosts,
  leftAfterWithdraw: f.withdraw ? unlocked.filter(i => f.withdraw.itemsLeft.includes(i)) : null,
  hostsAfterWithdraw: f.withdraw ? unlockedHosts.filter(h => f.withdraw.thirdPartyHostsAfter.includes(h)) : null,
  banner: b ? {
    rejectOnFirstLayer: !!b.controls?.reject, rejectIsLinkWhileAcceptIsButton: !!(b.controls?.reject?.asLink && b.controls?.accept && !b.controls.accept.asLink),
    sameFormat: b.controls?.accept && b.controls?.reject ? { areaRatio: +(Math.max(b.controls.accept.area, b.controls.reject.area) / Math.max(1, Math.min(b.controls.accept.area, b.controls.reject.area))).toFixed(2), sameFontSize: b.controls.accept.fontSize === b.controls.reject.fontSize, sameWeight: b.controls.accept.fontWeight === b.controls.reject.fontWeight, bothFilledOrBothNot: b.controls.accept.filled === b.controls.reject.filled, textContrast: { accept: b.controls.accept.textContrast, reject: b.controls.reject.textContrast } } : null,
    preTickedBoxes: (b.boxes || []).filter(x => x.checked && !x.disabled).map(x => x.name), policyLink: (b.policyLink || []).length > 0, coverage: b.coverage, scrollLocked: b.scrollLocked,
  } : null,
  reopenLinkMissingOn: Object.entries(report.pages).filter(([, r]) => !r.reopen && !r.blocked).map(([p]) => p),
  blockedPages: Object.entries(report.pages).filter(([, r]) => r.blocked).map(([p, r]) => `${p} (${r.blocked})`),
};
const file = join(out, `consent-${label}.json`);
writeFileSync(file, JSON.stringify(report, null, 1));

// Console summary.
const F = report.findings;
console.log(`consent ${base} (${pages.length} pages) -> ${file}`);
console.log('page            status cookies(3p) storage  3p-hosts trackers ipLeak fp-3p banner reopen-link');
for (const [p, r] of Object.entries(report.pages)) {
  const a = r.analysis, st = r.frames?.reduce((n, f) => n + f.local.length + f.session.length + f.idb.length + f.caches.length, 0) || 0;
  console.log(p.padEnd(16) + String(r.status).padEnd(7) + `${r.cookies?.length || 0}(${r.cookies?.filter(c => c.thirdParty).length || 0})`.padEnd(12) + String(st).padEnd(9) + String(a.thirdParty.length).padEnd(9) + String(a.trackers.length).padEnd(9) + String(a.ipLeaks.length).padEnd(7) + String(a.thirdPartyFingerprintingCalls.length).padEnd(6) + (r.banner ? 'yes' : 'no').padEnd(7) + (r.reopen ? r.reopen.text : '-'));
}
const show = (k, v) => console.log(`${k}: ${v === null ? 'n/a (no banner flow)' : Array.isArray(v) ? (v.length ? v.length + '\n  ' + v.join('\n  ') : '0') : JSON.stringify(v)}`);
for (const k of ['storedWithoutConsent', 'thirdPartyWithoutConsent', 'trackersWithoutConsent', 'ipLeaksWithoutConsent', 'thirdPartyFingerprinting', 'cookiesOver13Months', 'newAfterReject', 'newHostsAfterReject', 'unlockedByConsent', 'hostsUnlockedByConsent', 'leftAfterWithdraw', 'hostsAfterWithdraw']) show(k, F[k]);
show('banner', F.banner); show('reopenLinkMissingOn', F.reopenLinkMissingOn);
if (f.withdraw) show('withdraw', { link: f.withdraw.link?.text, reopened: f.withdraw.reopened, refused: f.withdraw.refused });

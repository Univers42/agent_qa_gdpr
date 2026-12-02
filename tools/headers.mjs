// Transport and header checks for the security of processing (GDPR art. 5(1)(f), 25 and 32; CNIL "Guide de la
// sécurité des données personnelles" 2024: chiffrer les échanges, sécuriser les sites web).
//
//   node tools/headers.mjs --urls https://example.org/,https://api.example.org/health --out DIR [--observatory 1] [--label x]
//
// Per URL: redirect chain, HTTP -> HTTPS redirect, HSTS, Content-Security-Policy (and frame-ancestors), framing,
// nosniff, Referrer-Policy (what URL leaks to third parties), Permissions-Policy, version banners, CORS with
// credentials, Set-Cookie flags (Secure, HttpOnly, SameSite), and the TLS handshake (protocol, cipher, certificate
// issuer and days left, whether TLS 1.0/1.1 is still accepted). --observatory 1 adds the Mozilla HTTP Observatory
// score (npm @mdn/mdn-http-observatory, scanned from this machine). testssl.sh (tools/docker/testssl.sh) is the full
// TLS audit; this is the quick one.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import tls from 'node:tls';
import { execFileSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const urls = (arg('urls', '')).split(',').filter(Boolean), out = arg('out', join(here, '..', 'out'));
if (!urls.length) { console.error('--urls is required'); process.exit(2); }
const label = arg('label', new URL(urls[0]).hostname.replace(/[^a-z0-9.-]/gi, '_'));
mkdirSync(out, { recursive: true });
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0 Safari/537.36';

async function chain(u) {
  const hops = [];
  for (let i = 0; i < 6; i++) {
    let r; try { r = await fetch(u, { redirect: 'manual', headers: { 'user-agent': UA }, signal: AbortSignal.timeout(20000) }); } catch (e) { hops.push({ url: u, error: String(e.cause?.code || e.message) }); break; }
    hops.push({ url: u, status: r.status, headers: Object.fromEntries(r.headers), setCookie: r.headers.getSetCookie?.() || [] });
    const loc = r.headers.get('location'); if (r.status >= 300 && r.status < 400 && loc) u = new URL(loc, u).href; else break;
  }
  return hops;
}
const handshake = (host, port, opts = {}) => new Promise(res => {
  const s = tls.connect({ host, port, servername: host, rejectUnauthorized: false, timeout: 15000, ...opts }, () => {
    const c = s.getPeerCertificate(); res({ ok: true, protocol: s.getProtocol(), cipher: s.getCipher()?.name, authorized: s.authorized, authError: s.authorizationError || null, subject: c?.subject?.CN, issuer: c?.issuer?.O || c?.issuer?.CN, validTo: c?.valid_to, daysLeft: c?.valid_to ? Math.round((new Date(c.valid_to) - Date.now()) / 864e5) : null }); s.end();
  });
  s.on('error', e => res({ ok: false, error: e.code || e.message })); s.on('timeout', () => { s.destroy(); res({ ok: false, error: 'timeout' }); });
});
const REF_OK = /^(no-referrer|same-origin|strict-origin|strict-origin-when-cross-origin)$/;

const report = { tool: 'headers.mjs', date: new Date().toISOString(), urls: {} };
for (const u of urls) {
  const U = new URL(u), r = { findings: [] };
  const bad = (id, msg) => r.findings.push({ level: 'fail', id, msg }), warn = (id, msg) => r.findings.push({ level: 'warn', id, msg }), ok = (id, msg) => r.findings.push({ level: 'ok', id, msg });
  r.chain = await chain(u);
  const last = r.chain[r.chain.length - 1]; const h = last.headers || {};
  if (last.error) { bad('reach', `not reachable: ${last.error}`); report.urls[u] = r; continue; }
  r.final = { url: last.url, status: last.status };
  if (U.protocol === 'https:') {
    const http = await chain('http://' + U.host + U.pathname);
    r.httpRedirect = http.map(x => `${x.status || x.error} ${x.url}`);
    const firstHop = http[0];
    if (firstHop.error) ok('http', `plain HTTP not served (${firstHop.error})`);
    else if (firstHop.status >= 300 && firstHop.status < 400 && http.some(x => x.url.startsWith('https://'))) ok('http', 'HTTP redirects to HTTPS'); else bad('http', `HTTP answers ${firstHop.status} without redirecting to HTTPS`);
    const hsts = h['strict-transport-security']; const age = +(hsts?.match(/max-age=(\d+)/)?.[1] || 0);
    if (!hsts) bad('hsts', 'no Strict-Transport-Security'); else if (age < 15552000) warn('hsts', `HSTS max-age ${age} s (< 6 months)`); else ok('hsts', hsts);
  } else bad('https', 'page served over plain HTTP: personal data and cookies travel in clear text');
  const csp = h['content-security-policy'];
  if (!csp) warn('csp', 'no Content-Security-Policy header (a <meta> CSP may exist; it cannot set frame-ancestors)');
  else { if (!/default-src|script-src/.test(csp)) warn('csp', `CSP without default-src/script-src: ${csp.slice(0, 120)}`); else ok('csp', csp.slice(0, 160)); if (/'unsafe-inline'|'unsafe-eval'/.test(csp) && /script-src[^;]*'unsafe-(inline|eval)'/.test(csp)) warn('csp-unsafe', 'script-src allows unsafe-inline or unsafe-eval'); }
  if (!(csp && /frame-ancestors/.test(csp)) && !h['x-frame-options']) warn('framing', 'no frame-ancestors / X-Frame-Options (clickjacking of forms)'); else ok('framing', h['x-frame-options'] || 'frame-ancestors in CSP');
  if ((h['x-content-type-options'] || '').toLowerCase() !== 'nosniff') warn('nosniff', 'X-Content-Type-Options is not nosniff'); else ok('nosniff', 'nosniff');
  const ref = (h['referrer-policy'] || '').split(',').pop().trim();
  if (!ref) ok('referrer', 'no Referrer-Policy: browsers default to strict-origin-when-cross-origin'); else if (REF_OK.test(ref)) ok('referrer', ref); else bad('referrer', `Referrer-Policy "${ref}" sends full URLs (paths, query strings) to third parties`);
  if (h['permissions-policy']) ok('permissions', h['permissions-policy'].slice(0, 160)); else warn('permissions', 'no Permissions-Policy (camera, microphone, geolocation, browsing-topics not denied by default)');
  for (const k of ['server', 'x-powered-by', 'x-aspnet-version']) if (h[k] && /\d/.test(h[k])) warn('banner', `${k}: ${h[k]} discloses a version`);
  if (h['access-control-allow-origin'] === '*' && /true/i.test(h['access-control-allow-credentials'] || '')) bad('cors', 'CORS allows any origin with credentials');
  r.cookies = r.chain.flatMap(x => x.setCookie || []).map(line => { const a = line.toLowerCase(); return { name: line.split('=')[0], secure: /;\s*secure/.test(a), httpOnly: /;\s*httponly/.test(a), sameSite: (a.match(/;\s*samesite=(\w+)/) || [])[1] || null, maxAge: +(a.match(/max-age=(\d+)/)?.[1] || 0) || null }; });
  for (const c of r.cookies) { if (!c.secure && U.protocol === 'https:') bad('cookie', `${c.name}: no Secure flag`); if (!c.sameSite) warn('cookie', `${c.name}: no SameSite`); if (c.maxAge && c.maxAge > 395 * 86400) warn('cookie', `${c.name}: lifetime ${Math.round(c.maxAge / 86400)} days > 13 months`); }
  if (U.protocol === 'https:') {
    const port = +U.port || 443;
    r.tls = await handshake(U.hostname, port);
    if (!r.tls.ok) bad('tls', `handshake failed: ${r.tls.error}`);
    else { if (!r.tls.authorized) bad('cert', `certificate not trusted: ${r.tls.authError}`); if (r.tls.daysLeft != null && r.tls.daysLeft < 15) warn('cert', `certificate expires in ${r.tls.daysLeft} days`); ok('tls', `${r.tls.protocol} ${r.tls.cipher}, issuer ${r.tls.issuer}, ${r.tls.daysLeft} days left`); }
    const old = await handshake(U.hostname, port, { minVersion: 'TLSv1', maxVersion: 'TLSv1.1', ciphers: 'DEFAULT:@SECLEVEL=0' });
    r.tlsLegacy = old.ok ? 'accepted' : `refused (${old.error})`;
    if (old.ok) bad('tls-legacy', 'TLS 1.0/1.1 still accepted');
  }
  if (arg('observatory', '0') === '1') {
    try { const bin = join(here, '..', 'node_modules', '.bin', 'mdn-http-observatory-scan'); const o = JSON.parse(execFileSync(bin, [U.host], { encoding: 'utf8', timeout: 120000 })); r.observatory = { grade: o.scan?.grade, score: o.scan?.score, failed: Object.entries(o.tests || {}).filter(([, t]) => t.pass === false).map(([k, t]) => `${k}: ${t.result}`) }; } catch (e) { r.observatory = { error: String(e.message).slice(0, 200) }; }
  }
  report.urls[u] = r;
}
const file = join(out, `headers-${label}.json`);
writeFileSync(file, JSON.stringify(report, null, 1));
console.log(`headers -> ${file}`);
for (const [u, r] of Object.entries(report.urls)) {
  console.log(`\n${u}${r.final ? ` (final ${r.final.status} ${r.final.url})` : ''}${r.observatory ? `  Observatory ${r.observatory.grade ?? '?'} ${r.observatory.score ?? r.observatory.error}` : ''}`);
  for (const f of r.findings) console.log(`  ${f.level === 'ok' ? 'ok  ' : f.level.toUpperCase()} ${f.id.padEnd(12)} ${f.msg}`);
  if (r.observatory?.failed?.length) console.log('  observatory failed: ' + r.observatory.failed.join(' | '));
}

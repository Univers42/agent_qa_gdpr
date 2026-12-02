// Proves the tools catch known violations and stay quiet on a clean page.
//   node --test "tests/*.test.mjs"        (needs Chrome: CHROME_PATH, default /bin/google-chrome)
// The fixtures are served on 127.0.0.1; "third-party" resources are the same server reached as "localhost",
// a different host for the browser.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync, mkdtempSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const here = dirname(fileURLToPath(import.meta.url));
const fx = join(here, 'fixtures');
let server, port, out;
// Async on purpose: the fixture server lives in this process and must keep answering while a tool runs.
const run = (tool, args) => promisify(execFile)(process.execPath, [join(here, '..', 'tools', tool), ...args, '--out', out], { encoding: 'utf8', timeout: 300000 });
const json = name => JSON.parse(readFileSync(join(out, name), 'utf8'));

before(async () => {
  out = mkdtempSync(join(process.env.GDPR_TEST_TMP || tmpdir(), 'gdpr-test-'));
  server = http.createServer((req, res) => {
    const f = req.url.split('?')[0].replace(/^\//, '') || 'good.html';
    try {
      let body = readFileSync(join(fx, f.replace(/\.\./g, '')), 'utf8').replaceAll('__PORT__', String(port));
      res.writeHead(200, { 'content-type': f.endsWith('.css') ? 'text/css' : f.endsWith('.js') ? 'text/javascript' : 'text/html' }); res.end(body);
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); port = server.address().port;
});
after(() => server.close());

test('consent.mjs: catches storage, third parties, fingerprinting, long cookies and an unfair banner on the bad page', async () => {
  await run('consent.mjs', ['--base', `http://127.0.0.1:${port}/`, '--pages', 'bad', '--label', 'bad']);
  const F = json('consent-bad.json').findings;
  assert.ok(F.storedWithoutConsent.some(i => i.includes('_ga')), 'cookie _ga set before consent');
  assert.ok(F.storedWithoutConsent.some(i => i.includes('visitor-profile')), 'localStorage before consent');
  assert.ok(F.thirdPartyWithoutConsent.includes('localhost'), 'third-party host before consent');
  assert.ok(F.cookiesOver13Months.some(c => c.includes('_ga')), '_ga lifetime over 13 months');
  assert.ok(F.thirdPartyFingerprinting.some(c => c.startsWith('canvas.toDataURL')), 'third-party canvas fingerprinting');
  assert.ok(F.banner, 'banner found');
  assert.equal(F.banner.rejectIsLinkWhileAcceptIsButton, true, 'refuse is a link while accept is a button');
  assert.ok(F.banner.sameFormat.areaRatio > 1.5 || !F.banner.sameFormat.sameFontSize, 'accept and refuse differ in format');
  assert.ok(F.banner.sameFormat.textContrast.reject < 4.5, 'refuse text contrast too low');
  assert.ok(F.unlockedByConsent.some(i => i.includes('_fbp')), 'accepting adds _fbp');
  assert.deepEqual(F.reopenLinkMissingOn, ['bad'], 'no link to reopen the choices');
});

test('consent.mjs: a clean page stores nothing and contacts nobody', async () => {
  await run('consent.mjs', ['--base', `http://127.0.0.1:${port}/`, '--pages', 'good,privacy,legal', '--label', 'good']);
  const F = json('consent-good.json').findings;
  assert.deepEqual(F.storedWithoutConsent, []);
  assert.deepEqual(F.thirdPartyWithoutConsent, []);
  assert.equal(F.banner, null, 'no banner needed, none found');
});

test('forms.mjs: pre-ticked bundled box, special category, no notice on the bad page; clean on the good page', async () => {
  await run('forms.mjs', ['--base', `http://127.0.0.1:${port}/`, '--pages', 'bad,good', '--label', 'forms', '--submit', '1']);
  const r = json('forms-forms.json').pages;
  const bad = r.bad.forms[0], good = r.good.forms[0];
  assert.equal(bad.preTicked.length, 1, 'pre-ticked consent box');
  assert.equal(bad.bundled.length, 1, 'one box for two purposes');
  assert.equal(bad.specialCategoryFields.length, 1, 'health field');
  assert.equal(bad.noticeAtCollection, false, 'no notice at collection');
  assert.ok(bad.submissionGoesTo.some(s => s.startsWith('POST 127.0.0.1/subscribe')), 'submission captured');
  assert.equal(good.preTicked.length, 0);
  assert.equal(good.noticeAtCollection, true);
});

test('notice.mjs: finds every art. 13 topic and LCEN item on the good site, and the missing links on the bad page', async () => {
  await run('consent.mjs', ['--base', `http://127.0.0.1:${port}/`, '--pages', 'good', '--label', 'good1']);
  await run('notice.mjs', ['--base', `http://127.0.0.1:${port}/`, '--pages', 'good,bad', '--label', 'notice', '--consent', join(out, 'consent-good1.json')]);
  const n = json('notice-notice.json');
  const miss = n.notices.privacy.art13.filter(r => r.found === false).map(r => r.item);
  assert.deepEqual(miss, [], 'all art. 13 topics found');
  assert.deepEqual(n.notices.legal.lcen.filter(r => r.found === false).map(r => r.item), [], 'all LCEN items found');
  assert.equal(n.pages.bad.linksTo.privacy, null, 'bad page has no privacy link');
  assert.equal(n.pages.bad.linksTo.legal, null, 'bad page has no legal-notice link');
  assert.deepEqual(n.notices.privacy.placeholders, []);
});

test('a bot-protection challenge page is reported as not measured, never as a missing link or form', async () => {
  await run('consent.mjs', ['--base', `http://127.0.0.1:${port}/`, '--pages', 'challenge', '--label', 'ch']);
  await run('forms.mjs', ['--base', `http://127.0.0.1:${port}/`, '--pages', 'challenge', '--label', 'ch']);
  await run('notice.mjs', ['--base', `http://127.0.0.1:${port}/`, '--pages', 'challenge', '--label', 'ch']);
  const F = json('consent-ch.json').findings;
  assert.deepEqual(F.reopenLinkMissingOn, [], 'not reported as missing');
  assert.equal(F.blockedPages.length, 1);
  assert.match(json('forms-ch.json').pages.challenge.blocked, /Security Checkpoint/);
  assert.match(json('notice-ch.json').pages.challenge.blocked, /Security Checkpoint/);
});

test('notice.mjs: a label followed by a placeholder is owed, not found', async () => {
  await run('notice.mjs', ['--base', `http://127.0.0.1:${port}/`, '--pages', 'owed', '--label', 'owed']);
  const lcen = json('notice-owed.json').notices.legal.lcen, st = k => lcen.find(r => r.item.startsWith(k)).found;
  for (const k of ['registered office', 'email and phone', 'registration number', 'publication director', 'host name']) assert.equal(st(k), 'placeholder', k);
  assert.ok(json('notice-owed.json').notices.legal.placeholders.length >= 6);
});

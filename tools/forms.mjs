// Forms that collect personal data (GDPR art. 5(1)(c) minimisation, 7 and recital 32 no pre-ticked consent, 9 special
// categories, 13 information at the time of collection, 25 privacy by default, 32 transport security).
//
//   node tools/forms.mjs --base https://example.org/ --pages index,contact --out DIR [--submit 1]
//
// For every form (and every personal-data field outside a form) on every page:
//  - fields: type, name, autocomplete, required, label; which ones are personal data; special categories (art. 9)
//    flagged by their label; free-text fields (people write anything in them);
//  - consent boxes: checked by default = invalid consent; bundled wording (several purposes in one box);
//  - information at the point of collection: a link to the privacy notice, or text naming the purpose, inside the
//    form or right after it (CNIL: "au moment du recueil");
//  - where the data goes: action URL and method, HTTPS or not, third-party host.
// --submit 1 (local sites only) fills the fields with dummy values (name@example.com) and records which hosts receive
// the submission. It refuses to submit on anything that is not localhost or a .local/.test host.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { challenged, settledEval } from './lib/page.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const pw = createRequire(join(here, '..', 'package.json'))('playwright');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base'), pages = arg('pages', 'index').split(','), out = arg('out', join(here, '..', 'out'));
if (!base) { console.error('--base is required'); process.exit(2); }
const label = arg('label', new URL(base).hostname.replace(/[^a-z0-9.-]/gi, '_'));
const url = p => /^https?:/.test(p) ? p : base + (p === 'index' ? arg('index', 'index.html') : p.includes('.') || p.endsWith('/') ? p : p + '.html');
const local = h => /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/.test(h) || /\.(local|test|localhost)$/.test(h);
const submit = arg('submit', '0') === '1';
if (submit && !local(new URL(base).hostname)) { console.error('--submit 1 only runs on local hosts: submitting forms on a live site writes data.'); process.exit(2); }
mkdirSync(out, { recursive: true });

const scan = () => {
  const vis = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return (r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none') || el.type === 'hidden'; };
  const txt = el => (el?.innerText || el?.textContent || '').replace(/\s+/g, ' ').trim();
  const labelOf = i => txt(i.labels?.[0]) || i.getAttribute('aria-label') || (i.getAttribute('aria-labelledby') || '').split(' ').map(id => txt(document.getElementById(id))).join(' ').trim() || i.placeholder || i.name || '';
  const PERSONAL = /e-?mail|courriel|correo|name|nom|nombre|apellido|first|last|given|family|phone|t[ée]l[ée]phone|mobile|tel[eé]fono|address|adresse|direcci[oó]n|street|rue|city|ville|zip|postal|birth|naissance|nacimiento|age|gender|sexe|g[eé]nero|company|soci[ée]t[ée]|empresa|job|poste|username|login|password|mot de passe|contrase|message|comment|commentaire|iban|card|carte|siret|linkedin|website/i;
  const AC_PERSONAL = /name|email|tel|street|address|postal|country|bday|sex|organization|username|password|cc-|url|photo/;
  const SPECIAL = /sant[ée]|health|salud|medical|m[ée]dical|handicap|disab|religio|ethni|origine|race|politi|syndic|union member|sexual|sexuelle|orientation|biometr|g[ée]n[ée]tique|genetic|condamnation|criminal|infraction/i;
  const CONSENT = /newsletter|consent|j'accepte|i agree|agree|accept|marketing|offres|offers|partenaires|partners|communications|prospection|publicit|contact me|me contacter/i;
  const NOTICE = /privacy|confidentialit|donn[ée]es personnelles|personal data|rgpd|gdpr|privacidad|datos personales|datenschutz/i;
  const PURPOSE = /we (use|will use|only use)|used (only )?(to|for)|utilis[ée]e?s? (uniquement )?pour|servir[aá] para|finalit|purpose|pour vous (r[ée]pondre|recontacter|envoyer)|to (reply|answer|contact you|send you)|(is|are) (recorded|processed|stored|kept|verified)|we (keep|store|record)|nous (conservons|utilisons)|sont (enregistr|trait|conserv)/i;
  const path = el => { const s = []; for (let n = el; n && n.nodeType === 1 && s.length < 4; n = n.parentElement) s.unshift(n.tagName.toLowerCase() + (n.id ? '#' + n.id : n.classList.length ? '.' + [...n.classList].slice(0, 2).join('.') : '')); return s.join(' > '); };
  const field = i => { const lab = labelOf(i); const ac = (i.getAttribute('autocomplete') || '').toLowerCase(); return { sel: path(i), tag: i.tagName.toLowerCase(), type: i.type || '', name: i.name || '', label: lab.slice(0, 100), autocomplete: ac, required: i.required || i.getAttribute('aria-required') === 'true', personal: !['checkbox', 'radio', 'submit', 'button'].includes(i.type) && (['email', 'tel', 'password'].includes(i.type) || AC_PERSONAL.test(ac) || PERSONAL.test(lab + ' ' + i.name)), special: SPECIAL.test(lab + ' ' + i.name), freeText: i.tagName === 'TEXTAREA', visible: vis(i) }; };
  const near = el => { const bits = [el]; for (let q = el.previousElementSibling, k = 0; q && k < 2; k++, q = q.previousElementSibling) bits.push(q); let n = el.nextElementSibling; for (let k = 0; n && k < 3; k++, n = n.nextElementSibling) bits.push(n); const p = el.parentElement; if (p && txt(p).length < 1500) bits.push(p); return bits; };
  const groups = [...document.querySelectorAll('form')].filter(vis).map(f => ({ el: f, form: true }));
  const loose = [...document.querySelectorAll('input,textarea,select')].filter(i => !i.form && vis(i) && i.type !== 'hidden' && i.type !== 'search');
  if (loose.length) groups.push({ el: null, form: false, loose });
  return groups.map(g => {
    const inputs = g.form ? [...g.el.elements].filter(i => i.matches('input,textarea,select') && !['submit', 'button', 'reset', 'image'].includes(i.type)) : g.loose;
    const fields = inputs.map(field);
    const boxes = inputs.filter(i => i.type === 'checkbox' || i.getAttribute('role') === 'switch').map(i => ({ label: labelOf(i).slice(0, 160), checkedByDefault: i.defaultChecked || i.checked, consentLike: CONSENT.test(labelOf(i)), purposes: new Set((labelOf(i).toLowerCase().match(/newsletter|offers?|offres?|ofertas?|marketing|partners?|partenaires?|socios|promotions?|surveys?|enqu[êe]tes?|third part(y|ies)|tiers|advertising|publicit|profil/g) || []).map(w => w.slice(0, 5))).size }));
    const ctx = g.form ? near(g.el) : [];
    const links = ctx.flatMap(e => [...e.querySelectorAll('a[href]')]).map(a => ({ text: txt(a).slice(0, 60), href: a.href })).filter(a => NOTICE.test(a.text + ' ' + a.href));
    const ctxText = ctx.map(txt).join(' ');
    const action = g.form ? (g.el.getAttribute('action') ? new URL(g.el.getAttribute('action'), location.href).href : '(script or same page)') : '(no form)';
    return { form: g.form ? path(g.el) : '(fields outside a form)', name: g.form ? (g.el.getAttribute('aria-label') || txt(g.el.querySelector('legend,h2,h3')) || g.el.id || '') : '', action, method: g.form ? (g.el.method || 'get') : '', fields, personalFields: fields.filter(f => f.personal && f.visible).map(f => f.label || f.name), specialCategoryFields: fields.filter(f => f.special).map(f => f.label), freeTextFields: fields.filter(f => f.freeText).map(f => f.label), consentBoxes: boxes.filter(b => b.consentLike), preTicked: boxes.filter(b => b.consentLike && b.checkedByDefault).map(b => b.label), bundled: boxes.filter(b => b.consentLike && b.purposes >= 2).map(b => b.label), noticeLinks: links, purposeText: PURPOSE.test(ctxText), passwordMinLength: inputs.filter(i => i.type === 'password').map(i => i.minLength > 0 ? i.minLength : null) };
  }).filter(g => g.personalFields.length || g.consentBoxes.length);
};

const browser = await pw.chromium.launch({ executablePath: process.env.CHROME_PATH || '/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: arg('insecure', '0') === '1' });
const report = { tool: 'forms.mjs', base, date: new Date().toISOString(), submitted: submit, pages: {} };
for (const p of pages) {
  const page = await ctx.newPage();
  try { await page.goto(url(p), { waitUntil: 'load', timeout: 60000 }); } catch (e) { report.pages[p] = { error: e.message.slice(0, 200) }; await page.close(); continue; }
  await page.waitForTimeout(1500);
  const blocked = await challenged(page);
  if (blocked) { report.pages[p] = { blocked, forms: [] }; await page.close(); continue; }
  const forms = await settledEval(page, scan);
  for (const f of forms) {
    const pageHost = new URL(page.url()).hostname;
    if (/^https?:/.test(f.action)) { const a = new URL(f.action); f.actionHost = a.hostname; f.thirdParty = a.hostname !== pageHost; f.https = a.protocol === 'https:'; } else f.https = page.url().startsWith('https:');
    f.noticeAtCollection = f.noticeLinks.length > 0 || f.purposeText;
    if (submit && f.form !== '(fields outside a form)') {
      const hosts = new Set(); const on = r => { const u = new URL(r.url()); if (r.method() !== 'GET' || r.resourceType() === 'fetch' || r.resourceType() === 'xhr') hosts.add(`${r.method()} ${u.hostname}${u.pathname}`); };
      page.on('request', on);
      await page.evaluate(sel => { const form = [...document.querySelectorAll('form')].find(x => { const s = []; for (let n = x; n && n.nodeType === 1 && s.length < 4; n = n.parentElement) s.unshift(n.tagName.toLowerCase() + (n.id ? '#' + n.id : n.classList.length ? '.' + [...n.classList].slice(0, 2).join('.') : '')); return s.join(' > ') === sel; }); if (!form) return; for (const i of form.elements) { if (i.type === 'email') i.value = 'name@example.com'; else if (i.type === 'password') i.value = 'Correct-horse-battery-9'; else if (i.type === 'tel') i.value = '+33100000000'; else if (i.matches('input[type=text],textarea')) i.value = 'Test'; } const b = form.querySelector('[type=submit],button:not([type=button])'); if (b) b.click(); else form.requestSubmit?.(); }, f.form);
      await page.waitForTimeout(2500); page.off('request', on);
      f.submissionGoesTo = [...hosts];
      if (page.url() !== url(p)) { await page.goto(url(p), { waitUntil: 'load' }); await page.waitForTimeout(1000); }
    }
  }
  report.pages[p] = { forms };
  await page.close();
}
await browser.close();
const file = join(out, `forms-${label}.json`);
writeFileSync(file, JSON.stringify(report, null, 1));
console.log(`forms ${base} -> ${file}`);
console.log('page            form                                     personal  notice  pre-ticked  special  https  action');
for (const [p, r] of Object.entries(report.pages)) for (const f of r.forms || []) console.log(p.padEnd(16) + (f.name || f.form).slice(0, 40).padEnd(41) + String(f.personalFields.length).padEnd(10) + (f.noticeAtCollection ? 'yes' : 'NO').padEnd(8) + String(f.preTicked.length).padEnd(12) + String(f.specialCategoryFields.length).padEnd(9) + (f.https ? 'yes' : 'NO').padEnd(7) + (f.thirdParty ? 'THIRD PARTY ' + f.actionHost : f.action).slice(0, 60) + (f.submissionGoesTo ? ' -> ' + f.submissionGoesTo.join(', ') : ''));
for (const [p, r] of Object.entries(report.pages)) if (r.error) console.log(`${p}: ${r.error}`);

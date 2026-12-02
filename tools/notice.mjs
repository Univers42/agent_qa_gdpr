// Privacy notice, cookie notice and legal notice checks (GDPR art. 12-14; LIL art. 82 and CNIL recommendation
// 2020-092 on informing about trackers; French LCEN art. 1-1 "mentions légales", law 2004-575 as amended by SREN).
//
//   node tools/notice.mjs --base https://example.org/ --pages index,contact --out DIR
//        [--privacy URL] [--legal URL] [--cookies URL] [--consent out/consent-x.json] [--label x]
//
// 1. Every page of the sample must link to the privacy notice and to the legal notice (found by link text in
//    EN/FR/ES/DE). Missing links are listed per page.
// 2. The privacy notice is read as rendered text and each art. 13 item is searched for. A hit means "the topic is
//    there", with the sentence as evidence; it does not mean the content is right. A miss is a strong lead.
// 3. The legal notice is checked for the LCEN items (publisher identity, address, contact, registration number,
//    publication director, host name, address and phone).
// 4. Placeholders left in published text ([TBD], TODO, XXX, lorem ipsum, [...]) are listed: a notice with
//    placeholders is not complete.
// 5. With --consent, every cookie and storage key that consent.mjs observed must be named in the cookie/privacy
//    notice (CNIL: inform about every tracker, exempt ones included as good practice; art. 13 for personal data).
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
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
mkdirSync(out, { recursive: true });

const LINKS = {
  privacy: /privacy|confidentialit|données personnelles|donnees-personnelles|protection des données|privacidad|datenschutz|rgpd|gdpr/i,
  legal: /legal notice|mentions l[ée]gales|mentions-legales|imprint|impressum|aviso legal|site notice|publisher|[ée]diteur/i,
  cookies: /cookie|traceurs/i,
};
// Art. 13 items. Each: patterns that must ALL match somewhere in the text (AND of ORs).
const ART13 = [
  ['13.1.a controller identity and contact', [/data controller|controller is|responsable (du|de) traitement|responsable del tratamiento|verantwortlich|who (we are|is responsible)|qui sommes-nous|publisher|[ée]diteur/i, /@|contact|adresse|address|direcci[oó]n/i]],
  ['13.1.b DPO contact (or statement that none is designated)', [/data protection officer|\bDPO\b|d[ée]l[ée]gu[ée] à la protection|delegado de protecci[oó]n|datenschutzbeauftragt/i]],
  ['13.1.c purposes', [/purpose|why we|we use (it|your|this)|used (to|for)|finalit|finalidad|zweck/i]],
  ['13.1.c legal basis', [/legal basis|lawful basis|base l[ée]gale|base jur[ií]dica|fondement|rechtsgrundlage/i, /consent|contract|legitimate interest|legal obligation|consentement|contrat|int[ée]r[êe]t l[ée]gitime|obligation l[ée]gale|consentimiento|contrato|inter[ée]s leg[ií]timo/i]],
  ['13.1.d legitimate interests described (when used)', [/legitimate interest[s]? (in|of|to)|int[ée]r[êe]t l[ée]gitime (à|de|pour)|inter[ée]s leg[ií]timo (en|de|para)/i]],
  ['13.1.e recipients or categories of recipients', [/recipient|receives?|shared with|processor|sub-?processor|third part|destinataire|sous-traitant|destinatario|encargado|empf[äa]nger/i]],
  ['13.1.f transfers outside the EU/EEA and safeguards', [/transfer|outside (the )?(EU|EEA|European)|hors (de l['’])?(UE|Union|EEE)|fuera (de la )?(UE|EEE)|third countr|pays tiers/i]],
  ['13.2.a retention period or criteria', [/retention|retain|kept (for|until|while)|stored (for|until)|delete[sd]? (after|within)|conserv|dur[ée]e de conservation|plazo de conservaci[oó]n|speicherdauer/i, /\d+\s*(day|month|year|jour|mois|an|d[ií]a|mes|a[ñn]o|tag|monat|jahr)|until|jusqu|while your account|tant que|mientras/i]],
  ['13.2.b right of access', [/rights? (of|to) access|access (to |a copy of )?your (personal )?data|\baccess\b[^.]{0,40}\b(rectification|erasure|portability)|droits? d['’]acc[èe]s|derechos? de acceso|auskunft/i]],
  ['13.2.b right to rectification', [/rectif|correct/i]],
  ['13.2.b right to erasure', [/erasure|delet|effacement|suppression|supresi[oó]n|l[öo]sch/i]],
  ['13.2.b right to restriction', [/restrict|limitation|limitaci[oó]n|einschr[äa]nkung/i]],
  ['13.2.b right to object', [/object|opposition|oposici[oó]n|widerspruch/i]],
  ['13.2.b right to portability', [/portab/i]],
  ['13.2.c withdraw consent at any time', [/withdraw|retirer (votre|son) consentement|retrait du consentement|retirar (el|su) consentimiento|widerruf/i]],
  ['13.2.d complaint to a supervisory authority', [/CNIL|supervisory authority|data protection authority|autorit[ée] de contr[ôo]le|autoridad de control|AEPD|aufsichtsbeh/i]],
  ['13.2.e statutory or contractual requirement, consequences of not providing', [/required|mandatory|obligatoire|optional|facultati|obligatorio|erforderlich/i]],
  ['13.2.f automated decision-making and profiling', [/automated decision|profiling|d[ée]cision (enti[èe]rement )?automatis|profilage|decisiones automatizadas|elaboraci[oó]n de perfiles|automatisierte/i]],
  ['date or version of the notice', [/last updated|updated on|effective|version|mise à jour|derni[èe]re modification|actualizad|stand/i]],
];
const LCEN = [
  ['publisher name and legal form', [/\b(SAS|SASU|SARL|EURL|SA|SCOP|SCI|association|entrepreneur individuel|EI|Ltd|GmbH|S\.L\.|S\.A\.)\b|soci[ée]t[ée]|company|publisher|[ée]diteur/i]],
  ['share capital (companies)', [/capital/i]],
  ['registered office address', [/si[èe]ge|registered office|address|adresse|domicil/i, /\d{5}|\bFrance\b|\bParis\b|\bcedex\b/i]],
  ['email and phone', [/@|e-?mail|courriel/i, /\+?\d[\d .-]{7,}\d|t[ée]l[ée]phone|phone/i]],
  ['registration number (RCS or RNE, SIREN)', [/\bRCS\b|\bRNE\b|SIREN|SIRET|\b\d{3} ?\d{3} ?\d{3}\b/i]],
  ['VAT number (when applicable)', [/TVA|VAT|\bFR ?\d{2} ?\d{9}\b/i]],
  ['publication director', [/directeur (de la|de) publication|directrice de (la )?publication|publication director|director of publication|responsable de (la )?publication/i]],
  ['host name, address and phone', [/h[ée]bergeur|h[ée]berg[ée]|hosting provider|hosted by|host:|alojamiento/i]],
];
const PLACEHOLDER = /\[(?:TBD|TODO|à compléter|a completer|placeholder|to be confirmed|xx+|\.\.\.|…)[^\]]*\]|\bTODO\b|\bXXX+\b|lorem ipsum|\{\{[^}]+\}\}|\[ASAP [^\]]+\]|\[[A-Z][A-Za-z ]{2,40} (placeholder|to fill|pending)\]/gi;

// The start of a placeholder is enough to recognise it inside a sentence cut at 120 characters.
const PH_OPEN = /\[(?:TBD|TODO|à compléter|a completer|placeholder|to be confirmed|xx+|\.\.\.|…)|\bTODO\b|\bXXX+\b|lorem ipsum|\{\{|\[ASAP |\[[A-Z][A-Za-z ]{2,40} (placeholder|to fill|pending)\]/i;
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME_PATH || '/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: arg('insecure', '0') === '1' });
const report = { tool: 'notice.mjs', base, date: new Date().toISOString(), pages: {}, notices: {} };
const linksOn = () => [...document.querySelectorAll('a[href]')].map(a => ({ text: (a.innerText || a.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim(), href: a.href }));
const found = { privacy: arg('privacy'), legal: arg('legal'), cookies: arg('cookies') };
const best = {};
const STRONG = {
  privacy: /privacy (policy|notice|statement)|politique de confidentialit|confidentialit[ée]|donn[ée]es personnelles|pol[ií]tica de privacidad|aviso de privacidad|datenschutzerkl[äa]rung/i,
  legal: /legal notice|mentions l[ée]gales|imprint|impressum|aviso legal/i,
  cookies: /cookie (policy|notice)|politique (de )?cookies|cookies? et (autres )?traceurs|pol[ií]tica de cookies/i,
};
const score = (k, a) => { let p = ''; try { p = new URL(a.href).pathname; } catch (e) {} if (/\/docs?\b|#/.test(a.href) && !STRONG[k].test(a.text)) return 0; return STRONG[k].test(a.text) ? 3 : LINKS[k].test(a.text) ? 2 : k !== 'cookies' && LINKS[k].test(p) ? 1 : 0; };
for (const p of pages) {
  const page = await ctx.newPage();
  try { await page.goto(url(p), { waitUntil: 'load', timeout: 60000 }); } catch (e) { report.pages[p] = { error: e.message.slice(0, 200) }; await page.close(); continue; }
  const blocked = await challenged(page);
  if (blocked) { report.pages[p] = { blocked }; await page.close(); continue; }
  const links = await settledEval(page, linksOn);
  const has = {};
  for (const [k, re] of Object.entries(LINKS)) {
    const l = links.find(a => re.test(a.text) || (k !== 'cookies' && re.test(new URL(a.href).pathname)));
    has[k] = l ? l.href : null;
    // The notice itself: the strongest link across the sample wins (a link text naming the policy beats a docs link).
    for (const a of links) { const sc = score(k, a); if (sc > (best[k]?.sc || 0)) best[k] = { sc, href: a.href }; }
  }
  report.pages[p] = { linksTo: has };
  await page.close();
}
const sentences = (text, re) => [...text.matchAll(new RegExp(`[^.\\n]{0,120}(?:${re.source})[^.\\n]{0,120}`, re.flags.replace('g', '') + 'g'))].map(m => m[0].trim().slice(0, 240));
const sentence = (text, re) => { const m = text.match(new RegExp(`[^.\\n]{0,120}(?:${re.source})[^.\\n]{0,120}`, re.flags.replace('g', ''))); return m ? m[0].trim().slice(0, 240) : null; };
async function readText(u) {
  const page = await ctx.newPage();
  try { await page.goto(u, { waitUntil: 'load', timeout: 60000 }); await page.waitForTimeout(800); if (await challenged(page)) return null; return await settledEval(page, () => (document.querySelector('main') || document.body).innerText); } catch (e) { return null; } finally { await page.close(); }
}
// "when used" items are not applicable when the text never mentions the trigger (found: null).
const WHEN = { '13.1.d legitimate interests described (when used)': /legitimate interest|int[ée]r[êe]t l[ée]gitime|inter[ée]s leg[ií]timo|berechtigte/i, 'share capital (companies)': /\b(SAS|SASU|SARL|EURL|SA|SCOP|soci[ée]t[ée])\b/i, 'VAT number (when applicable)': /TVA|VAT/i };
const check = (text, rules) => rules.map(([name, pats]) => { if (WHEN[name] && !WHEN[name].test(text)) return { item: name, found: null, evidence: 'not applicable: not mentioned' }; const ok = pats.every(re => re.test(text));
  if (!ok) { const lab = sentences(text, pats[0]).find(e => PH_OPEN.test(e)); return { item: name, found: lab ? 'placeholder' : false, evidence: lab || null }; }
  // A label followed by a placeholder ("Director of publication: [To be confirmed]") is not the information itself:
  // the item counts as given only if at least one sentence that names it carries no placeholder.
  // Bare headings and menu items (one short line, no tab) name a topic without giving it: they are not evidence.
  const all = sentences(text, pats[0]).filter(e => e.includes('\t') || e.length >= 30), real = all.find(e => !PH_OPEN.test(e));
  return real ? { item: name, found: true, evidence: real } : { item: name, found: 'placeholder', evidence: all[0] || null }; });
for (const k of ['privacy', 'legal', 'cookies']) if (!found[k] && best[k]) found[k] = best[k].href;
for (const k of ['privacy', 'legal', 'cookies']) {
  if (!found[k]) { report.notices[k] = { url: null }; continue; }
  const text = await readText(found[k]);
  if (text == null) { report.notices[k] = { url: found[k], error: 'could not load' }; continue; }
  const n = { url: found[k], chars: text.length, placeholders: [...new Set(text.match(PLACEHOLDER) || [])] };
  if (k === 'privacy') n.art13 = check(text, ART13);
  if (k === 'legal') n.lcen = check(text, LCEN);
  n._text = text;
  report.notices[k] = n;
}
// LCEN items are often on the privacy page when there is no separate legal page: check there too, but say so.
if (!report.notices.legal?.lcen && report.notices.privacy?._text) report.notices.legalFallback = { note: 'no legal notice page found; LCEN items searched in the privacy notice', lcen: check(report.notices.privacy._text, LCEN) };
const consentFile = arg('consent');
if (consentFile) {
  const c = JSON.parse(readFileSync(consentFile, 'utf8'));
  const observed = new Set([...(c.findings?.storedWithoutConsent || []), ...(c.findings?.newAfterReject || []), ...(c.findings?.unlockedByConsent || [])]);
  const notice = (report.notices.cookies?._text || '') + '\n' + (report.notices.privacy?._text || '');
  const named = item => { const key = item.split(' ').slice(2).join(' '); if (!key) return true; if (notice.includes(key)) return true; return notice.split(/\s+/).some(w => /[*:]$|\*$/.test(w) && key.startsWith(w.replace(/[*]+$/, '').replace(/:$/, ':'))); };
  report.cookieListCheck = { source: consentFile, observed: [...observed], notNamedInNotice: [...observed].filter(i => !named(i)) };
}
await browser.close();
for (const n of Object.values(report.notices)) delete n?._text;
const file = join(out, `notice-${label}.json`);
writeFileSync(file, JSON.stringify(report, null, 1));

console.log(`notice ${base} -> ${file}`);
console.log('page            privacy  legal    cookies');
for (const [p, r] of Object.entries(report.pages)) console.log(p.padEnd(16) + (r.error ? 'ERROR ' + r.error : r.blocked ? 'NOT MEASURED (bot protection: ' + r.blocked + ')' : ['privacy', 'legal', 'cookies'].map(k => (r.linksTo[k] ? 'yes' : 'NO').padEnd(9)).join('')));
for (const [k, n] of Object.entries(report.notices)) {
  if (k === 'legalFallback') continue;
  console.log(`\n${k} notice: ${n.url || 'NOT FOUND'}${n.placeholders?.length ? `\n  placeholders: ${n.placeholders.join(' | ')}` : ''}`);
  for (const r of n.art13 || n.lcen || []) console.log(`  ${r.found === 'placeholder' ? 'OWED   ' : r.found ? 'found  ' : r.found === null ? 'n/a    ' : 'MISSING'} ${r.item}`);
}
if (report.notices.legalFallback) { console.log(`\nlegal notice (${report.notices.legalFallback.note})`); for (const r of report.notices.legalFallback.lcen) console.log(`  ${r.found === 'placeholder' ? 'OWED   ' : r.found ? 'found  ' : r.found === null ? 'n/a    ' : 'MISSING'} ${r.item}`); }
if (report.cookieListCheck) console.log(`\nobserved cookies/storage not named in the notices: ${report.cookieListCheck.notNamedInNotice.length ? '\n  ' + report.cookieListCheck.notNamedInNotice.join('\n  ') : '0'}`);

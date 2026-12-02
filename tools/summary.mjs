// Reads every JSON a run produced in one folder and proposes a status for the grid items the tools can speak to.
// The auditor decides: a proposal is "C?" or "NC?" with its reason, never a final status. Items no tool covers are
// not listed here; they stay OWED in templates/gdpr-grid.csv until a person checks them.
//
//   node tools/summary.mjs --out DIR        (writes DIR/summary.md and prints it)
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const out = arg('out', 'out');
const j = f => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
const all = (prefix, dir = out) => existsSync(dir) ? readdirSync(dir).filter(f => f.startsWith(prefix) && f.endsWith('.json')).map(f => j(join(dir, f))).filter(Boolean) : [];
const rows = [], add = (id, status, why) => rows.push({ id, status, why });
const list = (a, n = 6) => a.length ? a.slice(0, n).join('; ') + (a.length > n ? ` (+${a.length - n})` : '') : 'none';

for (const c of all('consent-')) {
  const F = c.findings, site = c.base;
  const hasBanner = !!F.banner;
  add('B1', F.trackersWithoutConsent.length || F.thirdPartyFingerprinting.length ? 'NC?' : 'C?', `${site}: trackers before consent: ${list(F.trackersWithoutConsent)}; stored before consent (each must be exempt): ${list(F.storedWithoutConsent)}`);
  if (hasBanner) {
    add('B2', (F.newAfterReject || []).length > 1 || (F.newHostsAfterReject || []).length ? 'NC?' : 'C?', `${site}: new after refusal: ${list(F.newAfterReject || [])}; new hosts: ${list(F.newHostsAfterReject || [])}`);
    const b = F.banner, sf = b.sameFormat;
    const fair = b.rejectOnFirstLayer && !b.rejectIsLinkWhileAcceptIsButton && sf && sf.areaRatio < 1.5 && sf.sameFontSize && sf.bothFilledOrBothNot && Math.min(sf.textContrast.accept, sf.textContrast.reject) >= 4.5;
    add('B3', fair ? 'C?' : 'NC?', `${site}: refuse on first layer ${b.rejectOnFirstLayer}; same format ${JSON.stringify(sf)}`);
    add('B6', F.reopenLinkMissingOn.length ? 'NC?' : 'C?', `${site}: link to reopen the choices missing on ${list(F.reopenLinkMissingOn)}`);
    add('B7', (F.leftAfterWithdraw || []).length || (F.hostsAfterWithdraw || []).length ? 'NC?' : 'C?', `${site}: left after withdrawal: ${list(F.leftAfterWithdraw || [])} ${list(F.hostsAfterWithdraw || [])}`);
    add('B4', b.preTickedBoxes.length ? 'NC' : 'C?', `${site}: pre-ticked boxes in the banner: ${list(b.preTickedBoxes)}`);
  } else add('B2-B7', F.trackersWithoutConsent.length ? 'NC?' : 'NA?', `${site}: no consent banner found; consent is only needed if something non-exempt is used (stored without consent: ${list(F.storedWithoutConsent)})`);
  add('B9', F.cookiesOver13Months.length ? 'NC?' : 'C?', `${site}: cookies over 13 months: ${list(F.cookiesOver13Months)}`);
  add('B12', F.thirdPartyFingerprinting.length ? 'NC?' : 'C?', `${site}: third-party fingerprinting calls: ${list(F.thirdPartyFingerprinting)}`);
  add('E3', F.ipLeaksWithoutConsent.length ? 'NC?' : 'C?', `${site}: third-party resources sending the IP address: ${list(F.ipLeaksWithoutConsent)}`);
  add('G1', 'check', `${site}: third-party hosts contacted without consent: ${list(F.thirdPartyWithoutConsent, 12)}; after consent: ${list(F.hostsUnlockedByConsent || [])}`);
}
for (const f of all('forms-')) {
  const forms = Object.entries(f.pages).flatMap(([p, r]) => (r.forms || []).map(x => ({ p, ...x })));
  add('C3', forms.some(x => !x.noticeAtCollection) ? 'NC?' : forms.length ? 'C?' : 'NA?', `${f.base}: forms without information at collection: ${list(forms.filter(x => !x.noticeAtCollection).map(x => `${x.p}: ${x.name || x.form}`))}`);
  const pre = forms.flatMap(x => x.preTicked.map(l => `${x.p}: ${l}`));
  add('B4', pre.length ? 'NC' : 'C?', `${f.base}: pre-ticked consent boxes in forms: ${list(pre)}`);
  add('A4', forms.some(x => x.specialCategoryFields.length) ? 'check' : 'C?', `${f.base}: special-category fields: ${list(forms.flatMap(x => x.specialCategoryFields))}`);
  add('A3', 'check', `${f.base}: personal fields to justify: ${list(forms.map(x => `${x.p}: ${x.personalFields.join(', ')}`), 10)}`);
  const plain = forms.filter(x => !x.https).map(x => `${x.p}: ${x.name || x.form}`);
  if (plain.length) add('F1', 'NC?', `${f.base}: forms sent without HTTPS: ${list(plain)}`);
}
for (const n of all('notice-')) {
  const miss = Object.entries(n.pages).flatMap(([p, r]) => r.error || r.blocked ? [] : Object.entries(r.linksTo).filter(([k, v]) => k !== 'cookies' && !v).map(([k]) => ({ p, k })));
  const missing = k => miss.filter(m => m.k === k).map(m => m.p);
  add('C1', !n.notices.privacy?.url ? 'NC' : missing('privacy').length ? 'NC?' : 'C?', `${n.base}: notice: ${n.notices.privacy?.url || 'none found'}; pages without a privacy link: ${list(missing('privacy'))}`);
  const a13 = n.notices.privacy?.art13 || [];
  add('C2', !a13.length ? 'NC' : a13.some(r => r.found === false) ? 'NC?' : a13.some(r => r.found === 'placeholder') ? 'OWED?' : 'C? (topics present; read each)', `${n.base}: art. 13 topics missing: ${list(a13.filter(r => r.found === false).map(r => r.item), 20)}; waiting for facts (placeholder): ${list(a13.filter(r => r.found === 'placeholder').map(r => r.item), 20)}`);
  const lcen = n.notices.legal?.lcen || n.notices.legalFallback?.lcen || [];
  add('C7', !n.notices.legal?.url ? 'NC' : lcen.some(r => r.found === false) ? 'NC?' : lcen.some(r => r.found === 'placeholder') ? 'OWED?' : 'C?', `${n.base}: legal notice ${n.notices.legal?.url || 'not found'}; items missing: ${list(lcen.filter(r => r.found === false).map(r => r.item), 10)}; waiting for facts (placeholder): ${list(lcen.filter(r => r.found === 'placeholder').map(r => r.item), 10)}; pages without a legal-notice link: ${list(missing('legal'))}`);
  const ph = Object.values(n.notices).flatMap(x => x?.placeholders || []);
  add('C8', ph.length ? 'NC (or OWED if waiting for facts)' : 'C?', `${n.base}: placeholders in notices: ${list([...new Set(ph)])}`);
  if (n.cookieListCheck) add('C4', n.cookieListCheck.notNamedInNotice.length ? 'NC?' : 'C?', `${n.base}: observed but not named in the notices: ${list(n.cookieListCheck.notNamedInNotice)}`);
}
for (const h of all('headers-')) for (const [u, r] of Object.entries(h.urls)) {
  const fails = r.findings.filter(f => f.level === 'fail'), warns = r.findings.filter(f => f.level === 'warn');
  const pick = ids => fails.filter(f => ids.includes(f.id));
  add('F1', pick(['http', 'hsts', 'https', 'reach']).length ? 'NC?' : 'C?', `${u}: ${list(pick(['http', 'hsts', 'https', 'reach']).map(f => f.msg))}`);
  add('F2', pick(['tls', 'cert', 'tls-legacy']).length ? 'NC?' : 'C?', `${u}: ${r.tls ? `${r.tls.protocol}, ${r.tls.daysLeft} days left, legacy TLS ${r.tlsLegacy}` : 'no TLS'}`);
  add('F3', fails.some(f => ['referrer', 'cors'].includes(f.id)) ? 'NC?' : warns.length ? 'check' : 'C?', `${u}: ${list(warns.concat(pick(['referrer', 'cors'])).map(f => `${f.id}: ${f.msg}`), 8)}${r.observatory?.grade ? `; Observatory ${r.observatory.grade} (${r.observatory.score})` : ''}`);
  if (r.cookies?.length) add('F4', pick(['cookie']).length ? 'NC?' : 'C?', `${u}: ${list(r.cookies.map(c => `${c.name} secure=${c.secure} httpOnly=${c.httpOnly} sameSite=${c.sameSite}`))}`);
}
const code = join(out, 'code');
const gl = j(join(code, 'gitleaks.json')); if (gl) add('F7', gl.length ? 'check (triage each hit)' : 'C?', `gitleaks: ${gl.length} hits: ${list(gl.map(x => `${x.RuleID} ${x.File}:${x.StartLine}`), 8)}`);
const osv = j(join(code, 'osv.json')); if (osv) { const pk = osv.results?.flatMap(r => r.packages || []) || []; add('F8', pk.length ? 'NC? (check reachability and severity)' : 'C?', `osv-scanner: ${pk.length} packages with advisories: ${list(pk.map(p => `${p.package.name} ${p.package.version}`), 10)}`); }
const sg = j(join(code, 'semgrep.json')); if (sg) { const c = {}; for (const r of sg.results) { const k = r.check_id.split('.').pop(); c[k] = (c[k] || 0) + 1; } add('E2', Object.keys(c).length ? 'check (triage each hit)' : 'C?', `semgrep: ${JSON.stringify(c)}`); }
const br = j(join(code, 'bearer-privacy.json')); if (br) add('H1', 'input', `Bearer data types in code: ${list((br.subjects || []).map(s => `${s.name} x${s.detection_count}`), 12)} (compare with the record of processing)`);
const zap = j(join(out, 'zap', 'zap.json')); if (zap) { const al = zap.site?.flatMap(s => s.alerts) || []; const hi = al.filter(a => +a.riskcode >= 2); add('F12', hi.length ? 'NC?' : 'C?', `ZAP baseline: ${al.length} alert types, medium+: ${list(hi.map(a => a.alert))}`); }
for (const f of existsSync(join(out, 'tls')) ? readdirSync(join(out, 'tls')).filter(f => f.endsWith('.json')) : []) { const t = j(join(out, 'tls', f)) || []; const bad = t.filter(x => ['MEDIUM', 'HIGH', 'CRITICAL'].includes(x.severity)); add('F2', bad.length ? 'NC?' : 'C?', `testssl ${f}: grade ${t.find(x => x.id === 'overall_grade')?.finding || '?'}; medium+: ${list(bad.map(x => x.id))}`); }
const wec = j(join(out, 'wec', 'wec', 'inspection.json')); if (wec) add('B1', (wec.beacons || []).length ? 'NC?' : 'C? (WEC)', `EDPS WEC: ${wec.browsing_history?.length} pages, cookies ${wec.cookies?.length}, beacons ${wec.beacons?.length}, third-party hosts ${list(wec.hosts?.requests?.thirdParty || [])}`);

// Pages answered by a bot-protection challenge were not measured: say so instead of reporting their absence.
const blockedAll = [
  ...all('consent-').flatMap(c => (c.findings.blockedPages || []).map(p => `consent ${p}`)),
  ...all('forms-').flatMap(f => Object.entries(f.pages).filter(([, r]) => r.blocked).map(([p]) => `forms ${p}`)),
  ...all('notice-').flatMap(n => Object.entries(n.pages).filter(([, r]) => r.blocked).map(([p]) => `notice ${p}`)),
];
if (blockedAll.length) add('ALL', 'not measured', `bot-protection challenge served instead of the page (rerun later or from an allowed address): ${list(blockedAll, 10)}`);
rows.sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
const md = ['# Tool summary', '', `Folder: ${out}. Generated ${new Date().toISOString()}. A "?" status is a proposal from the tools; the auditor confirms it in the grid.`, '', '| Grid | Proposal | Evidence |', '|---|---|---|', ...rows.map(r => `| ${r.id} | ${r.status} | ${r.why.replace(/\|/g, '\\|')} |`)].join('\n');
writeFileSync(join(out, 'summary.md'), md + '\n');
console.log(md);

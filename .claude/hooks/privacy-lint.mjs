// PostToolUse(Write|Edit|MultiEdit) hook: fast static privacy lint on the file just edited.
// It never blocks; it returns findings as context so the agent deals with them before moving on.
// Each finding is a lead (the article or guideline is in brackets): confirm in a browser with tools/consent.mjs,
// tools/forms.mjs and tools/notice.mjs, and in code with tools/docker/code-scan.sh.
import fs from 'node:fs';
import path from 'node:path';

let input = {};
try { input = JSON.parse(fs.readFileSync(0, 'utf8') || '{}'); } catch { process.exit(0); }
const file = input.tool_input?.file_path;
if (!file || !fs.existsSync(file) || !/\.(html?|css|scss|m?js|cjs|jsx|ts|tsx|vue|svelte|astro|json|toml|ya?ml)$/.test(file)) process.exit(0);
const src = fs.readFileSync(file, 'utf8');
const ext = path.extname(file);
const UI = /html|jsx|tsx|vue|svelte|astro/;
const CODE = /m?js|cjs|jsx|ts|tsx|vue|svelte|astro|html/;
const rules = [
  [/<script[^>]+src=["']https?:\/\/(?!localhost)[^"']+/gi, '[GDPR 13(1)(e), 44; LIL 82] third-party script: the visitor IP goes to that host and the script reads the page. Self-host it, or list the recipient in the notice; trackers only after consent.', UI],
  [/<(link|iframe)[^>]+(href|src)=["']https?:\/\/(?!localhost)[^"']+/gi, '[GDPR 5(1)(c), 44] third-party stylesheet, font or frame: it sends the visitor IP to that host on every view. Self-host, or click-to-load for embeds.', UI],
  [/fonts\.(googleapis|gstatic)\.com/gi, '[GDPR 44; LG München I 3 O 17493/20] Google Fonts from Google servers: self-host the font files.', /./],
  [/\b(gtag|fbq|_paq\.push|clarity|ttq\.track|lintrk|posthog\.capture|mixpanel\.track|_hsq\.push)\s*\(/g, '[LIL 82; CNIL 2020-091] tracking call: it must sit behind the consent check and stop on withdrawal.', CODE],
  [/(googletagmanager|google-analytics|doubleclick|connect\.facebook\.net|hotjar|clarity\.ms|snap\.licdn|static\.ads-twitter)\./gi, '[LIL 82] known tracker host: load it only after consent and list it in the cookie notice.', /./],
  [/console\.(log|info|warn|error|debug)\([^)]*\b(e?mail|password|passwd|token|phone|ip_?address|iban)\b/gi, '[GDPR 5(1)(c), 32] personal data or secret written to a log: log an id or nothing.', CODE],
  [/(local|session)Storage\.setItem\(\s*["'`][^"'`]*(e-?mail|token|jwt|password|phone|profile)[^"'`]*["'`]/gi, '[GDPR 32] personal data or token in web storage (readable by any script, kept forever): use an HttpOnly cookie or keep it in memory.', CODE],
  [/[?&](e-?mail|password|token|phone)=\$\{/gi, '[GDPR 5(1)(f), 32] personal data or secret in a query string (logs, history, Referer): use a POST body or a #fragment.', CODE],
  [/createHash\(\s*["'](md5|sha1)["']\s*\)/gi, '[GDPR 32; CNIL 2022-100] MD5/SHA-1: never for passwords. Argon2id, scrypt or bcrypt.', CODE],
  [/document\.cookie\s*=/g, '[LIL 82; CNIL 2020-092] cookie written from script: check purpose (exempt or consent), lifetime (13 months max for audience) and that the cookie notice lists it.', CODE],
  [/navigator\.sendBeacon\(/g, '[GDPR 13] beacon: check what it sends, where, on which basis.', CODE],
  [/<input[^>]*type=["']checkbox["'][^>]*\bchecked\b[^>]*>[^<]{0,200}(newsletter|consent|marketing|partner|offre|agree|accept)/gi, '[GDPR 7, recital 32; Planet49] pre-ticked consent box: consent boxes start unticked.', UI],
  [/<input[^>]*type=["']email["']/gi, '[GDPR 13; CNIL fiche 12] email field: is there a short notice next to the form (purpose, link to the privacy notice)?', UI],
  [/\bhttp:\/\/(?!localhost|127\.0\.0\.1|0\.0\.0\.0|www\.w3\.org)[a-z0-9-]+\.[a-z0-9.-]+/gi, '[GDPR 32] plain-HTTP URL: personal data must travel encrypted.', CODE],
  [/x-vercel-ip-|cf-ipcountry|cf-ipcity|geoip|ipinfo\.io|ip-api\.com/gi, '[GDPR 13(1)(c), 5(1)(c)] IP geolocation: it is personal data processing; the privacy notice must say so, and keep only what the purpose needs.', CODE],
  [/[a-z0-9._%+-]+@(gmail|yahoo|hotmail|outlook|icloud|proton(mail)?|live|free|orange|laposte)\.[a-z]{2,}/gi, '[GDPR 5(1)(c)] personal email address in the code: use a role address from configuration.', /./],
];
const lineOf = i => src.slice(0, i).split('\n').length;
const out = [];
for (const [re, msg, kinds] of rules) {
  if (!kinds.test(ext)) continue;
  for (const m of src.matchAll(re)) { out.push(`  L${lineOf(m.index)} ${msg}`); if (out.length > 14) break; }
}
if (out.length) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: `Privacy lint for ${path.basename(file)} (leads to confirm with the tools):\n` + [...new Set(out)].slice(0, 15).join('\n') } }));

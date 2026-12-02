// Stop hook: before the agent ends a turn in which it changed what a visitor's browser loads, stores or sends
// (pages, scripts, forms, headers, notices), ask for the evidence: the consent, forms and notice measurements.
import fs from 'node:fs';
let input = {};
try { input = JSON.parse(fs.readFileSync(0, 'utf8') || '{}'); } catch { process.exit(0); }
if (input.stop_hook_active) process.exit(0);
let t = '';
try { t = fs.readFileSync(input.transcript_path, 'utf8').slice(-400000); } catch { process.exit(0); }
const edited = /"name":"(Write|Edit|MultiEdit)"/.test(t) && /"file_path":"[^"]+\.(html?|m?js|jsx|ts|tsx|vue|svelte|astro|json|toml)"/.test(t);
if (!edited) process.exit(0);
const ran = k => new RegExp(`tools/(${k})\\.mjs|tools/run-all\\.sh`).test(t);
const missing = ['consent', 'forms', 'notice'].filter(k => !ran(k));
if (missing.length) process.stdout.write(JSON.stringify({ decision: 'block', reason: `Files that change what the browser loads, stores or sends were edited, but no measurement ran for: ${missing.map(m => 'tools/' + m + '.mjs').join(', ')}. Run them (or tools/run-all.sh) on the changed pages and report the before/after, or say plainly why they could not run. Never report a privacy fix as done without a re-measure.` }));

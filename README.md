# agent_qa_gdpr

A data protection QA agent for websites and web apps: it **audits and repairs** them for the **GDPR**, the
**ePrivacy** rules on cookies and trackers (French *Loi Informatique et Libertés* art. 82, CNIL guidelines and
recommendation of 2020, EDPB guidance) and the French **legal notice** (LCEN), and backs every claim with a
measurement or a document.

It is a harness for Claude Code (and any agent that reads `AGENTS.md`): a skill with the method, an agent
definition, rules, hooks that lint every edit for privacy issues and refuse to end a turn without measurements,
MCP servers for live browser inspection, command-line tools that produce JSON evidence, wrappers for the reference
tools (the EDPS Website Evidence Collector, OWASP ZAP, testssl.sh, gitleaks, osv-scanner, Semgrep, Bearer), an
audit grid and the accountability templates.

Born on the ASAP / Prismatica audit (2 December 2026), next to its accessibility sibling
[agent_qa_accessibility](https://github.com/Univers42/agent_qa_accessibility).

**What it cannot do:** decide legal facts. GDPR conformity is mostly accountability (purposes, legal bases,
contracts, retention decisions, a record of processing). The tools prove what a browser receives, stores and sends,
what the notices say, how the transport is secured and what the code does with personal data; the templates hold
the rest. An item that needs a fact or a test only a person can give stays **OWED**, and the result is never called
"conforme" while one is left.

## Quick start

```sh
npm ci                                   # Playwright 1.65 (uses your Chrome), Mozilla HTTP Observatory CLI
export CHROME_PATH=/bin/google-chrome
node --test "tests/*.test.mjs"           # proves the tools on planted violations (tests/fixtures)
B=https://example.org/ P=index,contact,legal/privacy/
tools/run-all.sh $B $P out/base /path/to/repo           # browser tools + code scans + summary
tools/run-all.sh $B $P out/base /path/to/repo --live    # + EDPS WEC, ZAP baseline, testssl (allowed hosts only)
```

Page names map to `<base><name>.html` (`index` -> `index.html`, override with `INDEX=` or `--index ''` for "/");
a name ending in `/` is used as is.

## Tools and why each one exists

| Tool | Checks | Grid |
|---|---|---|
| `tools/consent.mjs` | fresh browser per run: what is stored (cookies with lifetime, local/session storage, IndexedDB, caches, service workers) and which hosts are contacted on load, after refusing, after accepting, after withdrawing; third-party fingerprinting calls; banner fairness (refuse on the first layer, as a button, same size/font/fill/contrast), pre-ticked boxes, link to reopen the choices on every page | B1-B9, B12, E3, G1 |
| `tools/forms.mjs` | every form collecting personal data: fields, special categories, pre-ticked or bundled consent boxes, notice at the point of collection, HTTPS, destination; `--submit 1` on local sites records where submissions go | A3, A4, B4, B10, C3, F1 |
| `tools/notice.mjs` | privacy and legal-notice links on every page; each GDPR art. 13 topic and each LCEN item with its sentence; placeholders; with `--consent`, every observed cookie/storage key named in the notices | C1, C2, C4, C7, C8, D1 |
| `tools/headers.mjs` | HTTPS redirect, HSTS, CSP, framing, nosniff, Referrer-Policy, Permissions-Policy, banners, CORS, cookie flags, TLS version and certificate, legacy TLS; `--observatory 1` Mozilla HTTP Observatory | F1-F4 |
| `tools/docker/wec.sh` | EDPS Website Evidence Collector 5.0.0: the European Data Protection Supervisor's own evidence collection (cookies, storage, beacons vs EasyPrivacy, third parties, HTTPS) | B1, G1 |
| `tools/docker/zap.sh` | OWASP ZAP baseline, passive rules only | F3, F4, F12 |
| `tools/docker/testssl.sh` | full TLS audit | F1, F2 |
| `tools/docker/code-scan.sh` | gitleaks (secrets in history, redacted), osv-scanner (vulnerable dependencies), Semgrep with `rules/semgrep-gdpr.yml` (14 rules, tested: `semgrep --test rules/`), Bearer (personal data types in code and where) | E2, F5, F7, F8, H1 |
| `tools/summary.mjs` | reads a run folder, proposes a status per grid item with its evidence | all of the above |
| `tools/run-all.sh` | one pass of everything on one site | |

## Harness layout

```
AGENTS.md / CLAUDE.md                 how an agent must work here (short)
.claude/skills/gdpr-audit/SKILL.md    the method: limits, environment, data map, measure, triage, repair rules, rights tests, documents, report
.claude/agents/gdpr-auditor.md        the agent: scope -> data map -> baseline -> triage -> repair -> re-measure -> accountability -> report
.claude/rules/privacy.md              rules for any edit
.claude/hooks/privacy-lint.mjs        PostToolUse: static privacy lint of the edited file (trackers, third-party hosts, PII in logs/URLs/storage...)
.claude/hooks/privacy-stop.mjs        Stop: blocks the end of a turn that changed pages or scripts without running the tools
.claude/settings.json                 hook wiring and tool permissions
.mcp.json                             chrome-devtools-mcp and Playwright MCP, pinned
docs/gdpr-cheatsheet.md               the numbers and rules auditors check most, with their source
docs/sources.md                       every official text read to build this, with versions
data/trackers.json                    tracker and IP-leaking hosts (a lead list; WEC/EasyPrivacy is the broad one)
rules/semgrep-gdpr.yml (+ tests)      Semgrep privacy rules and their test cases
templates/                            audit grid (57 items), record of processing, retention schedule, DPIA screening,
                                      processors, transfers, breach procedure and register, rights requests,
                                      privacy notice, legal notice
tests/                                node --test suite with planted violations
```

## Local sites and rootless Docker

Rootless Docker cannot reach the host's `127.0.0.1`. Serve the site inside a user network and point the Docker
wrappers at it:

```sh
docker network create gdpr
docker run -d --rm --name site --network gdpr --network-alias site.local -v "$PWD/dist":/srv:ro python:3.12-alpine python -m http.server 80 -d /srv
GDPR_DOCKER_NET=gdpr OUT=out/wec tools/docker/wec.sh http://site.local/index.html http://site.local/contact.html
```

WEC's Chromium needs `CHROMIUM_USER_FLAGS=--no-sandbox` in rootless containers (the wrapper sets it). Bearer fails
on network file systems ("stale file handle"): the wrapper scans a `git archive` copy of HEAD.

## Pitfalls met on the first audit

- Banner buttons often carry a long `aria-label`; detection reads the visible text first.
- A consent banner for categories that do not exist is not "safe": consent must be specific and informed. When
  only exempt storage is used, list it in the notice and drop the banner.
- Legal pages built on a different layout often lose the footer, and with it the "Cookie settings" and legal-notice
  links (found by `consent.mjs` reopenLinkMissingOn and `notice.mjs`).
- IP geolocation headers added by the edge (`x-vercel-ip-city`, `cf-ipcountry`) are personal data processing when
  the app stores or emails them.
- OWASP ZAP's spider fills and posts forms by default: on a live site that is a real sign-up or newsletter
  request. `zap.sh` turns it off (`spider.processForm=false`, `spider.postForm=false`).
- Bot protection (Vercel Security Checkpoint, Cloudflare) starts challenging after many headless visits; the browser
  tools report those pages as not measured instead of as missing links or forms.
- A notice made of labels and `[To be confirmed: …]` values is owed, not conforming: `notice.mjs` tells them apart.
- gitleaks flags public values (storage key names, Sonar project keys, `anon` JWTs): decode a JWT's `role` without
  printing it before calling it a leak.

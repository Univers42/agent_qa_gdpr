---
name: gdpr-audit
description: Audit and repair a website or web app for GDPR, ePrivacy (cookies and trackers, French LIL art. 82 and CNIL rules) and the French legal notice (LCEN), with measured evidence. Use for privacy audits, cookie banners, privacy notices, legal notices, forms that collect personal data, data subject rights, security of processing, records of processing, DPIA screening.
---

# GDPR / ePrivacy audit and repair

The method of this harness. Read it whole before the first command. Sources are listed in `docs/sources.md`; the
requirement-by-requirement map is `docs/gdpr-cheatsheet.md`; the grid is `templates/gdpr-grid.csv`.

## 0. What can and cannot be proven

- GDPR conformity is mostly **accountability** (art. 5(2), 24): purposes, legal bases, contracts, retention
  decisions, a record of processing. Tools cannot see those. They can prove what a browser receives, stores and
  sends, what notices say, how the transport is secured, what the code does with personal data.
- There is no official GDPR "rate" and no automatic certificate. Approved certifications under art. 42 exist (for
  example Europrivacy) and are issued by accredited bodies, never by this audit.
- Statuses in the grid: **C** met with evidence, **NC** not met, **NA** not applicable (say why), **OWED** needs a
  fact or a test only a person can give (legal entity, contracts, a staging inbox, a signed decision).
- The overall status is "conforme" only with no NC **and** no OWED. Otherwise say "non conforme" (NC left) or
  "audit incomplete" (OWED left) and list them. Never round up.
- Never invent the controller's identity, address, registration number, DPO, processors or contracts. Use
  visible placeholders (`[ASAP legal name: to fill]`) and list them as OWED; `tools/notice.mjs` reports them.

## 1. Environment

- Node 24, Google Chrome (`CHROME_PATH`, default `/bin/google-chrome`), `npm ci` here (Playwright 1.65, Mozilla
  HTTP Observatory CLI).
- Docker images, pinned: EDPS Website Evidence Collector `v5.0.0`, `ghcr.io/zaproxy/zaproxy:stable`,
  `ghcr.io/testssl/testssl.sh:3.2`, `ghcr.io/gitleaks/gitleaks:v8.28.0`, `ghcr.io/google/osv-scanner:v2.2.2`,
  `semgrep/semgrep:1.140.0`, `bearer/bearer:latest-amd64`. Put Docker's data root on a big disk.
- **Rootless Docker** cannot reach the host's 127.0.0.1. Serve a local site inside a user network
  (`docker network create gdpr; docker run -d --rm --name site --network gdpr --network-alias site.local -v $PWD/dist:/srv:ro python:3.12-alpine python -m http.server 80 -d /srv`)
  and run the wrappers with `GDPR_DOCKER_NET=gdpr` against `http://site.local/`. The Node tools run on the host and
  use `http://127.0.0.1:<port>/`.

## 2. Scope and data map (before any measurement)

1. List the **sample**: home, every page with a form, sign-up/sign-in, account and data-rights pages, every legal
   page, a page per template, the 404. Same rule as an RGAA sample: every kind of page.
2. Draw the **data map**: what is collected (forms, accounts, logs, IPs, emails, uploads, integrations), where it
   goes (hosting, CDN, reverse proxies, email provider, captcha, AI providers, mail/calendar connectors, error
   tracking), where it is stored, for how long. Bearer's data-flow report (`code-scan.sh`) gives the data types the
   code handles and where; `consent.mjs` gives the hosts the browser talks to; `headers.mjs` gives the edge (a
   `server: Vercel` or `cf-ray` header means a CDN processes every request and every IP).
3. Look for indirect personal data: IP geolocation headers (`x-vercel-ip-city`, `cf-ipcountry`), user agents in
   audit logs, email hashes, login alerts. Each one is a processing the notice must describe.

## 3. Measure (baseline, before any change)

```sh
B=https://example.org/ P=index,contact,legal/privacy/ OUT=out/$(date +%F)-base
tools/run-all.sh $B $P $OUT /path/to/repo          # consent, forms, notice, headers, code scans, summary
tools/run-all.sh $B $P $OUT /path/to/repo --live   # + EDPS WEC, OWASP ZAP baseline, testssl.sh (allowed hosts only)
```

What each tool proves, and its limits:

| Tool | Proves | Does not prove |
|---|---|---|
| `consent.mjs` | what is stored (cookies with lifetime, local/session storage keys, IndexedDB, caches, service workers) and which hosts are contacted: on load with no action, after refusing, after accepting, after withdrawing; fingerprinting API calls by script origin; banner fairness (refuse on the first layer, button, same size, font and fill, text contrast), pre-ticked boxes, link to reopen the choices on every page | the purpose of each item (it lists them; you justify each as exempt or consent-gated) |
| `forms.mjs` | every form that collects personal data: fields, special-category labels, consent boxes ticked by default, a privacy link or purpose text next to the form, HTTPS and destination host; `--submit 1` (local only) records where a submission goes | whether each field is needed (minimisation is a judgment) |
| `notice.mjs` | privacy and legal-notice links on every page; each art. 13 topic and each LCEN item present, with the sentence; placeholders; with `--consent`, every observed cookie/storage key named in the notices | that the sentences are true: compare them with the data map |
| `headers.mjs` | HTTPS redirect, HSTS, CSP, framing, nosniff, Referrer-Policy, Permissions-Policy, version banners, CORS, cookie flags, TLS version and certificate, legacy TLS refused; Mozilla Observatory grade | server-side security (access control, encryption at rest, backups) |
| `docker/wec.sh` | the EDPS's own evidence collection: cookies, storage, beacons matched against EasyPrivacy, third-party hosts, forms over HTTP | consent flows (WEC visits without clicking) |
| `docker/zap.sh` | passive web security alerts (OWASP ZAP baseline) | anything needing an attack (not run) |
| `docker/testssl.sh` | full TLS audit: protocols, ciphers, chain, known vulnerabilities | application security |
| `docker/code-scan.sh` | secrets in the git history (gitleaks, redacted), vulnerable dependencies (osv-scanner), privacy code patterns (Semgrep, `rules/semgrep-gdpr.yml`, tested by `semgrep --test rules/`), personal data types and their files (Bearer) | intent: triage every hit |
| `summary.mjs` | a proposal per grid item from all the JSON in a folder | the final status (you decide) |

## 4. Triage

For each finding: grid id, page or file, tool and value, why it matters (article), fix idea. Confirm in the
browser (chrome-devtools or Playwright MCP) or the code before changing anything. Known false positives:
- gitleaks: storage key names, Sonar `projectKey`, a curl `-u $VAR`, a Supabase-style `anon` JWT (decode the
  payload's `role` without printing the token: `anon` is public by design, `service_role` is a leak).
- Semgrep: Google Fonts mentioned in docs, `http://service:port` Docker hostnames, tokens in a `#fragment`.
- consent.mjs: a site's own WebGL or canvas drawing calls `getImageData`; only third-party fingerprinting counts.

Lessons from the first audit (2 December 2026):
- A bot-protection page (Vercel Security Checkpoint, Cloudflare) answers repeated headless visits; the tools mark
  such pages "not measured". Space the live runs, reuse a same-day measurement and say where it comes from.
- A label next to a placeholder is not the information: `notice.mjs` reports it as owed, not found.
- A consent banner for purposes the code never reads is not a safe default: consent must be specific and
  informed. Check what reads the stored choices before calling a banner fine.
- Forms without `method` fall back to GET when their script fails: personal data ends up in URLs and logs.
- Email links (unsubscribe, confirm) should carry a token only, never the address.
- In zsh, pass URL lists to the wrappers as separate words (`${=U}` or an array); `$U` stays one word.

## 5. Repair rules

- **Trackers:** nothing that is not strictly necessary before a positive action. Exempt (CNIL 2020-091 art. 5):
  the stored choice, authentication and its security (anti-bot included), shopping cart, UI preferences the user
  set (language, theme, reduced motion), load balancing, CNIL-exempt audience measurement (first-party only,
  anonymous statistics, 13-month lifetime, 25-month retention). Everything else waits for consent.
- **No banner when nothing needs consent.** A banner that asks consent for categories that do not exist is
  misleading (consent must be specific and informed, GDPR 4(11)); list the exempt items in the notice instead
  (CNIL 2020-092 § 49). If a banner is needed: "Accept all" and "Refuse all" on the first layer, same level and
  format, a "Customise" button on the same level, purposes and the list of third parties, choice kept 6 months
  (consent and refusal alike), a "Cookie settings" link on every page, withdrawal that removes the trackers.
- **Forms:** next to every form, one or two sentences: who, why, legal basis if not obvious, how long, link to the
  notice and to the rights. Newsletter consent in its own unticked box, never bundled with terms. Required fields
  only for what the purpose needs; mark optional ones.
- **Notices:** art. 13 in plain language, layered (short notice at the form, full notice one click away). State
  hosting and every recipient truthfully (a CDN or edge proxy is a processor that sees IPs). Name each storage key
  or a prefix pattern. A dated version. Separate pages: privacy notice, cookie notice (can be a section), legal
  notice (LCEN), terms.
- **Legal notice (LCEN art. 1-1):** company name and legal form, share capital, registered office, email and phone,
  RCS/RNE number, VAT number if any, publication director, host's name, address and phone. Facts only from the
  controller: placeholders otherwise.
- **Third-party resources:** self-host fonts and libraries; embeds (video, maps) behind a click-to-load with
  `youtube-nocookie.com`-style domains.
- **Security headers:** HSTS ≥ 6 months, CSP with `default-src`, `frame-ancestors 'none'`, `nosniff`,
  `Referrer-Policy: strict-origin-when-cross-origin` or stricter, `Permissions-Policy` denying unused powers, no
  version banners, cookies `Secure; HttpOnly; SameSite`.
- **Code:** no personal data in logs, URLs or web storage; Argon2id/scrypt/bcrypt for passwords;
  `crypto.getRandomValues` for tokens; retention jobs that delete or anonymise on schedule; export and deletion
  reachable by the user.
- Comment each fix with the grid id and article. Keep the change minimal and keep accessibility intact (new pages
  and notices must pass the accessibility harness too).

## 6. Rights and retention tests (staging only)

Run on a local or staging stack with a throwaway account (`name@example.com`), never with a real person's account
and never by writing to production: sign up; export (art. 15/20: is every data category of the record in the file?);
change data (art. 16); withdraw newsletter consent (art. 7(3)); request deletion (art. 17); then search every store
(database tables, object storage, logs, email provider, backups policy) for the account. Without a staging stack,
mark D2-D6 OWED and list the exact steps for the backend owners.

## 7. Accountability documents (templates/)

Fill them with the controller; never invent facts: `register-art30.csv` (one line per processing),
`retention-schedule.csv`, `dpia-screening.md`, `processor-checklist.md`, `transfer-assessment.md`,
`breach-procedure.md` + `breach-register.csv`, `dsar-procedure.md`, `privacy-notice.md`, `legal-notice-fr.md`.

## 8. Re-measure and report

Same commands, a new folder. A fix is done when the number moved. Report: the grid with status and evidence per
item, `summary.md` of the base and final runs, the list of OWED items with who can close them, and a dated
statement of what was and was not tested. Keep scan outputs out of git when they contain personal data or
third-party captures (screenshots, HAR files, WEC output).

## Never

Claim conformity from tools; mark OWED items as C; invent legal facts, processors, contracts, users or dates;
submit forms or create accounts on a live site (ZAP's spider posts forms unless told not to: keep `zap.sh` as it is); sign in with a real person's account; disable a check or remove a
feature to make a tool green; commit HAR files, screenshots, WEC folders or anything with personal data; print a
secret found by gitleaks (report file, line, rule, commit).

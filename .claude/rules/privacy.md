# Privacy rules for any change (GDPR, ePrivacy / LIL art. 82, LCEN)

Applies to every edit of pages, scripts, forms, server handlers, headers and notices. The PostToolUse hook lints
the edited file; the Stop hook asks for measurements when such files changed.

1. Nothing that is not strictly necessary is stored on or read from the visitor's device, and no third-party
   tracker loads, before a positive consent action. Exempt only: the stored choice, sign-in and its security,
   cart, preferences the user set, load balancing, CNIL-exempt first-party audience measurement.
2. Every third-party request sends the visitor's IP address: self-host fonts, scripts and styles; embeds load on
   click; each remaining recipient is named in the privacy notice with its country and transfer safeguard.
3. Every form that collects personal data has, next to it, who collects, why, how long, and a link to the privacy
   notice. Consent boxes start unticked and cover one purpose each. Collect only the fields the purpose needs.
4. Notices say what the code does. When you add a cookie, storage key, recipient, data field, log or email, update
   the privacy notice and the cookie list in the same change.
5. No personal data or secrets in logs, URLs (query strings) or web storage. Tokens from `crypto.getRandomValues`.
   Passwords hashed with Argon2id, scrypt or bcrypt.
6. HTTPS only, HSTS, CSP with `default-src` and `frame-ancestors`, `nosniff`, strict Referrer-Policy,
   Permissions-Policy, cookies `Secure; HttpOnly; SameSite`.
7. Personal data has a retention period and a job that enforces it; deletion requests reach every store and
   processor.
8. Legal facts (company, address, registration, director of publication, host, DPO, processors) come from the
   controller. Until then: visible placeholders, listed as owed.
9. Never mark a privacy fix done without re-running `tools/consent.mjs`, `tools/forms.mjs` and `tools/notice.mjs`
   on the changed pages.

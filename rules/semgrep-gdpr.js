// Test cases for semgrep-gdpr.yml: `semgrep --test rules/` (annotations: ruleid = must match, ok = must not).
const crypto = require('crypto');
function signup(user, email, password, token) {
  // ruleid: pii-in-logs
  console.log('new signup', email);
  // ruleid: pii-in-logs
  console.error(user.password);
  // ok: pii-in-logs
  console.log('signup ok', user.id);
  // ruleid: pii-in-web-storage
  localStorage.setItem('user-email', email);
  // ok: pii-in-web-storage
  localStorage.setItem('theme', 'dark');
  const u = new URL('https://api.example.org/find');
  // ruleid: pii-in-url
  u.searchParams.set('email', email);
  // ruleid: pii-in-url-template
  fetch(`https://api.example.org/reset?token=${token}`);
  // ruleid: weak-password-hash
  const h = crypto.createHash("md5");
  // ok: weak-password-hash
  const s = crypto.createHash("sha512");
  // ruleid: insecure-random-token
  const resetToken = Math.random().toString(36);
  // ok: insecure-random-token
  const offset = Math.random() * 10;
  // ruleid: plain-http-endpoint
  fetch("http://api.acme-shop.io/users");
  // ok: plain-http-endpoint
  fetch("http://localhost:3000/users");
  // ruleid: tracker-snippet
  gtag('event', 'signup');
  // ruleid: tracker-snippet
  _paq.push(['trackPageView']);
  // ok: tracker-snippet
  const ga = e => e; ga(this.cache);
  // ok: tracker-snippet
  loader.ga('x');
  // ruleid: document-cookie-write
  document.cookie = 'seen=1; max-age=31536000';
  // ruleid: beacon-call
  navigator.sendBeacon('/collect', JSON.stringify({ email }));
  // ruleid: fingerprinting-api
  const fp = canvas.toDataURL();
  // ruleid: hardcoded-personal-email
  const contact = 'someone.private@gmail.com';
  // ok: hardcoded-personal-email
  const team = 'privacy@example.org';
  return [h, s, resetToken, offset, fp, contact, team];
}
// ok: plain-http-endpoint
fetch("http://mailpit:8025/api");
// ok: plain-http-endpoint
const evil = "http://evil.example.com";

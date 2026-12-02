// Shared page helpers for the browser tools.
//
// Bot protection (Vercel Security Checkpoint, Cloudflare "Just a moment", ...) answers repeated headless visits
// with a challenge page that reloads itself. Measuring that page would give false results (no notice links, no
// forms, no banner), so the tools mark it and the summary reports the page as not measured.
export const CHALLENGE = /security checkpoint|just a moment\.\.\.|attention required|checking your browser|verify you are human|ddos protection|are you a robot/i;

export async function challenged(page) {
  try {
    const t = await page.title();
    const b = await page.evaluate(() => (document.body?.innerText || '').slice(0, 400));
    return CHALLENGE.test(t) || CHALLENGE.test(b) ? (t || b.slice(0, 80)).trim() : null;
  } catch (e) { return null; }
}

// page.evaluate that survives a client-side navigation (redirect, challenge reload) by waiting and retrying.
export async function settledEval(page, fn, arg, tries = 3) {
  for (let i = 0; ; i++) {
    try { return await page.evaluate(fn, arg); } catch (e) {
      if (i >= tries || !/context was destroyed|navigat/i.test(e.message)) throw e;
      await page.waitForLoadState('load').catch(() => {}); await page.waitForTimeout(800);
    }
  }
}

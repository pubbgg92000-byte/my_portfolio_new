/**
 * Repairs a page whose build files are missing, which happens around a deploy: the page and its hashed scripts are
 * switched over at slightly different moments, and the old ones are gone afterwards. Without its scripts React never
 * starts, so this has to be a plain inline script. The root layout puts it first in the body.
 *
 * It waits until a reload would help (another build is served, or the missing file is back), and reloads at most twice
 * in five minutes. Someone already using a page that works is left alone, and nobody loses a field they are typing in.
 */
export const STALE_PAGE_SCRIPT = `(() => {
  const KEY = "stale-page", WAITS = [1, 3, 6, 10, 20, 30, 60];
  let missing = null, touched = false;
  const started = () => (self.webpackChunk_N_E || []).push !== Array.prototype.push;
  const typing = () => document.activeElement && document.activeElement.matches("input, textarea, select");
  const reload = () => {
    const now = Date.now();
    const recent = JSON.parse(sessionStorage.getItem(KEY) || "[]").filter((time) => now - time < 300000);
    if (recent.length > 1) return;
    sessionStorage.setItem(KEY, JSON.stringify([...recent, now]));
    location.reload();
  };
  const check = async (turn) => {
    const own = missing.matches("link[data-precedence]");
    if (touched && !own && started()) { missing = null; return; }
    const file = own ? missing : document.querySelector('script[src*="/_next/static/chunks/webpack-"]');
    if (!file) return;
    if (!typing()) try {
      const page = await fetch(location.pathname + location.search, { cache: "no-store" });
      const newer = page.ok && !(await page.text()).includes(new URL(file.src || file.href).pathname);
      if (newer || (page.ok && (await fetch(missing.src || missing.href, { cache: "reload" })).ok)) {
        // Asked again: the answer can take seconds, and somebody may have begun to write.
        if (!typing()) return reload();
      }
    } catch { /* offline, or no session storage: stay on this page */ }
    if (turn + 1 < WAITS.length) setTimeout(check, WAITS[turn + 1] * 1000, turn + 1);
  };
  const lost = (element) => {
    if (missing || !(element.src || element.href || "").includes("/_next/static/")) return;
    missing = element;
    setTimeout(check, WAITS[0] * 1000, 0);
  };
  for (const event of ["pointerdown", "keydown", "wheel", "touchstart"]) {
    addEventListener(event, () => { touched = true; }, { passive: true, once: true });
  }
  addEventListener("error", ({ target }) => {
    if (target instanceof HTMLScriptElement || (target instanceof HTMLLinkElement && target.rel === "stylesheet")) lost(target);
  }, true);
  // Stylesheets above this script have finished by now, so one without a sheet has failed.
  for (const link of document.querySelectorAll('link[rel="stylesheet"]')) if (!link.sheet) lost(link);
})();`;

// Robust full-screen measuring for iOS Home Screen (standalone) apps and Safari tabs.
// iOS standalone can report a too-short innerHeight right after launch (it leaves out the status-bar strip),
// which leaves a dark empty bar. We take the largest trustworthy value and re-measure repeatedly.
const params = new URLSearchParams(location.search);
export const isStandalone = () => params.has("standalone") || (navigator as any).standalone === true || (typeof matchMedia !== "undefined" && matchMedia("(display-mode: standalone)").matches);

let probeVh: HTMLDivElement | null = null, probeFixed: HTMLDivElement | null = null;
function probes() {
  if (probeVh) return;
  const mk = (h: string) => { const d = document.createElement("div"); d.style.cssText = "position:fixed;left:0;top:0;width:1px;visibility:hidden;pointer-events:none;height:" + h; document.body.appendChild(d); return d; };
  probeVh = mk("100vh"); probeFixed = mk("100%");
}

export function measure(): { w: number; h: number } {
  probes();
  const vv = window.visualViewport;
  const w = Math.round(window.innerWidth || document.documentElement.clientWidth);
  let h = Math.max(window.innerHeight, document.documentElement.clientHeight, probeFixed!.getBoundingClientRect().height, vv ? Math.round(vv.height + vv.offsetTop) : 0);
  if (isStandalone()) {
    // in a Home Screen app 100vh is the full screen (nothing else eats space), so it is safe to trust
    h = Math.max(h, probeVh!.getBoundingClientRect().height);
    const sh = screen.height, sw = screen.width;
    const portrait = w <= h;
    if (portrait && Math.abs(sw - w) <= 2 && sh > h && sh - h < 140) h = sh;
  }
  return { w, h: Math.round(h) };
}

/** Keeps the #app container and the Phaser canvas the same size as the real screen. */
export function watchViewport(onChange: (w: number, h: number) => void) {
  let last = { w: 0, h: 0 };
  const apply = () => {
    const m = measure();
    const app = document.getElementById("app");
    if (app) { app.style.width = m.w + "px"; app.style.height = m.h + "px"; }
    if (Math.abs(m.w - last.w) > 0 || Math.abs(m.h - last.h) > 0) { last = m; onChange(m.w, m.h); }
  };
  let t: number | undefined;
  const soon = () => { clearTimeout(t); t = window.setTimeout(apply, 80); };
  window.addEventListener("resize", soon);
  window.addEventListener("orientationchange", () => { soon(); window.setTimeout(apply, 350); });
  window.addEventListener("pageshow", soon);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) soon(); });
  window.visualViewport?.addEventListener("resize", soon);
  // iOS standalone can report the wrong height right after launch: re-measure a few times
  for (const ms of [120, 400, 900, 1800, 3500]) window.setTimeout(apply, ms);
  apply();
  return apply;
}

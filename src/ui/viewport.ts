// Full-screen sizing for iOS Home Screen (standalone) apps and Safari tabs.
//
// iOS standalone + "black-translucent" status bar bug: the page is drawn starting under the status bar,
// but the layout viewport (100%, 100vh, innerHeight) still leaves the status bar out, so anything sized
// to it stops env(safe-area-inset-top) (~59pt) short of the bottom edge. CSS extends the container by
// that inset (see index.html, html.sa), and here we pin html, body and #app to the real screen height
// in px, never taller than the physical screen, so the fix can't overflow on iOS versions without the bug.
const params = new URLSearchParams(location.search);
export const isStandalone = () => params.has("standalone") || (navigator as any).standalone === true || (typeof matchMedia !== "undefined" && matchMedia("(display-mode: standalone)").matches);

let probe: HTMLDivElement | null = null;
function probeH(css: string) {
  if (!probe) { probe = document.createElement("div"); probe.style.cssText = "position:fixed;left:0;top:0;width:1px;visibility:hidden;pointer-events:none"; document.body.appendChild(probe); }
  probe.style.height = css;
  return probe.getBoundingClientRect().height;
}
/** Test hook: ?vh=793 pretends the layout viewport is that tall (simulates the iOS bug in a desktop engine). */
const fakeVh = Number(params.get("vh")) || 0;

export interface Measure { w: number; h: number; layout: number; vh: number; ext: number; screen: [number, number]; standalone: boolean; }
export function measure(): Measure {
  // layout-viewport width (pinch zoom and visualViewport changes don't affect it)
  let w = Math.round(document.documentElement.clientWidth || window.innerWidth);
  const layout = fakeVh || Math.round(Math.max(window.innerHeight, probeH("100%")));
  const vh = fakeVh || Math.round(probeH("100vh"));
  const ext = fakeVh ? fakeVh + (Number((params.get("inset") || "0").split(",")[0]) || 0) : Math.round(probeH("calc(100vh + env(safe-area-inset-top))"));
  const sw = screen.width, sh = screen.height;
  const standalone = isStandalone();
  let h = layout;
  if (standalone) {
    const portrait = sh >= sw;
    const fullW = Math.abs((portrait ? sw : sh) - w) <= 2;
    const cap = portrait ? sh : sw;
    // largest signal, but never taller than the physical screen
    h = Math.max(layout, vh, ext);
    if (fullW) { h = Math.min(Math.max(h, cap), cap); w = portrait ? sw : sh; }
  }
  if (w < 200 || h < 200) { w = Math.max(w, lastMeasure?.w ?? w); h = Math.max(h, lastMeasure?.h ?? h); } // never trust a collapsed size
  return { w, h: Math.round(h), layout, vh, ext, screen: [sw, sh], standalone };
}
export let lastMeasure: Measure | null = null;

function pin(m: Measure) {
  const de = document.documentElement, body = document.body, app = document.getElementById("app");
  if (m.standalone) { de.classList.add("sa"); de.style.height = m.h + "px"; body.style.height = m.h + "px"; }
  if (app) { app.style.width = m.w + "px"; app.style.height = m.h + "px"; }
}
export function initialSize() { const m = measure(); lastMeasure = m; pin(m); return m; }

/**
 * Calls onChange only when the real screen size changes (debounced, and confirmed by a second read),
 * so the stream of resize / visualViewport events iOS fires during play can't disturb a level.
 */
export function watchViewport(onChange: (w: number, h: number) => void) {
  let cur = lastMeasure ?? initialSize();
  let t: number | undefined;
  const check = () => {
    const a = measure();
    if (Math.abs(a.w - cur.w) < 1 && Math.abs(a.h - cur.h) <= 2) { pin(cur); return; }
    // confirm the new size is stable before relayout
    window.setTimeout(() => {
      const b = measure();
      if (Math.abs(b.w - a.w) >= 1 || Math.abs(b.h - a.h) > 2) { soon(); return; }
      if (Math.abs(b.w - cur.w) < 1 && Math.abs(b.h - cur.h) <= 2) return;
      cur = b; lastMeasure = b; pin(b); onChange(b.w, b.h);
    }, 150);
  };
  const soon = () => { clearTimeout(t); t = window.setTimeout(check, 250); };
  window.addEventListener("resize", soon);
  window.addEventListener("orientationchange", () => { soon(); window.setTimeout(soon, 400); });
  window.addEventListener("pageshow", soon);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) soon(); });
  // iOS can report the wrong height right after launch: re-check a few times
  for (const ms of [300, 1000, 2500]) window.setTimeout(soon, ms);
}

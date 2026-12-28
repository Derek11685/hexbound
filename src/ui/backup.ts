// Back up / restore progress with a save code (base64 JSON). Uses a small HTML overlay so the code can be
// selected, copied and pasted with the normal iOS text controls (the game itself is drawn on a canvas).
import { exportSaveCode, parseSaveCode, applyRestore, save } from "../meta/save";

const FONT = "Georgia, 'Times New Roman', serif";
function overlay() {
  const root = document.createElement("div");
  root.id = "hb-backup";
  root.setAttribute("style", `position:fixed;inset:0;z-index:9999;background:rgba(5,3,12,0.82);display:flex;align-items:center;justify-content:center;padding:calc(env(safe-area-inset-top,0px) + 12px) 14px calc(env(safe-area-inset-bottom,0px) + 12px);box-sizing:border-box;font-family:${FONT};`);
  const box = document.createElement("div");
  box.setAttribute("style", "width:100%;max-width:360px;max-height:100%;overflow:auto;box-sizing:border-box;background:linear-gradient(#2c1d4a,#1a1030);border:2px solid #d9a94a;border-radius:18px;display:flex;flex-direction:column;gap:14px;padding:20px;color:#f2e6cc;box-shadow:0 10px 40px #000a;");
  root.appendChild(box);
  // keep taps inside the overlay from reaching the game canvas underneath (Phaser listens on window)
  for (const ev of ["pointerdown", "pointerup", "mousedown", "mouseup", "touchstart", "touchend", "click"]) root.addEventListener(ev, (e) => e.stopPropagation());
  document.body.appendChild(root);
  return { root, box, close: () => root.remove() };
}
function title(box: HTMLElement, t: string) {
  const h = document.createElement("div");
  h.textContent = t;
  h.setAttribute("style", "text-align:center;font-size:22px;font-weight:900;color:#ffd36b;line-height:1.2;margin:0;text-shadow:0 2px 0 #1a0b04;");
  box.appendChild(h);
}
function para(box: HTMLElement, t: string, color = "#e7d3a3") {
  const p = document.createElement("div");
  p.textContent = t;
  p.setAttribute("style", `font-size:13px;line-height:1.4;text-align:center;color:${color};margin:0;`);
  box.appendChild(p);
  return p;
}
function btn(label: string, kind: "gold" | "purple" | "red", fn: () => void) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = label;
  const bg = kind === "gold" ? "linear-gradient(#f6cf6b,#c98a22)" : kind === "red" ? "linear-gradient(#e0705a,#9c2f22)" : "linear-gradient(#8a63d8,#4d2f8f)";
  b.setAttribute("style", `flex:1 1 0;min-width:0;display:flex;align-items:center;justify-content:center;text-align:center;line-height:1;min-height:44px;border-radius:12px;border:2px solid #f3dca0;background:${bg};color:${kind === "gold" ? "#3a2206" : "#fff"};font-family:${FONT};font-weight:900;font-size:14px;cursor:pointer;padding:6px 8px;-webkit-tap-highlight-color:transparent;`);
  b.addEventListener("click", fn);
  return b;
}
function row(box: HTMLElement, ...bs: HTMLElement[]) {
  const r = document.createElement("div");
  r.setAttribute("style", "display:flex;gap:10px;margin:0;");
  bs.forEach((b) => r.appendChild(b));
  box.appendChild(r);
  return r;
}
function area(value: string, readonly: boolean) {
  const t = document.createElement("textarea");
  t.value = value;
  t.readOnly = readonly;
  t.spellcheck = false;
  t.setAttribute("autocapitalize", "off");
  t.setAttribute("autocomplete", "off");
  t.setAttribute("style", "width:100%;box-sizing:border-box;display:block;height:149px;resize:none;overflow-y:auto;border-radius:10px;border:1.5px solid #b89050;background:#0e0820;color:#f7ecd2;font-family:Menlo,Consolas,monospace;font-size:16px;line-height:20px;padding:13px 12px;word-break:break-all;-webkit-user-select:text;user-select:text;");
  return t;
}
function summary() {
  const stars = Object.values(save.stars).reduce((a, b) => a + b, 0);
  return `Level ${save.unlocked} unlocked · ${stars} stars · Chapter ${save.chapter}`;
}

export function openBackup() {
  const o = overlay();
  title(o.box, "Back Up Progress");
  para(o.box, "This code holds your progress. Copy it and keep it somewhere safe, like Notes.");
  const code = exportSaveCode();
  const t = area(code, true);
  o.box.appendChild(t);
  const status = para(o.box, summary(), "#b9acd8");
  const copy = btn("COPY CODE", "gold", async () => {
    let ok = false;
    try { await navigator.clipboard.writeText(code); ok = true; } catch { /* fall back to selection + execCommand */ }
    if (!ok) {
      try { t.focus(); t.setSelectionRange(0, code.length); ok = document.execCommand("copy"); } catch { ok = false; }
    }
    status.textContent = ok ? "Copied! Paste it somewhere safe." : "Couldn't copy automatically. Tap the code, then Select All and Copy.";
    if (!ok) { t.focus(); t.setSelectionRange(0, code.length); }
  });
  row(o.box, copy, btn("DONE", "purple", o.close));
}

export function openRestore() {
  const o = overlay();
  title(o.box, "Restore Progress");
  para(o.box, "Paste a Hexbound backup code below.");
  const t = area("", false);
  t.placeholder = "Paste backup code here";
  o.box.appendChild(t);
  const status = para(o.box, "", "#ff9a8a");
  status.style.display = "none";
  row(o.box,
    btn("RESTORE", "gold", () => {
      const r = parseSaveCode(t.value);
      if (!r.ok) { status.textContent = r.error; status.style.display = ""; return; }
      const s = r.data.save;
      const stars = Object.values(s.stars ?? {}).reduce((a, b) => a + b, 0);
      o.box.innerHTML = "";
      title(o.box, "Replace progress?");
      para(o.box, `Backup: Level ${s.unlocked} unlocked · ${stars} stars`);
      para(o.box, `Now: ${summary()}`, "#b9acd8");
      para(o.box, "Restoring replaces your current progress on this device.", "#ffcf8a");
      row(o.box,
        btn("CANCEL", "purple", o.close),
        btn("REPLACE", "red", async () => {
          await applyRestore(r.data);
          o.box.innerHTML = "";
          title(o.box, "Progress restored");
          para(o.box, "Reloading the game...");
          setTimeout(() => location.reload(), 600);
        }));
    }),
    btn("CANCEL", "purple", o.close));
}

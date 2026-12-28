import Phaser from "phaser";

type Obj = Phaser.GameObjects.GameObject;
type Ptr = Phaser.Input.Pointer;

interface MapInputHost {
  header: Phaser.GameObjects.Container;
  popup: () => Phaser.GameObjects.Container | null;
  zoom: () => number;
  scroll: () => number;
  setScroll: (y: number) => void;
  tap: (x: number, y: number) => void;
  /** Non-interactive HUD panels also shield the map beneath them (screen-space design coordinates). */
  hudPanels: Phaser.Geom.Rectangle[];
}

interface Gesture {
  p: Ptr;
  x: number;
  y: number;
  startScroll: number;
  target: Obj | null;
  hud: boolean;
  popup: Phaser.GameObjects.Container | null;
  dragged: boolean;
  cancelled: boolean;
  lastY: number;
  lastMove: number;
  vel: number;
  released: boolean;
  consumed: boolean;
}

/** CSS pixels: small finger jitter is still a tap; anything larger becomes a scroll. */
const TAP_SLOP = 8;

/**
 * One gesture controller for the whole chapter map. Phaser sends pointerup to the
 * object under the release point before the scene sees it, so track the gesture
 * before Phaser dispatches any input event.
 */
export function installMapInput(scene: Phaser.Scene, host: MapInputHost) {
  const manager = scene.input.manager;
  const original = manager.updateInputPlugins;
  let g: Gesture | null = null;
  let inertia: Phaser.Tweens.Tween | null = null;
  let disposed = false;
  const hudButtons = new Set<Obj>();

  const isHud = (o: Obj | null): boolean => {
    let cur: any = o;
    while (cur) {
      if (cur === host.header) return true;
      cur = cur.parentContainer;
    }
    return false;
  };
  const visible = (o: any): boolean => {
    let cur = o;
    while (cur) {
      if (cur.active === false || cur.visible === false) return false;
      cur = cur.parentContainer;
    }
    return true;
  };
  const hits = (p: Ptr): Obj[] => scene.input.hitTestPointer(p).filter(visible);
  const cssPerGame = () => {
    const r = scene.game.canvas.getBoundingClientRect();
    return r.width > 0 ? r.width / scene.scale.width : 1;
  };
  const screen = (p: Ptr) => {
    const cam = scene.cameras.main;
    const w = cam.getWorldPoint(p.x, p.y);
    return { x: w.x, y: w.y - host.scroll(), wx: w.x, wy: w.y };
  };
  const onHud = (p: Ptr, over: Obj[]) => {
    if (over.some(isHud)) return true;
    const s = screen(p);
    return host.hudPanels.some((r) => r.contains(s.x, s.y));
  };
  const topHud = (over: Obj[]): Obj | null => {
    // Header children are rendered in list order.
    let best: Obj | null = null;
    let bestIndex = -1;
    for (const o of over) {
      if (!hudButtons.has(o)) continue;
      let cur: any = o;
      while (cur?.parentContainer && cur.parentContainer !== host.header) cur = cur.parentContainer;
      const i = host.header.list.indexOf(cur);
      if (i >= bestIndex) { best = o; bestIndex = i; }
    }
    return best;
  };

  const stopInertia = () => {
    inertia?.stop();
    inertia = null;
  };

  const track = (p: Ptr) => {
    if (!g || g.p !== p) return;
    const k = cssPerGame();
    const distance = Math.hypot(p.x - g.x, p.y - g.y) * k;
    if (distance >= TAP_SLOP) g.dragged = true;
  };

  const scroll = (p: Ptr) => {
    if (!g || g.p !== p || g.popup || g.cancelled) return;
    if (host.popup() !== g.popup) { g.cancelled = true; return; }
    if (!g.dragged) return;
    const z = host.zoom();
    if (p.y !== g.lastY) {
      g.vel = (p.y - g.lastY) / z;
      g.lastY = p.y;
      g.lastMove = performance.now();
    }
    host.setScroll(g.startScroll - (p.y - g.y) / z);
  };

  const valid = (p: Ptr): boolean => {
    if (!g || g.p !== p) return false;
    track(p);
    return !g.dragged && !g.cancelled && !p.wasCanceled &&
      !g.popup && !host.popup();
  };

  const collect = (c: Phaser.GameObjects.Container) => {
    for (const child of c.list) {
      if (child.input && child.listenerCount("pointerup") > 0) {
        hudButtons.add(child);
        const listeners = child.listeners("pointerup").slice();
        child.removeAllListeners("pointerup");
        child.on("pointerup", (p: Ptr, ...args: any[]) => {
          if (!p || !valid(p) || !g || g.consumed) return;
          if (g.target !== child || topHud(hits(p)) !== child) return;
          g.consumed = true;
          for (const l of listeners) l.call(child, p, ...args);
        });
      }
      if (child instanceof Phaser.GameObjects.Container) collect(child);
    }
  };
  collect(host.header);

  // Modal controls retain their own behavior, but a gesture that began on the
  // map must never activate a modal that appeared before the finger was lifted.
  const modalGuarded = new WeakSet<Obj>();
  const guardModals = () => {
    const popup = host.popup();
    if (!popup) return;
    const walk = (o: any) => {
      if (o.input && !modalGuarded.has(o)) {
        modalGuarded.add(o);
        const listeners = (o.listeners("pointerup") as Function[]).slice();
        if (listeners.length) {
          o.removeAllListeners("pointerup");
          o.on("pointerup", (p: Ptr, ...args: any[]) => {
            if (g && p && (!g.popup || g.p !== p || g.cancelled || p.wasCanceled)) return;
            for (const l of listeners) l.call(o, p, ...args);
          });
        }
      }
      if (Array.isArray(o.list)) for (const child of o.list) walk(child);
    };
    walk(popup);
  };

  const I = Phaser.Input;
  const before = (type: number, p: Ptr) => {
    if (type === I.MOUSE_DOWN || type === I.TOUCH_START) {
      // Recover if a previous release was lost.
      if (g && g.p === p) g = null;
      if (g && !g.released) {
        // A second finger invalidates the gesture as a tap.
        g.cancelled = true;
        return;
      }
      const over = hits(p);
      stopInertia();
      g = {
        p, x: p.x, y: p.y, startScroll: host.scroll(),
        target: topHud(over), hud: onHud(p, over), popup: host.popup(),
        dragged: false, cancelled: type === I.MOUSE_DOWN && p.button !== 0,
        lastY: p.y, lastMove: performance.now(), vel: 0,
        released: false, consumed: false,
      };
      guardModals();
    } else if (type === I.MOUSE_MOVE || type === I.TOUCH_MOVE) {
      if (g && g.p === p && !g.released) {
        if (!p.isDown) { g.cancelled = true; g = null; return; }
        track(p);
        scroll(p);
      }
      guardModals();
    } else if (type === I.MOUSE_UP || type === I.TOUCH_END || type === I.TOUCH_CANCEL) {
      guardModals();
      if (!g || g.p !== p) return;
      track(p);
      if (type === I.TOUCH_CANCEL || p.wasCanceled) g.cancelled = true;
      if (p.upElement !== scene.game.canvas) g.cancelled = true;
      scroll(p);
    }
  };

  const after = (type: number, p: Ptr) => {
    if (disposed) return;
    if (type !== I.MOUSE_UP && type !== I.TOUCH_END && type !== I.TOUCH_CANCEL) return;
    if (!g || g.p !== p) return;
    const done = g;
    try {
      if (done.popup || host.popup()) return;
      if (done.cancelled) return;
      if (done.dragged) {
        const vel = performance.now() - done.lastMove > 120 ? 0 : done.vel;
        if (vel !== 0) {
          const tw = scene.tweens.addCounter({
            from: vel * 14, to: 0, duration: 500, ease: "Quad.out",
            onUpdate: (t) => {
              if (disposed) return;
              if (host.popup()) { t.stop(); return; }
              const v = t.getValue() ?? 0;
              host.setScroll(host.scroll() - v * 0.12);
            },
          });
          inertia = tw;
        }
        return;
      }
      if (valid(p) && !done.hud && !done.consumed) {
        const over = hits(p);
        if (!onHud(p, over)) {
          const s = screen(p);
          host.tap(s.wx, s.wy);
        }
      }
    } finally {
      g = null;
    }
  };

  const wrapped = function (this: Phaser.Input.InputManager, type: number, pointers: Ptr[]) {
    if (disposed || !scene.sys.isActive()) return original.call(this, type, pointers);
    // Process each pointer separately so every dispatch sees its own gesture state.
    if (pointers.length > 1) {
      for (const p of pointers) {
        before(type, p);
        original.call(this, type, [p]);
        after(type, p);
      }
      return;
    }
    for (const p of pointers) before(type, p);
    try {
      original.call(this, type, pointers);
    } finally {
      for (const p of pointers) after(type, p);
    }
  };
  manager.updateInputPlugins = wrapped;

  const cancel = () => {
    if (g) g.cancelled = true;
    g = null;
    stopInertia();
  };
  window.addEventListener("blur", cancel);

  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    disposed = true;
    cancel();
    window.removeEventListener("blur", cancel);
    if (manager.updateInputPlugins === wrapped) manager.updateInputPlugins = original;
  });
}

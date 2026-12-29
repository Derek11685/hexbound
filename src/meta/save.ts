// Local progress. Small and versioned so it can later sync to a cloud save (Game Center / account).
// v0.6.2: every save is written to localStorage AND mirrored to IndexedDB. On startup both copies are read and the
// newer one (by savedAt) wins; the other copy is repaired. Old saves without savedAt still load unchanged.
import { LEVELS_PER_CHAPTER, TOTAL_LEVELS, mapLevel40to50 } from "./levels";
export interface SaveData {
  v: 1; stars: Record<number, number>; best: Record<number, number>; unlocked: number;
  sfx: boolean; music: boolean; seenTutorials: string[];
  shake: "off" | "low" | "full"; musicVol: number; sfxVol: number; gold: number; xp: number; heroLevels: number[]; chests: string[]; daily: { date: string; done: boolean }; chapter: number; starter: boolean;
  savedAt?: number;
  /** v0.8: hero indices in the active party (3 of the unlocked heroes) */
  party?: number[];
  /** v0.8: relics whose one-time gold has been collected */
  relicsClaimed?: string[];
  /** Levels per chapter the save was written with (50 now). Missing or < 40: from 21 levels/chapter; 40: from 40. */
  lpc?: number;
  /** v0.9: Royal Match style lives system (5 max, 30 min regen) */
  lives?: number;
  livesAt?: number;
  unlimitedLivesUntil?: number;
  /** v0.9: Beta Mode toggle in Settings so Derek is never blocked while playtesting */
  betaUnlimitedLives?: boolean;
}
const KEY = "hexbound.save.v1";
const ECON_KEY = "hexbound.economy.v1"; // booster inventory lives beside the save; backed up with it
function freshSave(): SaveData {
  const reduced = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  return { shake: reduced ? "off" : "low", musicVol: 0.8, sfxVol: 1, v: 1, stars: {}, best: {}, unlocked: 1, sfx: true, music: true, seenTutorials: [], gold: 0, xp: 0, heroLevels: [1, 1, 1, 1], party: [0, 1, 2], relicsClaimed: [], chests: [], daily: { date: "", done: false }, chapter: 1, starter: false, lpc: LEVELS_PER_CHAPTER, lives: 5, livesAt: Date.now(), unlimitedLivesUntil: 0, betaUnlimitedLives: false };
}
function parseSave(raw: string | null): SaveData | null {
  if (!raw) return null;
  try { const j = JSON.parse(raw); if (!j || typeof j !== "object" || Array.isArray(j)) return null; return migrate({ ...freshSave(), ...j, lpc: j.lpc }); } catch { return null; } // a missing lpc stays missing so old layouts migrate
}
/** Map a pre-v0.9 level ID (21 levels/chapter, 1..168) cleanly onto the v0.9 40-level/chapter layout (1..320). */
export function mapOldLevelId(oldId: number): number {
  if (oldId <= 0) return 1;
  if (oldId > 168) return 321;
  const ch = Math.floor((oldId - 1) / 21);
  const local = ((oldId - 1) % 21) + 1;
  if (local === 21) return ch * 40 + 40; // chapter boss -> level 40
  const mappedLocal = Math.min(39, Math.max(1, Math.round(((local - 1) / 20) * 38) + 1));
  return ch * 40 + mappedLocal;
}

/** Save migration: 21->40->50 levels/chapter (preserving every beaten chapter, boss, star, relic, Valka & gold), 4 hero levels, valid party, lives. */
export const HERO_COUNT = 4;
export function migrate(s: SaveData): SaveData {
  // 1) Migrate 21-level/chapter progress -> 40-level/chapter (idempotent via s.lpc === 40)
  if (!s.lpc || s.lpc < 40) {
    const oldStars = s.stars ?? {};
    const oldBest = s.best ?? {};
    const oldUnlocked = typeof s.unlocked === "number" && s.unlocked >= 1 ? Math.floor(s.unlocked) : 1;
    const hasProgress = oldUnlocked > 1 || Object.keys(oldStars).length > 0 || Object.keys(oldBest).length > 0;
    if (hasProgress) {
      const newStars: Record<number, number> = {};
      for (const [k, v] of Object.entries(oldStars)) {
        const oid = Number(k);
        if (Number.isFinite(oid) && oid >= 1 && typeof v === "number" && v > 0) {
          const nid = mapOldLevelId(oid);
          newStars[nid] = Math.max(newStars[nid] ?? 0, Math.min(3, Math.floor(v)));
        }
      }
      const newBest: Record<number, number> = {};
      for (const [k, v] of Object.entries(oldBest)) {
        const oid = Number(k);
        if (Number.isFinite(oid) && oid >= 1 && typeof v === "number" && v > 0) {
          const nid = mapOldLevelId(oid);
          newBest[nid] = Math.max(newBest[nid] ?? 0, Math.floor(v));
        }
      }
      let newUnlocked: number;
      if (oldUnlocked > 168) {
        newUnlocked = 321;
      } else {
        const ch = Math.floor((oldUnlocked - 1) / 21);
        const local = ((oldUnlocked - 1) % 21) + 1;
        if (local === 1) newUnlocked = ch * 40 + 1; // cleanly at start of newly unlocked chapter
        else if (local === 21) newUnlocked = ch * 40 + 40; // at chapter boss
        else newUnlocked = mapOldLevelId(oldUnlocked);
      }
      // Guarantee every previously beaten chapter boss stays beaten and never locks behind unplayed levels
      for (let ch = 1; ch <= 8; ch++) {
        const oldBoss = ch * 21;
        const newBoss = ch * 40;
        if (oldUnlocked > oldBoss || (oldStars[oldBoss] ?? 0) > 0) {
          if (!newStars[newBoss]) newStars[newBoss] = Math.max(1, oldStars[oldBoss] ?? 1);
          if (newUnlocked <= newBoss) newUnlocked = newBoss + 1;
        }
      }
      s.stars = newStars;
      s.best = newBest;
      s.unlocked = newUnlocked;
    }
    s.lpc = 40;
  }

  // 1b) v0.10.9: migrate 40-level/chapter progress -> 50-level/chapter (idempotent via s.lpc === 50).
  // Every existing level keeps its content and moves to its new slot (see local40to50); the 10 new levels per
  // chapter are inserted between them. Stars/bests follow their level, beaten bosses stay beaten, and a completed
  // chapter stays completed (unlocked lands on the same level, or on the first level of the next chapter).
  if (!s.lpc || s.lpc < LEVELS_PER_CHAPTER) {
    const oldStars = s.stars ?? {};
    const oldBest = s.best ?? {};
    const oldUnlocked = typeof s.unlocked === "number" && s.unlocked >= 1 ? Math.floor(s.unlocked) : 1;
    const remap = (src: Record<number, number>, cap: number) => {
      const out: Record<number, number> = {};
      for (const [k, v] of Object.entries(src)) {
        const oid = Number(k);
        if (!Number.isFinite(oid) || oid < 1 || typeof v !== "number" || v <= 0) continue;
        const nid = mapLevel40to50(oid);
        out[nid] = Math.max(out[nid] ?? 0, Math.min(cap, Math.floor(v)));
      }
      return out;
    };
    s.stars = remap(oldStars, 3);
    s.best = remap(oldBest, Infinity);
    let newUnlocked: number;
    if (oldUnlocked > 320) newUnlocked = TOTAL_LEVELS + 1;
    else if ((oldUnlocked - 1) % 40 === 0) newUnlocked = Math.floor((oldUnlocked - 1) / 40) * LEVELS_PER_CHAPTER + 1; // start of a chapter stays its start
    else newUnlocked = mapLevel40to50(oldUnlocked);
    // Every previously beaten chapter boss stays beaten and keeps the next chapter open.
    for (let ch = 1; ch <= 8; ch++) {
      const oldBoss = ch * 40, newBoss = ch * LEVELS_PER_CHAPTER;
      if (oldUnlocked > oldBoss || (oldStars[oldBoss] ?? 0) > 0) {
        if (!s.stars[newBoss]) s.stars[newBoss] = Math.max(1, oldStars[oldBoss] ?? 1);
        if (newUnlocked <= newBoss) newUnlocked = newBoss + 1;
      }
    }
    s.unlocked = newUnlocked;
    s.lpc = LEVELS_PER_CHAPTER;
  }

  // 2) Hero levels & active 3-hero party (Valka unlocks once Morwenna at level 200 has fallen)
  const hl = Array.isArray(s.heroLevels) ? s.heroLevels.map((n) => (typeof n === "number" && n >= 1 ? Math.floor(n) : 1)) : [];
  while (hl.length < HERO_COUNT) hl.push(1);
  s.heroLevels = hl;
  const p = Array.isArray(s.party) ? s.party.filter((n, i, a) => Number.isInteger(n) && n >= 0 && n < HERO_COUNT && a.indexOf(n) === i) : [];
  const valka = (s.unlocked ?? 1) > 5 * LEVELS_PER_CHAPTER || ((s.stars ?? {})[5 * LEVELS_PER_CHAPTER] ?? 0) > 0;
  const q = valka ? p : p.filter((n) => n !== 3);
  s.party = q.length === 3 ? q : [0, 1, 2];
  if (!Array.isArray(s.relicsClaimed)) s.relicsClaimed = [];

  // 3) Lives defaults
  if (typeof s.lives !== "number" || !Number.isFinite(s.lives)) s.lives = 5;
  s.lives = Math.max(0, Math.min(5, Math.floor(s.lives)));
  if (typeof s.livesAt !== "number" || !Number.isFinite(s.livesAt)) s.livesAt = Date.now();
  if (typeof s.unlimitedLivesUntil !== "number" || !Number.isFinite(s.unlimitedLivesUntil)) s.unlimitedLivesUntil = 0;
  if (typeof s.betaUnlimitedLives !== "boolean") s.betaUnlimitedLives = false;
  return s;
}
function load(): SaveData {
  try { const s = parseSave(localStorage.getItem(KEY)); if (s) return s; } catch { /* private mode */ }
  return freshSave();
}
export const save: SaveData = load();

// ---------- IndexedDB mirror ----------
const DB_NAME = "hexbound", STORE = "kv", IDB_KEY = "save";
interface Mirror { savedAt: number; save: SaveData; economy: string | null; }
function openDb(): Promise<IDBDatabase | null> {
  return new Promise((res) => {
    try {
      if (typeof indexedDB === "undefined") return res(null);
      const rq = indexedDB.open(DB_NAME, 1);
      rq.onupgradeneeded = () => { if (!rq.result.objectStoreNames.contains(STORE)) rq.result.createObjectStore(STORE); };
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => res(null);
      rq.onblocked = () => res(null);
    } catch { res(null); }
  });
}
async function idbGet(): Promise<Mirror | null> {
  const db = await openDb(); if (!db) return null;
  return new Promise((res) => {
    try {
      const tx = db.transaction(STORE, "readonly"), rq = tx.objectStore(STORE).get(IDB_KEY);
      rq.onsuccess = () => res((rq.result as Mirror) ?? null);
      rq.onerror = () => res(null);
    } catch { res(null); }
  });
}
async function idbPut(m: Mirror): Promise<boolean> {
  const db = await openDb(); if (!db) return false;
  return new Promise((res) => {
    try {
      const tx = db.transaction(STORE, "readwrite"); tx.objectStore(STORE).put(m, IDB_KEY);
      tx.oncomplete = () => res(true);
      tx.onerror = () => res(false);
      tx.onabort = () => res(false);
    } catch { res(false); }
  });
}
const lsGet = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k: string, v: string) => { try { localStorage.setItem(k, v); return true; } catch { return false; } };

/** Diagnostics for tests: which copy was used at startup. */
export const saveStatus = { source: "localStorage" as "localStorage" | "indexedDB" | "fresh", persisted: null as boolean | null, mirrored: false, ready: false };

// Beta previews are a temporary sandbox. The real save is restored when the player leaves the level.
let previewState: { original: SaveData; items: Map<string, string> } | null = null;
const PREVIEW_PREFS = ["sfx", "music", "shake", "musicVol", "sfxVol", "betaUnlimitedLives"] as const;
/** Map chapter currently being previewed; never written into the real save. */
export const betaMap = { chapter: null as number | null };

export function beginPreviewSave() {
  endPreviewSave();
  previewState = { original: JSON.parse(JSON.stringify(save)), items: new Map() };
}
export function endPreviewSave() {
  if (!previewState) return;
  const original = previewState.original;
  for (const k of PREVIEW_PREFS) (original as any)[k] = save[k];
  previewState = null;
  for (const k of Object.keys(save)) delete (save as any)[k];
  Object.assign(save, original);
}
export function previewItem(k: string): string | null {
  return previewState?.items.has(k) ? previewState.items.get(k)! : lsGet(k);
}
export function writePreviewItem(k: string, v: string): boolean {
  if (!previewState) return false;
  previewState.items.set(k, v);
  return true;
}
function persistentSave(): SaveData { return previewState ? previewState.original : save; }

let chain: Promise<unknown> = Promise.resolve();
function mirrorNow() {
  const current = persistentSave();
  const m: Mirror = { savedAt: current.savedAt ?? 0, save: JSON.parse(JSON.stringify(current)), economy: lsGet(ECON_KEY) };
  chain = chain.then(() => idbPut(m)).then((ok) => { saveStatus.mirrored = ok; }).catch(() => {});
  return chain;
}

export function persist() {
  if (previewState) {
    // Settings remain real user choices; everything earned or spent in a preview is discarded.
    const original = previewState.original;
    let changed = false;
    for (const k of PREVIEW_PREFS) if (original[k] !== save[k]) { (original as any)[k] = save[k]; changed = true; }
    if (changed) {
      original.savedAt = Date.now();
      lsSet(KEY, JSON.stringify(original));
      if (saveStatus.ready) void mirrorNow();
    }
    return;
  }
  save.savedAt = Date.now();
  lsSet(KEY, JSON.stringify(save));
  // mirror once startup reconciliation is done, so an early write can't clobber a newer IndexedDB copy
  if (saveStatus.ready) void mirrorNow();
}

/** Write the save now (localStorage + IndexedDB mirror) and resolve once the mirror write has finished. */
export function flushSave(): Promise<unknown> { persist(); return chain; }

/** Ask the browser to keep our storage (iOS may otherwise evict it). Safe to call repeatedly. */
export async function requestPersistentStorage() {
  try {
    if (typeof navigator !== "undefined" && navigator.storage && typeof navigator.storage.persist === "function") {
      if (typeof navigator.storage.persisted === "function" && (await navigator.storage.persisted())) saveStatus.persisted = true;
      else saveStatus.persisted = await navigator.storage.persist();
    }
  } catch { /* unsupported */ }
  return saveStatus.persisted;
}

function adopt(s: SaveData) {
  for (const k of Object.keys(save)) delete (save as any)[k];
  Object.assign(save, freshSave(), s);
  migrate(save);
}

/** Reconcile localStorage and the IndexedDB mirror. Call once at startup, before anything writes the save. */
export async function initStorage(): Promise<void> {
  void requestPersistentStorage();
  try {
    // if IndexedDB is slow and startup stopped waiting, don't reconcile late (a newer write may have happened)
    const idb = await Promise.race([idbGet(), new Promise<undefined>((r) => setTimeout(() => r(undefined), 2500))]);
    if (idb === undefined || saveStatus.ready) { saveStatus.ready = true; return; }
    const lsRaw = lsGet(KEY);
    const ls = parseSave(lsRaw);
    const idbSave = idb && idb.save && typeof idb.save === "object" ? { ...freshSave(), ...idb.save, lpc: idb.save.lpc } : null;
    const lsT = ls ? (ls.savedAt ?? 0) : -1;
    const idbT = idbSave ? (idb!.savedAt ?? idbSave.savedAt ?? 0) : -1;
    if (idbSave && idbT > lsT) {
      // IndexedDB is newer (e.g. localStorage was cleared or evicted): restore it
      adopt(idbSave);
      lsSet(KEY, JSON.stringify(save));
      if (idb!.economy != null && lsGet(ECON_KEY) == null) lsSet(ECON_KEY, idb!.economy);
      saveStatus.source = "indexedDB";
    } else {
      if (ls) { adopt(ls); saveStatus.source = "localStorage"; } else saveStatus.source = "fresh";
      // repair / create the mirror from localStorage (also migrates old saves that have no savedAt)
      if (ls && (!idbSave || idbT < lsT || idb!.economy !== lsGet(ECON_KEY))) await idbPut({ savedAt: lsT, save: JSON.parse(JSON.stringify(save)), economy: lsGet(ECON_KEY) });
    }
  } catch { /* keep whatever loaded synchronously */ }
  saveStatus.ready = true;
  if (save.savedAt) void mirrorNow();
}

/** Mirror the economy store too (called by economy.ts after it writes). */
export function mirrorEconomy() { if (saveStatus.ready) void mirrorNow(); }

// ---------- Backup codes ----------
const PREFIX = "HEXBOUND1:";
function b64encode(s: string) { const bytes = new TextEncoder().encode(s); let bin = ""; for (const b of bytes) bin += String.fromCharCode(b); return btoa(bin); }
function b64decode(s: string) { const bin = atob(s); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); return new TextDecoder().decode(bytes); }

export function exportSaveCode(): string {
  const payload = { app: "hexbound", format: 1, exportedAt: Date.now(), save: JSON.parse(JSON.stringify(persistentSave())), economy: (() => { try { return JSON.parse(lsGet(ECON_KEY) || "null"); } catch { return null; } })() };
  return PREFIX + b64encode(JSON.stringify(payload));
}

export interface RestoreData { save: SaveData; economy: unknown | null; }
const isObj = (x: unknown): x is Record<string, any> => !!x && typeof x === "object" && !Array.isArray(x);
const isNumMap = (x: unknown) => isObj(x) && Object.values(x).every((v) => typeof v === "number" && isFinite(v));
/** Decode and validate a backup code. Returns the data or an error message. */
export function parseSaveCode(code: string): { ok: true; data: RestoreData } | { ok: false; error: string } {
  let s = (code || "").replace(/\s+/g, "");
  if (!s) return { ok: false, error: "Paste a backup code first." };
  if (s.toUpperCase().startsWith(PREFIX)) s = s.slice(PREFIX.length);
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  let j: any;
  try { j = JSON.parse(b64decode(s)); } catch { return { ok: false, error: "That doesn't look like a Hexbound backup code." }; }
  // accept the wrapped backup format, or a raw save copied from localStorage
  const raw = isObj(j) && isObj(j.save) ? j.save : j;
  const economy = isObj(j) && isObj(j.save) ? (j.economy ?? null) : null;
  if (isObj(j) && isObj(j.save) && j.app !== undefined && j.app !== "hexbound") return { ok: false, error: "That backup is from a different game." };
  if (!isObj(raw)) return { ok: false, error: "That doesn't look like a Hexbound backup code." };
  if (raw.v !== undefined && raw.v !== 1) return { ok: false, error: "That backup was made by a newer version of Hexbound." };
  if (typeof raw.unlocked !== "number" || !isFinite(raw.unlocked) || raw.unlocked < 1) return { ok: false, error: "The backup is missing progress data." };
  if (raw.stars !== undefined && !isNumMap(raw.stars)) return { ok: false, error: "The backup's level data is damaged." };
  if (raw.best !== undefined && !isNumMap(raw.best)) return { ok: false, error: "The backup's level data is damaged." };
  if (raw.heroLevels !== undefined && !(Array.isArray(raw.heroLevels) && raw.heroLevels.every((n: unknown) => typeof n === "number"))) return { ok: false, error: "The backup's hero data is damaged." };
  const clean: SaveData = migrate({ ...freshSave(), ...raw, v: 1, lpc: raw.lpc });
  clean.unlocked = Math.floor(clean.unlocked);
  return { ok: true, data: { save: clean, economy: isObj(economy) ? economy : null } };
}

/** Overwrite current progress with a validated backup, in both stores. Caller reloads the game afterwards. */
export async function applyRestore(d: RestoreData) {
  previewState = null; // an explicit restore replaces the real save and reloads the game
  adopt(d.save);
  save.savedAt = Date.now();
  lsSet(KEY, JSON.stringify(save));
  if (d.economy) lsSet(ECON_KEY, JSON.stringify(d.economy));
  saveStatus.ready = true;
  await idbPut({ savedAt: save.savedAt, save: JSON.parse(JSON.stringify(save)), economy: lsGet(ECON_KEY) });
}

export function recordWin(id: number, stars: number, score: number, total: number) {
  if (previewState) return;
  save.stars[id] = Math.max(save.stars[id] ?? 0, stars);
  save.best[id] = Math.max(save.best[id] ?? 0, score);
  save.unlocked = Math.min(total, Math.max(save.unlocked, id + 1));
  persist();
}
export function totalStars() { return Object.values(save.stars).reduce((a, b) => a + b, 0); }

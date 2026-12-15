// Local progress. Small and versioned so it can later sync to a cloud save (Game Center / account).
// v0.6.2: every save is written to localStorage AND mirrored to IndexedDB. On startup both copies are read and the
// newer one (by savedAt) wins; the other copy is repaired. Old saves without savedAt still load unchanged.
export interface SaveData {
  v: 1; stars: Record<number, number>; best: Record<number, number>; unlocked: number;
  sfx: boolean; music: boolean; seenTutorials: string[];
  shake: "off" | "low" | "full"; musicVol: number; sfxVol: number; gold: number; xp: number; heroLevels: number[]; chests: string[]; daily: { date: string; done: boolean }; chapter: number; starter: boolean;
  savedAt?: number;
  /** v0.8: hero indices in the active party (3 of the unlocked heroes) */
  party?: number[];
  /** v0.8: relics whose one-time gold has been collected */
  relicsClaimed?: string[];
}
const KEY = "hexbound.save.v1";
const ECON_KEY = "hexbound.economy.v1"; // booster inventory lives beside the save; backed up with it
function freshSave(): SaveData {
  const reduced = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  return { shake: reduced ? "off" : "low", musicVol: 0.8, sfxVol: 1, v: 1, stars: {}, best: {}, unlocked: 1, sfx: true, music: true, seenTutorials: [], gold: 0, xp: 0, heroLevels: [1, 1, 1, 1], party: [0, 1, 2], relicsClaimed: [], chests: [], daily: { date: "", done: false }, chapter: 1, starter: false };
}
function parseSave(raw: string | null): SaveData | null {
  if (!raw) return null;
  try { const j = JSON.parse(raw); if (!j || typeof j !== "object" || Array.isArray(j)) return null; return migrate({ ...freshSave(), ...j }); } catch { return null; }
}
/** v0.8 save migration: 4 hero levels, a valid 3-hero party, relic claims. Old saves load unchanged otherwise. */
export const HERO_COUNT = 4;
export function migrate(s: SaveData): SaveData {
  const hl = Array.isArray(s.heroLevels) ? s.heroLevels.map((n) => (typeof n === "number" && n >= 1 ? Math.floor(n) : 1)) : [];
  while (hl.length < HERO_COUNT) hl.push(1);
  s.heroLevels = hl;
  const p = Array.isArray(s.party) ? s.party.filter((n, i, a) => Number.isInteger(n) && n >= 0 && n < HERO_COUNT && a.indexOf(n) === i) : [];
  // Valka (hero 3) only joins once Morwenna (level 105) has fallen
  const valka = (s.unlocked ?? 1) > 105 || ((s.stars ?? {})[105] ?? 0) > 0;
  const q = valka ? p : p.filter((n) => n !== 3);
  s.party = q.length === 3 ? q : [0, 1, 2];
  if (!Array.isArray(s.relicsClaimed)) s.relicsClaimed = [];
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

let chain: Promise<unknown> = Promise.resolve();
function mirrorNow() {
  const m: Mirror = { savedAt: save.savedAt ?? 0, save: JSON.parse(JSON.stringify(save)), economy: lsGet(ECON_KEY) };
  chain = chain.then(() => idbPut(m)).then((ok) => { saveStatus.mirrored = ok; }).catch(() => {});
  return chain;
}

export function persist() {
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
    const idbSave = idb && idb.save && typeof idb.save === "object" ? { ...freshSave(), ...idb.save } : null;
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
  const payload = { app: "hexbound", format: 1, exportedAt: Date.now(), save: JSON.parse(JSON.stringify(save)), economy: (() => { try { return JSON.parse(lsGet(ECON_KEY) || "null"); } catch { return null; } })() };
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
  const clean: SaveData = migrate({ ...freshSave(), ...raw, v: 1 });
  clean.unlocked = Math.floor(clean.unlocked);
  return { ok: true, data: { save: clean, economy: isObj(economy) ? economy : null } };
}

/** Overwrite current progress with a validated backup, in both stores. Caller reloads the game afterwards. */
export async function applyRestore(d: RestoreData) {
  adopt(d.save);
  save.savedAt = Date.now();
  lsSet(KEY, JSON.stringify(save));
  if (d.economy) lsSet(ECON_KEY, JSON.stringify(d.economy));
  saveStatus.ready = true;
  await idbPut({ savedAt: save.savedAt, save: JSON.parse(JSON.stringify(save)), economy: lsGet(ECON_KEY) });
}

export function recordWin(id: number, stars: number, score: number, total: number) {
  save.stars[id] = Math.max(save.stars[id] ?? 0, stars);
  save.best[id] = Math.max(save.best[id] ?? 0, score);
  save.unlocked = Math.min(total, Math.max(save.unlocked, id + 1));
  persist();
}
export function totalStars() { return Object.values(save.stars).reduce((a, b) => a + b, 0); }

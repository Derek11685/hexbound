export const COLORS = ["ruby", "sapphire", "amethyst", "emerald", "gold", "pearl"] as const;
export type ColorName = (typeof COLORS)[number];
export const COLOR_ELEMENT = ["Fire", "Frost", "Arcane", "Nature", "Lightning", "Light"] as const;

export enum Special { None = 0, Line = 1, Bomb = 2, Prism = 3 }

/** v0.8: gem flavours - golden (bonus gold), lantern (collect goal), mimic (changes colour every move). */
export type GemKind = "golden" | "lantern" | "mimic";
export interface Gem { id: number; color: number; special: Special; axis: number; timer?: number; kind?: GemKind; }

export interface Cell {
  c: number; r: number;
  exists: boolean;
  gem: Gem | null;
  ice: number;   // floor layer under the gem: cleared by matching/blasting on top of it
  stone: number; // blocker occupying the cell (hit points)
  chain: number; // gem is locked in place (cannot swap or fall) until the chain breaks
  corrupt: number; // spreading shadow corruption (blocker)
  portal: number;  // portal pair id (0 = none): gems on paired portals swap after every move
  // ---- v0.7 (chapters 3-5) ----
  web: number;     // spider web over a gem: the gem can't move until a match next to it (or a blast) tears the web
  cocoon: number;  // silk cocoon blocker: pops when matched next to / blasted and drops a bonus special gem
  armor: number;   // armored plate blocker (2 hits from adjacent matches; any special or spell breaks it outright)
  swamp: number;   // swamp water over a gem: the gem is stuck; it spreads each turn unless you clear next to it
  rotor: number;   // hex rotor hub id (0 = none): the 6 cells around it rotate one step after every move
  // ---- v0.8 (chapter 8) ----
  cloud: number;   // storm cloud over a gem: hides its colour (the gem still swaps and matches); clears when the gem goes or a match lands next to it
}

export type GoalDef =
  | { type: "score"; target: number }
  | { type: "collect"; color: number; count: number }
  | { type: "ice" }
  | { type: "stone" }
  | { type: "chain" }
  | { type: "corrupt" }
  | { type: "web" }
  | { type: "cocoon" }
  | { type: "armor" }
  | { type: "swamp" }
  | { type: "cloud" }
  | { type: "lantern"; count: number }
  | { type: "golden"; count: number }
  | { type: "boss" };

export type BossAttackKind = "petrify" | "web" | "armor" | "bombs" | "portals" | "swamp" | "sand" | "clouds" | "coral";
export interface BossPhase {
  /** Phase starts once boss HP falls to this fraction of max (first phase: 1). */
  at: number;
  name: string;
  /** Short line shown with the phase banner. */
  text?: string;
  attackEvery?: number;
  attackCount?: number;
  /** Attacks used in this phase, in order (they cycle). */
  attacks?: BossAttackKind[];
  /** Turns the armor stays open after a special/spell hits (Clockwork Golem). */
  openTurns?: number;
}
export interface BossDef {
  name: string; hp: number; attackEvery: number; attackCount: number; weak?: number; art?: string; icon?: string; roar?: string;
  /** Level background key for the fight. */
  bg?: string;
  /** Default attack (petrify if omitted). */
  attack?: BossAttackKind;
  phases?: BossPhase[];
  /** Armored boss: damage is cut to this fraction unless its plates are open (a special or spell opens them). */
  armored?: number;
  /** Rune-bomb timer used by "bombs" attacks. */
  bombTimer?: number;
}

export interface LevelDef {
  id: number;
  name: string;
  moves: number;
  colors: number;          // how many gem colours are in play (3-5)
  stars: [number, number, number];
  goals: GoalDef[];
  /** Rows of the board, top to bottom. '.' no cell, 'o' cell, 'i'/'I' ice 1/2, 's'/'S' stone 1/2, 'c' chained gem. */
  layout: string[];
  boss?: BossDef;
  tutorial?: string;
  chapter?: number;
  /** v0.9: Royal Match style pacing marker for marquee challenge levels. */
  difficulty?: "hard" | "super";
  /** Minion enemy ids for normal levels, fought in order. */
  enemies?: string[];
  /** Element (colour index) the enemies are weak to. */
  weak?: number;
  /** Portal pairs: [[c,r],[c,r]] */
  portals?: [[number, number], [number, number]][];
  /** Timed rune bombs: a new one appears every N refills; each counts down this many moves. */
  runeBombs?: { every: number; timer: number; max?: number };
  /** Moves lost when a bomb goes off (default 5). */
  bombPenalty?: number;
  /** v0.8: rows whose gems drift one cell along the tide after every move (Sunken Tides). Positive = to the right. */
  currents?: number[];
  /** v0.8: special gem flavour for this level: chance per refilled gem, how many start on the board, cap on the board at once. */
  gemKind?: { kind: GemKind; chance: number; start: number; max: number };
}

export interface Pos { c: number; r: number; }
export const key = (c: number, r: number) => c * 100 + r;
export const unkey = (k: number): Pos => ({ c: Math.floor(k / 100), r: k % 100 });

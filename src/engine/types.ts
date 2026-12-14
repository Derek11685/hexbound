export const COLORS = ["ruby", "sapphire", "amethyst", "emerald", "gold", "pearl"] as const;
export type ColorName = (typeof COLORS)[number];
export const COLOR_ELEMENT = ["Fire", "Frost", "Arcane", "Nature", "Lightning", "Light"] as const;

export enum Special { None = 0, Line = 1, Bomb = 2, Prism = 3 }

export interface Gem { id: number; color: number; special: Special; axis: number; timer?: number; }

export interface Cell {
  c: number; r: number;
  exists: boolean;
  gem: Gem | null;
  ice: number;   // floor layer under the gem: cleared by matching/blasting on top of it
  stone: number; // blocker occupying the cell (hit points)
  chain: number; // gem is locked in place (cannot swap or fall) until the chain breaks
  corrupt: number; // spreading shadow corruption (blocker)
  portal: number;  // portal pair id (0 = none): gems on paired portals swap after every move
}

export type GoalDef =
  | { type: "score"; target: number }
  | { type: "collect"; color: number; count: number }
  | { type: "ice" }
  | { type: "stone" }
  | { type: "chain" }
  | { type: "corrupt" }
  | { type: "boss" };

export interface BossDef { name: string; hp: number; attackEvery: number; attackCount: number; weak?: number; art?: string; icon?: string; roar?: string; }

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
  /** Minion enemy ids for normal levels, fought in order. */
  enemies?: string[];
  /** Element (colour index) the enemies are weak to. */
  weak?: number;
  /** Portal pairs: [[c,r],[c,r]] */
  portals?: [[number, number], [number, number]][];
  /** Timed rune bombs: a new one appears every N refills; each counts down this many moves. */
  runeBombs?: { every: number; timer: number; max?: number };
}

export interface Pos { c: number; r: number; }
export const key = (c: number, r: number) => c * 100 + r;
export const unkey = (k: number): Pos => ({ c: Math.floor(k / 100), r: k % 100 });

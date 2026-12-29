// v0.8: boss relics - every boss drops one on its first defeat. Each gives the whole party a small permanent bonus
// and a one-time gold reward. Relics are derived from progress, so saves from before v0.8 own them retroactively.
import { save, persist } from "./save";
import { LEVELS_PER_CHAPTER } from "./levels";
import type { PartyMods } from "../engine/game";

export interface Relic { id: string; boss: number; bossName: string; name: string; icon: string; bonus: string; }
export const RELICS: Relic[] = [
  { id: "dragon", boss: 1 * LEVELS_PER_CHAPTER, bossName: "Shadow Dragon", name: "Dragonscale Amulet", icon: "relic_dragon", bonus: "+10% gold from every level" },
  { id: "wyrm", boss: 2 * LEVELS_PER_CHAPTER, bossName: "Frost Wyrm", name: "Wyrm Fang", icon: "relic_wyrm", bonus: "Heroes start every level 10% charged" },
  { id: "widow", boss: 3 * LEVELS_PER_CHAPTER, bossName: "Widow of the Webwood", name: "Widow's Silk Spool", icon: "relic_widow", bonus: "+1 move in every boss fight" },
  { id: "golem", boss: 4 * LEVELS_PER_CHAPTER, bossName: "Clockwork Golem", name: "Golem Heart", icon: "relic_golem", bonus: "Hero spells deal 10% more damage" },
  { id: "witch", boss: 5 * LEVELS_PER_CHAPTER, bossName: "Morwenna", name: "Bog Witch's Orb", icon: "relic_witch", bonus: "+10% XP from every level" },
  { id: "sphinx", boss: 6 * LEVELS_PER_CHAPTER, bossName: "Sand Sphinx", name: "Sphinx Ankh", icon: "relic_sphinx", bonus: "Golden gems are worth double gold" },
  { id: "kraken", boss: 7 * LEVELS_PER_CHAPTER, bossName: "Kraken Queen", name: "Pearl Crown", icon: "relic_kraken", bonus: "Heroes charge 5% faster" },
  { id: "lich", boss: 8 * LEVELS_PER_CHAPTER, bossName: "Storm Lich", name: "Storm Crown", icon: "relic_lich", bonus: "+1 move in every level" },
];
export const RELIC_GOLD = 250;
export function relicOwned(r: Relic) { return save.unlocked > r.boss || (save.stars[r.boss] ?? 0) > 0; }
export function relicByBoss(id: number) { return RELICS.find((r) => r.boss === id); }
export function ownedRelics() { return RELICS.filter(relicOwned); }
const has = (id: string) => { const r = RELICS.find((x) => x.id === id); return !!r && relicOwned(r); };
/** Relics whose one-time gold hasn't been collected yet (bosses beaten before v0.8, or just now). */
export function unclaimedRelics() { return ownedRelics().filter((r) => !(save.relicsClaimed ?? []).includes(r.id)); }
export function claimRelic(id: string): number {
  const r = RELICS.find((x) => x.id === id);
  if (!r || !relicOwned(r) || (save.relicsClaimed ?? []).includes(id)) return 0;
  save.relicsClaimed = [...(save.relicsClaimed ?? []), id]; save.gold += RELIC_GOLD; persist();
  return RELIC_GOLD;
}
export const relicMods = {
  goldMul: () => (has("dragon") ? 1.1 : 1),
  xpMul: () => (has("witch") ? 1.1 : 1),
  goldenGold: () => (has("sphinx") ? 10 : 5),
  extraMoves: (boss: boolean) => (has("lich") ? 1 : 0) + (boss && has("widow") ? 1 : 0),
  party: (): PartyMods => ({ chargeStart: has("wyrm") ? 0.1 : 0, chargeMul: has("kraken") ? 0.05 : 0, spellDamage: has("golem") ? 0.1 : 0 }),
};


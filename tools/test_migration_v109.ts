import assert from "node:assert/strict";
import { migrate, SaveData } from "../src/meta/save";
import { mapLevel40to50, local40to50, NEW_LOCALS_50 } from "../src/meta/levels";

function base(extra: Partial<SaveData> = {}): SaveData {
  return { v: 1, stars: {}, best: {}, unlocked: 1, sfx: true, music: true, seenTutorials: [], shake: "low", musicVol: 0.8, sfxVol: 1,
    gold: 0, xp: 0, heroLevels: [1, 1, 1, 1], party: [0, 1, 2], relicsClaimed: [], chests: [], daily: { date: "", done: false },
    chapter: 1, starter: true, ...extra } as SaveData;
}
const sum = (o: Record<number, number>) => Object.values(o).reduce((a, b) => a + b, 0);

// mapping sanity
for (let ch = 1; ch <= 8; ch++) assert.equal(mapLevel40to50(ch * 40), ch * 50, "boss ch" + ch);
const seen = new Set<number>();
for (let i = 1; i <= 320; i++) { const m = mapLevel40to50(i); assert(!seen.has(m)); seen.add(m); assert(!NEW_LOCALS_50.includes(((m - 1) % 50) + 1) || (i % 40 === 0)); }
assert.equal(local40to50(1), 1); assert.equal(local40to50(40), 50);
console.log("PASS mapping: bosses 40..320 -> 50..400, injective");

// 40-lpc mid-game save: Ch5 boss beaten (old unlocked 201), Valka in party, chests, relics
const mid = base({ lpc: 40, unlocked: 201, gold: 1811, xp: 4200, heroLevels: [5, 5, 4, 3], party: [0, 1, 3], relicsClaimed: ["dragon", "wyrm", "widow", "golem", "witch"], chests: ["c1a", "c1b", "c2a"], chapter: 6 });
for (let i = 1; i <= 200; i++) { mid.stars[i] = (i % 3) + 1; mid.best[i] = 1000 + i; }
const midStars = sum(mid.stars);
const m1 = migrate(JSON.parse(JSON.stringify(mid)));
assert.equal(m1.lpc, 50);
assert.equal(m1.unlocked, 251, "start of Ch6 stays start of Ch6 (251)");
assert.equal(sum(m1.stars), midStars, "stars preserved");
for (let i = 1; i <= 200; i++) { assert.equal(m1.stars[mapLevel40to50(i)], mid.stars[i]); assert.equal(m1.best[mapLevel40to50(i)], mid.best[i]); }
for (const b of [50, 100, 150, 200, 250]) assert(m1.stars[b] > 0, "boss " + b + " beaten");
assert.deepEqual(m1.party, [0, 1, 3]); assert.deepEqual(m1.chests, mid.chests); assert.deepEqual(m1.relicsClaimed, mid.relicsClaimed);
assert.equal(m1.gold, 1811);
const snap = JSON.stringify(m1);
assert.equal(JSON.stringify(migrate(JSON.parse(snap))), snap, "idempotent");
console.log("PASS 40->50 mid-game: unlocked 201 -> 251, stars/bests follow levels, bosses/Valka/chests/relics kept, idempotent");

// mid-chapter: old unlocked 95 (Ch3 local 15) -> same level's new slot
const mc = base({ lpc: 40, unlocked: 95 });
for (let i = 1; i <= 94; i++) mc.stars[i] = 2;
const m2 = migrate(mc);
assert.equal(m2.unlocked, mapLevel40to50(95));
assert(m2.unlocked > 95 - 1);
console.log("PASS mid-chapter: unlocked 95 -> " + m2.unlocked);

// at a boss not yet beaten: old unlocked 160 (Ch4 boss)
const ab = base({ lpc: 40, unlocked: 160 });
for (let i = 1; i <= 159; i++) ab.stars[i] = 1;
const m3 = migrate(ab);
assert.equal(m3.unlocked, 200, "player standing at Ch4 boss stays at the Ch4 boss");
console.log("PASS at boss: unlocked 160 -> 200");

// all beaten
const all = base({ lpc: 40, unlocked: 321 });
for (let i = 1; i <= 320; i++) all.stars[i] = 3;
const m4 = migrate(all);
assert.equal(m4.unlocked, 401); assert.equal(m4.stars[400], 3); assert.equal(sum(m4.stars), 960);
console.log("PASS all beaten: 321 -> 401");

// 21-lpc save (no lpc): Ch5 beaten at old 106 -> 40 layout 201 -> 50 layout 251
const old = base({ unlocked: 106, gold: 1811, party: [0, 1, 3], relicsClaimed: ["dragon", "witch"] });
for (const b of [21, 42, 63, 84, 105]) old.stars[b] = 3;
for (let i = 1; i <= 30; i++) if (!old.stars[i]) old.stars[i] = 2;
const oldStars = sum(old.stars);
const m5 = migrate(JSON.parse(JSON.stringify(old)));
assert.equal(m5.lpc, 50);
assert.equal(m5.unlocked, 251, "21 -> 40 -> 50: Ch6 start");
assert.equal(sum(m5.stars), oldStars);
for (const b of [50, 100, 150, 200, 250]) assert.equal(m5.stars[b], 3, "boss " + b);
assert.deepEqual(m5.party, [0, 1, 3]);
assert.equal(JSON.stringify(migrate(JSON.parse(JSON.stringify(m5)))), JSON.stringify(m5));
console.log("PASS 21->40->50: unlocked 106 -> 251, bosses kept, stars " + oldStars);

// fresh save untouched
const f = migrate(base({ lpc: 50 }));
assert.equal(f.unlocked, 1);
console.log("ALL 50-LEVEL MIGRATION TESTS PASSED");

import assert from "node:assert/strict";
import { migrate, mapOldLevelId, SaveData } from "../src/meta/save";

function makeBase(): SaveData {
  return {
    v: 1, stars: {}, best: {}, unlocked: 1, sfx: true, music: true, seenTutorials: [],
    shake: "low", musicVol: 0.8, sfxVol: 1, gold: 0, xp: 0, heroLevels: [1, 1, 1, 1],
    party: [0, 1, 2], relicsClaimed: [], chests: [], daily: { date: "", done: false },
    chapter: 1, starter: true,
  };
}

// Test 1: Injectivity of mapOldLevelId over 1..168
const mapped = new Set<number>();
for (let i = 1; i <= 168; i++) {
  const m = mapOldLevelId(i);
  assert(!mapped.has(m), `Collision at oldId=${i} -> ${m}`);
  assert(m >= 1 && m <= 320, `Out of range at oldId=${i} -> ${m}`);
  mapped.add(m);
}
// Verify every boss maps to ch*40
for (let ch = 1; ch <= 8; ch++) {
  assert.equal(mapOldLevelId(ch * 21), ch * 40, `Boss of Ch${ch}`);
}
console.log("PASS 1: mapOldLevelId is strictly injective and maps all 8 bosses to 40..320");

// Test 2: Derek's mid-game save (Ch5 beaten, 83 stars, 1811 gold, Valka unlocked & in party)
const derekSave = makeBase();
derekSave.unlocked = 106; // Ch5 beaten, at start of Ch6
derekSave.gold = 1811;
derekSave.xp = 4200;
derekSave.heroLevels = [5, 5, 4, 3];
derekSave.party = [0, 1, 3]; // Valka active!
derekSave.relicsClaimed = ["dragon", "wyrm", "widow", "golem", "witch"];
derekSave.chapter = 6;
// Give 83 stars across Ch1..Ch5 including all 5 bosses (21, 42, 63, 84, 105)
let starsAdded = 0;
const bosses = [21, 42, 63, 84, 105];
for (const b of bosses) { derekSave.stars[b] = 3; derekSave.best[b] = 95000; starsAdded += 3; } // 15 stars
for (let id = 1; id <= 36; id++) {
  if (derekSave.stars[id]) continue;
  const s = starsAdded + 2 <= 83 ? 2 : 1;
  derekSave.stars[id] = s;
  derekSave.best[id] = 25000;
  starsAdded += s;
  if (starsAdded >= 83) break;
}
assert.equal(Object.values(derekSave.stars).reduce((a, b) => a + b, 0), 83);

const migrated = migrate(derekSave);
assert.equal(migrated.lpc, 40);
assert.equal(migrated.gold, 1811, "Gold preserved");
assert.equal(migrated.xp, 4200, "XP preserved");
assert.equal(migrated.unlocked, 201, "Ch5 beaten -> starts cleanly at Ch6 L1 (201)");
assert.deepEqual(migrated.party, [0, 1, 3], "Valka stays unlocked and in active party");
assert.deepEqual(migrated.heroLevels, [5, 5, 4, 3], "Hero levels preserved");
assert.deepEqual(migrated.relicsClaimed, ["dragon", "wyrm", "widow", "golem", "witch"], "Relics preserved");
const totalNewStars = Object.values(migrated.stars).reduce((a, b) => a + b, 0);
assert.equal(totalNewStars, 83, "Exact 83 stars preserved with zero loss");
for (const b of [40, 80, 120, 160, 200]) {
  assert.equal(migrated.stars[b], 3, `New boss L${b} preserved`);
}
console.log("PASS 2: Mid-game save (Ch5 beaten, 83 stars, 1811 gold, Valka active) migrated losslessly -> unlocked=201");

// Test 3: Idempotency (migrating again changes nothing)
const snap = JSON.stringify(migrated);
const migratedAgain = migrate(JSON.parse(snap));
assert.equal(JSON.stringify(migratedAgain), snap, "Migration is idempotent");
console.log("PASS 3: Migration is 100% idempotent");

// Test 4: All-beaten v0.8 save (unlocked=169) -> unlocked=321
const maxSave = makeBase();
maxSave.unlocked = 169;
maxSave.stars[168] = 3;
const maxMig = migrate(maxSave);
assert.equal(maxMig.unlocked, 321);
assert.equal(maxMig.stars[320], 3);
console.log("PASS 4: All-beaten save (169) migrated cleanly -> 321");

// Test 5: Mid-chapter save (Ch1 L11) -> proportional Ch1 level
const midCh1 = makeBase();
midCh1.unlocked = 11;
midCh1.stars[10] = 2;
const midMig = migrate(midCh1);
assert(midMig.unlocked >= 18 && midMig.unlocked <= 22, `Mid-Ch1 unlocked=${midMig.unlocked}`);
assert.equal(Object.values(midMig.stars).reduce((a, b) => a + b, 0), 2);
console.log(`PASS 5: Mid-Ch1 save (11) migrated cleanly -> unlocked=${midMig.unlocked}`);

console.log("ALL MIGRATION TESTS PASSED!");

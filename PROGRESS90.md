# Hexbound: Arcane Match v0.9.0 Progress (branch: v090-wip)

## Milestone 1: 40 Levels Per Chapter (320 Total) + Safe Save Migration — DONE
- Expanded `src/data/chapter1.json`..`chapter8.json` from 21 to 40 levels each (320 levels total, Ch1: 1–40 .. Ch8: 281–320).
- Bosses at levels 40, 80, 120, 160, 200, 240, 280, 320; Valka Emberheart unlocks at L200 (Morwenna); relics updated to 40..320; 4 star chests per chapter (32 chests, 960 max stars).
- Royal Match pacing: Hard levels (local 10, 19, 25, 34) & Super Hard levels (local 29, 38) marked via `difficulty?: "hard" | "super"`.
- Fixed Ch7/Ch8 12-move floor (128 cramped levels upgraded to engaging 16–28 move budgets); validated all 320 levels against actual `Game`/`Board` engine.
- Implemented lossless, idempotent 21->40 save migration in `src/meta/save.ts` (`mapOldLevelId`, `lpc: 40`) verified by `tools/test_migration_v90.ts`.

## Next
- Milestone 2: Branding ("Hexbound: Arcane Match" v0.9.0) + Full Royal Match Monetization System (StoreService, AdService, Lives, Shop, Arcane Pass, Out-of-Moves modal).
- Milestone 3: Multi-strip tall map engine support & rich chapter ambient animations in MapScene.ts.
- Milestone 4: Full UI & Text Centering Audit across all 5 iPhone sizes + Playwright WebKit screenshot inspection.

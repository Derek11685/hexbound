# Hexbound: Arcane Match v0.9.0 Progress (branch: v090-wip)

## Milestone 1: 40 Levels Per Chapter (320 Total) + Safe Save Migration — DONE
- 320 levels (40/ch, Ch1–Ch8), bosses at 40..320, Hard/Super Hard pacing, 12-move floor fixed, relics & 32 star chests (960 max stars), lossless 21->40 save migration tested.

## Milestone 2: Branding ("Hexbound: Arcane Match" v0.9.0) + Royal Match Monetization — DONE
- Updated Title screen (`HEXBOUND` + ornate `ARCANE MATCH` subtitle + `v0.9.0`), `package.json`, `index.html`, `public/manifest.webmanifest`.
- Created `src/services/store.ts` (`StoreService`: Apple product IDs, Capacitor/StoreKit 2/RevenueCat native adapter, receipt/entitlement persistence, Restore Purchases, PWA sandbox confirmation modal).
- Created `src/services/ads.ts` (`AdService`: optional Rewarded Ads ONLY — NO forced interstitials, AdMob/AppLovin adapter, PWA simulated reward flow).
- Created `src/meta/lives.ts` & `src/ui/livesModal.ts` (5 max lives, 30-min regen timer in Map HUD, 1 life lost on defeat, 0 on win, Gold refill, Rewarded Ad +1 life, 24h Unlimited Lives, Beta Mode toggle in Settings).
- Created `src/ui/shopModal.ts` (Starter Pack $1.99, Chapter Bundles, Gold Packs, Booster Packs for Gold, Restore Purchases).
- Created `src/meta/pass.ts` & `src/ui/passModal.ts` (24-tier Arcane Pass, Free + Premium $4.99 tracks, claimable Gold/Boosters/Unlimited Lives/Chests).
- Wired Out-of-Moves Continue modal in `src/scenes/LevelScene.ts` (+5 Moves for Gold, 1x optional Rewarded Ad for +3 Moves, +5 Moves + Hammer pack, Give Up).

## Milestone 3: Multi-Strip Tall Map Engine & Rich Chapter Ambience — DONE
- `MapScene.ts` supports arbitrary multi-strip tall chapter maps (`parts: 2, 3, 4...` or `strips[]`, each <= 2048px tall under iOS WebGL 4096px limit) with pixel-aligned 1px overlap (zero subpixel gaps) and 1200-point spline sampling for 40 nodes.
- Added chapter-specific ambient map animations (drifting mist/clouds + fireflies, snow, wisps, forge sparks, sand motes, sea bubbles, storm lightning) and Hard/Super Hard node badges.
- Fixed SE "YOUR PARTY" overlap in `PartyScene.ts`.

## Next
- Milestone 4: Full UI & Text Centering Audit across all 5 iPhone sizes (SE, mini, 15/16, Plus, Pro Max), update playtests (`playtest71`, `playtest62b`), capture & inspect ALL Playwright WebKit screenshots in `/workspace/hexbound-shots/v90-ui/`.

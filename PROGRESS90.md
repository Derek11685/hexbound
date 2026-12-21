# Hexbound: Arcane Match — v0.9.0 Progress Log

Branch: `v090-wip` (branched cleanly from `main`; NOT deployed to GitHub Pages; `public/assets/v2/mapw*.webp` untouched for parallel map-art worker)

## Milestone 1 — 40 Levels/Chapter (320 Levels) + Safe Save Migration [DONE]
- Expanded `src/data/chapter1.json` through `src/data/chapter8.json` from 21 to 40 levels each (320 levels total, Ch1: 1–40 … Ch8: 281–320).
- Chapter bosses on levels 40, 80, 120, 160, 200, 240, 280, 320.
- Valka Emberheart unlocks on Ch5 boss (L200); all 8 boss relics updated in `src/meta/relics.ts`.
- Star chests expanded to 4 chests per chapter (32 chests total, 960 max stars) in `src/meta/progression.ts`.
- Royal Match pacing with `difficulty: "hard" | "super"` badges and fixed Ch7/Ch8 12-move floor (every non-boss level has 15+ moves).
- Lossless, idempotent save migration in `src/meta/save.ts` (`lpc: 40`, `mapOldLevelId`) verified by `tools/test_migration_v90.ts` (mid-game Ch5-beaten 83-star 1811-gold save, all-beaten save, idempotency).

## Milestone 2 — Branding + Royal Match Monetization [DONE]
- Branded to **Hexbound: Arcane Match (v0.9.0)** across `TitleScene.ts`, `index.html`, `public/manifest.webmanifest`, `package.json`, and `settings.ts`.
- `src/services/store.ts`: `StoreService` with Apple product IDs (`com.hexbound.arcanematch.*`), Capacitor/StoreKit 2/RevenueCat native adapter interface, receipt/entitlement persistence, Restore Purchases, and PWA sandbox confirmation modal.
- `src/services/ads.ts`: `AdService` with optional Rewarded Ads ONLY (zero forced interstitials), AdMob/AppLovin adapter interface, and PWA simulated reward flow.
- `src/meta/lives.ts` + `src/ui/livesModal.ts`: 5 max lives, 30-min regen timer in Map HUD, refill for Gold, +1 Life via optional Rewarded Ad, Unlimited Lives IAP, and **Beta Mode: Unlimited Lives** toggle in Settings.
- `src/ui/shopModal.ts`: Starter Pack ($1.99 one-time), Chapter Bundles, Gold Packs, Gold Booster Packs, and Restore Purchases button.
- `src/ui/passModal.ts`: 24-tier Arcane Pass with Free + Premium ($4.99) tracks and claimable Gold/Boosters/Unlimited Lives/Chests.
- `src/scenes/LevelScene.ts`: Out-of-Moves Continue modal (+5 Moves for Gold, 1x optional Rewarded Ad for +3 Moves, +5 Moves + Hammer pack, Give Up -1 Life).

## Milestone 3 — Multi-Strip 40-Node Map Engine & Rich Ambience [DONE]
- `MapScene.ts` supports seamless multi-strip tall chapter maps (auto-detects `mapw{N}a/b/c` or explicit `CHAPTER_WORLD[c].strips[]` with 1px overlap so every strip stays <=2048px under iOS WebGL's 4096px texture limit).
- 1200-point spline sampling for smooth 40-node roads; Hard (orange) and Super Hard (crimson) node badges; pulsing current-node aura; dramatic boss aura; animated walking hero marker.
- Rich chapter-specific ambient animations (`addChapterAmbience`: mist/clouds, fireflies, embers, snow, sand-motes, bubbles, lightning flashes).

## Milestone 4 — Full UI & Text Centering Audit + Verification [DONE]
- Fixed iPhone SE "YOUR PARTY" overlap in `PartyScene.ts` and audited/refined centering across `ShopModal`, `PassModal`, `LivesModal`, `Settings`, `ContinueModal`, `HeroesScene`, `TrophyScene`, `MapScene`, and `TitleScene`.
- Ran `tools/shots90.mjs` Playwright WebKit audit across all 5 iPhone sizes (SE 375x667, mini 375x812, 15/16 393x852, Plus 430x932, Pro Max 440x956) in both Safari & Home Screen standalone modes: **0 console/page errors, 0 text-clip/overflow issues**.
- Visually inspected all screenshots in `/workspace/hexbound-shots/v90-ui/` on both iPhone SE and iPhone Pro Max.

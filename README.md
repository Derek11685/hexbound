# Hexbound

A hex-grid match-3 fantasy adventure. Match gems along the three hex axes, charge your party of heroes, and defeat the Shadow Dragon.

**Play:** https://derek11685.github.io/hexbound/ (on iPhone, open it in Safari, then Share → Add to Home Screen to play fullscreen and offline)

## What's in this prototype
- Chapter 1 "Emberwood Vale": 20 levels plus the Shadow Dragon boss, a scrolling world map, stars, and saved progress
- Honeycomb board with matches on all 3 axes, gravity, cascades with combo scoring, no-move reshuffle, and idle hints
- Specials: Line Blaster (4 in a line), Bomb (L/T/Y shape or a 4-gem diamond cluster), Prism (5 in a line), plus special+special combos
- Goals: score, collect a color, shatter ice (1-2 layers), break stone (1-2 hits), break chains, defeat the boss
- Heroes: Sir Aldric (Glacier Cleave), Lumi Foxheart (Chain Lightning), Borin Stonebow (Rootshot Volley)
- Boss fight: HP bar, plus Shadowfire every few turns that turns gems to stone
- Procedural Web Audio SFX and ambient music, haptics where supported, PWA install

## Develop
```
npm install
npm run dev        # local dev server
npm run build      # typecheck + production build to dist/
npm run sim        # headless balance check: bot plays every level
npx tsx tools/tune.ts   # re-tune move limits and star thresholds from the bot
```

## Deploying
Right now the live site is published from the `gh-pages` branch with `npm run deploy` (it builds, then pushes `dist/`).
The GitHub Actions workflow that builds and deploys automatically on every push is ready in `ci/deploy.yml`. To switch to it:
1. Give the GitHub CLI the `workflow` scope: `gh auth refresh -h github.com -s workflow`
2. `mkdir -p .github/workflows && git mv ci/deploy.yml .github/workflows/deploy.yml`, then commit and push
3. In repo Settings → Pages, set Source to "GitHub Actions" (or run `gh api -X POST repos/Derek11685/hexbound/pages -f build_type=workflow`)

## Layout
- `src/engine/`: pure game rules (board, matching, specials, gravity, heroes, boss). No Phaser, so it's shared with the simulator.
- `src/scenes/`: Phaser scenes (Boot, Title, Map, Level)
- `src/ui/`: procedural gem and tile textures, widgets, and the retina view helper
- `src/audio/sfx.ts`: synthesized sound and music
- `src/data/chapter1.json`: level data (layout strings: `o` cell, `.` gap, `i`/`I` ice, `s`/`S` stone, `c` chain)
- `src/meta/economy.ts`: monetization seams (wallet, boosters, store, ads, pass). All disabled, and there's no shop UI.
- `art-src/`: original generated art

## App Store later (Capacitor)
```
npm i @capacitor/core @capacitor/ios && npm i -D @capacitor/cli
npm run build:cap && npx cap add ios && npx cap sync ios && npx cap open ios
```
`build:cap` builds with relative paths for the native bundle. `capacitor.config.json` is already set up.

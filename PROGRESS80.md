# Hexbound v0.8.0 progress (resume here)
Branch: v080-wip (commit WIP after each milestone). Do NOT deploy until all tests pass.

## Done
- Art: art80/ (W1/W6/W7/W8 worlds, panels), public/assets/v2 new assets (mapw1a/b, mapw6-8a/b, bgs, bosses, icons, enemies, relics, tiles, hero_valka)
- Engine: gem kinds golden/lantern/mimic, clouds, currents, sand/coral reskins, boss attacks sand/clouds/coral (board.ts, game.ts, types.ts)
- Data: chapter6/7/8.json (tools/gen_ch678.py), tune targets; tuning ran (/tmp/tune/t*.log)
- Meta: relics.ts, save migrate (party, relicsClaimed, 4 hero levels), progression ch6-8, roads, chests
- Music ch6-8 loops + tracks.json; sfx coin/chime/spell3
- Title Tap-to-begin splash + audio unlock (TitleScene, BootScene listeners)
- textures.ts: canvas silk web (replaces web.webp), arrowhead, coin, lantern, mimicring; BootScene loads new assets (map worlds removed from boot -> to be lazy-loaded in MapScene)

## Next
1. MapScene: lazy-load world tex in preload (parts:2 -> two images), remove glow line, lit/dim dot trail + marker walk lights dots, hide chest labels under header, boss icon stacking, Trophy + Party buttons
2. LevelScene: bossAttack visuals sand/clouds/coral; win(): golden gold, relic claim; levelRewards
3. Scenes: PartyScene (pick 3 of 4), TrophyScene (shelf_bg); HeroesScene 4 heroes; register in main.ts
4. Tests: playtests + size matrix, screenshots -> /workspace/hexbound-shots/v80/
5. Version 0.8.0, merge to main, push, npm run deploy, verify live

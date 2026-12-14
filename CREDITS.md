# Hexbound — Credits & Licenses

## Music
- **Map / title theme (map.m4a), battle theme (battle.m4a), boss theme (boss.m4a)**
  Original score made for Hexbound on Suno (Derek Sutphin, Suno Pro account). Trimmed to seamless loops (2.5 s crossfade) and encoded as AAC 128 kbps.
- **Chapter 2 Frostfang Peaks map theme (ch2_map.m4a, "Hexbound - Frostfang Peaks Map"), battle theme (ch2_battle.m4a, "Hexbound - Frostfang Battle") and Frost Wyrm boss theme (ch2_boss.m4a, "Hexbound - Frost Wyrm Boss")**
  Original score made for Hexbound on Suno (Derek Sutphin, Suno Pro account). Trimmed to seamless loops (2.5 s crossfade) and encoded as AAC 128 kbps.
  Tracks are chosen per chapter in `public/audio/music/tracks.json` (`chapters` -> `map` / `battle` / `boss`); a missing entry falls back to Chapter 1.
  Swap a track by dropping a new .m4a in `public/audio/music/` and changing the filename there.

## Sound effects (public/audio/sfx/*.m4a, re-encoded to AAC, some trimmed / layered / pitched)
- **"100 CC0 SFX"** and **"80 CC0 RPG SFX"** by rubberduck — OpenGameArt.org — **CC0 1.0** (public domain, no attribution required).
  https://opengameart.org/content/100-cc0-sfx · https://opengameart.org/content/80-cc0-rpg-sfx
- **"Magic SFX Sample" (Magic SFX Preview Pack)** by ViRiX — OpenGameArt.org — **CC-BY 3.0**.
  https://opengameart.org/content/magic-sfx-sample · https://creativecommons.org/licenses/by/3.0/
- **"Fantasy Sound Effects Library"** by Little Robot Sound Factory (www.littlerobotsoundfactory.com) — OpenGameArt.org — **CC-BY 3.0**.
  https://opengameart.org/content/fantasy-sound-effects-library · https://creativecommons.org/licenses/by/3.0/
- **"Won!"** by spuispuin — OpenGameArt.org — **CC-BY 4.0** (used as the boss-victory stinger `victory_big`).
  https://opengameart.org/content/won-orchestral-winning-jingle · https://creativecommons.org/licenses/by/4.0/

CC-BY sounds must keep this attribution in the shipped game (an in-game Credits screen or the App Store description works).

## Art
- Gems, boards, frames, heroes, enemies, bosses, backgrounds, icons: generated for Hexbound (AI image generation from the approved concept), cut out and edited for the game.
- Procedural particles / glows / runes: drawn in code (`src/ui/textures.ts`, `LevelScene.buildTablet`).

## Code & fonts
- Phaser 3 — MIT License.
- Cinzel and Cinzel Decorative (via @fontsource) — SIL Open Font License 1.1.

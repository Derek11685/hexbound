# Hexbound — Credits & Licenses

## Music
- **Map / title theme (map.m4a), battle theme (battle.m4a), boss theme (boss.m4a)**
  Original score made for Hexbound on Suno (Derek Sutphin, Suno Pro account). Trimmed to seamless loops (2.5 s crossfade) and encoded as AAC 128 kbps.
- **Chapter 2 Frostfang Peaks map theme (ch2_map.m4a, "Hexbound - Frostfang Peaks Map"), battle theme (ch2_battle.m4a, "Hexbound - Frostfang Battle") and Frost Wyrm boss theme (ch2_boss.m4a, "Hexbound - Frost Wyrm Boss")**
  Original score made for Hexbound on Suno (Derek Sutphin, Suno Pro account). Trimmed to seamless loops (2.5 s crossfade) and encoded as AAC 128 kbps.
- **Chapter 3 Webwood Hollow: map theme (ch3_map.m4a, Suno clip 153a5ad2-9df7-4318-9c34-b2e8dec18561, 45.9s loop), battle theme (ch3_battle.m4a, clip 30fb9213-d450-4f42-844e-a8f115f03fb1, 55.3s loop) and Widow of the Webwood boss theme (ch3_boss.m4a, clip ab7a9481-2eea-48df-9e04-cb1716b2dda8, 76.9s loop)**
  Original score made for Hexbound on Suno (Derek Sutphin, Suno Pro account, "Hexbound" playlist). Trimmed to seamless bar-aligned loops (2.5 s crossfade), loudness-matched to -15.5 LUFS and encoded as AAC 128 kbps.
- **Chapter 4 Clockwork Foundry: map theme (ch4_map.m4a, Suno clip bfa27bea-80a4-4504-b614-9d86a366dc7d, 81.3s loop), battle theme (ch4_battle.m4a, clip d144d048-6f53-4a61-9dda-7c5ae700cf65, 78.1s loop) and Clockwork Golem boss theme (ch4_boss.m4a, clip f39c9680-89a7-4140-824f-233413ac542e, 82.0s loop)**
  Original score made for Hexbound on Suno (Derek Sutphin, Suno Pro account, "Hexbound" playlist). Trimmed to seamless bar-aligned loops (2.5 s crossfade), loudness-matched to -15.5 LUFS and encoded as AAC 128 kbps.
- **Chapter 5 Mirefen Bog: map theme (ch5_map.m4a, Suno clip 8fd7b5cd-4e23-45a0-bc4a-cf001be16eef, 64.3s loop), battle theme (ch5_battle.m4a, clip ce9a3c43-115d-4dd3-9b61-914b679a312d, 51.9s loop) and Morwenna boss theme (ch5_boss.m4a, clip 9e0eb487-7f9f-4f32-b2de-b8c52bab4236, 103.6s loop)**
  Original score made for Hexbound on Suno (Derek Sutphin, Suno Pro account, "Hexbound" playlist). Trimmed to seamless bar-aligned loops (2.5 s crossfade), loudness-matched to -15.5 LUFS and encoded as AAC 128 kbps.
  Tracks are chosen per chapter in `public/audio/music/tracks.json` (`chapters` -> `map` / `battle` / `boss`); a missing entry falls back to Chapter 1.
  Swap a track by dropping a new .m4a in `public/audio/music/` and changing the filename there.

## Sound effects (public/audio/sfx/*.m4a, re-encoded to AAC, some trimmed / layered / pitched)
- **"100 CC0 SFX"** and **"80 CC0 RPG SFX"** by rubberduck — OpenGameArt.org — **CC0 1.0** (public domain, no attribution required).
  https://opengameart.org/content/100-cc0-sfx · https://opengameart.org/content/80-cc0-rpg-sfx
- **"100 CC0 SFX #2"** by rubberduck — OpenGameArt.org — **CC0 1.0**. Layered, pitched and trimmed with the packs above into the v0.7 chapter sounds (web_snap, cocoon_pop, web_spin, roar_widow, gear_clank, rotor_turn, armor_hit, armor_break, steam_hiss, roar_golem, bubble, swamp_spread, bog_boom, roar_witch).
  https://opengameart.org/content/100-cc0-sfx-2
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

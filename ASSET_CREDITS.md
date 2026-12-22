# Samyeolli: Mortuary Ward assets

- Hospital scenes, patient walk sheet, evidence photograph and apparition: generated specifically for this game using OpenAI ImageGen. The sprite sheet contains 8 frames per direction and a transparent background.
- Glass Break: Till Behrend, shared by TinyWorlds under CC0 at https://opengameart.org/content/glass-break . Original WAV is bundled unchanged.
- Wilhelm Scream: CC0 recording from the USC Sunset Editorial collection, available at https://commons.wikimedia.org/wiki/File:Wilhelm_Scream.ogg . Transcoded to MP3 for browser compatibility and played at a lower pitch in the game.
- Ward and tension music: original synthesized compositions produced by scripts/compose_audio.py. Interaction and footstep cues are synthesized at runtime.

No external asset server is required during gameplay. Recorded sound effects are routed through the independent effects volume control.

- `ward-presence.png`: original generated hospital presence, OpenAI image generation, 2026-12-21. Prototype encounter character.

- `ward-materials.png`: original generated 2×2 hospital material atlas, OpenAI image generation, 2026-12-21.
- `vendor/three.module.js`: Three.js 0.188.0, MIT; full license in `vendor/THREE-LICENSE.txt`.

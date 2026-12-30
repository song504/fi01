# Samyeolli: Mortuary Ward assets

- Hospital scenes, patient walk sheet, evidence photograph and apparition: generated specifically for this game using OpenAI ImageGen. The sprite sheet contains 8 frames per direction and a transparent background.
- Glass Break: Till Behrend, shared by TinyWorlds under CC0 at https://opengameart.org/content/glass-break . Original WAV is bundled unchanged.
- Wilhelm Scream: CC0 recording from the USC Sunset Editorial collection, available at https://commons.wikimedia.org/wiki/File:Wilhelm_Scream.ogg . Transcoded to MP3 for browser compatibility and played at a lower pitch in the game.
- Ward and tension music: original synthesized compositions produced by scripts/compose_audio.py. Interaction and footstep cues are synthesized at runtime.

No external asset server is required during gameplay. Recorded sound effects are routed through the independent effects volume control.

- `ward-presence.png`: original generated hospital presence, OpenAI image generation, 2026-12-21. Prototype encounter character.

- `ward-materials.png`: original generated 2×2 hospital material atlas, OpenAI image generation, 2026-12-21.
- `vendor/three.module.js`: Three.js 0.188.0, MIT; full license in `vendor/THREE-LICENSE.txt`.

## Authored 3D upgrade

- `assets/models/hospital-bed*.glb`, `bedside-cabinet*.glb`, `medical-cart*.glb`, `curtain*.glb`: original Blender models made for this project, including embedded original surface textures. Full and reduced polygon versions are bundled. No third-party model downloads are used.
- `assets/models/ward-presence*.glb`: original rigged patient-like presence with original Idle and Walk animations and embedded baked textures. This replaces the earlier billboard during corridor patrols. It is a prologue presence, not a finalized 4F–1F guardian design.
- `assets/materials/`: original tileable procedural Blender bakes (base color, tangent-space normal, roughness, and floor AO). These are authored materials, not photographed/scanned PBR assets. The manifest records real-world repeat sizes. Sources are under `tools/assets/` in the original project.
- Earlier generated hospital scene images and character sheets remain bundled for menus, investigations, or legacy presentation; they are not the primary first-person room geometry.
- `assets/models/wheelchair*.glb`: original model authored and visually reviewed in Higgsfield 3D Jutsu, project `d1466d59-e54e-4330-b485-081671863489`, revision 2 (2026-12-28). Includes tubular frame, 48 rear-wheel spokes, hand rims, caster forks, brakes and a sagging vinyl seat. Built with Python geometry and plain PBR materials, without paid AI generation. Exported to this game with three material groups and a reduced polygon version. Creation scripts and export helper are in `tools/assets/`.

## Environmental detail and lighting

- `ward-details.js`: original deterministic Canvas textures for plaster, fine-grained 2K floor tiles, acoustic ceiling panels, wear, structural occlusion and a fictional hospital chart; original radiator, wall-panel and bedside-lamp geometry. No scanned textures or third-party images are used for this pass.
- The bundled Three.js postprocessing classes (EffectComposer, RenderPass, UnrealBloomPass, OutputPass and FXAAPass) remain covered by the bundled Three.js MIT license. These effects run only in the accelerated high-quality renderer.

## Stairwell and evidence handset

- `stairwell.js`: original metre-scale switchback stair geometry, railings, landings, service risers and lighting. The smooth walking-height field is in `firstperson-model.mjs`; no purchased environment pack was used.
- `assets/models/evidence-phone*.glb`: original fictional handset authored in free Higgsfield 3D Jutsu, project `0aae9c30-2b14-48ed-9d15-6a97221bdc20`, final revision 3. Visually checked with front, side and rear renders. Includes manufactured bevels, dual rear cameras, speaker grille, side buttons, USB opening, antenna breaks, hairline glass fractures and wear. 11,866 / 3,996 triangles, nine material batches. No reference photograph, branded model or paid AI generation was used.
- `phone-inspection.js`: original interactive object viewer and dynamic Korean phone display. Handset source and export scripts are `tools/assets/phone-higgsfield.py`, `phone-detail-higgsfield.py` and `prepare_phone.py` in the original project.
- `ward-details.js` additionally supplies an original procedural painted-steel door texture; latch and edge wear are authored for this game.

# Backhand Zone

A pre-match primer for the one-handed backhand: an animated 3D model (Three.js), the six fundamentals, a grip diagram, an off-day fixer, and a short guided "get in the zone" routine.

```bash
npm install
npm run dev      # http://localhost:5173 (also reachable from your phone on the same Wi-Fi)
npm run build    # static site in dist/, can be deployed anywhere
```

- `src/pose.js`: keyframed stroke (world-space joint targets with IK). Tweak the poses here.
- `src/scene.js`: Three.js scene, racket, court, ball, racket-path trail.
- `src/player.js`: loads the Blender-made player (`public/models/player.glb`) and drives its skeleton from `pose.js` (trunk frames, 2-bone IK arms and legs, the right hand locked to the racket grip).
- `src/content.js`: all the teaching text (fundamentals, fixes, cues).
- `src/main.js`: UI, playback and the zone routine.

Debug shortcut: `?t=1.2&view=behind` freezes the model at a given time and camera.

## The player model

`assets/src/player.blend` is the source (Blender 5.3 + the MPFB add-on, CC0 MakeHuman assets, textures packed). `assets/src/garments.py` builds the shirt, shorts, wristband and cap from the body mesh, and `assets/src/export_glb.py` writes the web GLB (Draco + WebP, about 27k triangles, under 1 MB). The armature is exported in its current pose, which holds the finger curl for the eastern backhand grip; the `grip_r` / `grip_l` empties mark where the racket handle and throat sit in each hand.

## Deploy

`npm run build`, then publish `dist/` to the `gh-pages` branch.

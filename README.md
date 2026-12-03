# Backhand Zone

A pre-match primer for the one-handed backhand: an animated 3D model (Three.js), the six fundamentals, a grip diagram, an off-day fixer, and a short guided "get in the zone" routine.

```bash
npm install
npm run dev      # http://localhost:5173 (also reachable from your phone on the same Wi-Fi)
npm run build    # static site in dist/, can be deployed anywhere
```

- `src/pose.js`: keyframed stroke (world-space joint targets with IK). Tweak the poses here.
- `src/scene.js`: Three.js scene, mannequin, racket, court, ball, racket-path trail.
- `src/content.js`: all the teaching text (fundamentals, fixes, cues).
- `src/main.js`: UI, playback and the zone routine.

Debug shortcut: `?t=1.2&view=behind` freezes the model at a given time and camera.

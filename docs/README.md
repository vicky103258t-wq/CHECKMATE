# VICE SHORES — Ocean Drive at Dusk

A GTA-style open-world slice running entirely in your browser (Three.js / WebGL).
Cruise Ocean Drive in a supercar, stroll the beach, hunt neon shards, watch
flamingos circle over the water while the art-deco hotels light up at dusk.

![spawn](docs/screenshot-spawn.png)
![drive](docs/screenshot-drive.png)

## Features

- **Real 3D models** — PBR supercar (Draco-compressed glTF), animated soldier
  character (idle / walk / run blending), animated flamingos
- **Atmosphere** — physical sky with low sun, HDR environment lighting
  (Venice sunset), exponential fog, ACES filmic tone mapping, bloom post-FX
- **Ocean** — reflective animated water with sun glitter path
- **Procedural world** — art-deco hotels with glowing neon rooftop signs,
  palm trees built frond-by-frond with wind sway, curbs, crosswalks,
  street lamps, beach umbrellas, distant skyline across the bay
- **Gameplay** — third-person character with sprint + stamina, enter/exit car
  (E), arcade driving with handbrake drifts, AI traffic, strolling
  pedestrians, 10 collectible neon shards
- **HUD** — live minimap (buildings, cars, shards, player heading), health,
  stamina, speedometer, toasts, prompts
- **Synth audio** — ocean swells, wind, RPM-driven engine (Web Audio, no assets)

## Run it

Any static file server works. From this folder:

```bash
# option 1
python3 -m http.server 8000

# option 2
npx serve .
```

Then open <http://localhost:8000>.

> Use Chrome / Edge / Firefox on a desktop with hardware acceleration ON.
> Weak machine or software GL? Open `/?lowgfx` for a lighter render path.

## Controls

| Input | Action |
|---|---|
| `W A S D` / arrows | move / drive |
| `Shift` | sprint (drains stamina) |
| `E` | enter / exit car |
| `Space` | handbrake (drift) |
| `N` | toggle night mode (neon lights up) |
| `H` | horn |
| mouse drag | look around |
| mouse wheel | zoom camera |
| `C` | (reserved) camera modes |

## Tech notes

- No build step. `three.module.js` and the required addons are vendored in
  `vendor/` — the game runs fully offline from the static files.
- `src/textures.js` generates all surface textures (asphalt, sand, deco
  facades, neon) on canvas at runtime — zero image downloads.
- `src/palm.js` builds palm geometry (tapered bent trunk, feathered fronds)
  procedurally and shares it across all instances.
- Assets: `ferrari.glb` / `Soldier.glb` / `Flamingo.glb` from the three.js
  examples (CC), `venice_sunset_1k.hdr` from Poly Haven (CC0).

## Project layout

```
index.html          HUD + screens + import map
src/main.js         bootstrap, post-FX, game loop
src/world.js        sky, sun, ocean, beach, road, hotels, neon, props
src/palm.js         procedural palm trees
src/player.js       character controller + camera
src/car.js          drivable car, parked cars, AI traffic
src/npc.js          pedestrians + birds
src/hud.js          minimap + widgets
src/audio.js        synthesized ocean / wind / engine
src/textures.js     canvas texture factory
src/input.js        keyboard + mouse
vendor/             vendored three.js (no npm needed at runtime)
assets/             glTF models + HDRI + water normals
```

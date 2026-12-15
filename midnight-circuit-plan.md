# Midnight Circuit — development plan

## Wave roadmap
1. World and driving: 1.2km square procedural city, road grid, collision, responsive WebGL, free drive.
2. Vehicles and controls: four distinct handling profiles, chase/hood/top cameras, keyboard and touch, garage.
3. Events: checkpoint time trials, traffic, drift scoring, saved best times.
4. Atmosphere: procedural rain, road sheen, street lights, synthesized engine audio, quality controls.
5. Expansion: rival racers, route variety, missions and unlockable tuning.
6. QA: mobile/desktop browser playtests, profiling and handling/visual tuning.

## First minute
Start on a downtown road, drive with WASD or touch, switch camera with C, select another car in the garage, and start a timed checkpoint event.

## Five implementation risks
- Rendering cost: use instanced static geometry, fog, adjustable pixel ratio and no real-time shadow maps.
- Collision/tunneling: fixed small simulation steps and circle-vs-AABB building collision.
- Touch handling: pointer capture, independent controls and cleanup on blur/cancel.
- City readability: district materials, lit windows, lane markings and a minimap.
- Race reliability: sequential checkpoints, explicit restart, monotonic elapsed time and local records.

No imported art, models, textures or sound recordings. Three.js is the only external runtime library; WebGL and a network connection to its pinned CDN are required. The game is a single-page GitHub Pages title; event logic is a local module.

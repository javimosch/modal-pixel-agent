Use the pixelcore skill to build a 20.0-second, 3-act procedural pixel-art cinematic film titled "FIRST FOOTPRINT. ARES I · SOL 000" depicting how humans landed on Mars for the first time.

Technical & Visual Spec:
- Internal resolution: 480×270 (16:9), integer nearest-neighbor upscale (×2 for 960×540 preview, ×4 for 1920×1080 30 fps final MP4). Zero sprite sheets, zero pasted bitmaps; 100% procedural WebGL2 lit/layered pixelcore art.
- Shared 5-layer depth stack (`SHARED_STACK`): `sky` (z 1.0), `far` (z 0.88, parallax 0.30, haze 0.48), `mid` (z 0.72, parallax 0.62, haze 0.24), `surface` (play plane, z 0.36–0.56), `fore` (z 0.20, parallax 1.12, dark layered basalt framing corners).
- Unified Mars palette (`<= 256` colors via `paletteBudget`): deep twilight/afternoon/dusk Martian skies, rust-ochre canyon mesas, terracotta regolith, dark volcanic basalt, off-white aerospace ceramic hull, dark titanium hardware, burnished gold Kapton foil & helmet visor, amber-to-white plasma & Mach-diamond blue thruster ramps, international-orange parachute, cosmic-blue expedition flag, pale-blue Earth, and `mixRamps` for key, worklight, and thruster pools.
- Terrain & geology rules: asymmetrical flat-topped Martian mesas with horizontal sedimentary streaks (`patternOf('streaks')`) and ledges (NO brick/masonry `courses`), receding regolith basin floor (`Z.WALL`, `occ: 0`) with horizontal wind-carved sand dunes (`formRidged` with `along: 'u'`), alluvial dust fans, and faceted basalt boulders. Set `actorLight` (`[0.24..0.34]`) and `grade.saturation: 1.0`, `sun.intensity <= 0.96`, and balanced worklight intensity (`<= 0.55`) so sunlit regolith never clips flat orange.

Exact 3-Act Structure (20.0 s total, 3-frame black cinema flash-dips at 5.5 s and 12.0 s):
1. Act I (0.0–5.5 s) — Entry Interface:
- Deep Martian twilight sky with stars, Phobos, and tiny pale-blue Earth + Moon in upper-left, over flat-topped Valles Marineris canyon mesas.
- Conical ARES I aeroshell tears diagonally across upper sky wrapped in an incandescent plasma bow-shock (`PLASMA` ellipses + additive shockwake plume + 30 streaming sparks + live fiery deferred point light lighting the mesas below).
- At `t = 3.2 s`: camera deployment jolt + sunlit international-orange & crisp-white striped supersonic ringsail parachute inflates overhead with horizontal vent slot and taut shroud cords, slowing the white-and-charcoal conical capsule with a cooling heatshield glow underneath.
2. Act II (5.5–12.0 s) — Retro-Burn Touchdown:
- Martian afternoon Jezero Basin sky with pale sun, cirrus clouds, Phobos, and diagonal volumetric dust shafts.
- Unified ARES I Lander (cylindrical off-white crew cabin with crimson mission band, dark-framed twin cyan cockpit viewports, top comms dish, dark thermal collar, faceted gold Kapton lower stage, twin rocket bells) descends vertically toward `y = 210` while 4 dark-titanium legs unfold (`7.2–8.4 s`).
- Twin Mach-diamond retro-thrusters with heat shimmer and fiery ground-bounce lighting kick up billowing sunlit terracotta dust walls (`fx.veil`, no dark crescent cutouts) expanding left and right.
- At `t = 10.0 s`: heavy touchdown camera shake; engines extinguish cleanly by `10.42 s` leaving faint cooling nozzle embers; at `t = 10.6 s`, twin angled warm-white lander worklights click ON illuminating settled dust beside the footpads.
3. Act III (12.0–20.0 s) — First Footprint:
- Martian golden-dusk sky with pale-blue Earth, Phobos, Sun, and diagonal shafts.
- Monumental ARES I Lander lower bay on the left third matching Act II's exact markings (wide aerospace hull panels, crimson band, twin cyan viewports, faceted gold Kapton foil, twin rocket bells, dark titanium legs, warm-lit recessed airlock with interior ribs, protruding porch & handrail, and a detached dark-titanium ladder standing clear of the leg).
- Airlock hatch slides open (`12.2–12.9 s`); a 34 px hero EVA astronaut (`createBiped`, white suit, PLSS backpack, chest DCM with cyan LED, burnished gold glossy visor with specular star glint) emerges, climbs down the ladder (`12.6–14.3 s`), takes humanity's first step onto Mars at `t = 14.3 s` with a dust puff, walks across the soft volumetric worklight pool (`14.7–17.2 s`) leaving recessed two-tone bootprints, and plants a tall silver-white flagpole at `t = 17.2 s` unfurling a high-contrast Cosmic-Blue & White/Gold Mars Expedition Banner (`createWaveCloth`) rippling in the wind.
- At `t = 17.8 s`, fade in clean end title in the upper-right twilight sky: "FIRST FOOTPRINT / HUMANKIND ON MARS".

HUD & Presentation:
- 17 px black cinema letterbox bars top & bottom with 1 px amber aperture hairlines, blinking red indicator + `ARES I / SOL 000 / JEZERO BASIN` top-left, live `T+SS:FF` clock top-right, and live phase telemetry captions bottom-left (velocity, chute deploy, altitude, contact light, EVA airlock, first footprint, Jezero coordinates).
- Audio: include an optional offline-rendered Web Audio procedural score (`score.js`: Martian wind bed, entry whoosh, chute snap, retro-thruster rumble, touchdown impact, footsteps, flag plant hit, and D-minor to D-major synth swell) — or omit `score.js` if a silent cut is preferred.

Workflow & Delivery:
- Verify with `shot.mjs --strict` (0 console/page/request/GL errors) across all 3 acts, inspect frames visually + critique with a subagent, fix issues, and render a 960×540 preview video (`preview.mp4`) served in a zero-WebGL2 HTML5 `<video>` `preview.html` page on localhost before doing any final 1920×1080 render.

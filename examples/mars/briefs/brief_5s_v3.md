Use the pixelcore skill to build a 5.0-second procedural pixel-art film, 480x270, 30 fps:
a conical Mars entry capsule wrapped in an incandescent plasma bow-shock streaks diagonally across a deep
twilight Martian sky (stars, Phobos, tiny pale-blue Earth) above flat-topped layered canyon mesas, its glow
lighting the mesas below; at t=3.2 s an orange-and-white parachute snaps open and slows it.
Verify with shot.mjs --strict (0 errors), look at the frames and fix what is wrong, then record preview.mp4 at 960x540.

Working rules: read only the pixelcore sections you need, once; do not re-read files you already read. Write main.js within your first 15 tool calls, then iterate with shot.mjs. Never run a server in the foreground.
Engine note: bakeScene drops any layer that has no paint stage as empty. Every layer you put moving things on (the capsule, plasma, parachute) needs a paint stage, or nothing on it renders. Check the capsule is visible in a shot before polishing anything else.

# Decisions

- **Deliverable:** film — 5.0 s, 480×270 @ 30 fps (150 frames), hand over `preview.mp4` at 960×540 (2× upscale, `--no-seam`, one-shot).
- **Budget:** 90 min (film). First working version ASAP, then look rounds via `shot.mjs --strict`.
- **Frame:** 480×270 (16:9). The capsule must read as a cone ~18 px wide → ~4 % of the short side, big enough for facets + plasma rim. Camera locked, view = whole frame.
- **Input:** words only. Subject in one sentence: a Mars entry capsule trailing plasma slows under an orange-and-white parachute over twilight canyon mesas.
- **Planes:** sky (z=1, gradient + glow pool + stars/Phobos/Earth), bg3 far mesas (z .92, palest, hazy), bg2 mid (z .80), bg1 near mesas + butte (z .68, darkest darks), HERO play layer (z .36: plasma → capsule → canopy, glow + lightest lights). Haze 0.22→0.60 warm dust; ambient indigo→mauve.
- **Shapes:** 4 plateau ridges far/mid (flat tops 186–192 / 170–180), near shoulder left (top 152), near shoulder right (top 158/150), central butte (top 214); capsule cone 18×16 (flight) / 12×12 (hang); plasma 34×30 lens+ring+tail; canopy 44×38 dome, 4 stages rx 5/10/15/20. Recurring: flat-topped mesa profile, warm 1 px rim.
- **Forms:** mesas = flat polygons with strata banding; capsule = faceted cone (lit/shade/mid facets + charred shield rim); plasma = flat emissive lens/annulus/taper; canopy = half-dome relief with 6 gores, scalloped skirt, 4 lines converging at the anchor.
- **Materials:** rock ramps ×3 per depth (far 0xB08A72→0x8E6C56, mid →0x6E5040, near 0x5E4436→0x463228), strata unit = 7 px horizontal bands, direction along y; capsule shell 0xC4A684/0x9E8266/0x7A624C + char 0x3A2A24, panel lines at a≈4,8; plasma unlit emissive 90–130 (0xFFD894→0x8A2A12); canopy 0xE06418/0xF0E6D4 + shades, lines 0x6E5F50.
- **Light:** key from behind-left (azimuth 112°, elev 12°, warm 0xFFB27A ×0.5) — sunset behind the mesas. Lamps: plasma point light 0xFFA050, intensity 1.5±4 % smooth 6.5 Hz sine, radius 110, rides the shield; ember flash 0xC85828 ×0.55 decaying over 0.45 s at deployment, radius 70. Bloom threshold 0.82 makes plasma + rim glow; GI sky 0x3A2C44, emissiveGain 2.6.
- **Motion:** flight tick 0–191: (430,28)→(240,140) linear, ~30° below horizontal; deployment t=3.2 s (tick 192): hang, sway ±2 px (150-tick sine) − 1 px/30 ticks drift, sink 1 px/4 ticks; canopy stages dt 0/4/8/12. Every hero kit a pure function of tick; whole-px motion, no per-frame noise.
- **Palette:** 42 entries, one ramp set registered as 'main'; accent = plasma whites 0xFFD894, rare (stagnation core only). Sky bands indigo→amber, 10 steps with dithered seams.
- **Sound:** none (silent film).
- **Anchor:** none
- **Regions to check:** (1) plasma tail must glow AROUND the cone, not hide behind it; (2) capsule facets + charred shield readable at 18 px; (3) canopy gores orange/white alternate, lines converge on capsule centre; (4) mesa rims warm-lit on sun side, strata visible; (5) Earth 2×2 pale-blue + Phobos potato in upper sky; (6) glow pool low-right where the sun set.
- **Out of scope:** camera moves, terrain parallax scrolling, audio, terrain detail beyond 4 ridge depths, capsule interior/heat-tile glow beyond the bow shock.

## Bloom: the mauve "soap bubble" (fixed 2026-12-08)
- Symptom: a flat mauve/violet egg ~70x50 px around the capsule in every frame,
  tinting sky and mesas; the charred shield read as a grey-green blob under it.
- Diagnosis (probe2.mjs layer dump first proved the hero layer was CORRECT —
  tan cone wins z-ties over plasma, shield leads, tail trails; so the fault was
  post-process, not paint order).
- The egg is the bloom pyramid over a LARGE bright emissive source (the whole
  plasma sprite is emissive). Its levels (L1/L2 tight weights `tight`, L3 `halo`,
  point-light air-glow `glow.gain`) all scale with `intensity` — zeroing any
  single knob left the others standing, which is why one-at-a-time probes failed
  and only `intensity: 0` (pass off) killed it. Verified via --view bloom: the
  egg lives in the bloom texture; --view hdr is clean.
- Fix: drop every level weight together —
  bloom { intensity 1.2, radius 8, halo 0.035, tight 0.45, emissive 0.45 }
  (was 1.5 / 10 / 0.12 / default 1.4 / 0.8). Result: a tight warm aura hugging
  the bow shock; the mesa glow comes from the plasma point light, not bloom.
- Engine gotcha worth keeping: PixelBuf "empty" is the AUX z-byte === 0, not
  albedo alpha (albedo[k+3] is the occluder byte, 0 for hero sprites).

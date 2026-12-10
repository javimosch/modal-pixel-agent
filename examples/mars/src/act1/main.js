// Mars Entry — 5.0 s procedural pixel-art film.
// A conical entry capsule wrapped in a plasma bow shock streaks diagonally
// across a twilight Martian sky (stars, Phobos, tiny pale-blue Earth) above
// layered canyon mesas; at t=3.2 s an orange-and-white parachute snaps open
// and slows it. 480x270 @ 30 fps.
//
// Everything on screen is a pure function of the film time: baked scenery is
// deterministic, every hero kit is placed by pose(tick), and the plasma /
// light flicker are smooth sines of tick. No frame-to-frame randomness.
import {
  createApp, createLife, createSprite, createPainted, layerStack,
  keyLight, mergeEnv, withUrlEnv, bakeScene, registerPalette, hexToLinear,
  paintSurface, shapePoly, formFlat,
} from './engine/pixelcore.js';

export const W = 480, H = 270, FPS = 30, SECONDS = 5, SEED = 7;
const STEP = 1 / 60;
const T_EXIT = 3.2;          // parachute deployment time (s)
const T_EXIT_TICK = Math.round(T_EXIT / STEP); // = 192 — flight ends here

// ---------------------------------------------------------------- palette --
const COLORS = [
  // twilight sky bands (top indigo -> horizon amber)
  0x191031, 0x241542, 0x331C50, 0x4A2458, 0x6B2F5C, 0x8E3D5C, 0xB0505A, 0xD06A54,
  0xE88E5E, 0xF2A868,
  // stars & planets
  0xF2EEE2, 0xC8C4D8, 0x8FB4C8, 0x6E92A8, 0x5A4A52, 0x7A6470, 0x94808C,
  // mesas, far -> near (warm dusty rock, three strata tones each)
  0xB08A72, 0x9E7A62, 0x8E6C56,
  0x8E6A56, 0x7E5C48, 0x6E5040,
  0x5E4436, 0x503A2E, 0x463228,
  // capsule shell lit / mid / shade + charred shield
  0xC4A684, 0x9E8266, 0x7A624C, 0x6E5844, 0x3A2A24, 0x5C4838,
  // plasma: white-hot -> orange -> deep red -> ember
  0xFFD894, 0xFFB058, 0xFF8A3C, 0xE86428, 0xD84A20, 0x8A2A12,
  // canopy orange / white + their shades + lines
  0xE06418, 0xF0E6D4, 0xB84810, 0xC4B8A4, 0x6E5F50,
];
registerPalette('main', COLORS);

// ------------------------------------------------------------- scene env --
const KEY = keyLight({ behind: true, azimuth: 112, elevation: 12,
  color: hexToLinear(0xFFB27A), intensity: 0.5 });

const base = {
  palette: 'main',
  sky: {
    top: hexToLinear(0x191031), bottom: hexToLinear(0xB0603C),
    glow: { x: 0.70, y: 0.69, radius: 0.55, color: hexToLinear(0xE8A664), levels: 5 },
  },
  gi: { sky: hexToLinear(0x3A2C44), emissiveGain: 2.6 },
  // tight glow only: the plasma is a big emissive source, and the default
  // pyramid (tight 1.4 / halo 0.12) smears it into a flat mauve "soap bubble"
  // over sky and mesas. Weights on every level drop together — zeroing one
  // knob leaves the rest of the egg standing.
  bloom: { threshold: 0.82, knee: 0.2, intensity: 1.2, radius: 8, halo: 0.035, tight: 0.45, emissive: 0.45 },
  lights: { dither: 0.018, wobble: 0.35 },
  grade: { exposure: 1, contrast: 1.04, saturation: 1.05 },
  loop: SECONDS,
};
const stack = layerStack({
  planes: 3,
  sky: true,
  play: 'HERO',
  haze: { color: 0xBE8468, from: 0.22, to: 0.60 },
  ambient: { from: hexToLinear(0x8A5A50), to: hexToLinear(0x6A4A58) },
  quiet: true,
});
const ENV = withUrlEnv(stack.apply(mergeEnv(base, KEY)));

// -------------------------------------------------------- baked scenery --
// mulberry32 for deterministic per-ridge noise (seeded from SEED).
function mulberry(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// A flat-topped mesa ridge: list of {x0, x1, top} plateaus with sloped
// shoulders between them; the polygon closes down past the frame bottom.
function ridgePoly(plateaus, bottom) {
  const pts = [];
  for (const p of plateaus) {
    pts.push([p.x0, p.top], [p.x1, p.top]);
    // shoulder: small notch down to the next plateau
    const next = plateaus[plateaus.indexOf(p) + 1];
    if (next) {
      const mid = (p.x1 + next.x0) / 2;
      pts.push([p.x1 + 4, p.top + 8], [mid, Math.max(p.top, next.top) + 14],
        [next.x0 - 4, next.top + 6]);
    }
  }
  pts.push([plateaus[plateaus.length - 1].x1 + 12, bottom], [-12, bottom]);
  return pts;
}

function paintSky(ctx) {
  const sky = ctx.layers.sky;
  const bands = [0x191031, 0x241542, 0x331C50, 0x4A2458, 0x6B2F5C, 0x8E3D5C,
    0xB0505A, 0xD06A54, 0xE88E5E, 0xF2A868];
  const horizon = 216;
  const bandH = Math.ceil(horizon / bands.length);
  for (let i = 0; i < bands.length; i++) {
    const y0 = i * bandH, y1 = Math.min(horizon, y0 + bandH);
    sky.rect(0, y0, W, y1 - y0, bands[i]);
    // dithered seam between bands
    if (i < bands.length - 1) {
      for (let x = (i % 2); x < W; x += 2) sky.put(x, y1 - 1, bands[i + 1]);
    }
  }
  // warm glow pool low-right, where the sun set
  const gx = 336, gy = 186, gr = 64;
  const glowC = 0xF2A868;
  for (let y = gy - gr; y <= gy + gr; y += 1) {
    for (let x = gx - gr; x <= gx + gr; x += 1) {
      const d = Math.hypot(x - gx, y - gy);
      if (d > gr) continue;
      if (y < 0 || y >= H) continue;
      if (d < gr * 0.45) sky.put(x, y, glowC);
      else if (d < gr * 0.7 && (x + y) % 2 === 0) sky.put(x, y, glowC);
      else if (d < gr && (x * 2 + y) % 4 === 0) sky.put(x, y, 0xE88E5E);
    }
  }
  // stars: deterministic, upper sky only, mostly single px
  const rng = mulberry(SEED * 977 + 13);
  for (let i = 0; i < 46; i++) {
    const x = Math.floor(rng() * W), y = Math.floor(rng() * 120);
    const bright = rng();
    sky.put(x, y, bright > 0.75 ? 0xF2EEE2 : (bright > 0.4 ? 0xC8C4D8 : 0x8FB4C8));
    if (bright > 0.92) { sky.put(x + 1, y, 0xC8C4D8); sky.put(x, y + 1, 0xC8C4D8); }
  }
  // Earth: tiny pale-blue 2x2 with a 1px highlight, upper-left area
  sky.put(96, 44, 0x8FB4C8); sky.put(97, 44, 0xC8C4D8);
  sky.put(96, 45, 0x6E92A8); sky.put(97, 45, 0x8FB4C8);
  // Phobos: small irregular potato, lower-right of Earth
  const px = 372, py = 52;
  const blob = [[0, 0], [1, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [2, 1], [3, 1],
    [-1, 2], [0, 2], [1, 2], [2, 2], [3, 2], [0, 3], [1, 3], [2, 3]];
  for (const [dx, dy] of blob) sky.put(px + dx, py + dy, 0x5A4A52);
  // lit rim on the sun side (right/bottom) + a crater
  for (const [dx, dy] of [[2, 0], [3, 1], [2, 1], [3, 2], [2, 3], [1, 3]])
    sky.put(px + dx, py + dy, 0x7A6470);
  sky.put(px + 1, py + 1, 0x46383E);
  sky.put(px - 1, py + 2, 0x46383E);
}

function paintMesas(ctx) {
  // Far ridge (bg3): pale, hazy, tops ~186-192
  const far = ridgePoly([
    { x0: -20, x1: 96, top: 188 }, { x0: 118, x1: 210, top: 186 },
    { x0: 232, x1: 330, top: 190 }, { x0: 352, x1: 500, top: 187 },
  ], 270);
  // Mid ridge (bg2): tops ~170-180
  const mid = ridgePoly([
    { x0: -20, x1: 70, top: 176 }, { x0: 92, x1: 190, top: 170 },
    { x0: 214, x1: 300, top: 178 }, { x0: 322, x1: 430, top: 172 },
    { x0: 452, x1: 520, top: 178 },
  ], 270);
  // Near ridges (bg1): darkest, two big shoulders + a central butte
  const nearL = ridgePoly([
    { x0: -40, x1: 60, top: 152 }, { x0: 84, x1: 150, top: 162 },
  ], 270);
  const nearR = ridgePoly([
    { x0: 340, x1: 440, top: 158 }, { x0: 462, x1: 540, top: 150 },
  ], 270);
  const butte = ridgePoly([
    { x0: 196, x1: 306, top: 214 },
  ], 270);

  const strata = (F) => {
    const band = Math.floor((F.y + 40) / 7) % 3;
    return band - 1; // -1..1 offset within the layer's ramp trio
  };

  // far: pale dust tones
  paintSurface(ctx.layers.bg3, shapePoly(far), formFlat(),
    { ramp: [0xB08A72, 0x9E7A62, 0x8E6C56], pattern: strata }, { z: 0.92 });
  // mid
  paintSurface(ctx.layers.bg2, shapePoly(mid), formFlat(),
    { ramp: [0x8E6A56, 0x7E5C48, 0x6E5040], pattern: strata }, { z: 0.80 });
  // near (two shoulders + butte share the darkest ramp)
  const nearOpt = { ramp: [0x5E4436, 0x503A2E, 0x463228], pattern: strata };
  paintSurface(ctx.layers.bg1, shapePoly(nearL), formFlat(), nearOpt, { z: 0.68 });
  paintSurface(ctx.layers.bg1, shapePoly(nearR), formFlat(), nearOpt, { z: 0.68 });
  paintSurface(ctx.layers.bg1, shapePoly(butte), formFlat(),
    { ramp: [0x6E5040, 0x5E4436, 0x503A2E], pattern: strata }, { z: 0.68 });

  // warm rim light on the sun-side edges of the near mesas (sun behind-left)
  const rim = ctx.layers.bg1;
  const rimLine = (x0, y0, x1, y1) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(x0 + (x1 - x0) * i / steps);
      const y = Math.round(y0 + (y1 - y0) * i / steps);
      if (rim.has(x, y)) rim.put(x, y, 0xB08A72);
    }
  };
  rimLine(-40, 151, 60, 151); rimLine(84, 161, 150, 161);
  rimLine(340, 157, 440, 157); rimLine(462, 149, 540, 149);
  // a few gullies: thin dark vertical strips safely inside the near bodies
  for (const gx of [-10, 24, 40, 100, 128, 368, 404, 486]) {
    for (let y = 170; y < 268; y += 1) {
      if (rim.has(gx, y) && (y + gx) % 3 !== 0) rim.put(gx, y, 0x3E2C22);
    }
  }
}

const baked = bakeScene({
  seed: SEED,
  view: [W, H],
  layers: stack.layers,
  stages: [
    { name: 'sky', paint: paintSky },
    { name: 'mesas', paint: paintMesas },
  ],
  // keep empty layer slots (hero) so createPainted can find them by name
  keepEmpty: true,
});

// --------------------------------------------------------- hero sprites --
// Travel direction: from upper-right to lower-left, ~30 deg below horizontal.
const DIR = (() => {
  const dx = -190, dy = 112;
  const m = Math.hypot(dx, dy);
  return { x: dx / m, y: dy / m }; // ~(-0.861, 0.508)
})();

// Build the cone capsule sprite along an axis. `apexDir` points from the
// shield centre towards the cone apex; `half` is half-width at distance a.
function buildCapsule(dirx, diry, wpx, hpx, shieldBack) {
  const spr = createSprite(wpx, hpx, { z: 0.36 });
  // shield centre sits near the bottom of the sprite along -apexDir
  const sc = { x: wpx / 2 - dirx * (hpx / 2 - 4), y: hpx / 2 - diry * (hpx / 2 - 4) };
  const ax = dirx, ay = diry;          // along axis towards apex
  const sx = -diry, sy = dirx;         // across axis
  const lit = shieldBack ? 0x9E8266 : 0xC4A684;
  for (let py = 0; py < hpx; py++) {
    for (let px2 = 0; px2 < wpx; px2++) {
      const rx = px2 + 0.5 - sc.x, ry = py + 0.5 - sc.y;
      const a = rx * ax + ry * ay;      // along axis (0 at shield, grows to apex)
      if (a < -0.5 || a > 12) continue;
      const s = rx * sx + ry * sy;      // across axis
      const halfW = 6.5 - (3.5 * a) / 12;
      if (Math.abs(s) > halfW) continue;
      // facets: lit on the sun side (sun behind-left -> +s side), shade opposite
      let col;
      if (a < 1.5) {
        col = Math.abs(s) > halfW - 1 ? 0x5C4838 : 0x3A2A24; // charred shield
      } else if (s > 1.5) {
        col = lit;
      } else if (s < -1.5) {
        col = 0x7A624C;
      } else {
        col = 0x9E8266;
      }
      // panel lines
      if ((Math.abs(a - 4) < 0.6 || Math.abs(a - 8) < 0.6) && Math.abs(s) < halfW - 1)
        col = 0x6E5844;
      spr.put(px2, py, col);
    }
  }
  spr.computeNormals(0, 0, wpx, hpx, 2);
  return spr;
}

// Flight pose: cone along the travel direction, shield leading (down-left).
const sprFlight = buildCapsule(-DIR.x, -DIR.y, 18, 16, false);
// Hang pose: upright cone, shield down, for the slowed descent.
const sprHang = buildCapsule(0, -1, 12, 12, false);

// Plasma: bow shock capping the shield + a wide tail trailing behind, drawn
// along the travel axis. Origin o=(6.5,18) is the shield centre in plasma-sprite
// px (the flight sprite's shield centre maps there through the kit anchors);
// t is positive BEHIND the shield (tail side), s is across the axis.
function buildPlasma() {
  const wpx = 34, hpx = 30;
  const spr = createSprite(wpx, hpx, { z: 0.36, occ: 0 });
  const o = { x: 6.5, y: 18 };        // shield centre, sprite px
  const dx = DIR.x, dy = DIR.y;       // travel direction (towards shield)
  const sx = -dy, sy = dx;            // across axis
  for (let py = 0; py < hpx; py++) {
    for (let px2 = 0; px2 < wpx; px2++) {
      const rx = px2 + 0.5 - o.x, ry = py + 0.5 - o.y;
      const t = -(rx * dx + ry * dy); // + = behind the shield centre
      const s = rx * sx + ry * sy;    // across axis
      let col = null, emis = 0;
      if (t >= -4 && t <= 1) {
        // nose cap: lens around the stagnation point, widest at the shield
        const w = 6.5 - Math.abs(t) * 1.5;
        const as = Math.abs(s);
        if (as <= w) {
          if (as > w - 1.2 && (px2 + py) % 2 === 0) continue; // dithered edge
          if (as < w - 1.5) { col = 0xFFD894; emis = 130; }   // white-hot core
          else { col = 0xFFB058; emis = 120; }
        }
      } else if (t > 1 && t <= 5) {
        // shoulder ring: annulus hugging the capsule's flanks
        const as = Math.abs(s);
        if (as >= 4.5 && as <= 7.5) {
          if (as <= 6.0) { col = 0xFFB058; emis = 115; }
          else if (as <= 6.9) { col = (px2 + py) % 2 === 0 ? 0xFFB058 : 0xFF8A3C; emis = 115; }
          else { if ((px2 + py) % 2 === 0) continue; col = 0xFF8A3C; emis = 115; }
        }
      } else if (t > 5 && t <= 26) {
        // tail: wider than the cone at the root so it glows AROUND the
        // capsule, narrowing and cooling towards the far end
        const w = 6.5 * (1 - (t - 5) / 21) + 0.8;
        const as = Math.abs(s);
        if (as <= w) {
          if (as > w - 1.2 && (px2 + py) % 2 === 0) continue; // dithered edge
          if (t < 10) { col = 0xFFB058; emis = 110; }
          else if (t < 15) { col = 0xFF8A3C; emis = 100; }
          else if (t < 20) { col = 0xE86428; emis = 95; }
          else if (t < 24) { col = 0xD84A20; emis = 92; }
          else { col = 0x8A2A12; emis = 90; }
        }
      }
      if (col !== null) { spr.put(px2, py, col); spr.setEmis(px2, py, emis); }
    }
  }
  // sparse ion dots past the tail end
  const rng = mulberry(SEED * 31 + 7);
  for (let i = 0; i < 7; i++) {
    const t = 24 + rng() * 6;
    const off = (rng() - 0.5) * 5;
    const x = Math.round(o.x - dx * t + sx * off);
    const y = Math.round(o.y - dy * t + sy * off);
    if (x >= 0 && x < wpx && y >= 0 && y < hpx) { spr.put(x, y, 0xD84A20); spr.setEmis(x, y, 95); }
  }
  // flat normals on purpose: plasma is emissive, a bevel rim is pointless
  return spr;
}
const sprPlasma = buildPlasma();

// Canopy: 4 opening stages, orange-and-white gores, lines converging bottom.
function buildCanopy(rx) {
  const wpx = 44, hpx = 38;
  const spr = createSprite(wpx, hpx, { z: 0.36 });
  const cx = 22, cy = 22;
  const ry = rx * 0.62 + 4;
  for (let py = 0; py < hpx; py++) {
    for (let px2 = 0; px2 < wpx; px2++) {
      const nx2 = (px2 + 0.5 - cx) / rx;
      const ny2 = (cy + 0.5 - (py + 0.5)) / ry;
      const d = nx2 * nx2 + ny2 * ny2;
      if (d > 1 || ny2 < -0.15) continue;
      // 6 gores across the dome, alternating orange / white
      const gore = Math.floor(((px2 + 0.5 - cx) / rx + 1) * 3);
      let col = gore % 2 === 0 ? 0xE06418 : 0xF0E6D4;
      // right half shaded (sun behind-left)
      if (px2 > cx) col = gore % 2 === 0 ? 0xB84810 : 0xC4B8A4;
      // scalloped bottom edge
      if (ny2 < 0.12 && (Math.floor((px2 + 0.5 - cx) / 3) % 2 === 0) !== (gore % 2 === 0))
        continue;
      spr.put(px2, py, col);
    }
  }
  // vent cap at the top
  spr.put(cx, Math.round(cy - ry), 0x6E5F50);
  // 4 suspension lines converging to the anchor (bottom centre)
  const ay = 34;
  for (const lx of [-rx * 0.8, -rx * 0.3, rx * 0.3, rx * 0.8]) {
    const x0 = cx + lx;
    const y0 = cy - ry * Math.sqrt(Math.max(0, 1 - (lx / rx) * (lx / rx))) + 1;
    const steps = Math.max(1, Math.round(Math.hypot(cx - x0, ay - y0)));
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(x0 + (cx - x0) * i / steps);
      const y = Math.round(y0 + (ay - y0) * i / steps);
      if (x >= 0 && x < wpx && y >= 0 && y < hpx) spr.put(x, y, 0x6E5F50);
    }
  }
  // flat normals: the canopy is fabric lit by the env + the ember flash
  return spr;
}
const sprCanopy = [5, 10, 15, 20].map(buildCanopy);

// ------------------------------------------------------------- the scene --
const life = createLife({ view: [W, H], seed: SEED, loop: 0, layers: baked.layers });
let filmTick = 0;                        // live-playback tick; time(t) seeks set it directly
let curPose = { ...poseAt(0), tick: 0 };
const kits = {};

// All hero kits share the single baked `hero` layer: `layer` is the PixelBuf
// (baked.buffers.hero), `name` is the r.setLayers layer name ('hero'). Creation
// order decides ties at equal z (last paint wins): plasma first (behind), then
// the capsule, then the canopy last (on top).
function heroKit(art, anchor) {
  return life.add(createPainted({
    layer: baked.buffers.hero, name: 'hero',
    art, anchor, x: -999, y: -999, mode: 'z', z: 0.36,
  }));
}

function ensureKits() {
  if (kits.flight) return;
  kits.plasma = heroKit(sprPlasma, [10, 16]);
  kits.flight = heroKit(sprFlight, [9, 8]);
  kits.hang = heroKit(sprHang, [6, 6]);
  for (let i = 0; i < 4; i++) kits['canopy' + i] = heroKit(sprCanopy[i], [22, 34]);
}

// Pure motion: position of the capsule centre at a given tick.
function poseAt(tick) {
  if (tick < T_EXIT_TICK) {
    const p = tick / T_EXIT_TICK;
    return {
      mode: 'flight',
      x: Math.round(430 - 190 * p),
      y: Math.round(28 + 112 * p),
    };
  }
  const dt = tick - T_EXIT_TICK;
  return {
    mode: 'hang',
    x: 240 + Math.round(2 * Math.sin(2 * Math.PI * dt / 150)) - Math.floor(dt / 30),
    y: 140 + Math.floor(dt / 4),
  };
}

function applyPose(pose) {
  curPose = pose;
  for (const k of Object.keys(kits)) kits[k].moveTo(-999, -999);
  if (pose.mode === 'flight') {
    kits.flight.moveTo(pose.x, pose.y);
    kits.plasma.moveTo(pose.x, pose.y);
  } else {
    kits.hang.moveTo(pose.x, pose.y);
    // canopy opens over 4 stages right after deployment; the sprite anchor
    // [22,34] is the line-convergence point, so it lands ON the capsule centre
    const dt = pose.tick - T_EXIT_TICK;
    if (dt >= 0) {
      const stage = dt < 4 ? 0 : dt < 8 ? 1 : dt < 12 ? 2 : 3;
      kits['canopy' + stage].moveTo(pose.x, pose.y);
    }
  }
}

const scene = {
  camera: { x: 0, y: 0 },
  enter(app) {
    ensureKits();
    app.renderer.setEnvironment(ENV);
    app.setLayers(baked);
    life.reset();
    filmTick = 0;
    applyPose({ ...poseAt(0), tick: 0 });
  },
  update(dt, app) {
    if (app.timeOverride !== null) return;  // a seek owns the state via time(t)
    filmTick++;
    applyPose({ ...poseAt(filmTick), tick: filmTick });
    life.update(dt, scene.camera);
  },
  render(r) {
    life.draw(r.batch, 0, r.camera);
    life.lights(r);                         // syncs EVERY painted kit into the hero layer
    if (curPose.mode === 'flight') {
      // plasma lamp riding the shield; smooth deterministic flicker
      const flick = 1 + 0.04 * Math.sin(2 * Math.PI * 6.5 * curPose.tick * STEP);
      r.addLight({
        x: curPose.x + DIR.x * 4, y: curPose.y + DIR.y * 4,
        color: hexToLinear(0xFFA050), intensity: 1.5 * flick,
        radius: 110, kind: 'point',
      });
    } else {
      // ember flash right at canopy deployment
      const tt = (curPose.tick - T_EXIT_TICK) * STEP;
      if (tt < 0.45) {
        r.addLight({
          x: curPose.x, y: curPose.y,
          color: hexToLinear(0xC85828), intensity: 0.55 * (1 - tt / 0.45),
          radius: 70, kind: 'point',
        });
      }
    }
  },
  time(t) {
    // Seek: set state ONLY — the app renders via loop.step(0) and render()
    // above syncs the kits into that frame. Never render here.
    life.reset();
    filmTick = Math.round(t / STEP);
    applyPose({ ...poseAt(filmTick), tick: filmTick });
  },
  inspect() { return { tick: filmTick }; },
  boxes() {
    if (!curPose) return [];
    return [{ name: 'capsule', x: curPose.x - 8, y: curPose.y - 8, w: 16, h: 16 }];
  },
};

createApp({
  canvas: document.getElementById('view'),
  width: W, height: H,
  seed: SEED,
  rendererOptions: { depth: stack.depth },
  scenes: { main: () => scene },
  initial: 'main',
}).then((app) => { window.__app = app; app.start(); });

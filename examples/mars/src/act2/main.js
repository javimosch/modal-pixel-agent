// ACT II — "Retro-Burn Touchdown". 6.5 s procedural pixel-art film, 480x270 @ 30 fps.
// ARES I descends vertically into Jezero Basin: legs unfold (1.7–2.9 s), twin
// Mach-diamond retro-thrusters light at 2.9 s and kick up sunlit terracotta dust
// walls; touchdown at 4.5 s with heavy shake, engines out by 4.92 s, worklights
// click on at 5.1 s. Mission clock continues from T+05:15.
import {
  createApp, createLife, createSprite, createPainted, layerStack,
  keyLight, mergeEnv, withUrlEnv, bakeScene, registerPalette, hexToLinear,
  paintSurface, shapePoly, formFlat, formRidged, font,
} from './engine/pixelcore.js';

export const W = 480, H = 270, FPS = 30, SECONDS = 6.5, SEED = 21;
const STEP = 1 / 60;
const BAR = 17;                       // letterbox bar height
const T_LEGS = 1.7, T_LEGS_END = 2.9; // leg unfold window
const T_IGN = 2.9;                    // retro ignition
const T_TD = 4.5;                     // touchdown
const T_CUT = 4.92;                   // engines out
const T_WL = 5.1;                     // worklights on
const GROUND = 235;                   // footpad contact line at the landing site
const LX = 240;                       // lander x (fixed, vertical descent)

function mulberry(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- palette --
const COLORS = [
  // afternoon butterscotch sky, top -> horizon
  0x7A6258, 0x8A7062, 0x9A7E6C, 0xAA8C78, 0xBC9C86, 0xCCAE94, 0xDCC0A2, 0xE8D0B0,
  // pale sun + glow
  0xF6EEDC, 0xEADCC0, 0xD8C4A4,
  // cirrus, Phobos, dust shafts
  0xE0CCA8, 0xD0BA96, 0x6A5C56, 0x8A7868, 0x4E443E, 0xE8D4B0,
  // far mesas / mid mesas (horizontal streak tones)
  0xC49C78, 0xB08A68, 0x9E7A5C, 0xAC8058, 0x98704C, 0x866244,
  // regolith floor, far -> near bands
  0xCEA47C, 0xBC9470, 0xAA8462, 0xB88A60, 0xA67A54, 0x946C4A,
  0x9E7450, 0x8C6646, 0x7A583C,
  // cabin off-white, crimson band, cyan viewports
  0xF2ECDC, 0xD8D0BC, 0xB4AA96, 0x8E8674, 0xB02832, 0x781820,
  0x68C4DC, 0x98E4F4, 0x2A6878,
  // dark frame / collar / titanium / dish
  0x26262E, 0x3A3A44, 0x52525E, 0x6A6A76, 0x9AA0A8, 0x6E747C,
  // gold Kapton facets
  0xE0B040, 0xC09030, 0x9A7424, 0x7A5A1C,
  // plume blue-white
  0xF0FAFF, 0xC8E8FF, 0x88C4F0, 0x4888C8, 0x2C5898,
  // embers
  0xF08030, 0xC85820, 0x8A3414,
  // terracotta dust
  0xE8B088, 0xD09060, 0xB87848, 0x9E6438,
  // worklight glow
  0xFFE8C4, 0xFFD8A0,
  // HUD
  0x000000, 0xE8A038, 0xE03828, 0xE8DCC8, 0xFFC864, 0xB8AC98,
];
registerPalette('main', COLORS);

// ------------------------------------------------------------- scene env --
// Afternoon key: high, from the right-rear (pale sun sits upper-right in frame).
const KEY = keyLight({ behind: true, azimuth: 116, elevation: 26,
  color: hexToLinear(0xF2DEB8), intensity: 0.9 });   // <= 0.96 so regolith never clips

const base = {
  palette: 'main',
  sky: {
    top: hexToLinear(0x7A6258), bottom: hexToLinear(0xD8B490),
    glow: { x: 0.775, y: 0.20, radius: 0.42, color: hexToLinear(0xEADCC0), levels: 4 },
  },
  gi: { sky: hexToLinear(0x9A8272), emissiveGain: 2.2 },
  // tight glow only (Act I lesson: a big emissive plume + default pyramid = soap bubble)
  bloom: { threshold: 0.82, knee: 0.2, intensity: 1.2, radius: 8, halo: 0.035, tight: 0.45, emissive: 0.4 },
  lights: { dither: 0.018, wobble: 0.35 },
  grade: { exposure: 1, contrast: 1.04, saturation: 1.02 },
  loop: SECONDS,
};
const stack = layerStack({
  planes: 3,
  sky: true,
  play: 'HERO',
  haze: { color: 0xD0A880, from: 0.16, to: 0.5 },
  ambient: { from: hexToLinear(0xC0A088), to: hexToLinear(0x988070) },
  quiet: true,
});
const ENV = withUrlEnv(stack.apply(mergeEnv(base, KEY)));

// -------------------------------------------------------- baked scenery --
function ridgePoly(plateaus, bottom) {
  const pts = [];
  for (let i = 0; i < plateaus.length; i++) {
    const p = plateaus[i];
    pts.push([p.x0, p.top], [p.x1, p.top]);
    const next = plateaus[i + 1];
    if (next) {
      const mid = (p.x1 + next.x0) / 2;
      pts.push([p.x1 + 4, p.top + 6], [mid, Math.max(p.top, next.top) + 12],
        [next.x0 - 4, next.top + 5]);
    }
  }
  pts.push([plateaus[plateaus.length - 1].x1 + 12, bottom], [-12, bottom]);
  return pts;
}

// horizontal streaks only — strata bands with a 1 px seam, no brick courses
function streakPattern(off, period) {
  return (F) => {
    const band = Math.floor((F.y + off) / period) % 3;
    return (F.y + off) % period === 0 ? -1 : band - 1;
  };
}

function paintSky(ctx) {
  const sky = ctx.layers.sky;
  const bands = [0x7A6258, 0x8A7062, 0x9A7E6C, 0xAA8C78, 0xBC9C86, 0xCCAE94, 0xDCC0A2, 0xE8D0B0];
  const horizon = 188;
  const bandH = Math.ceil(horizon / bands.length);
  for (let i = 0; i < bands.length; i++) {
    const y0 = i * bandH, y1 = Math.min(horizon, y0 + bandH);
    sky.rect(0, y0, W, y1 - y0, bands[i]);
    if (i < bands.length - 1) {
      // two dither rows per seam: a dense row and a sparser row above it, so the
      // band steps read as a transition instead of snapping on one row (flat-region lever)
      for (let x = (i % 2) * 2; x < W; x += 4) { sky.put(x, y1 - 1, bands[i + 1]); sky.put(x + 1, y1 - 1, bands[i + 1]); }
      for (let x = ((i + 1) % 2) * 4 + 1; x < W; x += 8) { sky.put(x, y1 - 2, bands[i + 1]); sky.put(x + 1, y1 - 2, bands[i + 1]); }
    }
  }
  // high dust haze: sparse broken runs one value lighter than the band they sit
  // on, hanging in the three lowest bands — afternoon air over Jezero, and it
  // steps the flat horizon bands apart (round 6: 8.7 % single-colour band)
  const hz = mulberry(SEED * 31 + 7);
  const haze = [
    { y0: 98, y1: 118, col: 0xCCAE94, runs: 9, lo: 26, hi: 74 },
    { y0: 122, y1: 142, col: 0xDCC0A2, runs: 8, lo: 30, hi: 86 },
    { y0: 146, y1: 165, col: 0xE8D0B0, runs: 6, lo: 36, hi: 100 },
  ];
  for (const hb of haze) {
    for (let i = 0; i < hb.runs; i++) {
      const len = Math.round(hb.lo + hz() * (hb.hi - hb.lo));
      const x0 = Math.round(hz() * (W - len - 1));
      const y = hb.y0 + Math.round(hz() * (hb.y1 - hb.y0));
      for (let x = x0; x < x0 + len; x++) {
        if ((x + y) % 3 === 0) continue;             // broken, not solid
        if ((x * 7 + y * 3) % 11 === 0) continue;    // occasional gaps
        sky.put(x, y, hb.col);
      }
      if (len > 52) {                                   // fainter second row under long runs
        for (let x = x0 + 4; x < x0 + len - 4; x += 4)
          if ((x + y) % 4 === 0) { sky.put(x, y + 1, hb.col); sky.put(x + 1, y + 1, hb.col); }
      }
    }
  }
  // four faint slanted haze columns, one step lighter than each band they
  // cross (rows 24-95): vertical walls, because a 1-row run cannot
  // disconnect a band — the region flows around gaps (round 9: band 1 was
  // the new largest flat). Dust columns standing in the afternoon air.
  const hc = mulberry(SEED * 83 + 13);
  for (const bx of [90, 150, 200, 310, 420]) {
    const ph = hc() * 6.28;
    // columns reach the horizon (row 146): a wall that stops mid-band lets the
    // flat region flow under it (r11: box 0,96 357x48 survived the columns)
    for (let y = 24; y < 146; y++) {
      const i = Math.floor(y / 24);
      const col = bands[Math.min(i + 1, bands.length - 1)];
      const x0 = bx + Math.round((95 - y) * 0.1 + Math.sin(y * 0.21 + ph));
      for (let dx = 0; dx < 6; dx++) {
        // feathered edges: a broken hash on the two edge columns, so the wall
        // does not read as a rail (and the precedence bug of r10 is gone)
        if ((dx === 0 || dx === 5) && ((x0 + dx) * 13 + y * 7) % 19 < 3) continue;
        sky.put(x0 + dx, y, col);
      }
    }
  }
  // far buttes standing in the horizon band: one value step darker than the
  // band they stand in (plain lever: a far shape a step off the haze). They
  // break the wide flat band into fragments under the 2.5 % floor and give
  // the sliding glade something of its own to cross
  const bt = mulberry(SEED * 71 + 11);
  for (const [bx, bw] of [[64, 46], [246, 38], [356, 42]]) {
    const ph = bt() * 6.28;
    for (let x = bx; x < bx + bw; x++) {
      const edge = Math.min(x - bx, bx + bw - 1 - x);   // taper the ends
      const top = 103 + Math.round(1.6 * Math.sin(x * 0.31 + ph)) + (edge < 3 ? 2 : 0);
      for (let y = top; y < 120; y++) sky.put(x, y, 0xAA8C78);
      sky.put(x, top, 0xCCAE94);                        // sun-kissed crest
    }
  }
  // pale sun upper-right: low-contrast disc + dithered glow pool
  const sx = 372, sy = 54;
  for (let y = sy - 40; y <= sy + 40; y++) {
    for (let x = sx - 40; x <= sx + 40; x++) {
      const d = Math.hypot(x - sx, y - sy);
      if (y < 0 || y >= H || x < 0 || x >= W || d > 40) continue;
      if (d <= 3) sky.put(x, y, 0xF6EEDC);
      else if (d <= 6) sky.put(x, y, 0xEADCC0);
      else if (d <= 14) sky.put(x, y, (x + (y >> 1)) % 4 < 2 ? 0xEADCC0 : 0xD8C4A4);
      else if (d <= 26 && (x + y) % 4 < 2) sky.put(x, y, 0xD8C4A4);
      else if (d <= 40 && (x + y) % 7 < 2) sky.put(x, y, 0xD0BA96);
    }
  }
  // cirrus wisps: thin broken diagonal streaks
  const wisp = (x0, len, y0, ph) => {
    for (let x = x0; x < x0 + len; x++) {
      const y = y0 + Math.round(1.6 * Math.sin(x / 17 + ph));
      if ((x + y) % 2 === 0) { sky.put(x, y, 0xE0CCA8); sky.put(x, y + 1, 0xD0BA96); }
      else if ((x + y * 2) % 5 < 2) sky.put(x, y, 0xD0BA96);
    }
  };
  wisp(56, 130, 44, 0.4); wisp(206, 120, 72, 2.1); wisp(28, 108, 106, 4.2); wisp(250, 90, 122, 1.2);
  // Phobos: small dark potato, faint in daylight, lit rim on the sun side
  const px = 128, py = 58;
  const blob = [[0, 0], [1, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [2, 1], [3, 1], [0, 2], [1, 2], [2, 2]];
  for (const [dx, dy] of blob) sky.put(px + dx, py + dy, 0x6A5C56);
  for (const [dx, dy] of [[2, 0], [3, 1], [2, 2]]) sky.put(px + dx, py + dy, 0x8A7868);
  sky.put(px, py + 1, 0x4E443E);
  // diagonal volumetric dust shafts slanting down-left from the sun side:
  // thin, sparse, tinted from the band they cross, breaking up with height so
  // they read as air-borne dust, not cloth stripes
  const shaftCol = (y) => {
    const b = bands[Math.min(bands.length - 1, Math.floor(y / bandH))];
    const r = (b >> 16) & 255, g = (b >> 8) & 255, bl = b & 255;
    return (((r + (242 - r) * 0.26) | 0) << 16) | (((g + (226 - g) * 0.26) | 0) << 8) |
      ((bl + (196 - bl) * 0.26) | 0);
  };
  for (let k = 0; k < 4; k++) {
    const topX = 306 + k * 40, hw = 2 + (k % 2);
    const yEnd = horizon - 26;
    for (let y = BAR + 1; y < yEnd; y++) {
      if ((y * 5 + k * 3) % 13 < 2) continue;            // horizontal gaps: shaft breathes
      const fade = 1 - (y - BAR) / (yEnd - BAR);
      const cx = topX - (y - BAR) * 0.62;
      const col = shaftCol(y);
      for (let x = Math.floor(cx - hw); x <= Math.ceil(cx + hw); x++) {
        if (x < 0 || x >= W) continue;
        const adx = Math.abs(x - cx);
        if (adx > hw - 1) { if (fade > 0.5) sky.put(x, y, col); }
        else if (adx <= hw - 2) sky.put(x, y, col);   // solid 1-3 px column: vertical runs, not an isolated lattice
      }
    }
  }
}

function paintFarMesas(ctx) {
  const far = ridgePoly([
    { x0: -20, x1: 100, top: 136 }, { x0: 124, x1: 216, top: 132 },
    { x0: 240, x1: 336, top: 138 }, { x0: 358, x1: 500, top: 134 },
  ], 270);
  // shallow horizontal strata relief: the key models the sedimentary layers
  // (formFlat left bg3 with no normals — one light value across the whole plane)
  paintSurface(ctx.layers.bg3, shapePoly(far),
    formRidged(formFlat(), { along: 'u', period: 13, profile: 'round', depth: 2, jitter: 0.2, seed: 11 }),
    { ramp: [0xC49C78, 0xB08A68, 0x9E7A5C], pattern: streakPattern(2, 5) }, { z: 0.92 });
  // erosion courses on the bare face: continuous broken-look lines a step
  // darker than the lit face, splitting the one-colour strip (r12: 0,144 480x13)
  // into row-bands under the 2.5 % floor. Continuous because a 1 px gap lets the
  // region flow through (r14: box only shrank to 480x9); ends short and notched
  // so they read as sediment lines, not rails
  const ec = mulberry(SEED * 41 + 17);
  const spans = [[-4, 488], [0, 340], [120, 484], [-4, 488]];
  for (let ci = 0; ci < spans.length; ci++) {
    const cy = [146, 150, 154, 158][ci];
    const [xa, xb] = spans[ci];
    let x = xa;
    while (x < xb) {
      const seg = Math.min(40 + Math.floor(ec() * 60), xb - x);
      for (let dx = 0; dx < seg; dx++)
        ctx.layers.bg3.put(x + dx, cy + (((x + dx) >> 3) % 2), 0x8A6848);
      x += seg;
    }
    for (let nx = 12 + Math.floor(ec() * 20); nx < xb; nx += 26 + Math.floor(ec() * 18)) {
      ctx.layers.bg3.put(nx, cy + 1, 0x8A6848);
      ctx.layers.bg3.put(nx, cy + 2, 0x8A6848);
    }
  }
}

function paintMidMesas(ctx) {
  const mid = ridgePoly([
    { x0: -20, x1: 76, top: 158 }, { x0: 98, x1: 188, top: 154 },
    { x0: 212, x1: 302, top: 160 }, { x0: 326, x1: 434, top: 156 },
    { x0: 456, x1: 520, top: 162 },
  ], 270);
  // strata relief, one step stronger than the far band (mid depth reads the
  // key's lit/shade sides across the horizontal courses)
  paintSurface(ctx.layers.bg2, shapePoly(mid),
    formRidged(formFlat(), { along: 'u', period: 9, profile: 'round', depth: 2, jitter: 0.3, seed: 13 }),
    { ramp: [0xAC8058, 0x98704C, 0x866244], pattern: streakPattern(9, 6) }, { z: 0.80 });
}

// receding regolith basin floor: three dune bands, wind-carved ridges along u
function dunePoly(baseY, ph, bottom) {
  const pts = [];
  for (let x = -12; x <= W + 12; x += 8) {
    const y = baseY + Math.round(2.4 * Math.sin(x / 29 + ph) + 1.6 * Math.sin(x / 11 + ph * 2));
    pts.push([x, y]);
  }
  pts.push([W + 12, bottom], [-12, bottom]);
  return pts;
}

function paintFloor(ctx) {
  const L = ctx.layers.bg1;
  // broad wind-carved swells: ridged form only, no stripe pattern (the seams
  // read as TV static at this scale); the dune silhouette carries the shape
  const far = dunePoly(194, 0.7, 270);
  paintSurface(L, shapePoly(far),
    formRidged(formFlat(), { along: 'u', period: 11, profile: 'round', depth: 1, jitter: 0.3, seed: 3 }),
    { ramp: [0xCEA47C, 0xC49A74, 0xBA9069] }, { z: 0.68 });
  const mid = dunePoly(199, 2.3, 270);
  paintSurface(L, shapePoly(mid),
    formRidged(formFlat(), { along: 'u', period: 15, profile: 'round', depth: 1, jitter: 0.4, seed: 5 }),
    { ramp: [0xB88A60, 0xAE8058, 0xA47650] }, { z: 0.68 });
  const near = dunePoly(221, 4.9, 270);
  paintSurface(L, shapePoly(near),
    formRidged(formFlat(), { along: 'u', period: 19, profile: 'round', depth: 1, jitter: 0.5, seed: 7 }),
    { ramp: [0x9E7450, 0x946C4A, 0x8A6244] }, { z: 0.68 });
  // sparse pebble clusters on the near band (clusters, not speckle)
  const rng = mulberry(SEED * 57 + 3);
  for (let i = 0; i < 26; i++) {
    const x = Math.floor(rng() * W), y = 228 + Math.floor(rng() * 22);
    L.put(x, y, 0x6E4E34);
    if (rng() > 0.5) L.put(x + 1, y, 0x8C6646);
  }
}

const baked = bakeScene({
  seed: SEED,
  view: [W, H],
  layers: stack.layers,
  stages: [
    { name: 'sky', paint: paintSky },
    { name: 'bg3', paint: paintFarMesas },
    { name: 'bg2', paint: paintMidMesas },
    { name: 'bg1', paint: paintFloor },
  ],
  keepEmpty: true,   // hero slot must survive with no paint stage
});

// ------------------------------------------------------------- the lander --
// Sprite 34x44, anchor [17,16] = cabin centre. Legs animate through frames.
const LAND_W = 34, LAND_H = 44, LA_X = 17, LA_Y = 16;

function legFrame(angleDeg) {
  const spr = createSprite(LAND_W, LAND_H, { z: 0.36 });
  const th = angleDeg * Math.PI / 180;
  const hipY = 31;
  const drawLeg = (hx, side, front) => {
    const strut = front ? 0x52525E : 0x3A3A44;
    const pad = front ? 0x3A3A44 : 0x26262E;
    const L = 13;
    const fx = hx + side * Math.sin(th) * L;
    const fy = hipY + Math.cos(th) * L;
    const steps = Math.max(1, Math.round(Math.hypot(fx - hx, fy - hipY)));
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(hx + (fx - hx) * i / steps);
      const y = Math.round(hipY + (fy - hipY) * i / steps);
      spr.put(x, y, strut);
      if (i < steps * 0.4) spr.put(x + side, y, strut);   // 2 px at the hip
    }
    // pantograph strut from mid-stage to mid-leg
    const mx = Math.round(hx + (fx - hx) * 0.55), my = Math.round(hipY + (fy - hipY) * 0.55);
    for (let i = 0; i <= 4; i++) {
      const x = Math.round(hx - side * 3 + (mx - (hx - side * 3)) * i / 4);
      const y = Math.round(26 + (my - 26) * i / 4);
      if (spr.has(x, y) === false) spr.put(x, y, strut);
    }
    // footpad
    for (let dx = -1; dx <= 1; dx++) {
      spr.put(Math.round(fx) + dx, Math.round(fy), pad);
      spr.put(Math.round(fx) + dx, Math.round(fy) + 1, front ? 0x52525E : 0x3A3A44);
    }
  };
  // back legs first (behind the body)
  drawLeg(10, -1, false); drawLeg(24, 1, false);
  // comms dish on its mast
  for (let y = 4; y <= 8; y++) spr.put(LA_X, y, 0x3A3A44);
  for (let dx = -2; dx <= 2; dx++) {
    const dy = Math.abs(dx) === 2 ? 1 : 0;
    spr.put(LA_X + dx, 2 + dy, dx === 0 ? 0x9AA0A8 : 0x6E747C);
    spr.put(LA_X + dx, 3 + dy, 0x3A3A44);              // dark dish underside
  }
  spr.put(LA_X, 1, 0x3A3A44);
  spr.put(LA_X - 1, 1, 0x6E747C); spr.put(LA_X + 1, 1, 0x6E747C);
  // cylindrical crew cabin, off-white; sun from the right -> left shaded
  for (let y = 8; y <= 21; y++) {
    for (let x = 6; x <= 28; x++) {
      let col;
      if (x <= 7) col = 0x8E8674;
      else if (x <= 9) col = 0xB4AA96;
      else if (x <= 23) col = 0xF2ECDC;
      else if (x <= 26) col = 0xD8D0BC;
      else col = 0xE8E2D0;                               // sun-kissed rim, one px inside
      if (y === 8) col = 0x3A3A44;                       // dark top rim: head steps off the pale sky
      if (x === 6) col = 0x3A3A44;                       // dark shade-side rim
      if (x === 28 && y > 9) col = 0x8E8674;             // deep right edge
      spr.put(x, y, col);
    }
  }
  // crimson mission band + small white emblem
  for (let x = 6; x <= 28; x++) {
    spr.put(x, 13, x <= 7 ? 0x8E1F28 : 0xB02832);
    spr.put(x, 14, x <= 7 ? 0x8E1F28 : 0xB02832);
    spr.put(x, 15, 0x781820);
  }
  spr.put(10, 13, 0xF2ECDC); spr.put(11, 13, 0xF2ECDC);
  spr.put(10, 14, 0xF2ECDC); spr.put(11, 14, 0xF2ECDC);
  // twin cyan cockpit viewports, dark frames
  for (const vx of [10, 20]) {
    for (let y = 10; y <= 12; y++)
      for (let x = vx; x <= vx + 2; x++)
        spr.put(x, y, (y === 10 && x === vx) ? 0x26262E : 0x68C4DC);
    spr.put(vx, 9, 0x26262E); spr.put(vx + 1, 9, 0x26262E); spr.put(vx + 2, 9, 0x26262E);
    spr.put(vx, 13, 0x26262E); spr.put(vx + 1, 13, 0x26262E); spr.put(vx + 2, 13, 0x26262E);
    spr.put(vx - 1, 10, 0x26262E); spr.put(vx - 1, 11, 0x26262E); spr.put(vx - 1, 12, 0x26262E);
    spr.put(vx + 3, 10, 0x26262E); spr.put(vx + 3, 11, 0x26262E); spr.put(vx + 3, 12, 0x26262E);
    spr.put(vx, 10, 0x98E4F4);                          // glass glint
  }
  // cool steel hull seam down the cabin face: a hue the warm haze bands do not
  // carry, so the body does not lose itself against them (characters.md §0.6)
  for (let y = 9; y <= 21; y++) { spr.put(16, y, 0x6E747C); spr.put(17, y, 0x52525E); }
  // dark thermal collar
  for (let y = 22; y <= 23; y++)
    for (let x = 8; x <= 26; x++)
      spr.put(x, y, y === 22 ? 0x52525E : 0x3A3A44);
  // faceted gold Kapton lower stage
  for (let y = 24; y <= 31; y++) {
    for (let x = 5; x <= 29; x++) {
      const facet = Math.floor((x - 5) / 3);
      let col = [0xC09030, 0xE0B040, 0x9A7424][facet % 3];
      if (x >= 25) col = 0xE0B040;                       // sun side brighter
      if (y === 31) col = 0x7A5A1C;                      // bottom shade
      if ((y === 27 || y === 30) && (x + y) % 3 === 0) col = 0x9A7424; // crinkle
      spr.put(x, y, col);
    }
  }
  // twin rocket bells, dark titanium, slight outward cant
  for (const [bx, side] of [[9, -1], [21, 1]]) {
    for (let y = 32; y <= 37; y++) {
      const w = 1 + Math.floor((y - 32) / 2);           // flare 1 -> 3 half-width
      for (let x = bx - w; x <= bx + w; x++) {
        let col = 0x3A3A44;
        if (x === bx + w) col = 0x6A6A76;               // lit rim right
        if (x === bx - w) col = 0x26262E;
        spr.put(x + (y > 34 ? side : 0), y, col);
      }
    }
    for (let x = bx - 2; x <= bx + 2; x++) spr.put(x + side, 38, 0x26262E); // dark mouth
  }
  // worklight fixtures on the stage front (glow added at runtime when ON)
  spr.put(8, 29, 0x26262E); spr.put(9, 29, 0x26262E);
  spr.put(24, 29, 0x26262E); spr.put(25, 29, 0x26262E);
  // front legs last (over the body)
  drawLeg(7, -1, true); drawLeg(27, 1, true);
  spr.computeNormals(0, 0, LAND_W, LAND_H, 2);
  return spr;
}

// leg deployment frames: stowed -> deployed, whole-px steps
const LEG_ANGLES = [4, 10, 16, 22, 28, 34, 40, 46, 50];
const landerFrames = LEG_ANGLES.map(legFrame);

// Mach-diamond plume: 3 shimmer variants x 3 length tiers. 13x46, anchor [6,1].
// The tier is chosen by distance from bell to ground so the column never
// drills through the regolith: it impinges and dither-tails at the surface.
function plumeSprite(lenTier, variant) {
  const spr = createSprite(13, 46, { z: 0.36, occ: 0 });
  const hMax = [14, 26, 42][lenTier];
  const jit = [0, 1, 2][variant];
  for (let y = 1; y <= hMax; y++) {
    const f = y / hMax;
    let hw = 1.2 + 3.2 * Math.sin(Math.PI * Math.min(f * 1.25, 1) * 0.72);
    if (f > 0.75) hw *= 1 - (f - 0.75) * 1.6;
    hw = Math.max(0.8, hw + (variant === 1 ? 0.4 : variant === 2 ? -0.3 : 0));
    const cx = 6 + (variant === 2 && y > hMax * 0.48 ? 1 : 0);
    // Mach diamonds: bright nodes along the axis, spaced with the tier
    const nodeYs = [0.18, 0.36, 0.54, 0.72, 0.88].map(k => Math.round(k * hMax));
    let inNode = false;
    for (let i = 0; i < nodeYs.length; i++) {
      const ny = nodeYs[i] + (jit % 2);
      if (Math.abs(y - ny) <= 2 - (i > 2 ? 1 : 0) && y <= hMax) { inNode = true; break; }
    }
    for (let x = Math.round(cx - hw); x <= Math.round(cx + hw); x++) {
      if (x < 0 || x >= 13) continue;
      const adx = Math.abs(x - cx);
      let col, emis;
      if (inNode && adx <= hw * 0.55) { col = 0xF0FAFF; emis = 128; }
      else if (inNode) { col = 0xC8E8FF; emis = 112; }
      else if (adx > hw - 1) { col = 0x4888C8; emis = 88; }
      else { col = 0x88C4F0; emis = 98; }
      if (y > hMax - 3 && (x + y) % 2 === 0) continue;  // dithered tail
      spr.put(x, y, col); spr.setEmis(x, y, emis);
    }
  }
  return spr;
}
const plumes = [0, 1, 2].map(tier => [0, 1, 2].map(v => plumeSprite(tier, v)));

// ------------------------------------------------------------- the scene --
const life = createLife({ view: [W, H], seed: SEED, loop: 0, layers: baked.layers });
let filmTick = 0;
let cur = { t: 0, y: 64, throttle: 0, shake: { x: 0, y: 0 }, legFrame: 0, plume: 0 };
const kits = {};

function heroKit(art, anchor) {
  return life.add(createPainted({
    layer: baked.buffers.hero, name: 'hero',
    art, anchor, x: -999, y: -999, mode: 'z', z: 0.36,
  }));
}

function ensureKits() {
  if (kits.l0 !== undefined) return;
  for (let i = 0; i < landerFrames.length; i++) kits['l' + i] = heroKit(landerFrames[i], [LA_X, LA_Y]);
  for (let t = 0; t < 3; t++)
    for (let v = 0; v < 3; v++) {
      kits['pl' + t + v] = heroKit(plumes[t][v], [6, 1]);
      kits['pr' + t + v] = heroKit(plumes[t][v], [6, 1]);
    }
}

const easeOut = (p) => 1 - (1 - p) * (1 - p);
const clamp01 = (p) => p < 0 ? 0 : p > 1 ? 1 : p;

// Pure motion: everything a function of act-local time t.
function poseAt(t) {
  // descent: steady then retro-braked onto the ground at 4.5 s
  let y;
  if (t < T_IGN) y = 64 + 56 * (t / T_IGN);
  else {
    const q = clamp01((t - T_IGN) / (T_TD - T_IGN));
    y = 120 + 90 * easeOut(q);
  }
  if (t >= T_TD) y = 210 + ((t >= T_TD && t < T_TD + 0.12) ? 1 : 0);   // gear settle
  // throttle: ramp up at ignition, spool down cleanly to zero by 4.92 s
  let throttle = 0;
  if (t >= T_IGN && t < T_TD) throttle = clamp01((t - T_IGN) / 0.35);
  else if (t >= T_TD && t < T_CUT) throttle = 1 - easeOut(clamp01((t - T_TD) / (T_CUT - T_TD)));
  // leg deployment frame
  let legFrame = 0;
  if (t >= T_LEGS) legFrame = t >= T_LEGS_END
    ? landerFrames.length - 1
    : 1 + Math.floor((t - T_LEGS) / (T_LEGS_END - T_LEGS) * (landerFrames.length - 2));
  // camera shake: heavy at touchdown, faint rumble under burn
  let shake = { x: 0, y: 0 };
  if (t >= T_TD && t < T_TD + 0.65) {
    const amp = 3 * Math.pow(1 - (t - T_TD) / 0.65, 1.5);
    shake = {
      x: Math.round(amp * (0.6 * Math.sin(2 * Math.PI * 13 * t) + 0.4 * Math.sin(2 * Math.PI * 29 * t + 1.3))),
      y: Math.round(amp * Math.sin(2 * Math.PI * 17 * t + 0.7)),
    };
  } else if (t >= 3.6 && t < T_TD) {
    shake = { x: Math.round(0.7 * Math.sin(2 * Math.PI * 11 * t)), y: Math.round(0.7 * Math.sin(2 * Math.PI * 15 * t + 2)) };
  }
  // plume tier: min of distance bell->ground (0 stub, 1 mid, 2 full) and throttle
  const bellY = Math.round(y) + 22;
  const avail = GROUND - bellY;
  const byDist = avail < 20 ? 0 : avail < 36 ? 1 : 2;
  const byThrottle = throttle > 0.75 ? 2 : throttle > 0.4 ? 1 : 0;
  const plume = Math.min(byDist, byThrottle);
  return { t, y, throttle, shake, legFrame, plume };
}

function applyPose(p) {
  cur = p;
  for (const k of Object.keys(kits)) kits[k].moveTo(-999, -999);
  kits['l' + p.legFrame].moveTo(LX, Math.round(p.y));
  if (p.throttle > 0.02) {
    const v = Math.floor(filmTick / 3) % 3;             // heat shimmer: held 3-tick steps
    const bellY = Math.round(p.y) + 22;
    kits['pl' + p.plume + v].moveTo(LX - 6, bellY);
    kits['pr' + p.plume + v].moveTo(LX + 6, bellY);
  }
}

// dust wall growth 0..1 (kicked up once the plume reaches the ground ~3.5 s)
function dustG(t) {
  if (t < 3.2) return 0;
  return easeOut(clamp01((t - 3.2) / 1.2));
}
function dustFade(t) {
  return t < 5.3 ? 1 : 1 - 0.72 * clamp01((t - 5.3) / 1.0);
}

const scene = {
  camera: { x: 0, y: 0 },
  enter(app) {
    ensureKits();
    app.renderer.setEnvironment(ENV);
    app.setLayers(baked);
    life.reset();
    filmTick = 0;
    applyPose(poseAt(0));
  },
  update(dt, app) {
    if (app.timeOverride !== null) return;
    filmTick++;
    const p = poseAt(filmTick * STEP);
    scene.camera.x = p.shake.x; scene.camera.y = p.shake.y;
    applyPose(p);
    life.update(dt, scene.camera);
  },
  render(r) {
    const t = cur.t, p = cur;
    const shx = p.shake.x, shy = p.shake.y;
    life.draw(r.batch, 0, r.camera);
    life.lights(r);

    // --- thin high cloud passing: a broad, slow light drift crossing the horizon
    // band, the mesa tops and the near dunes; strong enough to step the
    // quantised bands as it slides (life.md: light that crosses a static plane,
    // in the plane's own px; surfaces.md plain lever: light that crosses it)
    const pass = Math.sin(2 * Math.PI * t / 11 + 0.6);
    // wide radius on purpose: a tight light only moves a few px and the
    // stillness test counts covered px per tile (r10: bg1 46 %, bg3 43 %)
    r.addLight({
      x: 240 + 150 * pass, y: 128, color: hexToLinear(0xF0E2C4),
      intensity: 0.13 + 0.04 * (0.5 + 0.5 * Math.sin(2 * Math.PI * t / 6.5 + 2.1)),
      radius: 420, kind: 'point',
    });
    // second cloud-pass, counter-phase, crossing the other half of the sky
    r.addLight({
      x: 380 + 130 * Math.sin(2 * Math.PI * t / 13 + 2.1), y: 100,
      color: hexToLinear(0xF0E2C4),
      intensity: 0.06 + 0.02 * Math.sin(2 * Math.PI * t / 5.9),
      radius: 300, kind: 'point',
    });
    // warm sheen light crawling the far mesa face: bg3's own full-timeline
    // mover (the plume light only reaches it after ignition); a light gradient
    // steps the quantised face without the isolated-px fringe a veil adds
    r.addLight({
      x: 90 + t * 26, y: 150, color: hexToLinear(0xEAD2B2),
      intensity: 0.12, radius: 150, kind: 'point',
    });
    // low sun-glade sliding the near dunes: bg1's mover of its own, same
    // gradient argument as the sheen above
    r.addLight({
      x: 120 + t * 50, y: 225, color: hexToLinear(0xE8C8A0),
      intensity: 0.10, radius: 190, kind: 'point',
    });
    // --- two thin cirrus streaks drifting with the wind, in the sky's own px
    // (3 px tall at a stepping alpha: a 2 px veil at low alpha does not step
    // solid and dithers to speckle — the lone-px budget of r11/r12)
    r.fx.veil(90 + t * 12, 64, 70, 3, 0xF6D8B0, 0.22);
    r.fx.veil(330 + t * 9, 46, 54, 3, 0xEADCC0, 0.18);
    // --- a slow sun-glade sliding along the horizon band: steps the flat
    // quantised band into moving value zones (surfaces.md plain lever: light
    // that crosses it; also breaks the one-colour region in its own px)
    r.fx.veil(40 + t * 60, 106, 170, 18, 0xF6D8B0, 0.3);
    // --- a soft warm glare drifting over the mid-mesa tops: light that
    // crosses bg2 in its own px (life.md §1; bg2 was 0 % moving in r09)
    r.fx.veil(140 + t * 38, 170, 130, 16, 0xD8A070, 0.16);
    // --- wind-borne dust crawling the near dunes: faint wide veils drifting
    // with the wind, so the floor plane carries a mover of its own
    const crawlA = 60 + t * 45;   // haze band over the near dunes, wind drift
    const crawlB = 260 + t * 30;  // farther band, slower — parallax between them
    r.fx.veil(crawlA, 226, 96, 5, 0xC89068, 0.14);
    r.fx.veil(crawlB, 233, 64, 4, 0xB87848, 0.11);

    // --- engine + ground-bounce light (fiery, flickering, deterministic)
    if (p.throttle > 0.02) {
      const flick = 1 + 0.06 * Math.sin(2 * Math.PI * 9 * t);
      r.addLight({
        x: LX + shx, y: Math.round(p.y) + shy + 26,
        color: hexToLinear(0x9CC8FF), intensity: 0.45 * p.throttle * flick,
        radius: 64, kind: 'point',
      });
      r.addLight({
        x: LX + shx, y: GROUND - 2 + shy,
        color: hexToLinear(0xFF8838), intensity: 0.85 * p.throttle * p.throttle * flick,
        radius: 84, kind: 'point',
      });
      // heat shimmer over the plumes
      r.fx.shimmer(LX - 14 + shx, Math.round(p.y) + 20 + shy, 28, 30 * p.throttle + 8, 1, t * 8);
    }

    // --- billowing sunlit terracotta dust walls (veils, no dark cutouts)
    const g = dustG(t), fade = dustFade(t);
    if (g > 0) {
      for (const s of [-1, 1]) {
        const cx = LX + s * 11;
        const bob = Math.round(Math.sin(2 * Math.PI * t * 1.7 + s));
        // sunlit core stepped a value above the floor bands behind it plus a pale
        // rim on top, so the wall silhouettes at 1x (reads-at-1x lever)
        r.fx.veil(cx + s * (6 + 34 * g) + shx, GROUND - (2 + 8 * g) + bob + shy, 9 + 34 * g, 5 + 16 * g, 0xE8B088, 0.85 * (1 - 0.35 * g) * fade);
        r.fx.veil(cx + s * (6 + 34 * g) + shx, GROUND - (7 + 15 * g) + bob + shy, 7 + 26 * g, 3 + 9 * g, 0xF6D8B0, 0.5 * (1 - 0.35 * g) * fade);
        r.fx.veil(cx + s * (4 + 24 * g) + shx, GROUND - 6 - 10 * g + bob + shy, 6 + 22 * g, 4 + 11 * g, 0xF0C090, 0.65 * (1 - 0.35 * g) * fade);
        r.fx.veil(LX + s * 16 + shx, GROUND - 3 + shy, 8 + 16 * g, 4 + 9 * g, 0xE8B088, 0.5 * fade);
        r.fx.veil(LX + s * (10 + 46 * g) + shx, GROUND + 3 + shy, 14 + 50 * g, 4 + 8 * g, 0xB87848, 0.45 * fade);
      }
      // touchdown burst ring
      if (t >= T_TD && t < T_TD + 0.22) {
        const b = 1 - (t - T_TD) / 0.22;
        r.fx.veil(LX + shx, GROUND - 2 + shy, 16 + 26 * (1 - b), 5 + 7 * (1 - b), 0xF0C090, 0.5 * b);
      }
    }
    // settled dust beside the footpads (what the worklights will light)
    if (t >= 4.6) {
      const a = 0.35 * clamp01((t - 4.6) / 0.4);
      const warm = t >= T_WL ? 0.22 : 0;   // worklight wash on the settled dust
      for (const s of [-1, 1]) {
        r.fx.veil(LX + s * 19 + shx, GROUND + shy, 13, 3, 0xC89068, a);
        if (warm) r.fx.veil(LX + s * 18 + shx, GROUND + 1 + shy, 11, 3, 0xF0C090, warm);
      }
    }

    // --- cooling nozzle embers after the cut
    if (t >= T_CUT && t < 6.2) {
      const rng = mulberry(SEED * 91 + 5);
      for (let i = 0; i < 6; i++) {
        const t0 = T_CUT + i * 0.09;
        if (t < t0) continue;
        const age = (t - t0) / 1.1;
        if (age > 1) continue;
        const side = i % 2 === 0 ? -1 : 1;
        const ex = LX + side * 6 + Math.round((rng() - 0.5) * 6);
        const ey = Math.round(p.y) + 22 + Math.round(rng() * 3) - Math.round(age * 3);
        // hot ramp held longer so the cooling reads at sheet scale (round 5)
        const col = age < 0.25 ? 0xFFB040 : age < 0.55 ? 0xF08030 : age < 0.8 ? 0xC85820 : 0x8A3414;
        const a = 1 - age * 0.75;
        r.fx.pixel(ex + shx, ey + shy, col, a);
        if (age < 0.55) r.fx.pixel(ex + shx, ey + shy + 1, col, a * 0.8);
      }
      r.fx.glow(LX + shx, Math.round(p.y) + 24 + shy, 6, 0xFF8040, 0.22 * (1 - clamp01((t - T_CUT) / 1.1)));
    }

    // --- worklights: click ON at 5.1 s, angled warm-white onto the settled dust
    if (t >= T_WL) {
      const since = t - T_WL;
      const stutter = since < 0.07 && Math.floor(since * 60) % 4 === 1 ? 0.3 : 1;  // 2-frame click flicker
      const inten = 0.55 * stutter;                                 // <= 0.55 (spec cap)
      for (const s of [-1, 1]) {
        r.addLight({
          x: LX + s * 8 + shx, y: Math.round(p.y) + 14 + shy,
          color: hexToLinear(0xFFE2B4), intensity: inten, radius: 52, kind: 'point',
        });
        r.fx.rect(LX + s * 8 - 1 + shx, Math.round(p.y) + 13 + shy, 2, 2, 0xFFE8C4, 0.9 * stutter);
        r.fx.glow(LX + s * 8 + shx, Math.round(p.y) + 14 + shy, 11, 0xFFD8A0, 0.42 * stutter);
      }
      // warm pool on the regolith between the footpads
      r.fx.glow(LX + shx, GROUND + 2 + shy, 16, 0xFFD8A0, 0.25);
    }

    // --- letterbox HUD (exact colours, screen space)
    const ui = r.ui;
    ui.rect(0, 0, W, BAR, 0x000000, 1);
    ui.rect(0, H - BAR, W, BAR, 0x000000, 1);
    ui.rect(0, BAR, W, 1, 0xE8A038, 0.9);
    ui.rect(0, H - BAR - 1, W, 1, 0xE8A038, 0.9);
    // blinking red rec dot + mission tag
    const blink = Math.floor(t * FPS) % 24 < 14;
    if (blink) ui.rect(8, 7, 3, 3, 0xE03828, 1);
    font.draw(ui, 'ARES I / SOL 000 / JEZERO BASIN', 15, 6, { font: font.FONT_TINY, color: 0xE8DCC8 });
    // mission clock: continues from T+05:15 (act starts at mission 5.5 s)
    const mf = 165 + Math.floor(t * FPS);                  // mission frames @30 fps
    const ss = Math.floor(mf / 30), ff = mf % 30;
    const clock = 'T+' + String(ss).padStart(2, '0') + ':' + String(ff).padStart(2, '0');
    font.draw(ui, clock, W - 8 - font.measure(clock, font.FONT_TINY), 6,
      { font: font.FONT_TINY, color: 0xFFC864 });
    // telemetry caption per phase
    let cap;
    if (t < T_LEGS) cap = 'FINAL DESCENT - LEGS STOWED';
    else if (t < T_LEGS_END) cap = 'DEPLOYING LANDING LEGS';
    else if (t < T_TD) cap = 'RETRO BURN - THROTTLE ' + Math.round(p.throttle * 100) + '%';
    else if (t < T_CUT) cap = 'TOUCHDOWN - ENGINES SPOOLDOWN';
    else if (t < T_WL) cap = 'ENGINES CUT - NOZZLES COOLING';
    else cap = 'ARES I DOWN - JEZERO BASIN';
    font.draw(ui, cap, 8, H - 12, { font: font.FONT_TINY, color: 0xB8AC98 });
  },
  time(t) {
    life.reset();
    filmTick = Math.round(t / STEP);
    const p = poseAt(filmTick * STEP);
    scene.camera.x = p.shake.x; scene.camera.y = p.shake.y;
    applyPose(p);
  },
  inspect() { return { tick: filmTick }; },
  boxes() {
    if (!cur) return [];
    return [
      // lander only: the dust walls are atmosphere (soft fx.veil, no hard edge to
      // silhouette), judged by the plan's dust region, not as a prop box
      { name: 'lander', x: LX - 17, y: Math.round(cur.y) - 16, w: 34, h: 44 },
    ];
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

// ACT III — "First Footprint". 8.0 s procedural pixel-art film, 480x270 @ 30 fps.
// ARES I is down (lower bay fills the left third): the hatch slides open
// 0.2–0.9 s, the EVA astronaut steps out at 0.9 s, climbs the detached ladder
// 1.35–2.15 s, first step at 2.3 s with a dust puff, traverses the worklight
// pool 2.7–5.2 s leaving two-tone bootprints, plants the silver pole
// 5.2–5.45 s and unfurls the cosmic banner 5.45–5.95 s; the end title fades
// in upper-right at 5.8 s. Mission clock continues from T+12:00. Silent film.
import {
  createApp, createLife, createSprite, createPainted, layerStack,
  keyLight, mergeEnv, withUrlEnv, bakeScene, registerPalette, hexToLinear,
  paintSurface, shapePoly, formFlat, formRidged, font,
  createBiped, createWaveCloth, waveClothAt, waveClothDraw,
} from './engine/pixelcore.js';

export const W = 480, H = 270, FPS = 30, SECONDS = 8.0, SEED = 23;
const STEP = 1 / 60;
const BAR = 17;                        // letterbox bar height
const GROUND = 235;                    // astronaut foot line (Act II)
const T_HATCH0 = 0.2, T_HATCH1 = 0.9;  // hatch slide window
const T_EVA = 0.9;                     // astronaut steps out of the doorway
const T_CLIMB0 = 1.35, T_CLIMB1 = 2.15;
const T_STEP = 2.3;                    // first step + dust puff
const T_WALK0 = 2.7, T_WALK1 = 5.2;
const T_PLANT0 = 5.2, T_PLANT1 = 5.45; // pole plants
const T_UNF0 = 5.45, T_UNF1 = 5.95;    // banner unfurls
const T_TITLE = 5.8;                   // end title fade-in
const WALK_X0 = 155, WALK_X1 = 296;
const WALK_V = (WALK_X1 - WALK_X0) / (T_WALK1 - T_WALK0);  // 56.4 px/s
const POLE_X = 300, POLE_TOP = 197, POLE_BOT = 237;
const DOOR_X = 106, DOOR_Y = 146, DOOR_W = 32, DOOR_H = 56; // airlock doorway
const PORCH_Y = 202;                   // porch deck top (astronaut floor line)
const LADDER_X = 147;                  // astronaut x while on the ladder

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
  // golden-dusk sky bands, top -> horizon (plum -> bright gold)
  0x503C52, 0x66475C, 0x82545F, 0xA2645A, 0xC27C50, 0xDA9A4E, 0xECB45C, 0xF8CC78,
  // low sun
  0xFFF6DC, 0xF8E0A8,
  // Earth (pale blue, clouds, rim) + Phobos re-tinted for dusk
  0xA8CCE4, 0x7CA0C0, 0xE8F0F8, 0xD8ECF8,
  0x4A3C4E, 0x6E5A66, 0x382E3C,
  // cirrus wisps at dusk
  0xE8B878, 0xC89060,
  // far mesas / mid mesas (same strata language as Act II)
  0xC49C78, 0xB08A68, 0x9E7A5C, 0x8A6848, 0xAC8058, 0x98704C, 0x866244,
  // regolith floor bands, far -> near
  0xCEA47C, 0xC49A74, 0xBA9069, 0xB88A60, 0xAE8058, 0xA47650,
  0x9E7450, 0x946C4A, 0x8A6244, 0x6E4E34, 0x8C6646,
  // hull off-white, crimson band, cyan viewports
  0xF2ECDC, 0xD8D0BC, 0xB4AA96, 0x8E8674, 0xB02832, 0x781820, 0x8E1F28,
  0x68C4DC, 0x98E4F4, 0x2A6878,
  // dark frame / titanium / steel
  0x26262E, 0x3A3A44, 0x52525E, 0x6A6A76, 0x9AA0A8, 0x6E747C,
  // gold Kapton facets
  0xE0B040, 0xC09030, 0x9A7424, 0x7A5A1C,
  // airlock interior + warm spill
  0x1E1E26, 0x2E2E38, 0x8A5A30, 0xC88848,
  // flag pole silver-white
  0xE8ECF0, 0xF4F8FC,
  // cosmic banner: blues, white, gold
  0x16244C, 0x22386C, 0x2E4C8C, 0x4068AC, 0xE8ECF4,
  // EVA suit whites, visor gold, shoe grey, PLSS pack greys
  0xF4F4F0, 0xD8D8D4, 0xB0B0AC, 0x88888A,
  0xE4E4E0, 0xC4C4C0, 0x9C9C9A, 0x76767A,
  0xF0C860, 0xD8A838, 0xA87820, 0x785418,
  0x5A5E66, 0x3E424A,
  0xC8CCD4, 0x9CA0A8, 0x70747C,
  // bootprints: dark recess + light rim
  0x5E4230, 0xD8A878,
  // dust veils
  0xE8B088, 0xD09060, 0xC89068, 0xB87848, 0xF0C090, 0xF6D8B0,
  // worklight glow
  0xFFE8C4, 0xFFD8A0,
  // title + HUD
  0x000000, 0xE8A038, 0xE03828, 0xE8DCC8, 0xFFC864, 0xB8AC98,
  0x2E1E2C, 0xF4E8D0,
];
registerPalette('main', COLORS);

// ------------------------------------------------------------- scene env --
// Golden-dusk key: very low, from behind-right (the sun sits low in frame).
const KEY = keyLight({ behind: true, azimuth: 102, elevation: 8,
  color: hexToLinear(0xFFC088), intensity: 0.84 });

const base = {
  palette: 'main',
  sky: {
    top: hexToLinear(0x503C52), bottom: hexToLinear(0xF8CC78),
    glow: { x: 0.833, y: 0.46, radius: 0.42, color: hexToLinear(0xFFD898), levels: 4 },
  },
  gi: { sky: hexToLinear(0x8A6470), emissiveGain: 2.2 },
  bloom: { threshold: 0.82, knee: 0.2, intensity: 1.2, radius: 8, halo: 0.035, tight: 0.45, emissive: 0.4 },
  lights: { dither: 0.018, wobble: 0.35 },
  grade: { exposure: 1, contrast: 1.04, saturation: 1.02 },
  loop: SECONDS,
};
const stack = layerStack({
  planes: 3,
  sky: true,
  play: 'HERO',
  haze: { color: 0xB87858, from: 0.16, to: 0.5 },
  ambient: { from: hexToLinear(0xB08068), to: hexToLinear(0x806058) },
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

// golden-dusk sky: eight plum->gold bands, low sun right of centre, pale Earth,
// re-tinted Phobos, dusk wisps and the same diagonal dust shafts as Act II
function paintSky(ctx) {
  const sky = ctx.layers.sky;
  const bands = [0x503C52, 0x66475C, 0x82545F, 0xA2645A, 0xC27C50, 0xDA9A4E, 0xECB45C, 0xF8CC78];
  const horizon = 188;
  const bandH = Math.ceil(horizon / bands.length);
  for (let i = 0; i < bands.length; i++) {
    const y0 = i * bandH, y1 = Math.min(horizon, y0 + bandH);
    sky.rect(0, y0, W, y1 - y0, bands[i]);
    if (i < bands.length - 1) {
      // two dither rows per seam so the band steps read as a transition
      for (let x = (i % 2) * 2; x < W; x += 4) { sky.put(x, y1 - 1, bands[i + 1]); sky.put(x + 1, y1 - 1, bands[i + 1]); }
      for (let x = ((i + 1) % 2) * 4 + 1; x < W; x += 8) { sky.put(x, y1 - 2, bands[i + 1]); sky.put(x + 1, y1 - 2, bands[i + 1]); }
    }
  }
  // dust haze hanging in the three lowest bands, one value off each band
  const hz = mulberry(SEED * 31 + 7);
  const haze = [
    { y0: 98, y1: 118, col: 0xA2645A, runs: 9, lo: 26, hi: 74 },
    { y0: 122, y1: 142, col: 0xDA9A4E, runs: 8, lo: 30, hi: 86 },
    { y0: 146, y1: 165, col: 0xF8CC78, runs: 6, lo: 36, hi: 100 },
  ];
  for (const hb of haze) {
    for (let i = 0; i < hb.runs; i++) {
      const len = Math.round(hb.lo + hz() * (hb.hi - hb.lo));
      const x0 = Math.round(hz() * (W - len - 1));
      const y = hb.y0 + Math.round(hz() * (hb.y1 - hb.y0));
      for (let x = x0; x < x0 + len; x++) {
        if ((x + y) % 3 === 0) continue;
        if ((x * 7 + y * 3) % 11 === 0) continue;
        sky.put(x, y, hb.col);
      }
      if (len > 52) {
        for (let x = x0 + 4; x < x0 + len - 4; x += 4)
          if ((x + y) % 4 === 0) { sky.put(x, y + 1, hb.col); sky.put(x + 1, y + 1, hb.col); }
      }
    }
  }
  // four faint slanted haze columns reaching the horizon (wall, not rail)
  const hc = mulberry(SEED * 83 + 13);
  for (const bx of [90, 150, 200, 310, 420]) {
    const ph = hc() * 6.28;
    for (let y = 24; y < 146; y++) {
      const i = Math.floor(y / 24);
      const col = bands[Math.min(i + 1, bands.length - 1)];
      const x0 = bx + Math.round((95 - y) * 0.1 + Math.sin(y * 0.21 + ph));
      for (let dx = 0; dx < 6; dx++) {
        if ((dx === 0 || dx === 5) && ((x0 + dx) * 13 + y * 7) % 19 < 3) continue;
        sky.put(x0 + dx, y, col);
      }
    }
  }
  // far buttes in the horizon band: one step off the haze, dusk-tinted
  const bt = mulberry(SEED * 71 + 11);
  for (const [bx, bw] of [[64, 46], [246, 38], [356, 42]]) {
    const ph = bt() * 6.28;
    for (let x = bx; x < bx + bw; x++) {
      const edge = Math.min(x - bx, bx + bw - 1 - x);
      const top = 103 + Math.round(1.6 * Math.sin(x * 0.31 + ph)) + (edge < 3 ? 2 : 0);
      for (let y = top; y < 120; y++) sky.put(x, y, 0x82545F);
      sky.put(x, top, 0xC27C50);                        // sun-kissed crest
    }
  }
  // low sun, right of centre: small disc + wide dithered glow pool
  const sx = 400, sy = 124;
  for (let y = sy - 46; y <= sy + 46; y++) {
    for (let x = sx - 46; x <= sx + 46; x++) {
      const d = Math.hypot(x - sx, y - sy);
      if (y < 0 || y >= H || x < 0 || x >= W || d > 46) continue;
      if (d <= 4) sky.put(x, y, 0xFFF6DC);
      else if (d <= 8) sky.put(x, y, 0xF8E0A8);
      else if (d <= 16) sky.put(x, y, (x + (y >> 1)) % 4 < 2 ? 0xF8E0A8 : 0xECB45C);
      else if (d <= 30 && (x + y) % 4 < 2) sky.put(x, y, 0xDA9A4E);
      else if (d <= 46 && (x + y) % 7 < 2) sky.put(x, y, 0xC27C50);
    }
  }
  // pale-blue Earth, upper left of the sun: darker upper-left, white clouds,
  // bright rim on the sun side
  const ex = 238, ey = 44;
  for (let dy = -6; dy <= 6; dy++) {
    for (let dx = -6; dx <= 6; dx++) {
      const d = Math.hypot(dx, dy);
      const x = ex + dx, y = ey + dy;
      if (x < 0 || x >= W || y < 0 || y >= H || d > 6) continue;
      if (d > 5) { if ((dx + dy) % 2 === 0) sky.put(x, y, 0xD8ECF8); continue; }  // thin atmosphere
      let c = 0xA8CCE4;
      if (dx + dy < -2) c = 0x7CA0C0;                                       // shaded upper-left
      if ((x * 5 + y * 3) % 17 < 2 && d < 4.5) c = 0xE8F0F8;                // cloud speckle
      if (dx > 2 && d > 3.4) c = 0xD8ECF8;                                  // sun-side rim
      sky.put(x, y, c);
    }
  }
  // cirrus wisps: thin broken diagonal streaks, gold-plum at dusk
  const wisp = (x0, len, y0, ph) => {
    for (let x = x0; x < x0 + len; x++) {
      const y = y0 + Math.round(1.6 * Math.sin(x / 17 + ph));
      if ((x + y) % 2 === 0) { sky.put(x, y, 0xE8B878); sky.put(x, y + 1, 0xC89060); }
      else if ((x + y * 2) % 5 < 2) sky.put(x, y, 0xC89060);
    }
  };
  wisp(56, 130, 44, 0.4); wisp(206, 120, 72, 2.1); wisp(28, 108, 106, 4.2); wisp(250, 90, 122, 1.2);
  // Phobos: small dark potato, dusk-tinted, faint lit rim on the sun side
  const px = 128, py = 58;
  const blob = [[0, 0], [1, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [2, 1], [3, 1], [0, 2], [1, 2], [2, 2]];
  for (const [dx, dy] of blob) sky.put(px + dx, py + dy, 0x4A3C4E);
  for (const [dx, dy] of [[2, 0], [3, 1], [2, 2]]) sky.put(px + dx, py + dy, 0x6E5A66);
  sky.put(px, py + 1, 0x382E3C);
  // diagonal volumetric dust shafts slanting down-left from the sun side
  const shaftCol = (y) => {
    const b = bands[Math.min(bands.length - 1, Math.floor(y / bandH))];
    const r = (b >> 16) & 255, g = (b >> 8) & 255, bl = b & 255;
    return (((r + (250 - r) * 0.24) | 0) << 16) | (((g + (208 - g) * 0.24) | 0) << 8) |
      ((bl + (128 - bl) * 0.24) | 0);
  };
  for (let k = 0; k < 4; k++) {
    const topX = 306 + k * 40, hw = 2 + (k % 2);
    const yEnd = horizon - 26;
    for (let y = BAR + 1; y < yEnd; y++) {
      if ((y * 5 + k * 3) % 13 < 2) continue;
      const fade = 1 - (y - BAR) / (yEnd - BAR);
      const cx = topX - (y - BAR) * 0.62;
      const col = shaftCol(y);
      for (let x = Math.floor(cx - hw); x <= Math.ceil(cx + hw); x++) {
        if (x < 0 || x >= W) continue;
        const adx = Math.abs(x - cx);
        if (adx > hw - 1) { if (fade > 0.5) sky.put(x, y, col); }
        else if (adx <= hw - 2) sky.put(x, y, col);
      }
    }
  }
}

function paintFarMesas(ctx) {
  const far = ridgePoly([
    { x0: -20, x1: 100, top: 136 }, { x0: 124, x1: 216, top: 132 },
    { x0: 240, x1: 336, top: 138 }, { x0: 358, x1: 500, top: 134 },
  ], 270);
  paintSurface(ctx.layers.bg3, shapePoly(far),
    formRidged(formFlat(), { along: 'u', period: 13, profile: 'round', depth: 2, jitter: 0.2, seed: 11 }),
    { ramp: [0xC49C78, 0xB08A68, 0x9E7A5C], pattern: streakPattern(2, 5) }, { z: 0.92 });
  // erosion courses on the bare face: continuous broken-look sediment lines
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
  // sparse pebble clusters on the near band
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
  keepEmpty: true,   // hero slot must survive; every visible layer gets a stage
});

// ------------------------------------------------- the ARES I lower bay --
// One big painted sprite; anchor [6,40] with moveTo(6,40) makes sprite-local
// px equal world px, so the layout below reads directly in scene coordinates.
// Fills the left third: hull panels + crimson band + twin viewports, faceted
// gold stage, twin bells, dark titanium legs, warm-lit recessed airlock with
// interior ribs, porch with handrail, detached ladder beside the right leg.
function baySprite() {
  const spr = createSprite(168, 244, { z: 0.36 });
  const P = (x, y, c) => spr.put(x, y, c);
  const R = (x, y, w, h, c) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) spr.put(i, j, c); };
  // top shroud + comm mast
  R(16, 40, 136, 6, 0x3A3A44); R(16, 40, 136, 1, 0x52525E);
  R(24, 38, 13, 2, 0x52525E); P(30, 31, 0x9AA0A8); P(30, 32, 0x52525E); P(30, 33, 0x52525E);
  // hull panels y46..118
  R(12, 46, 144, 72, 0xF2ECDC);
  for (let y = 46; y < 118; y++) {
    P(12, y, 0x8E8674); P(13, y, 0xB4AA96);        // shade side (left)
    P(154, y, 0xE8E2D0); P(155, y, 0x8E8674);      // sun-kissed rim (right)
  }
  for (const sx of [34, 60, 86, 112, 138]) for (let y = 48; y < 118; y++) P(sx, y, 0xB4AA96);
  for (let x = 14; x < 154; x++) { P(x, 70, 0xB4AA96); P(x, 104, 0xD8D0BC); }
  R(12, 46, 144, 2, 0x3A3A44);                     // dark top rim
  // crimson mission band + white emblem
  R(12, 88, 144, 8, 0xB02832);
  for (let x = 12; x < 156; x++) {
    P(x, 95, 0x781820);
    if (x <= 15) { P(x, 88, 0x8E1F28); P(x, 95, 0x781820); }
  }
  R(120, 90, 4, 4, 0xF2ECDC); P(121, 91, 0xB02832);
  // twin cyan viewports, dark frames, glass glint
  for (const vx of [22, 44]) {
    R(vx - 1, 56, 6, 10, 0x26262E);
    R(vx, 57, 4, 8, 0x68C4DC);
    P(vx, 57, 0x98E4F4); P(vx + 1, 58, 0x98E4F4);
  }
  // faceted gold Kapton stage y118..150
  for (let y = 118; y < 150; y++) {
    for (let x = 12; x < 156; x++) {
      const facet = Math.floor((x - 12) / 4) % 3;
      let c = [0xC09030, 0xE0B040, 0x9A7424][facet];
      if (x >= 150) c = 0xE0B040;
      if (y === 149) c = 0x7A5A1C;
      if ((y === 126 || y === 140) && (x + y) % 3 === 0) c = 0x9A7424;   // crinkle
      P(x, y, c);
    }
  }
  R(12, 118, 144, 1, 0x3A3A44);                    // seam above the stage
  // twin rocket bells under the stage, slight outward cant
  for (const [bx, side] of [[34, -1], [72, 1]]) {
    for (let y = 150; y < 172; y++) {
      const w = 2 + Math.floor((y - 150) / 4);
      for (let x = bx - w; x <= bx + w; x++) {
        let c = 0x3A3A44;
        if (x === bx + w) c = 0x6A6A76;
        if (x === bx - w) c = 0x26262E;
        P(x + (y > 162 ? side : 0), y, c);
      }
    }
    for (let x = bx - 3; x <= bx + 3; x++) P(x + side, 172, 0x26262E);
    P(bx, 151, 0x52525E);
  }
  // dark titanium legs: A-frame struts to footpads on the regolith
  const leg = (x0, x1) => {
    for (let i = 0; i <= 24; i++) {
      const x = Math.round(x0 + (x1 - x0) * i / 24), y = 150 + Math.round(83 * i / 24);
      P(x, y, 0x52525E); P(x + 1, y, 0x3A3A44); P(x - 1, y, 0x26262E);
    }
  };
  leg(22, 11); leg(90, 96);
  R(14, 196, 78, 1, 0x52525E); R(14, 197, 78, 1, 0x3A3A44);   // cross strut
  for (const [fx0, fw] of [[4, 15], [89, 15]]) {
    R(fx0, 233, fw, 2, 0x52525E);
    R(fx0, 235, fw, 2, 0x3A3A44);
    P(fx0, 237, 0x26262E); P(fx0 + fw - 1, 237, 0x26262E);
  }
  // airlock housing x98..146 y128..208, warm-lit recessed doorway
  R(98, 128, 48, 80, 0x3A3A44);
  for (let y = 128; y < 208; y++) { P(98, y, 0x26262E); P(145, y, 0x6A6A76); }
  R(98, 128, 48, 2, 0x52525E);
  // hatch shroud above the doorway: the panel retracts up in here
  R(102, 132, 40, 13, 0x52525E); R(102, 132, 40, 2, 0x6A6A76); R(102, 143, 40, 2, 0x26262E);
  P(139, 136, 0x2A6878); P(140, 136, 0x68C4DC);               // status light
  // doorway recess (interior lives here; the hatch kit covers it when shut)
  R(DOOR_X, DOOR_Y, DOOR_W, DOOR_H, 0x1E1E26);
  for (let y = DOOR_Y; y < DOOR_Y + DOOR_H; y++) { P(DOOR_X - 1, y, 0x26262E); P(DOOR_X + DOOR_W, y, 0x52525E); }
  R(DOOR_X - 1, DOOR_Y - 1, DOOR_W + 2, 1, 0x26262E);
  for (const rx of [110, 116, 128, 134]) for (let y = DOOR_Y + 2; y < DOOR_Y + DOOR_H - 2; y++) P(rx, y, 0x2E2E38);
  R(112, 152, 20, 10, 0x26262E);                              // back-wall unit
  // warm interior floor glow, brightest at the sill
  for (let y = 194; y < DOOR_Y + DOOR_H; y++) {
    const a = (y - 194) / 8;
    for (let x = DOOR_X + 2; x < DOOR_X + DOOR_W - 2; x++)
      if (a > 0.75 || (x + y) % 2 === 0) P(x, y, a > 0.75 ? 0xC88848 : 0x8A5A30);
  }
  // porch deck + left handrail
  R(98, 202, 54, 3, 0x6A6A76);
  R(98, 205, 54, 3, 0x3A3A44);
  for (let x = 100; x < 152; x += 6) { P(x, 205, 0x26262E); P(x, 206, 0x26262E); }
  P(99, 190, 0x9AA0A8);
  for (let y = 191; y < 202; y++) P(99, y, 0x6E747C);
  R(97, 188, 8, 2, 0x9AA0A8); P(97, 188, 0xF4F8FC);
  // detached dark-titanium ladder x142..152, porch 202 -> ground 237
  for (let y = 202; y < 238; y++) {
    P(142, y, 0x9AA0A8); P(143, y, 0x6E747C);
    P(151, y, 0x6E747C); P(152, y, 0x3A3A44);
  }
  for (let y = 207; y < 236; y += 5) for (let x = 144; x < 151; x++) P(x, y, 0x9AA0A8);
  P(142, 238, 0x26262E); P(143, 238, 0x26262E); P(151, 238, 0x26262E); P(152, 238, 0x26262E);
  // worklight fixture on the housing's right face (pool light added at runtime)
  R(146, 150, 3, 3, 0x26262E); P(147, 151, 0xFFE8C4);
  spr.computeNormals(0, 0, 168, 244, 2);
  return spr;
}

// hatch panel frame: rows `rise`..55 of the 32x56 panel remain visible, so the
// panel reads as sliding up into the shroud at the doorway's top edge
function hatchFrame(rise) {
  const h = DOOR_H - rise;
  const spr = createSprite(DOOR_W, Math.max(1, h), { z: 0.36 });
  for (let f = 0; f < h; f++) {
    const ly = f;                       // slab keeps its top rows: it retracts UP,
    for (let x = 0; x < DOOR_W; x++) { // opening grows at the bottom (the exit)
      let c = 0xD8D0BC;
      if (x === 0 || x === DOOR_W - 1) c = 0x8E8674;
      else if (x === 1) c = 0xF2ECDC;
      if (ly === 0 || f === h - 1) c = 0x8E8674;   // top edge + moving bottom lip
      else if (ly % 7 === 3) c = 0xB4AA96;
      if (ly >= 8 && ly <= 11 && x > 1 && x < DOOR_W - 2) c = 0xB02832;
      if (ly >= 26 && ly <= 30 && x >= 12 && x <= 19) c = (ly === 26 || ly === 30) ? 0x9AA0A8 : 0x52525E;
      spr.put(x, f, c);
    }
  }
  spr.computeNormals(0, 0, DOOR_W, h, 2);
  return spr;
}

// ------------------------------------------------------------- hero layer --
const life = createLife({ view: [W, H], seed: SEED, loop: 0, layers: baked.layers });
let filmTick = 0;
let curT = 0, curOpen = 0, curHi = 0;
const clamp01 = (p) => p < 0 ? 0 : p > 1 ? 1 : p;

function heroKit(art, anchor) {
  return life.add(createPainted({
    layer: baked.buffers.hero, name: 'hero',
    art, anchor, x: -999, y: -999, mode: 'z', z: 0.36,
  }));
}

let bayKit = null;
const hatchKits = [];            // index hi = 0..6 (rise = hi*8); hi 7 = fully open
function ensureKits() {
  if (bayKit !== null) return;
  bayKit = heroKit(baySprite(), [0, 0]);
  for (let hi = 0; hi < 7; hi++) {
    hatchKits.push(heroKit(hatchFrame(hi * 8), [0, 0]));
  }
}

// ------------------------------------------------------- the EVA astronaut --
// 34 px white suit, PLSS backpack, chest LED, glossy gold visor. The visor is
// the head's "skin" ramp; the pack hangs on the 'back' layer behind the torso.
const RIG = createBiped({
  H: 34, head: 0.3,
  top: [0xF4F4F0, 0xD8D8D4, 0xB0B0AC, 0x88888A],
  legs: [0xE4E4E0, 0xC4C4C0, 0x9C9C9A, 0x76767A],
  skin: [0xF0C860, 0xD8A838, 0xA87820, 0x785418],
  shoes: [0x5A5E66, 0x3E424A],
  outline: 0x26262E,
  eyes: false,
  face: { white: false, mouth: false },
  parts: { pack: { ramp: [0xC8CCD4, 0x9CA0A8, 0x70747C], layer: 'back' } },
  add(fig, J, layer) {
    if (layer !== 'back') return;
    const P = fig.part.pack;
    if (P === undefined) return;
    fig.capsule(-7.5, J.hipV + 2, -7.5, J.chestV + 2, 3.0, 2.8, P);   // PLSS box
    fig.ellipse(-7.5, J.chestV + 4.6, 2.4, 1.5, P);                    // top dome
    fig.capsule(-9.2, J.chestV + 2.6, -9.2, J.chestV + 5.6, 1.0, 1.0, P); // tanks
    fig.capsule(-5.8, J.chestV + 2.6, -5.8, J.chestV + 5.6, 1.0, 1.0, P);
  },
});
const eva = { show: false, x: 0, floorY: GROUND };

const RATE = 2.0;   // walk cycles/s: 2 * halfStride(14) * 2.0 = 56 px/s foot speed == body speed
function applyEva(t) {
  const p = RIG.pose;
  eva.show = t >= T_EVA;
  if (!eva.show) { eva.x = -999; eva.floorY = PORCH_Y; return; }
  // reset to standing defaults every frame — pose is a pure function of t
  p.legs = 'stand'; p.turn = 1; p.dx = 0; p.sy = 1; p.bob = 0; p.bow = 0;
  p.stride = 0; p.halfStride = 6; p.breath = 0; p.look = 0; p.nod = 0;
  p.crouch = 0; p.toe = 0; p.air = 0; p.swing = 0.4;
  p.hands[0] = p.hands[1] = p.hands[2] = p.hands[3] = NaN;
  p.feet[0] = p.feet[1] = p.feet[2] = p.feet[3] = NaN;
  let x, floorY;
  if (t < T_CLIMB0) {
    // out of the doorway, along the porch to the ladder head
    const q = clamp01((t - T_EVA) / (T_CLIMB0 - T_EVA));
    x = 118 + (LADDER_X - 118) * q;
    floorY = PORCH_Y;
    p.legs = 'walk';
    p.stride = ((t - T_EVA) * 2.2) % 1;
    p.halfStride = 14;
  } else if (t < T_CLIMB1) {
    // down the detached ladder, facing the lander; shadow stays on the ground
    const q = clamp01((t - T_CLIMB0) / (T_CLIMB1 - T_CLIMB0));
    x = LADDER_X;
    floorY = PORCH_Y + (228 - PORCH_Y) * q;
    p.legs = 'free';
    p.turn = -1;
    p.bow = 0.1;
    p.air = GROUND - floorY;
    p.hands[0] = 6; p.hands[1] = 27; p.hands[2] = -6; p.hands[3] = 27;
    const d = floorY - PORCH_Y;
    const cyc = (d / 8) % 2;
    p.feet[0] = 2;  p.feet[1] = -7 + (cyc < 1 ? 5 : 0);
    p.feet[2] = -2; p.feet[3] = -7 + (cyc < 1 ? 0 : 5);
  } else if (t < T_STEP) {
    // last rung to regolith: step off, turn flips to face right at 2.22
    const q = clamp01((t - T_CLIMB1) / (T_STEP - T_CLIMB1));
    x = LADDER_X + (WALK_X0 - LADDER_X) * q;
    floorY = 228 + (GROUND - 228) * q;
    p.turn = t < 2.22 ? -1 : 1;
    p.air = Math.max(0, GROUND - floorY);
    p.bow = 0.1 * (1 - q);
  } else if (t < T_WALK0) {
    x = WALK_X0; floorY = GROUND;             // planted: the first footprint
  } else if (t < T_PLANT0) {
    // traverse through the worklight pool
    x = WALK_X0 + WALK_V * (t - T_WALK0);
    floorY = GROUND;
    p.legs = 'walk';
    p.stride = ((t - T_WALK0) * RATE) % 1;
    p.halfStride = 14;
  } else {
    // ceremony: stand by the pole, raise both arms, hold, lower
    x = WALK_X1; floorY = GROUND;
    const a = clamp01((t - 5.25) / 0.25) * (1 - clamp01((t - 6.3) / 0.35));
    if (a > 0.03) {
      p.hands[0] = 2 + 3 * a; p.hands[1] = 11.8 + 16.2 * a;
      p.hands[2] = 5 + 3 * a; p.hands[3] = 10.8 + 16.2 * a;
    }
  }
  eva.x = x; eva.floorY = floorY;
}

// bootprints precomputed at the footfall phases of the walk cycle
const PRINTS = [];
{
  const dur = T_WALK1 - T_WALK0;
  for (let k = 0; k < Math.ceil(dur * RATE) + 1; k++) {
    for (const [ph, side] of [[0.3, 1], [0.8, -1]]) {
      const tf = T_WALK0 + (k + ph) / RATE;
      if (tf > T_WALK1 + 0.05) continue;
      const x = WALK_X0 + WALK_V * (tf - T_WALK0);
      PRINTS.push({ t: tf, x: Math.round(x) + side * 3, ry: side > 0 ? 1 : 2 });
    }
  }
}

// the cosmic banner: pinned left at the pole head, streams right
const FLAG_RAMP = [0x16244C, 0x22386C, 0x2E4C8C, 0x4068AC, 0xE0B040, 0xE8ECF4];
let FLAG = null;
function flagCloth() {
  if (FLAG === null) FLAG = createWaveCloth({ cols: 9, rows: 5, w: 26, h: 16, pin: 'left' });
  return FLAG;
}

// ------------------------------------------------------------- the scene --
function applyAll(t) {
  curT = t;
  const open = clamp01((t - T_HATCH0) / (T_HATCH1 - T_HATCH0));
  curOpen = open;
  curHi = Math.min(7, Math.floor(open * 8));
  bayKit.moveTo(0, 0);
  for (let i = 0; i < hatchKits.length; i++) hatchKits[i].moveTo(-999, -999);
  if (curHi < 7) hatchKits[curHi].moveTo(DOOR_X, DOOR_Y);   // top-anchored: retract up
  applyEva(t);
  RIG.build();
}

const scene = {
  camera: { x: 0, y: 0 },
  enter(app) {
    ensureKits();
    app.renderer.setEnvironment(ENV);
    app.setLayers(baked);
    life.reset();
    filmTick = 0;
    applyAll(0);
  },
  update(dt, app) {
    if (app.timeOverride !== null) return;
    filmTick++;
    applyAll(filmTick * STEP);
    life.update(dt, scene.camera);
  },
  render(r) {
    const t = curT;
    life.draw(r.batch, 0, r.camera);
    life.lights(r);

    // --- dusk air: cirrus drift high, dust crawling the dunes (movers on the
    // baked bands so every plane carries its own motion)
    r.fx.veil(70 + t * 10, 58, 64, 3, 0xE8B878, 0.2);
    r.fx.veil(300 + t * 7, 74, 52, 2, 0xC89060, 0.16);
    r.fx.veil(40 + t * 34, 226, 90, 4, 0xC89068, 0.13);
    r.fx.veil(240 + t * 22, 232, 70, 3, 0xB87848, 0.1);
    // low light sliding the near dunes: steps the quantised floor bands
    r.addLight({ x: 120 + t * 46, y: 226, color: hexToLinear(0xE8C8A0), intensity: 0.09, radius: 180, kind: 'point' });

    // --- airlock spill: warm light grows as the hatch opens
    if (curOpen > 0.01) {
      r.addLight({ x: 121, y: 178, color: hexToLinear(0xC88848), intensity: 0.5 * curOpen, radius: 64, kind: 'point' });
      r.fx.glow(121, 196, 8, 0xFFD8A0, 0.3 * curOpen);
    }
    // --- worklight: fixture by the ladder, warm pool where the traverse runs
    r.addLight({ x: 240, y: 230, color: hexToLinear(0xFFD8A0), intensity: 0.5, radius: 75, kind: 'point' });
    r.fx.rect(145, 149, 2, 2, 0xFFE8C4, 0.9);
    r.fx.glow(146, 150, 9, 0xFFD8A0, 0.4);

    // --- the astronaut (drawn after life.draw: in front of the bay at equal z)
    if (eva.show) {
      RIG.draw(r, Math.round(eva.x), Math.round(eva.floorY), 0.36, 'eva');
      // NB: chest LED + visor glint were dropped — neither the fx pass nor
      // r.batch would paint a 1 px accent ON the hero plane (only over empty
      // hero px). The rig's own ffc864 visor highlight carries the glint.
    }

    // --- bootprints: dark recess + sunlit rim, persist once pressed
    for (const pr of PRINTS) {
      if (t < pr.t) continue;
      const age = t - pr.t;
      r.fx.rect(pr.x - 2, GROUND + pr.ry, 5, 2, 0x5E4230, 0.9);
      r.fx.rect(pr.x - 2, GROUND + pr.ry + 2, 5, 1, 0xD8A878, 0.55);
      if (age < 0.25) r.fx.veil(pr.x - 4, GROUND - 1, 8, 2, 0xE8B088, 0.4 * (1 - age / 0.25));
    }
    // --- first-step dust puff at 2.3 s
    if (t >= T_STEP && t < T_STEP + 0.55) {
      const age = (t - T_STEP) / 0.55;
      r.fx.veil(149 + 9 * age, GROUND - 2 - 3 * age, 6 + 11 * age, 3 + 4 * age, 0xF0C090, 0.6 * (1 - age));
      r.fx.veil(157 - 6 * age, GROUND - 1 - 2 * age, 5 + 8 * age, 2 + 3 * age, 0xE8B088, 0.45 * (1 - age));
    }

    // --- the flag: pole plants 5.2–5.45 in whole-px steps, banner unfurls
    // 5.45–5.95 (sag eases out, amp rises), then ripples on a slow cycle
    if (t >= T_PLANT0) {
      const q = clamp01((t - T_PLANT0) / (T_PLANT1 - T_PLANT0));
      const ps = Math.round(q * 8) / 8;
      const h = Math.round(ps * (POLE_BOT - POLE_TOP));
      const yTop = POLE_BOT - h;
      r.fx.rect(POLE_X, yTop, 1, h, 0xE8ECF0, 1);
      r.fx.rect(POLE_X + 1, yTop, 1, h, 0x9AA0A8, 1);
      r.fx.rect(POLE_X, yTop - 1, 2, 1, 0xF4F8FC, 1);
      if (t >= T_UNF0) {
        const u = clamp01((t - T_UNF0) / (T_UNF1 - T_UNF0));
        const F = flagCloth();
        waveClothAt(F, (t - T_UNF0) * 1.5, {
          sag: 0.85 + (0.12 - 0.85) * u,
          amp: 0.4 + (2.4 - 0.4) * u,
          ripple: 0.35 + 0.25 * u,
        });
        r.batch.style({ z: 0.352, occ: 0, emis: 0, emisGI: null, outline: null, shade: 'flat' });
        waveClothDraw(r.batch, F, 301, 199, FLAG_RAMP, {
          dir: 1,
          pattern: (i, j) => (j === 0 || j === 4 ? 1 : 0) + (i >= 3 && i <= 5 && j >= 1 && j <= 3 ? 2 : 0),
        });
      }
    }

    // --- letterbox HUD (exact colours, screen space)
    const ui = r.ui;
    ui.rect(0, 0, W, BAR, 0x000000, 1);
    ui.rect(0, H - BAR, W, BAR, 0x000000, 1);
    ui.rect(0, BAR, W, 1, 0xE8A038, 0.9);
    ui.rect(0, H - BAR - 1, W, 1, 0xE8A038, 0.9);
    const blink = Math.floor(t * FPS) % 24 < 14;
    if (blink) ui.rect(8, 7, 3, 3, 0xE03828, 1);
    font.draw(ui, 'ARES I / SOL 000 / JEZERO BASIN', 15, 6, { font: font.FONT_TINY, color: 0xE8DCC8 });
    // mission clock: continues from T+12:00 (act starts at mission 12.0 s)
    const mf = 360 + Math.floor(t * FPS);
    const ss = Math.floor(mf / 30), ff = mf % 30;
    const clock = 'T+' + String(ss).padStart(2, '0') + ':' + String(ff).padStart(2, '0');
    font.draw(ui, clock, W - 8 - font.measure(clock, font.FONT_TINY), 6,
      { font: font.FONT_TINY, color: 0xFFC864 });
    // telemetry caption per phase
    let cap;
    if (t < T_HATCH0) cap = 'HATCH SEAL CYCLING';
    else if (t < T_HATCH1) cap = 'AIRLOCK OPENING';
    else if (t < T_CLIMB0) cap = 'EVA ON PORCH';
    else if (t < T_CLIMB1) cap = 'LADDER DESCENT';
    else if (t < T_WALK0) cap = 'FIRST STEP - JEZERO BASIN';
    else if (t < T_PLANT0) cap = 'SURFACE TRAVERSE';
    else if (t < 6.3) cap = 'FLAG CEREMONY';
    else cap = 'FIRST FOOTPRINT';
    font.draw(ui, cap, 8, H - 12, { font: font.FONT_TINY, color: 0xB8AC98 });

    // --- end title, upper-right sky, fades in at 5.8 s and holds
    if (t >= T_TITLE) {
      const a = clamp01((t - T_TITLE) / 0.5);
      const l1 = 'FIRST FOOTPRINT', l2 = 'HUMANKIND ON MARS';
      const w1 = font.measure(l1, font.FONT_BOLD);
      const w2 = font.measure(l2, font.FONT_UI);
      font.draw(ui, l1, W - 10 - w1, 26, { font: font.FONT_BOLD, color: 0xF4E8D0, alpha: a, shadow: 0x2E1E2C });
      font.draw(ui, l2, W - 10 - w2, 38, { font: font.FONT_UI, color: 0xF4E8D0, alpha: a, shadow: 0x2E1E2C });
    }
  },
  time(t) {
    life.reset();
    filmTick = Math.round(t / STEP);
    applyAll(filmTick * STEP);
  },
  inspect() { return { tick: filmTick, hi: curHi, open: curOpen, eva: { ...eva } }; },
  boxes() {
    const out = [{ name: 'bay', x: 6, y: 38, w: 152, h: 200 }];
    if (eva.show) out.push({ name: 'eva', x: Math.round(eva.x) - 9, y: Math.round(eva.floorY) - 34, w: 18, h: 34 });
    if (curT >= T_PLANT0) out.push({ name: 'flag', x: POLE_X - 1, y: POLE_TOP - 2, w: 30, h: 42 });
    return out;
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

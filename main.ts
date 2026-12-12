// The Fridge at 3 A.M. — a deterministic, hand-drawn raster scene.
// No assets, no network, no randomness: every pixel is computed from the
// shapes below, supersampled 2x and box-downsampled to 1024x1024, then
// encoded as a PNG with Node's built-in zlib.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

const OUT = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const SS = 2;                 // supersampling factor
const W = 1024 * SS, H = 1024 * SS;
type RGB = [number, number, number];
const px = new Float32Array(W * H * 3);

const C = {
  night: [16, 22, 48] as RGB, night2: [28, 38, 78] as RGB,
  floor: [24, 26, 52] as RGB, wall: [32, 40, 84] as RGB,
  fridgeOut: [210, 220, 235] as RGB, fridgeSide: [150, 168, 196] as RGB,
  fridgeIn: [255, 236, 190] as RGB, fridgeIn2: [255, 214, 140] as RGB,
  shelf: [240, 248, 255] as RGB, shelfEdge: [170, 196, 222] as RGB,
  ink: [30, 28, 44] as RGB, white: [255, 255, 255] as RGB,
  cream: [255, 246, 224] as RGB, pink: [255, 150, 178] as RGB,
  pinkD: [232, 96, 140] as RGB, red: [224, 62, 78] as RGB,
  orange: [248, 150, 52] as RGB, carrot: [244, 124, 40] as RGB,
  green: [84, 186, 96] as RGB, greenD: [44, 128, 66] as RGB,
  pickle: [96, 178, 92] as RGB, cheese: [255, 196, 64] as RGB,
  cheeseD: [232, 158, 32] as RGB, egg: [255, 252, 244] as RGB,
  yolk: [255, 176, 32] as RGB, milk: [248, 250, 255] as RGB,
  milkBlue: [84, 144, 232] as RGB, choc: [122, 72, 44] as RGB,
  sausage: [196, 84, 72] as RGB, sausageD: [158, 56, 52] as RGB,
  jam: [200, 44, 84] as RGB, glass: [190, 226, 240] as RGB,
  gold: [255, 208, 84] as RGB, moon: [255, 240, 196] as RGB,
  shadow: [10, 12, 30] as RGB, blush: [255, 170, 170] as RGB,
  teal: [64, 190, 186] as RGB, purple: [140, 108, 220] as RGB,
};

function blend(x: number, y: number, col: RGB, a: number) {
  if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
  const i = (y * W + x) * 3, k = Math.min(1, a);
  px[i] += (col[0] - px[i]) * k;
  px[i + 1] += (col[1] - px[i + 1]) * k;
  px[i + 2] += (col[2] - px[i + 2]) * k;
}
const S = (v: number) => v * SS;
// filled shape from a signed-distance-ish predicate over a bounding box
function shape(x0: number, y0: number, x1: number, y1: number,
               inside: (x: number, y: number) => boolean, col: RGB, alpha = 1) {
  const ax = Math.max(0, Math.floor(S(x0))), bx = Math.min(W - 1, Math.ceil(S(x1)));
  const ay = Math.max(0, Math.floor(S(y0))), by = Math.min(H - 1, Math.ceil(S(y1)));
  for (let y = ay; y <= by; y++)
    for (let x = ax; x <= bx; x++)
      if (inside(x / SS, y / SS)) blend(x, y, col, alpha);
}
function rect(x: number, y: number, w: number, h: number, col: RGB, a = 1) {
  shape(x, y, x + w, y + h, (px_, py_) => px_ >= x && px_ < x + w && py_ >= y && py_ < y + h, col, a);
}
function rrect(x: number, y: number, w: number, h: number, r: number, col: RGB, a = 1) {
  shape(x, y, x + w, y + h, (px_, py_) => {
    const cx = Math.max(x + r, Math.min(px_, x + w - r));
    const cy = Math.max(y + r, Math.min(py_, y + h - r));
    return (px_ - cx) ** 2 + (py_ - cy) ** 2 <= r * r;
  }, col, a);
}
function ellipse(cx: number, cy: number, rx: number, ry: number, col: RGB, a = 1, rot = 0) {
  const R = Math.max(rx, ry) + 2, cs = Math.cos(rot), sn = Math.sin(rot);
  shape(cx - R, cy - R, cx + R, cy + R, (x, y) => {
    const dx = x - cx, dy = y - cy;
    const u = (dx * cs + dy * sn) / rx, v = (-dx * sn + dy * cs) / ry;
    return u * u + v * v <= 1;
  }, col, a);
}
function circle(cx: number, cy: number, r: number, col: RGB, a = 1) { ellipse(cx, cy, r, r, col, a); }
function poly(pts: [number, number][], col: RGB, a = 1) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  shape(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), (x, y) => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }, col, a);
}
function line(x0: number, y0: number, x1: number, y1: number, w: number, col: RGB, a = 1) {
  const pad = w + 2, dx = x1 - x0, dy = y1 - y0, len2 = dx * dx + dy * dy || 1;
  shape(Math.min(x0, x1) - pad, Math.min(y0, y1) - pad, Math.max(x0, x1) + pad, Math.max(y0, y1) + pad,
    (x, y) => {
      const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / len2));
      return (x - x0 - t * dx) ** 2 + (y - y0 - t * dy) ** 2 <= (w / 2) ** 2;
    }, col, a);
}
function arc(cx: number, cy: number, r: number, a0: number, a1: number, w: number, col: RGB, alpha = 1) {
  shape(cx - r - w, cy - r - w, cx + r + w, cy + r + w, (x, y) => {
    const d = Math.hypot(x - cx, y - cy);
    if (Math.abs(d - r) > w / 2) return false;
    let ang = Math.atan2(y - cy, x - cx);
    if (ang < a0) ang += Math.PI * 2;
    return ang >= a0 && ang <= a1;
  }, col, alpha);
}
// a pair of lively eyes + mouth; mood: 0 smile, 1 grin, 2 "o", 3 sleepy, 4 shifty
function face(cx: number, cy: number, s: number, mood = 0, look = 0) {
  const ex = 13 * s, ey = cy;
  for (const d of [-1, 1]) {
    ellipse(cx + d * ex, ey, 8.5 * s, 10.5 * s, C.white);
    circle(cx + d * ex + look * 3.4 * s, ey + (mood === 3 ? 2.5 : 0.5) * s, 4.2 * s, C.ink);
    circle(cx + d * ex + look * 3.4 * s + 1.4 * s, ey - 1.6 * s, 1.5 * s, C.white);
    if (mood === 3) line(cx + d * ex - 8 * s, ey - 6 * s, cx + d * ex + 8 * s, ey - 6 * s, 3.4 * s, C.ink);
  }
  ellipse(cx - 24 * s, cy + 11 * s, 7 * s, 4.4 * s, C.blush, 0.75);
  ellipse(cx + 24 * s, cy + 11 * s, 7 * s, 4.4 * s, C.blush, 0.75);
  if (mood === 1) { // open grin
    shape(cx - 11 * s, cy + 8 * s, cx + 11 * s, cy + 24 * s,
      (x, y) => ((x - cx) / (10 * s)) ** 2 + ((y - cy - 9 * s) / (13 * s)) ** 2 <= 1 && y > cy + 8 * s, C.ink);
    rect(cx - 8 * s, cy + 9 * s, 16 * s, 4.5 * s, C.white);
  } else if (mood === 2) {
    ellipse(cx, cy + 15 * s, 5.5 * s, 7 * s, C.ink);
  } else if (mood === 4) { // flat guilty line
    line(cx - 8 * s, cy + 15 * s, cx + 8 * s, cy + 13 * s, 3.2 * s, C.ink);
  } else {
    arc(cx, cy + 6 * s, 10 * s, Math.PI * 0.15, Math.PI * 0.85, 3.4 * s, C.ink);
  }
}
function arm(x0: number, y0: number, x1: number, y1: number, col: RGB, w = 9) {
  line(x0, y0, x1, y1, w, col);
  circle(x1, y1, w * 0.62, col);
}
// tiny 3x5 digit font, just enough for the wall clock
const DIGITS: Record<string, string[]> = {
  "3": ["111", "001", "011", "001", "111"],
  ":": ["000", "010", "000", "010", "000"],
  "0": ["111", "101", "101", "101", "111"],
};
function tinyText(txt: string, x: number, y: number, cell: number, col: RGB) {
  let cx = x;
  for (const ch of txt) {
    const g = DIGITS[ch]; if (!g) { cx += cell * 2; continue; }
    g.forEach((row, ry) => [...row].forEach((b, rx) => {
      if (b === "1") rrect(cx + rx * cell, y + ry * cell, cell * 0.86, cell * 0.86, cell * 0.3, col);
    }));
    cx += cell * 4;
  }
}

/* ---------------- scene ---------------- */
// kitchen at night: vertical gradient wall, checkered floor in perspective-ish bands
for (let y = 0; y < 1024; y += 4) {
  const t = y / 1024;
  rect(0, y, 1024, 4, [C.night[0] + (C.wall[0] - C.night[0]) * t,
                       C.night[1] + (C.wall[1] - C.night[1]) * t,
                       C.night[2] + (C.wall[2] - C.night[2]) * t]);
}
// window with moon + stars, top-left
rrect(56, 64, 196, 240, 14, [12, 18, 44]);
rrect(56, 64, 196, 240, 14, C.fridgeSide, 0); // (kept for outline pass below)
line(56, 184, 252, 184, 8, [70, 84, 128]); line(154, 64, 154, 304, 8, [70, 84, 128]);
circle(206, 116, 30, C.moon); circle(192, 106, 26, [12, 18, 44]);
for (const [sx, sy, sr] of [[92, 102, 3], [122, 140, 2.4], [84, 232, 2.6], [196, 246, 3], [226, 196, 2.2], [110, 272, 2]] as const)
  circle(sx, sy, sr, C.white, 0.9);
rrect(48, 56, 212, 256, 16, C.shadow, 0); // no-op anchor, frame drawn as strokes:
for (const [x0, y0, x1, y1] of [[56, 64, 252, 64], [252, 64, 252, 304], [252, 304, 56, 304], [56, 304, 56, 64]] as const)
  line(x0, y0, x1, y1, 10, [70, 84, 128]);
// wall clock reading 3:00, top-right
circle(880, 138, 66, C.cream);
arc(880, 138, 62, 0, Math.PI * 2, 10, [96, 110, 156]);
line(880, 138, 880, 96, 9, C.ink);             // minute hand up
line(880, 138, 914, 138, 11, C.ink);           // hour hand at 3
circle(880, 138, 9, C.red);
tinyText("3:00", 806, 40, 7, C.moon);
// floor + light spill from the open fridge
rect(0, 884, 1024, 140, C.floor);
for (let i = 0; i < 8; i++) rect(i * 128 + (i % 2) * 0, 884, 64, 140, [34, 38, 72], 0.55);
poly([[300, 884], [760, 884], [920, 1024], [150, 1024]], [255, 226, 160], 0.20);
poly([[360, 884], [700, 884], [800, 1024], [260, 1024]], [255, 232, 180], 0.16);

// fridge body: outer shell, open door swung to the right
rrect(272, 120, 470, 772, 30, C.fridgeSide);
rrect(288, 136, 438, 740, 22, C.fridgeIn2);
// warm interior gradient
for (let y = 136; y < 876; y += 6) {
  const t = (y - 136) / 740;
  rect(300, y, 414, 6, [255 - 14 * t, 240 - 34 * t, 198 - 58 * t]);
}
// interior lamp glow
ellipse(507, 176, 210, 66, [255, 252, 220], 0.85);
rrect(452, 148, 110, 26, 12, C.white);
circle(507, 161, 10, C.gold);
// door (right, ajar): panel with shelves of bottles
poly([[742, 150], [922, 206], [922, 838], [742, 876]], C.fridgeOut);
poly([[762, 196], [900, 240], [900, 800], [762, 832]], [232, 240, 250]);
for (const dy of [330, 520, 700]) {
  const t = (dy - 196) / 636;
  poly([[762, dy], [900, dy + 30], [900, dy + 52], [762, dy + 26]], C.shelfEdge);
  void t;
}
// door bottles: ketchup, mustard, jam — also awake
function bottle(x: number, y: number, w: number, h: number, body: RGB, cap: RGB, mood: number, look: number) {
  rrect(x, y, w, h, 12, body);
  rrect(x + w * 0.28, y - 22, w * 0.44, 26, 6, cap);
  rrect(x + 7, y + h * 0.42, w - 14, h * 0.34, 8, C.cream);
  face(x + w / 2, y + h * 0.30, 0.62, mood, look);
}
bottle(786, 238, 46, 92, C.red, C.ink, 2, -1);
bottle(846, 246, 42, 84, C.cheese, C.orange, 0, -1);
bottle(792, 428, 44, 88, C.jam, C.gold, 1, -1);
bottle(848, 436, 40, 80, C.teal, C.ink, 3, 0);
bottle(800, 612, 42, 84, C.purple, C.white, 0, -1);
// door handle
line(756, 420, 756, 600, 13, C.fridgeSide);

// shelves inside
const shelfY = [392, 612, 876];
for (const y of shelfY.slice(0, 2)) {
  rect(300, y, 414, 14, C.shelf);
  rect(300, y + 14, 414, 7, C.shelfEdge);
  ellipse(507, y + 26, 200, 12, C.shadow, 0.10);
}

/* top shelf: the cake pretending nobody touched it (one slice gone) */
ellipse(470, 392, 150, 20, C.shadow, 0.14);
ellipse(470, 384, 148, 22, C.glass);            // plate
rrect(356, 286, 228, 98, 16, C.cream);          // sponge body
rect(356, 330, 228, 16, C.pink);                // filling stripe
ellipse(470, 288, 114, 26, C.pink);             // icing top
for (let i = 0; i < 7; i++) {                   // icing drips
  const dx = 372 + i * 32;
  ellipse(dx, 306 + (i % 2) * 8, 13, 20 + (i % 3) * 6, C.pink);
}
// the missing slice: pale wedge cut out of the right side + crumbs
poly([[512, 284], [588, 296], [588, 384], [512, 384]], [255, 228, 170]);
poly([[512, 284], [588, 296], [550, 344]], [250, 214, 150]);
line(512, 284, 550, 344, 5, C.choc, 0.55); line(588, 296, 550, 344, 5, C.choc, 0.55);
line(550, 344, 550, 384, 5, C.choc, 0.4);
// the stolen slice, caught on a side plate with a fork
ellipse(648, 388, 52, 13, C.glass);
poly([[616, 384], [676, 384], [648, 338]], C.cream);
poly([[616, 384], [676, 384], [664, 366], [628, 366]], C.pink);
circle(648, 336, 11, C.red);
line(688, 360, 664, 384, 6, C.shelfEdge);
for (const [cx, cy, r] of [[596, 388, 6], [616, 394, 4.5], [578, 396, 4], [640, 390, 3.6]] as const)
  circle(cx, cy, r, C.choc, 0.85);
// cherries + one candle still lit (the party evidence)
for (const cx of [396, 448, 500]) { circle(cx, 262, 17, C.red); circle(cx - 6, 255, 5.5, C.white, 0.85); }
line(448, 246, 448, 214, 9, C.milkBlue);
ellipse(448, 200, 10, 17, C.gold); ellipse(448, 204, 5, 9, [255, 240, 190]);
// guilty face, eyes sliding toward the missing slice; frosting moustache
face(448, 338, 1.15, 4, 1);
ellipse(486, 356, 13, 8, C.pinkD, 0.85, 0.5); ellipse(414, 360, 9, 6, C.pink, 0.8, -0.4);
arm(368, 356, 322, 330, C.pinkD, 11);           // shrug arms
arm(540, 356, 584, 326, C.pinkD, 11);
// jam jar accomplice with spoon, top-left of shelf
rrect(312, 306, 62, 80, 12, C.jam);
rrect(306, 288, 74, 24, 9, C.gold);
face(343, 344, 0.66, 1, 1);
line(372, 322, 404, 282, 8, C.shelfEdge); ellipse(408, 276, 11, 15, C.shelf, 1, 0.6);

/* middle shelf: the leftovers' secret poker night around a cheese-chip table */
// hanging bulb over the table
line(507, 406, 507, 448, 5, C.ink);
circle(507, 464, 17, C.gold); ellipse(507, 464, 66, 40, [255, 236, 170], 0.35);
// table: an upturned bowl + green felt top
poly([[412, 612], [602, 612], [566, 548], [448, 548]], C.milkBlue);
ellipse(507, 548, 104, 26, C.greenD);
ellipse(507, 544, 96, 22, C.green);
// cards + chips on the felt
for (const [cx, cy, rot] of [[462, 540, -0.3], [512, 536, 0.15], [556, 542, 0.45]] as const) {
  poly([[cx - 17, cy - 11], [cx + 17, cy - 11], [cx + 17, cy + 11], [cx - 17, cy + 11]]
    .map(([x, y]) => [cx + (x - cx) * Math.cos(rot) - (y - cy) * Math.sin(rot),
                      cy + (x - cx) * Math.sin(rot) + (y - cy) * Math.cos(rot)] as [number, number]), C.white);
  circle(cx, cy, 5, C.red);
}
for (const [cx, cy, col] of [[486, 556, C.red], [530, 558, C.milkBlue], [508, 562, C.gold]] as const) {
  ellipse(cx, cy, 15, 7, col); ellipse(cx, cy - 5, 15, 7, col);
}
// pickle player (left), holding cards, wearing a leaf cap
ellipse(386, 540, 34, 72, C.pickle, 1, 0.16);
ellipse(374, 520, 12, 46, [150, 214, 140], 0.8, 0.16);
for (const [bx, by] of [[398, 500], [404, 548], [392, 584]] as const) circle(bx, by, 5, C.greenD, 0.7);
ellipse(386, 466, 36, 15, C.greenD, 1, -0.2);   // leaf cap
face(388, 506, 0.95, 1, 1);
arm(410, 556, 452, 548, C.greenD, 10);
poly([[448, 524], [482, 532], [478, 560], [444, 552]], C.white);
circle(463, 542, 5, C.ink);
// cheese wedge player (right), smug, big stack of chips
poly([[584, 612], [710, 612], [710, 496]], C.cheese);
poly([[596, 612], [706, 612], [706, 584], [640, 584]], C.cheeseD);
for (const [hx, hy, hr] of [[672, 566, 15], [640, 596, 10], [692, 528, 9]] as const)
  circle(hx, hy, hr, C.cheeseD, 0.85);
face(666, 540, 0.95, 0, -1);
arm(628, 584, 584, 562, C.cheeseD, 10);
for (let i = 0; i < 4; i++) ellipse(578, 556 - i * 8, 16, 7, i % 2 ? C.red : C.gold);
// sausage player (far left, small) + egg player (far right, small)
ellipse(330, 566, 22, 48, C.sausage, 1, -0.25);
ellipse(322, 548, 8, 30, [226, 130, 116], 0.85, -0.25);
face(334, 546, 0.72, 2, 1);
arm(348, 580, 384, 566, C.sausageD, 9);
ellipse(688, 470, 30, 40, C.egg);               // boiled egg on a cup, watching
poly([[662, 502], [714, 502], [704, 534], [672, 534]], C.teal);
circle(688, 478, 15, C.yolk);
face(688, 462, 0.62, 0, -1);

/* bottom shelf: milk carton on guard duty with a carrot spear */
ellipse(430, 876, 120, 16, C.shadow, 0.14);
poly([[356, 700], [430, 656], [504, 700], [504, 876], [356, 876]], C.milk); // carton body
poly([[356, 700], [430, 656], [504, 700], [430, 716]], [226, 238, 250]);     // folded top
rect(356, 776, 148, 100, C.milkBlue);                                       // label band
ellipse(430, 826, 40, 30, C.white);
face(430, 742, 1.25, 2, 1);                     // startled guard, looking right (at us)
line(392, 706, 420, 716, 7, C.ink);             // stern brows
line(468, 706, 440, 716, 7, C.ink);
// guard cap + badge
poly([[384, 688], [476, 688], [462, 652], [398, 652]], C.milkBlue);
ellipse(430, 690, 52, 10, [52, 96, 176]);
circle(430, 668, 11, C.gold); circle(430, 668, 5, C.orange);
// carrot spear held upright
arm(500, 790, 548, 756, C.milkBlue, 12);
poly([[548, 640], [574, 648], [556, 792]], C.carrot);
line(560, 690, 574, 686, 6, C.orange); line(558, 726, 570, 722, 6, C.orange);
for (const a of [-0.5, 0, 0.5]) line(552, 644, 552 + Math.sin(a) * 44, 644 - Math.cos(a) * 44, 9, C.green);
// flashlight beam from the guard toward the viewer-right darkness
poly([[330, 800], [150, 940], [330, 980]], [255, 240, 180], 0.30);
arm(360, 800, 322, 812, C.milkBlue, 12);
poly([[300, 796], [330, 792], [330, 828], [300, 824]], C.ink);
ellipse(302, 810, 8, 15, C.gold);
// sleepy yogurt + broccoli hiding behind the guard
rrect(540, 780, 84, 96, 14, C.pink);
rrect(534, 762, 96, 24, 10, C.white);
face(582, 820, 0.85, 3, 0);
ellipse(664, 800, 46, 40, C.greenD);
for (const [bx, by, br] of [[634, 786, 24], [664, 768, 28], [694, 788, 24]] as const) circle(bx, by, br, C.green);
poly([[648, 876], [680, 876], [672, 824], [656, 824]], [170, 220, 150]);
face(664, 796, 0.8, 2, -1);
// little feet for the guard
ellipse(396, 884, 26, 10, C.ink); ellipse(466, 884, 26, 10, C.ink);

/* foreground: the human has arrived — slipper + pyjama leg, bottom-left,
   and the cat who saw everything, bottom-right silhouette */
poly([[96, 1024], [118, 830], [196, 830], [204, 1024]], [96, 120, 196]);   // pyjama leg
for (let i = 0; i < 4; i++) rect(112 + i * 2, 866 + i * 40, 84, 14, [140, 168, 230], 0.8);
ellipse(196, 986, 104, 40, C.pink);                                          // slipper
ellipse(258, 968, 52, 34, C.pinkD);
circle(282, 950, 15, C.white); circle(258, 938, 12, C.white);                // pom-pom
// cat silhouette sitting in the light spill
ellipse(852, 946, 62, 66, [22, 24, 44]);
circle(852, 862, 42, [22, 24, 44]);
poly([[822, 838], [816, 792], [848, 824]], [22, 24, 44]);
poly([[882, 838], [888, 792], [856, 824]], [22, 24, 44]);
ellipse(836, 862, 7, 10, C.gold); ellipse(868, 862, 7, 10, C.gold);
circle(836, 862, 3, C.ink); circle(868, 862, 3, C.ink);
arc(910, 970, 52, -Math.PI * 0.55, Math.PI * 0.35, 17, [22, 24, 44]);       // tail
// motion-freeze sparkles around the caught party
for (const [sx, sy] of [[300, 250], [716, 300], [318, 640], [700, 660], [507, 120]] as const) {
  line(sx - 13, sy, sx + 13, sy, 5, C.gold, 0.9);
  line(sx, sy - 13, sx, sy + 13, 5, C.gold, 0.9);
}

/* cold air escaping: translucent mist spills from the fridge base and pools
   across the floorboards, thinning as it drifts toward the viewer */
for (const [mx, my, mrx, mry, ma] of [
  [512, 902, 238, 26, 0.10],
  [430, 924, 210, 30, 0.09],
  [596, 928, 196, 28, 0.08],
  [500, 956, 268, 34, 0.07],
  [392, 982, 190, 28, 0.06],
  [628, 986, 176, 26, 0.05],
  [318, 884, 74, 18, 0.10],
  [706, 888, 82, 19, 0.09],
] as const) ellipse(mx, my, mrx, mry, [206, 230, 250], ma);
// thin tendrils curling up both sides of the doorway where the cold leaks out
for (const [tx, ty, trx, trh, ta] of [
  [306, 852, 30, 44, 0.07],
  [724, 846, 34, 50, 0.06],
  [330, 806, 20, 34, 0.05],
  [700, 798, 22, 36, 0.045],
] as const) ellipse(tx, ty, trx, trh, [214, 236, 252], ta);

/* soft vignette: deepen the corners so the fridge glow stays the brightest
   thing in the room and the eye settles on the caught party */
for (let y = 0; y < H; y++) {
  const dy = (y / H - 0.5) * 2;
  for (let x = 0; x < W; x++) {
    const dx = (x / W - 0.5) * 2;
    const d = Math.sqrt(dx * dx + dy * dy);
    const t = Math.max(0, Math.min(1, (d - 0.94) / 0.48));
    if (t === 0) continue;
    // quantised to 1/48 steps so flat night colours stay compressible
    const f = Math.round((1 - 0.38 * t * t * (3 - 2 * t)) * 48) / 48;
    const i = (y * W + x) * 3;
    px[i] *= f; px[i + 1] *= f; px[i + 2] *= f;
  }
}

/* ---------------- PNG encode ---------------- */
const raw = Buffer.alloc(1024 * (1 + 1024 * 3));
for (let y = 0; y < 1024; y++) {
  const row = y * (1 + 1024 * 3);
  raw[row] = 0; // filter: none
  for (let x = 0; x < 1024; x++) {
    let r = 0, g = 0, b = 0;
    for (let dy = 0; dy < SS; dy++) for (let dx = 0; dx < SS; dx++) {
      const i = ((y * SS + dy) * W + x * SS + dx) * 3;
      r += px[i]; g += px[i + 1]; b += px[i + 2];
    }
    const o = row + 1 + x * 3, n = SS * SS;
    raw[o] = Math.round(r / n); raw[o + 1] = Math.round(g / n); raw[o + 2] = Math.round(b / n);
  }
}
const CRC = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; }
  return (buf: Buffer) => { let c = -1; for (const byte of buf) c = t[(c ^ byte) & 0xff] ^ (c >>> 8); return (c ^ -1) >>> 0; };
})();
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(CRC(body));
  return Buffer.concat([len, body, crc]);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(1024, 0); ihdr.writeUInt32BE(1024, 4);
ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, "entry.png"), png);
console.log(`wrote ${join(OUT, "entry.png")} (${png.length} bytes)`);

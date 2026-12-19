// Vastu logic. No screen code here, so it can be tested with `node test.js`.
// Angles: bearings are degrees clockwise from TRUE north (0 = N, 90 = E).
// Plan coordinates: x to the right, y down (image pixels).

var WMM = typeof WMM2025 !== 'undefined' ? WMM2025 : require('./wmm2025.js');

// ---------- Magnetic declination (World Magnetic Model) ----------
// East is positive. True bearing = compass bearing + declination.
function declination(latDeg, lonDeg, date, model, altKm) {
  var m = model || WMM, d2r = Math.PI / 180;
  var y0 = new Date(Date.UTC(date.getUTCFullYear(), 0, 1)).getTime();
  var y1 = new Date(Date.UTC(date.getUTCFullYear() + 1, 0, 1)).getTime();
  var dt = date.getUTCFullYear() + (date.getTime() - y0) / (y1 - y0) - m.epoch;
  // Geodetic (GPS) latitude -> geocentric spherical, WGS84. Height in km (default sea level).
  var hk = altKm || 0;
  var a = 6378.137, f = 1 / 298.257223563, e2 = f * (2 - f), A = 6371.2;
  var lat = latDeg * d2r, lon = lonDeg * d2r;
  var Rc = a / Math.sqrt(1 - e2 * Math.sin(lat) * Math.sin(lat));
  var p = (Rc + hk) * Math.cos(lat), z = (Rc * (1 - e2) + hk) * Math.sin(lat);
  var r = Math.sqrt(p * p + z * z), latc = Math.asin(z / r);
  var ct = Math.sin(latc), st = Math.cos(latc); // cos/sin of colatitude
  var N = 12, P = [], dP = [], S = [];
  for (var n = 0; n <= N; n++) { P.push([]); dP.push([]); S.push([]); }
  P[0][0] = 1; dP[0][0] = 0; S[0][0] = 1;
  for (n = 1; n <= N; n++) {
    S[n][0] = S[n - 1][0] * (2 * n - 1) / n;
    for (var k = 0; k <= n; k++) {
      if (k > 0) S[n][k] = S[n][k - 1] * Math.sqrt((n - k + 1) * (k === 1 ? 2 : 1) / (n + k));
      if (n === k) {
        P[n][k] = st * P[n - 1][k - 1];
        dP[n][k] = st * dP[n - 1][k - 1] + ct * P[n - 1][k - 1];
      } else {
        var K = n === 1 ? 0 : ((n - 1) * (n - 1) - k * k) / ((2 * n - 1) * (2 * n - 3));
        var P2 = n >= 2 && k <= n - 2 ? P[n - 2][k] : 0, dP2 = n >= 2 && k <= n - 2 ? dP[n - 2][k] : 0;
        P[n][k] = ct * P[n - 1][k] - K * P2;
        dP[n][k] = ct * dP[n - 1][k] - st * P[n - 1][k] - K * dP2;
      }
    }
  }
  var X = 0, Y = 0, Z = 0;
  for (n = 1; n <= N; n++) {
    var ar = Math.pow(A / r, n + 2);
    for (k = 0; k <= n; k++) {
      var i = n * (n + 1) / 2 + k;
      var g = m.g[i] + dt * m.gd[i], h = m.h[i] + dt * m.hd[i];
      var c = Math.cos(k * lon), s = Math.sin(k * lon);
      var Ps = P[n][k] * S[n][k], dPs = dP[n][k] * S[n][k];
      X += ar * (g * c + h * s) * dPs;      // dP is d/d(colatitude)
      Y += ar * k * (g * s - h * c) * Ps;
      Z -= (n + 1) * ar * (g * c + h * s) * Ps;
    }
  }
  Y /= st;
  // Rotate from geocentric to geodetic frame (Y is unchanged).
  var psi = latc - lat;
  X = X * Math.cos(psi) - Z * Math.sin(psi);
  return Math.atan2(Y, X) / d2r;
}

// ---------- Angles and zones ----------
function norm360(x) { return ((x % 360) + 360) % 360; }

// Average of angles (so 359 and 1 average to 0, not 180). Also returns spread.
function circularMean(degs) {
  var sx = 0, sy = 0, d2r = Math.PI / 180;
  degs.forEach(function (d) { sx += Math.cos(d * d2r); sy += Math.sin(d * d2r); });
  var R = Math.sqrt(sx * sx + sy * sy) / degs.length;
  var spread = R >= 1 ? 0 : Math.sqrt(-2 * Math.log(R)) / d2r; // circular standard deviation
  return { mean: norm360(Math.atan2(sy, sx) / d2r), spread: spread };
}

var ZONES = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
var ZONE_NAMES = {
  N: 'North', NNE: 'North-North-East', NE: 'North-East', ENE: 'East-North-East', E: 'East',
  ESE: 'East-South-East', SE: 'South-East', SSE: 'South-South-East', S: 'South',
  SSW: 'South-South-West', SW: 'South-West', WSW: 'West-South-West', W: 'West',
  WNW: 'West-North-West', NW: 'North-West', NNW: 'North-North-West'
};
// 16 equal zones of 22.5 degrees; North covers 348.75 to 11.25.
function zoneOf(bearing) { return ZONES[Math.floor(norm360(bearing + 11.25) / 22.5) % 16]; }

// Screen angle of a vector, clockwise from "up" on the plan.
function screenAngle(dx, dy) { return norm360(Math.atan2(dx, -dy) * 180 / Math.PI); }

// Bearing (from true north) of point q seen from point c, when true north
// points at screen angle northAng on the plan.
function bearingOnPlan(c, q, northAng) { return norm360(screenAngle(q.x - c.x, q.y - c.y) - northAng); }

// ---------- Plan shape ----------
function polygonArea(pts) {
  var s = 0;
  for (var i = 0; i < pts.length; i++) {
    var a = pts[i], b = pts[(i + 1) % pts.length];
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}
// Centre of the area (not the average of the corners), so odd shapes are right.
function centroid(pts) {
  var A = polygonArea(pts), cx = 0, cy = 0;
  for (var i = 0; i < pts.length; i++) {
    var a = pts[i], b = pts[(i + 1) % pts.length], k = a.x * b.y - b.x * a.y;
    cx += (a.x + b.x) * k; cy += (a.y + b.y) * k;
  }
  return { x: cx / (6 * A), y: cy / (6 * A) };
}
function pointInPolygon(p, pts) {
  var inside = false;
  for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    var a = pts[i], b = pts[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

// The 9 x 9 grid follows the walls of the home. Its "north" side is the wall
// side that faces closest to true north. tilt = how far that is from true north.
function makeGrid(pts, northAng) {
  var best = 0, bestLen = -1;
  for (var i = 0; i < pts.length; i++) {
    var a = pts[i], b = pts[(i + 1) % pts.length], L = Math.hypot(b.x - a.x, b.y - a.y);
    if (L > bestLen) { bestLen = L; best = screenAngle(b.x - a.x, b.y - a.y); }
  }
  var tilt = norm360(best - northAng) % 90;
  if (tilt > 45) tilt -= 90;
  var up = (northAng + tilt) * Math.PI / 180;           // grid north, screen angle
  var nx = Math.sin(up), ny = -Math.cos(up);             // unit vector: grid north
  var ex = -ny, ey = nx;                                  // grid east = north turned 90 degrees clockwise
  function toUV(p) { return { u: p.x * ex + p.y * ey, v: p.x * nx + p.y * ny }; }
  function fromUV(u, v) { return { x: u * ex + v * nx, y: u * ey + v * ny }; }
  var uv = pts.map(toUV);
  var box = {
    u0: Math.min.apply(null, uv.map(function (q) { return q.u; })),
    u1: Math.max.apply(null, uv.map(function (q) { return q.u; })),
    v0: Math.min.apply(null, uv.map(function (q) { return q.v; })),
    v1: Math.max.apply(null, uv.map(function (q) { return q.v; }))
  };
  return { tilt: tilt, toUV: toUV, fromUV: fromUV, box: box };
}

// Grid cell of a point: col 0 = west .. 8 = east, row 0 = north .. 8 = south.
function gridCell(grid, p) {
  var q = grid.toUV(p), b = grid.box;
  var col = Math.floor((q.u - b.u0) / (b.u1 - b.u0) * 9);
  var row = Math.floor((b.v1 - q.v) / (b.v1 - b.v0) * 9);
  return { col: Math.max(0, Math.min(8, col)), row: Math.max(0, Math.min(8, row)) };
}

// ---------- The 45 deities (Vastu Purusha Mandala, 81 squares) ----------
// Outer ring: 32 deities, 8 per side, going clockwise from each side's first corner.
var PADAS = {
  E: ['Shikhi', 'Parjanya', 'Jayanta', 'Mahendra', 'Surya', 'Satya', 'Bhrisha', 'Antariksha'],
  S: ['Agni', 'Pusha', 'Vitatha', 'Grihakshata', 'Yama', 'Gandharva', 'Bhringaraja', 'Mriga'],
  W: ['Pitru', 'Dauvarika', 'Sugriva', 'Pushpadanta', 'Varuna', 'Asura', 'Shosha', 'Papayakshma'],
  N: ['Roga', 'Naga', 'Mukhya', 'Bhallata', 'Soma', 'Bhujaga', 'Aditi', 'Diti']
};
function deityOf(col, row) {
  if (row === 0 && col <= 7) return PADAS.N[col];
  if (col === 8 && row <= 7) return PADAS.E[row];
  if (row === 8 && col >= 1) return PADAS.S[8 - col];
  if (col === 0 && row >= 1) return PADAS.W[8 - row];
  var mid = function (x) { return x >= 3 && x <= 5; };
  if (mid(col) && mid(row)) return 'Brahma';
  if (mid(row)) return col >= 6 ? 'Aryama' : 'Mitra';
  if (mid(col)) return row <= 2 ? 'Prithvidhara' : 'Vivasvan';
  var north = row <= 2, east = col >= 6;
  if (north && east) return 'Apa / Apavatsa';
  if (!north && east) return 'Savita / Savitra';
  if (!north && !east) return 'Indra / Jaya';
  return 'Rudra / Rajayakshma';
}

// Main door on the outer wall: each side is split into 8 equal parts (E1..E8 etc.).
function doorPada(grid, p) {
  var q = grid.toUV(p), b = grid.box, w = b.u1 - b.u0, h = b.v1 - b.v0;
  var d = { N: b.v1 - q.v, S: q.v - b.v0, E: b.u1 - q.u, W: q.u - b.u0 };
  var side = Object.keys(d).reduce(function (s, k) { return Math.abs(d[k]) < Math.abs(d[s]) ? k : s; }, 'N');
  var f = side === 'E' ? (b.v1 - q.v) / h : side === 'S' ? (b.u1 - q.u) / w
        : side === 'W' ? (q.v - b.v0) / h : (q.u - b.u0) / w;
  var i = Math.max(0, Math.min(7, Math.floor(f * 8)));
  var code = side + (i + 1);
  var r = DOOR_RULES[code] || { v: 'bad' };
  return { code: code, deity: PADAS[side][i], verdict: r.v, note: r.note || DOOR_DEFAULT[r.v] };
}

// Door positions. Most classic and modern teachers agree on these.
var DOOR_RULES = {
  E3: { v: 'good' }, E4: { v: 'good' }, S3: { v: 'good' }, S4: { v: 'good' },
  W3: { v: 'good' }, W4: { v: 'good' }, N3: { v: 'good' }, N4: { v: 'good' }, N5: { v: 'good' },
  E5: { v: 'differ', note: 'Some teachers say Surya brings fame; others say it brings anger.' },
  W5: { v: 'differ', note: 'Some teachers accept Varuna for income; others avoid it.' },
  N6: { v: 'differ', note: 'Bhujaga is accepted by some teachers and avoided by others.' },
  N7: { v: 'differ', note: 'Aditi is accepted by some teachers and avoided by others.' }
};
var DOOR_DEFAULT = {
  good: 'This is a good place for the main door.',
  bad: 'Most teachers advise against a main door here. Ask an expert before changing anything.'
};

// ---------- Room rules for the 16 zones ----------
// good / ok / differ lists; any zone not listed is "bad". "C" = the centre of the home.
// Sources: Mayamatam, Manasara, Vishwakarma Prakash, and common modern practice.
var ROOMS = {
  door:     { label: 'Main door', good: ['N', 'E', 'NNE', 'ENE'], ok: ['NNW', 'NW', 'W', 'ESE'], differ: ['NE', 'SSE', 'S', 'WNW'],
              fix: 'Use the plan mode to find the exact door spot. Keep the door area clean and well lit.' },
  kitchen:  { label: 'Kitchen', good: ['SE'], ok: ['SSE', 'ESE', 'NW'], differ: ['E', 'S'],
              fix: 'If you cannot move it, cook facing East, and keep the stove in the South-East corner of the kitchen.' },
  master:   { label: 'Main bedroom', good: ['SW'], ok: ['SSW', 'WSW', 'S', 'W'], differ: ['NW'],
              fix: 'Sleep with your head to the South. Put the bed in the South-West part of the room.' },
  bedroom:  { label: 'Other bedroom', good: ['W', 'NW', 'S'], ok: ['WSW', 'WNW', 'SSW', 'SW', 'N', 'E', 'NNW'], differ: ['NE', 'ENE', 'NNE'],
              fix: 'Sleep with your head to the South or East. Keep this room light and tidy.' },
  toilet:   { label: 'Toilet / bathroom', good: ['WNW', 'SSW'], ok: ['W', 'NW', 'ESE', 'S'], differ: ['NNW'],
              fix: 'Keep the door shut and the room dry and clean. A toilet in the North-East or centre is the most serious case.' },
  puja:     { label: 'Puja room', good: ['NE', 'NNE', 'ENE'], ok: ['N', 'E'], differ: ['W', 'C'],
              fix: 'Place the idols so you face East or North while praying.' },
  living:   { label: 'Living room', good: ['N', 'E', 'NE', 'NW'], ok: ['NNE', 'ENE', 'NNW', 'WNW', 'W', 'C'], differ: ['S', 'SW'],
              fix: 'Put heavy sofas and shelves on the South and West walls.' },
  dining:   { label: 'Dining', good: ['W', 'WNW'], ok: ['E', 'N', 'S', 'NW', 'WSW', 'C'], differ: [],
              fix: 'Sit facing East or North while eating.' },
  study:    { label: 'Study', good: ['WSW', 'NE', 'E'], ok: ['N', 'NNE', 'ENE', 'W'], differ: [],
              fix: 'Sit facing East or North while studying.' },
  stairs:   { label: 'Stairs', good: ['S', 'SW', 'W'], ok: ['SSW', 'WSW', 'SE', 'NW'], differ: [],
              fix: 'Stairs should go up turning clockwise. Stairs in the North-East or centre are the most serious case.' },
  store:    { label: 'Store / heavy items', good: ['SW'], ok: ['S', 'W', 'SSW', 'WSW'], differ: ['NW'],
              fix: 'Keep the North-East light and empty, and move heavy things to the South-West.' },
  guest:    { label: 'Guest room', good: ['NW'], ok: ['WNW', 'NNW', 'W', 'N'], differ: [],
              fix: 'Guests should sleep with their head to the South or East.' },
  sump:     { label: 'Underground water / borewell', good: ['NE', 'NNE', 'ENE', 'N', 'E'], ok: [], differ: [],
              fix: 'Underground water should be in the North-East. Ask an expert before digging or closing one.' },
  tank:     { label: 'Overhead water tank', good: ['SW', 'WSW', 'SSW', 'W'], ok: ['S', 'NW'], differ: [],
              fix: 'An overhead tank should be in the South-West. Never put it above the North-East.' },
  septic:   { label: 'Septic tank', good: ['NW', 'WNW'], ok: ['W', 'SSW'], differ: [],
              fix: 'A septic tank should be in the North-West. The North-East, South-West and centre are the worst.' }
};
var VERDICT_TEXT = { good: 'Good', ok: 'Fine', differ: 'Experts differ', bad: 'Not advised' };

function judgeRoom(type, zone) {
  var r = ROOMS[type];
  var v = r.good.indexOf(zone) >= 0 ? 'good' : r.ok.indexOf(zone) >= 0 ? 'ok'
        : r.differ.indexOf(zone) >= 0 ? 'differ' : 'bad';
  return { verdict: v, text: VERDICT_TEXT[v], fix: v === 'bad' || v === 'differ' ? r.fix : '' };
}

// ---------- Missing corners ----------
// Parts of the grid's box that are outside the home's outline, per main direction
// (8 slices of 45 degrees, as Vastu names missing corners). Over 2% of the box counts.
var DIR8 = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
function missingParts(pts, northAng, grid) {
  var b = grid.box, c = centroid(pts), steps = 80, miss = {}, total = 0;
  for (var i = 0; i < steps; i++) for (var j = 0; j < steps; j++) {
    var p = grid.fromUV(b.u0 + (i + 0.5) / steps * (b.u1 - b.u0), b.v0 + (j + 0.5) / steps * (b.v1 - b.v0));
    total++;
    if (!pointInPolygon(p, pts)) {
      var z = DIR8[Math.floor(norm360(bearingOnPlan(c, p, northAng) + 22.5) / 45) % 8];
      miss[z] = (miss[z] || 0) + 1;
    }
  }
  return Object.keys(miss).filter(function (z) { return miss[z] / total > 0.02; })
    .map(function (z) { return { zone: z, pct: Math.round(miss[z] / total * 100) }; });
}

var Vastu = {
  declination: declination, circularMean: circularMean, norm360: norm360, zoneOf: zoneOf,
  ZONES: ZONES, ZONE_NAMES: ZONE_NAMES, screenAngle: screenAngle, bearingOnPlan: bearingOnPlan,
  centroid: centroid, pointInPolygon: pointInPolygon, makeGrid: makeGrid, gridCell: gridCell,
  deityOf: deityOf, doorPada: doorPada, PADAS: PADAS, ROOMS: ROOMS, judgeRoom: judgeRoom,
  missingParts: missingParts, VERDICT_TEXT: VERDICT_TEXT
};
if (typeof module !== 'undefined') module.exports = Vastu;

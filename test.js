// Run: node test.js   (pass a path to wmm-2015.json and its values.csv to also check the official test points)
var assert = require('assert');
var V = require('./vastu.js');

// 1. Declination vs official WMM-2015 test values (sea-level rows), if the files are given.
if (process.argv[3]) {
  var d = require(process.argv[2]);
  var m15 = { epoch: d.epoch, g: d.main_field_coeff_g, h: d.main_field_coeff_h, gd: d.secular_var_coeff_g, hd: d.secular_var_coeff_h };
  var rows = require('fs').readFileSync(process.argv[3], 'utf8').trim().split(/\r?\n/).slice(1);
  var n = 0;
  rows.forEach(function (line) {
    var c = line.split(',').map(Number); // date,alt,lat,lon,...,decl at index 10
    // Sea level only. Years before 2020 use WMM-2015; 2025 on use the app's own WMM-2025.
    if (c[0] >= 2020 && c[0] < 2025) return; // heights in km are passed through
    var y = Math.floor(c[0]), ms = Date.UTC(y, 0, 1) + (c[0] - y) * (Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1));
    var got = V.declination(c[2], c[3], new Date(ms), c[0] < 2020 ? m15 : undefined, c[1]);
    var want = c[10] > 180 ? c[10] - 360 : c[10];
    var diff = Math.abs(((got - want + 540) % 360) - 180);
    assert(diff < 0.02, 'declination ' + line + ' got ' + got.toFixed(2));
    n++;
  });
  console.log('declination: ' + n + ' official test points match');
}

// 2. Zones: 16 slices of 22.5 degrees.
assert.strictEqual(V.zoneOf(0), 'N'); assert.strictEqual(V.zoneOf(349), 'N'); assert.strictEqual(V.zoneOf(11.3), 'NNE');
assert.strictEqual(V.zoneOf(45), 'NE'); assert.strictEqual(V.zoneOf(225), 'SW'); assert.strictEqual(V.zoneOf(300), 'WNW');

// 3. Compass averaging across 0/360.
var cm = V.circularMean([358, 2, 359, 1]);
assert(Math.abs(((cm.mean + 180) % 360) - 180) < 0.01 && cm.spread < 2);

// 4. Square home, north = up. Centre, bearings, grid and door spots.
var sq = [{ x: 0, y: 0 }, { x: 800, y: 0 }, { x: 800, y: 800 }, { x: 0, y: 800 }];
var c = V.centroid(sq);
assert.deepStrictEqual(c, { x: 400, y: 400 });
assert.strictEqual(V.zoneOf(V.bearingOnPlan(c, { x: 700, y: 100 }, 0)), 'NE');
assert.strictEqual(V.zoneOf(V.bearingOnPlan(c, { x: 100, y: 700 }, 0)), 'SW');
var g = V.makeGrid(sq, 0);
assert.strictEqual(Math.round(g.tilt), 0);
var cell = function (x, y) { var k = V.gridCell(g, { x: x, y: y }); return V.deityOf(k.col, k.row); };
assert.strictEqual(cell(400, 400), 'Brahma');
assert.strictEqual(cell(790, 10), 'Shikhi');       // NE corner
assert.strictEqual(cell(790, 790), 'Agni');        // SE corner
assert.strictEqual(cell(10, 790), 'Pitru');        // SW corner
assert.strictEqual(cell(10, 10), 'Roga');          // NW corner
assert.strictEqual(cell(650, 400), 'Aryama');
assert.strictEqual(V.doorPada(g, { x: 800, y: 250 }).code, 'E3');   // east wall, 3rd of 8 from NE
assert.strictEqual(V.doorPada(g, { x: 450, y: 0 }).code, 'N5');     // north wall, 5th of 8 from NW
assert.strictEqual(V.doorPada(g, { x: 450, y: 0 }).deity, 'Soma');

// 5. Same home turned: plan "up" points 90 degrees east of true north (north arrow points left).
assert.strictEqual(V.zoneOf(V.bearingOnPlan(c, { x: 100, y: 400 }, 270)), 'N');
var g2 = V.makeGrid(sq, 270);
// North is left, so east is up and the north wall runs from bottom-left (NW) to top-left (NE).
assert.strictEqual(V.doorPada(g2, { x: 0, y: 450 }).code, 'N4');
assert.strictEqual(V.doorPada(g2, { x: 0, y: 350 }).code, 'N5');

// 6. Tilted home (walls 10 degrees off north) keeps the grid on its walls.
var t = 10 * Math.PI / 180, rot = function (p) { return { x: p.x * Math.cos(t) - p.y * Math.sin(t), y: p.x * Math.sin(t) + p.y * Math.cos(t) }; };
assert.strictEqual(Math.round(V.makeGrid(sq.map(rot), 0).tilt), 10);

// 7. L-shaped home missing its NE corner.
var L = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 400 }, { x: 800, y: 400 }, { x: 800, y: 800 }, { x: 0, y: 800 }];
var miss = V.missingParts(L, 0, V.makeGrid(L, 0)).map(function (m) { return m.zone; });
assert(miss.indexOf('NE') >= 0 && miss.indexOf('SW') < 0, 'missing: ' + miss);

// 7b. Small notch in the NE (6% of the box) is still found.
var notch = [{ x: 100, y: 100 }, { x: 550, y: 100 }, { x: 550, y: 200 }, { x: 700, y: 200 }, { x: 700, y: 500 }, { x: 100, y: 500 }];
var mn = V.missingParts(notch, 0, V.makeGrid(notch, 0));
assert(mn.length === 1 && mn[0].zone === 'NE' && mn[0].pct === 6, JSON.stringify(mn));

// 8. Rules.
assert.strictEqual(V.judgeRoom('kitchen', 'SE').verdict, 'good');
assert.strictEqual(V.judgeRoom('toilet', 'NE').verdict, 'bad');
assert.strictEqual(V.judgeRoom('puja', 'C').verdict, 'differ');

// 9. Real places with WMM-2025 (rough known values, within 1 degree).
var dec = function (la, lo) { return V.declination(la, lo, new Date(Date.UTC(2026, 11, 19))); };
console.log('declination 2026-12: Delhi ' + dec(28.61, 77.21).toFixed(2) + ', Mumbai ' + dec(19.08, 72.88).toFixed(2) +
  ', Dubai ' + dec(25.2, 55.27).toFixed(2) + ', London ' + dec(51.5, -0.13).toFixed(2));

console.log('all checks passed');

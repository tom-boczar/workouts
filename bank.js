/* Exercise bank: every exercise the app can prescribe.
   loc letters: S = school weight room (no students), T = OK with students present,
                H = home (mat, 8 and 10 lb dumbbells), O = outside (bodyweight only).
   kind: reps | time | cardio | video.  unit: each | single | total | bw | stack.
   tags: legs, power, lateral, impact, floor, groin, hardcore, barbell, odd, travel, rehab.
   stage: 1 or 2 for explosive / lateral / groin-loading work (only from the power start date). */
(function () {
  function mod(b, c) { var o = {}, k; for (k in b) o[k] = b[k]; for (k in c) o[k] = c[k]; return o; }
  var PTS = ['h', 'n', 'sh', 'sh2', 'hp', 'hp2', 'e', 'w', 'e2', 'w2', 'k', 'f', 'k2', 'f2', 'toe', 'toe2'];
  function shift(p, dx, dy) { var o = mod(p, {}); PTS.forEach(function (k) { if (p[k]) o[k] = [p[k][0] + dx, p[k][1] + dy]; }); return o; }
  function mirror(p) { var o = mod(p, {}); PTS.forEach(function (k) { if (p[k]) o[k] = [150 - p[k][0], p[k][1]]; }); return o; }

  // ---------- Poses ----------
  var stand = { h: [72, 14], n: [72, 25], hp: [72, 64], e: [72, 45], w: [73, 64], k: [72, 94], f: [72, 124], toe: [80, 124] };
  var P = {};
  P.stand = stand;
  P.gobletTop = mod(stand, { e: [82, 41], w: [82, 31] });
  P.armsFwd = mod(stand, { e: [90, 30], w: [108, 30] });
  P.squatBottom = { h: [82, 45], n: [78, 55], hp: [60, 92], e: [90, 72], w: [90, 58], k: [90, 98], f: [78, 124], toe: [86, 124] };
  P.squatArmsFwd = mod(P.squatBottom, { e: [96, 58], w: [116, 56] });
  P.hingeBottom = { h: [108, 77], n: [98, 74], hp: [60, 66], e: [98, 93], w: [98, 111], k: [76, 96], f: [72, 124], toe: [80, 124] };
  P.slRdlTop = mod(stand, { k2: [66, 93], f2: [60, 116], toe2: [66, 118] });
  P.slRdlBottom = { h: [110, 74], n: [100, 72], hp: [62, 68], e: [100, 91], w: [100, 109], k: [74, 96], f: [72, 124], toe: [80, 124], k2: [34, 64], f2: [6, 61] };
  P.splitTop = { h: [66, 15], n: [66, 26], hp: [66, 66], e: [66, 46], w: [66, 64], k: [84, 95], f: [92, 124], toe: [100, 124], k2: [50, 94], f2: [34, 116], toe2: [42, 124] };
  P.splitBottom = { h: [66, 42], n: [66, 53], hp: [66, 92], e: [66, 72], w: [66, 90], k: [94, 92], f: [94, 124], toe: [102, 124], k2: [52, 120], f2: [28, 116], toe2: [36, 124] };
  P.rfeTop = { h: [72, 12], n: [72, 23], hp: [70, 62], e: [72, 42], w: [72, 60], k: [86, 93], f: [94, 124], toe: [102, 124], k2: [52, 86], f2: [30, 98] };
  P.rfeBottom = { h: [71, 40], n: [70, 51], hp: [68, 90], e: [70, 70], w: [70, 88], k: [96, 90], f: [96, 124], toe: [104, 124], k2: [54, 116], f2: [30, 98] };
  P.stepStart = { h: [73, 22], n: [72, 33], hp: [68, 72], e: [72, 52], w: [72, 70], k: [94, 82], f: [100, 106], toe: [108, 106], k2: [66, 100], f2: [64, 124], toe2: [72, 124] };
  P.stepTop = { h: [98, -6], n: [98, 5], hp: [98, 45], e: [98, 25], w: [99, 44], k: [100, 76], f: [100, 106], toe: [108, 106], k2: [122, 52], f2: [118, 80], toe2: [126, 80] };
  P.benchBottom = { h: [24, 84], n: [33, 88], sh: [44, 88], hp: [95, 88], k: [115, 72], f: [119, 118], toe: [127, 121], e: [38, 102], w: [40, 82] };
  P.benchTop = mod(P.benchBottom, { e: [44, 66], w: [44, 44] });
  P.inclineBottom = { h: [40, 53], n: [46, 62], sh: [50, 66], hp: [76, 96], k: [100, 92], f: [104, 124], toe: [112, 124], e: [46, 86], w: [54, 68] };
  P.inclineTop = mod(P.inclineBottom, { e: [65, 53], w: [80, 38] });
  P.rowStart = { h: [96, 48], n: [86, 56], sh: [82, 60], hp: [46, 84], k: [30, 96], f: [20, 122], toe: [28, 124], e: [84, 88], w: [85, 108] };
  P.rowTop = mod(P.rowStart, { e: [62, 66], w: [66, 86] });
  P.pullHang = { fv: 1, nf: 1, h: [75, 44], n: [75, 54], sh: [66, 56], sh2: [84, 56], hp: [75, 96], e: [63, 36], w: [60, 14], e2: [87, 36], w2: [90, 14], k: [72, 112], f: [70, 128], k2: [78, 112], f2: [80, 128] };
  P.pullTop = { fv: 1, nf: 1, h: [75, 16], n: [75, 28], sh: [66, 32], sh2: [84, 32], hp: [75, 70], e: [50, 40], w: [60, 30], e2: [100, 40], w2: [90, 30], k: [72, 88], f: [70, 104], k2: [78, 88], f2: [80, 104] };
  P.ohStart1 = { fv: 1, h: [75, 20], n: [75, 31], sh: [64, 35], sh2: [86, 35], hp: [75, 76], e: [60, 56], w: [68, 72], e2: [100, 50], w2: [98, 32], k: [70, 100], f: [66, 124], k2: [80, 100], f2: [84, 124] };
  P.ohTop1 = mod(P.ohStart1, { e2: [90, 14], w2: [92, -6] });
  P.ohStart2 = mod(P.ohStart1, { e: [50, 50], w: [52, 32] });
  P.ohTop2 = mod(P.ohTop1, { e: [60, 14], w: [58, -6] });
  P.pushTop = { h: [120, 86], n: [110, 92], hp: [64, 109], k: [42, 117], f: [20, 124], e: [110, 108], w: [110, 124] };
  P.pushBottom = { h: [118, 106], n: [108, 111], hp: [64, 116], k: [42, 120], f: [20, 124], e: [96, 102], w: [110, 124] };
  P.plank = { h: [118, 98], n: [108, 104], hp: [64, 114], k: [42, 119], f: [20, 124], e: [108, 124], w: [126, 124] };
  P.sidePlankUp = { fv: 1, h: [116, 88], n: [108, 96], hp: [64, 110], k: [42, 117], f: [20, 124], e: [108, 124], w: [122, 124], e2: [108, 78], w2: [108, 60] };
  P.sidePlankDown = mod(P.sidePlankUp, { hp: [64, 120], k: [42, 122] });
  P.deadA = { h: [114, 114], n: [104, 116], sh: [100, 116], hp: [62, 116], e: [100, 97], w: [100, 78], k: [62, 92], f: [84, 92] };
  P.deadB = mod(P.deadA, { e: [118, 112], w: [138, 110], e2: [100, 97], w2: [100, 78], k2: [38, 112], f2: [14, 112] });
  P.birdA = { h: [118, 86], n: [108, 90], hp: [60, 90], e: [108, 107], w: [108, 124], k: [60, 124], f: [32, 124] };
  P.birdB = mod(P.birdA, { e: [126, 88], w: [144, 86], e2: [108, 107], w2: [108, 124], k2: [36, 90], f2: [10, 88] });
  P.abA = { h: [88, 62], n: [80, 70], sh: [78, 72], hp: [58, 84], k: [46, 122], f: [20, 122], e: [80, 94], w: [83, 117] };
  P.abB = { h: [114, 90], n: [106, 96], sh: [104, 97], hp: [62, 106], k: [30, 122], f: [6, 122], e: [118, 107], w: [132, 117] };
  P.squeeze = { h: [114, 116], n: [104, 117], hp: [62, 117], k: [82, 96], f: [90, 124], toe: [98, 124], e: [88, 119], w: [74, 121] };
  P.sideAddA = { h: [118, 106], n: [106, 114], hp: [62, 116], k: [80, 100], f: [90, 122], k2: [38, 118], f2: [14, 118], e: [112, 98], w: [120, 104] };
  P.sideAddB = mod(P.sideAddA, { k2: [38, 110], f2: [14, 102] });
  P.hipA = { h: [74, 66], n: [74, 77], hp: [74, 117], e: [62, 98], w: [56, 121], k: [100, 121], f: [114, 104], k2: [52, 121], f2: [64, 106] };
  P.hipB = mirror(P.hipA);
  P.wgsA = { h: [104, 62], n: [96, 70], hp: [66, 96], e: [92, 96], w: [90, 122], k: [94, 96], f: [96, 124], toe: [104, 124], k2: [46, 120], f2: [22, 116], toe2: [30, 124], e2: [96, 92], w2: [98, 112] };
  P.wgsB = mod(P.wgsA, { e2: [100, 50], w2: [102, 30] });
  P.openA = { h: [112, 108], n: [100, 114], hp: [62, 116], k: [82, 98], f: [64, 104], e: [116, 114], w: [134, 114] };
  P.openB = mod(P.openA, { e2: [86, 100], w2: [70, 94] });
  P.latLungeA = { fv: 1, h: [75, 18], n: [75, 29], sh: [66, 33], sh2: [84, 33], hp: [75, 70], e: [70, 46], w: [75, 40], e2: [80, 46], w2: [75, 40], k: [64, 98], f: [56, 124], k2: [86, 98], f2: [94, 124] };
  P.latLungeB = { fv: 1, h: [94, 36], n: [92, 47], sh: [84, 50], sh2: [100, 50], hp: [90, 86], e: [88, 64], w: [94, 58], e2: [98, 64], w2: [94, 58], k: [116, 98], f: [118, 124], k2: [62, 104], f2: [36, 124] };
  P.shuffleA = { fv: 1, h: [60, 30], n: [60, 41], sh: [51, 45], sh2: [69, 45], hp: [60, 80], e: [46, 62], w: [52, 72], e2: [74, 62], w2: [68, 72], k: [48, 100], f: [44, 124], k2: [72, 100], f2: [76, 124] };
  P.shuffleB = shift(P.shuffleA, 30, 0);
  P.skaterA = { fv: 1, h: [84, 34], n: [82, 45], sh: [74, 48], sh2: [90, 48], hp: [84, 84], e: [68, 62], w: [60, 74], e2: [98, 60], w2: [106, 52], k: [96, 102], f: [98, 124], k2: [72, 104], f2: [56, 118] };
  P.skaterB = mirror(P.skaterA);
  P.onBox = shift(stand, -30, -24);
  P.landing = { h: [106, 44], n: [100, 54], hp: [84, 86], e: [110, 68], w: [124, 64], k: [104, 102], f: [96, 124], toe: [104, 124] };
  P.loadJump = { h: [56, 44], n: [50, 54], hp: [34, 86], e: [36, 70], w: [24, 80], k: [54, 102], f: [46, 124], toe: [54, 124] };
  P.landOnBox = { h: [118, 12], n: [112, 22], hp: [96, 54], e: [122, 36], w: [136, 32], k: [116, 70], f: [108, 92], toe: [116, 92] };
  P.pogoUp = mod(shift(stand, 0, -10), { f: [72, 112], toe: [78, 118] });
  P.slamTop = mod(stand, { e: [76, 4], w: [78, -6] });
  P.slamBottom = { h: [104, 64], n: [94, 66], hp: [60, 84], e: [100, 90], w: [100, 108], k: [84, 102], f: [76, 124], toe: [84, 124] };
  P.throwA = { h: [70, 18], n: [70, 29], hp: [66, 68], e: [54, 52], w: [46, 64], k: [74, 96], f: [70, 124], toe: [78, 124], k2: [58, 96], f2: [54, 124] };
  P.throwB = { h: [78, 18], n: [76, 29], hp: [68, 68], e: [96, 36], w: [114, 34], k: [78, 96], f: [76, 124], toe: [84, 124], k2: [58, 96], f2: [52, 124] };
  P.swingBottom = mod(P.hingeBottom, { e: [90, 90], w: [80, 102] });
  P.swingTop = mod(stand, { e: [88, 36], w: [106, 38] });
  P.calfUp = mod(shift(stand, 0, -8), { f: [72, 116], toe: [80, 124] });
  P.trapBottom = { h: [92, 38], n: [86, 47], hp: [58, 82], e: [80, 68], w: [76, 92], k: [86, 96], f: [76, 124], toe: [84, 124] };
  P.backSquatTop = mod(stand, { e: [60, 36], w: [70, 26] });
  P.backSquatBottom = mod(P.squatBottom, { e: [66, 66], w: [76, 54] });
  P.landPressA = mod(P.splitTop, { e: [76, 44], w: [82, 30] });
  P.landPressB = mod(P.splitTop, { e: [90, 18], w: [104, 4] });
  P.landRotA = { fv: 1, h: [75, 16], n: [75, 27], sh: [66, 31], sh2: [84, 31], hp: [75, 70], e: [58, 50], w: [52, 62], e2: [70, 52], w2: [54, 62], k: [70, 96], f: [64, 124], k2: [80, 96], f2: [86, 124] };
  P.landRotB = mirror(P.landRotA);
  P.cPressA = mod(P.splitTop, { e: [60, 44], w: [82, 34] });
  P.cPressB = mod(P.splitTop, { e: [90, 34], w: [112, 34] });
  P.cRowA = mod(P.splitTop, { e: [88, 36], w: [108, 40] });
  P.cRowB = mod(P.splitTop, { e: [52, 42], w: [72, 46] });
  P.pulldownA = { h: [66, 40], n: [66, 51], hp: [66, 90], e: [80, 32], w: [92, 14], k: [92, 92], f: [94, 124], toe: [102, 124], k2: [56, 122], f2: [30, 122] };
  P.pulldownB = mod(P.pulldownA, { e: [64, 72], w: [80, 58] });
  P.facePullA = mod(stand, { e: [92, 28], w: [112, 24] });
  P.facePullB = mod(stand, { e: [60, 24], w: [82, 14] });
  P.chopA = { fv: 1, h: [75, 18], n: [75, 29], sh: [66, 33], sh2: [84, 33], hp: [75, 72], e: [96, 22], w: [112, 8], e2: [98, 26], w2: [112, 8], k: [70, 98], f: [62, 124], k2: [82, 98], f2: [90, 124] };
  P.chopB = mod(P.chopA, { e: [60, 52], w: [48, 70], e2: [64, 54], w2: [48, 70] });
  P.trxA = { h: [50, 53], n: [56, 62], hp: [80, 96], k: [90, 110], f: [100, 124], toe: [108, 124], e: [74, 54], w: [92, 40] };
  P.trxB = { h: [66, 43], n: [70, 52], hp: [86, 92], k: [93, 108], f: [100, 124], toe: [108, 124], e: [62, 62], w: [86, 52] };
  P.rowStagA = { h: [106, 52], n: [96, 56], hp: [60, 72], e: [98, 76], w: [98, 96], e2: [92, 74], w2: [86, 94], k: [84, 98], f: [86, 124], toe: [94, 124], k2: [50, 98], f2: [44, 124], toe2: [52, 124] };
  P.rowStagB = mod(P.rowStagA, { e: [76, 60], w: [82, 80] });
  P.floorPressA = { h: [114, 116], n: [104, 117], sh: [100, 117], hp: [60, 117], k: [80, 98], f: [88, 124], toe: [96, 124], e: [94, 122], w: [100, 102] };
  P.floorPressB = mod(P.floorPressA, { e: [100, 98], w: [100, 78] });
  P.marchA = mod(stand, { k: [86, 80], f: [84, 108], toe: [92, 108], e: [80, 42], w: [86, 54], e2: [70, 45], w2: [70, 64] });
  P.marchB = mod(stand, { k2: [86, 80], f2: [84, 108], toe2: [92, 108], e: [64, 44], w: [60, 58], e2: [70, 45], w2: [70, 64] });
  P.climbA = mod(P.pushTop, { k: [90, 110], f: [78, 122], k2: [42, 117], f2: [20, 124] });
  P.climbB = mod(P.pushTop, { k2: [90, 110], f2: [78, 122], k: [42, 117], f: [20, 124] });
  P.kneeA = mod(stand, { k: [90, 68], f: [88, 96], toe: [96, 96], e: [64, 40], w: [66, 56], e2: [82, 40], w2: [86, 28] });
  P.kneeB = mod(stand, { k2: [90, 68], f2: [88, 96], toe2: [96, 96], e: [82, 40], w: [86, 28], e2: [64, 40], w2: [66, 56] });
  P.copUp = { h: [116, 88], n: [108, 94], sh: [108, 96], hp: [66, 100], k: [40, 98], f: [14, 98], e: [108, 124], w: [124, 124], e2: [96, 94], w2: [84, 102], k2: [40, 106], f2: [16, 104] };
  P.copDown = mod(P.copUp, { hp: [66, 114], k2: [44, 120], f2: [22, 124] });
  P.ropeA = { fv: 1, h: [75, 16], n: [75, 27], sh: [66, 31], sh2: [84, 31], hp: [75, 70], e: [60, 50], w: [52, 64], e2: [90, 50], w2: [98, 64], k: [71, 97], f: [70, 124], k2: [79, 97], f2: [80, 124] };
  P.ropeB = shift(P.ropeA, 0, -8);
  P.battleA = { h: [66, 34], n: [66, 45], hp: [56, 82], e: [80, 56], w: [94, 46], k: [74, 100], f: [66, 124], toe: [74, 124], k2: [48, 102], f2: [44, 124] };
  P.battleB = mod(P.battleA, { e: [80, 66], w: [94, 78] });
  P.bikeA = { h: [96, 18], n: [90, 28], hp: [62, 62], e: [100, 40], w: [106, 50], k: [86, 66], f: [94, 96], toe: [102, 98], k2: [80, 78], f2: [76, 104], toe2: [84, 106] };
  P.bikeB = mod(P.bikeA, { k: [80, 78], f: [76, 104], toe: [84, 106], k2: [86, 66], f2: [94, 96], toe2: [102, 98] });
  P.airA = mod(P.bikeA, { e: [96, 44], w: [106, 30], e2: [88, 48], w2: [100, 52] });
  P.airB = mod(P.bikeB, { e: [88, 48], w: [100, 52], e2: [96, 44], w2: [106, 30] });
  P.runA = { h: [80, 11], n: [78, 22], hp: [72, 62], e: [64, 42], w: [60, 56], e2: [86, 40], w2: [96, 30], k: [86, 88], f: [82, 116], toe: [90, 118], k2: [60, 92], f2: [44, 104], toe2: [50, 108] };
  P.runB = { h: [80, 11], n: [78, 22], hp: [72, 62], e: [86, 40], w: [96, 30], e2: [64, 42], w2: [60, 56], k: [92, 76], f: [88, 100], toe: [96, 100], k2: [66, 92], f2: [66, 118], toe2: [74, 118] };
  P.walkA = mod(P.runA, { e: [68, 44], w: [66, 62], e2: [80, 44], w2: [86, 60], k: [82, 92], f: [84, 118], toe: [92, 118], k2: [66, 92], f2: [58, 118], toe2: [64, 120] });
  P.walkB = mod(P.walkA, { k: [76, 92], f: [74, 116], k2: [74, 92], f2: [80, 118] });
  P.stairA = { h: [78, 8], n: [78, 19], hp: [74, 58], e: [90, 32], w: [100, 30], k: [94, 70], f: [96, 92], toe: [104, 92], k2: [74, 88], f2: [70, 108], toe2: [78, 108] };
  P.stairB = mod(P.stairA, { k: [80, 86], f: [78, 108], toe: [86, 108], k2: [92, 68], f2: [96, 92], toe2: [104, 92] });
  P.ellA = { h: [80, 12], n: [78, 23], hp: [72, 62], e: [88, 40], w: [104, 30], e2: [80, 44], w2: [92, 46], k: [84, 92], f: [90, 114], toe: [98, 114], k2: [64, 94], f2: [56, 116], toe2: [64, 116] };
  P.ellB = mod(P.ellA, { e: [80, 44], w: [92, 46], e2: [88, 40], w2: [104, 30], k: [66, 94], f: [58, 116], toe: [66, 116], k2: [84, 92], f2: [90, 114], toe2: [98, 114] });
  P.jackA = { fv: 1, h: [104, 26], n: [104, 37], sh: [95, 41], sh2: [113, 41], hp: [104, 78], e: [92, 60], w: [92, 78], e2: [116, 60], w2: [116, 78], k: [100, 101], f: [98, 124], k2: [108, 101], f2: [110, 124] };
  P.hipCircA = mod(stand, { k: [92, 72], f: [88, 98], toe: [96, 100], e: [64, 44], w: [58, 58] });
  P.hipCircB = { fv: 1, h: [75, 16], n: [75, 27], sh: [66, 31], sh2: [84, 31], hp: [75, 70], e: [60, 50], w: [56, 66], e2: [88, 50], w2: [86, 66], k: [72, 97], f: [70, 124], k2: [102, 76], f2: [96, 102] };
  P.jackB = mod(P.jackA, { e: [86, 26], w: [92, 8], e2: [122, 26], w2: [116, 8], k2: [116, 101], f2: [126, 124] });

  // Pallof press is easiest to show from above.
  var pallofA = '<rect x="6" y="50" width="16" height="22" rx="3" stroke="#4A4E57" stroke-width="4"/><path d="M22 61l62 18" stroke="#F2B632" stroke-width="3" stroke-dasharray="6 5"/><ellipse cx="90" cy="60" rx="30" ry="11" stroke="#E8E8E6" stroke-width="4"/><circle cx="90" cy="60" r="9" fill="#E8E8E6"/><path d="M64 62l20 17M116 62l-26 17" stroke="#E8E8E6" stroke-width="4"/><text x="75" y="118" fill="#A3A6AD" font-size="11" font-family="Inter, sans-serif" text-anchor="middle">top view</text>';
  var pallofB = '<rect x="6" y="50" width="16" height="22" rx="3" stroke="#4A4E57" stroke-width="4"/><path d="M22 61l66 44" stroke="#F2B632" stroke-width="3" stroke-dasharray="6 5"/><ellipse cx="90" cy="60" rx="30" ry="11" stroke="#E8E8E6" stroke-width="4"/><circle cx="90" cy="60" r="9" fill="#E8E8E6"/><path d="M64 62l24 44M116 62l-26 44" stroke="#E8E8E6" stroke-width="4"/><text x="75" y="118" fill="#A3A6AD" font-size="11" font-family="Inter, sans-serif" text-anchor="middle">top view</text>';

  // Props reused
  var BENCH = ['bench', 18, 118, 98];
  var INCLINE = ['path', 'M78 102L44 70M78 102H104M66 102V124M98 102V124', 'm', 5];
  var ROWBENCH = ['path', 'M44 100L94 62M66 84V122M40 122H100', 'm', 5];
  var TREAD = ['path', 'M12 120H128L136 58', 'm', 5];
  var GRASS = ['path', 'M10 124l3-5M30 124l3-5M50 124l3-5M70 124l3-5M90 124l3-5M110 124l3-5M130 124l3-5', '#3E7B4F', 2];
  var BIKE = ['path', 'M60 66L84 104L104 52M54 64H70M98 50H112M84 104L70 123M84 104L100 123M58 123H112M70 104a14 14 0 1 0 28 0a14 14 0 1 0 -28 0', 'm', 4];
  var AIRBIKE = ['path', 'M60 66L84 104L106 56M54 64H70M84 104L70 123M84 104L100 123M58 123H120M96 96a20 20 0 1 0 40 0a20 20 0 1 0 -40 0', 'm', 4];
  var STAIRS = ['path', 'M14 124H50V108H80V92H110V76H140M100 30H134M134 30V124', 'm', 4];
  var ELLIPT = ['path', 'M30 120H134M126 120L130 46M58 120L90 112', 'm', 5];
  var IPAD = ['path', 'M8 62h48v34h-48z', 'm', 3];
  var PLAY = ['path', 'M27 72l11 7-11 7z', 'g', 2, '#F2B632'];
  var PLATE = function (x, y) { return ['path', 'M' + (x - 14) + ' ' + y + 'a14 14 0 1 0 28 0a14 14 0 1 0 -28 0', 'm', 4]; };

  function F(a, ap, b, bp) { return [[a, ap || []], [b, bp || []]]; }

  // ---------- Exercises ----------
  var EX = [
    // ===== Squat / legs =====
    { id: 'goblet_squat', name: 'Goblet squat', pat: 'squat', eq: 'db', loc: 'STH', tags: ['legs'], kind: 'reps', unit: 'single', start: 40,
      mus: 'Quads, glutes, core',
      fig: F(P.gobletTop, [['db', 'w', 'v']], P.squatBottom, [['db', 'w', 'v']]),
      setup: ['Hold one dumbbell upright against your chest, both hands cupping the top end.', 'Feet a bit wider than hips, toes turned out slightly.'],
      move: ['Sit down between your heels, chest tall, for about 2 seconds.', 'Go as deep as you can with a flat back; elbows brush the insides of your knees.', 'Drive up through your whole foot to standing.'],
      watch: ['Heels lifting or knees caving in.', 'Chest dropping toward your thighs.', 'Bouncing out of the bottom.'],
      cue: 'Spread the floor with your feet as you stand.' },
    { id: 'back_squat', name: 'Barbell back squat', pat: 'squat', eq: 'barbell', loc: 'S', tags: ['legs', 'barbell'], kind: 'reps', unit: 'total', start: 95,
      mus: 'Quads, glutes, adductors, core',
      fig: F(P.backSquatTop, [PLATE(70, 24)], P.backSquatBottom, [PLATE(78, 52)]),
      setup: ['Set the bar in the rack at mid-chest height and the safety arms just below your bottom position.', 'Bar on your upper back, hands just outside shoulders, step back 2 steps.'],
      move: ['Brace your abs, then sit down and slightly back for 2 seconds.', 'Hit a depth you can hold with a flat back.', 'Drive up, keeping chest and hips rising together.'],
      watch: ['Hips shooting up first.', 'Knees caving in.', 'Grinding a rep: leave 1 to 2 reps in the tank.'],
      cue: 'Big breath, brace, then sit.' },
    { id: 'bw_squat', name: 'Bodyweight squat', pat: 'squat', eq: 'bw', loc: 'STHO', tags: ['legs', 'rehab'], kind: 'reps', unit: 'bw', start: null,
      mus: 'Quads, glutes',
      fig: F(P.armsFwd, [], P.squatArmsFwd, []),
      setup: ['Feet a bit wider than hips, arms reaching forward for balance.'],
      move: ['Sit down between your heels for 2 to 3 seconds.', 'Pause 1 second at the bottom.', 'Stand up tall and squeeze your glutes at the top.'],
      watch: ['Heels lifting.', 'Knees caving in.', 'Rushing the lowering.'],
      cue: 'Slow down, stand up strong.' },
    { id: 'split_squat', name: 'DB split squat', pat: 'single_leg', eq: 'db', loc: 'STH', tags: ['legs'], kind: 'reps', unit: 'each', start: 25,
      mus: 'Quads, glutes, balance',
      fig: F(P.splitTop, [['db', 'w']], P.splitBottom, [['db', 'w']]),
      setup: ['Dumbbells at your sides. Take a long split stance, back heel up.', 'Feet hip-width apart side to side, like train tracks.'],
      move: ['Lower straight down until your back knee almost touches the floor.', 'Keep your front heel down and your torso tall.', 'Push through the front foot to stand. Finish all reps, then switch legs.'],
      watch: ['Front knee caving in.', 'Feet on a tightrope (narrow stance).', 'Leaning way forward.'],
      cue: 'Elevator straight down, elevator straight up.' },
    { id: 'rfe_split_squat', name: 'Rear-foot-elevated split squat', pat: 'single_leg', eq: 'db', loc: 'S', tags: ['legs'], kind: 'reps', unit: 'each', start: 20,
      mus: 'Quads, glutes, hip flexors',
      fig: F(P.rfeTop, [['bench', 6, 40, 98], ['db', 'w']], P.rfeBottom, [['bench', 6, 40, 98], ['db', 'w']]),
      setup: ['Stand about two feet in front of a bench, top of your back foot on the bench.', 'Dumbbells at your sides.'],
      move: ['Lower until your front thigh is about parallel to the floor.', 'Keep most of the weight on the front leg.', 'Drive up through the front heel. All reps, then switch.'],
      watch: ['Front foot too close (knee shoots far past toes, heel lifts).', 'Bouncing off the back leg.', 'Twisting at the hips.'],
      cue: 'Back leg is just a kickstand.' },
    { id: 'reverse_lunge', name: 'DB reverse lunge', pat: 'single_leg', eq: 'db', loc: 'STH', tags: ['legs'], kind: 'reps', unit: 'each', start: 20,
      mus: 'Glutes, quads, balance',
      fig: F(P.stand, [['db', 'w']], P.splitBottom, [['db', 'w']]),
      setup: ['Stand tall, dumbbells at your sides.'],
      move: ['Step one foot back and lower until the back knee nearly touches the floor.', 'Front shin stays fairly vertical.', 'Push through the front foot to return. Alternate legs.'],
      watch: ['Stepping back too short.', 'Front knee caving in.', 'Slamming the back knee down.'],
      cue: 'Step back long, stand up tall.' },
    { id: 'bw_reverse_lunge', name: 'Bodyweight reverse lunge', pat: 'single_leg', eq: 'bw', loc: 'STHO', tags: ['legs'], kind: 'reps', unit: 'bw', start: null,
      mus: 'Glutes, quads, balance',
      fig: F(P.stand, [], P.splitBottom, []),
      setup: ['Stand tall, hands on hips or clasped at chest.'],
      move: ['Step back and lower until your back knee nearly touches the ground.', 'Pause 1 second at the bottom.', 'Drive through the front foot back to standing. Alternate.'],
      watch: ['Front knee caving in.', 'Leaning forward.', 'Rushing the reps.'],
      cue: 'Control down, drive up.' },
    { id: 'step_up', name: 'DB step-up', pat: 'single_leg', eq: 'db', loc: 'ST', tags: ['legs'], kind: 'reps', unit: 'each', start: 20,
      mus: 'Glutes, quads, balance',
      fig: F(P.stepStart, [['box', 86, 106, 44, 18], ['db', 'w']], P.stepTop, [['box', 86, 106, 44, 18], ['db', 'w']]),
      setup: ['Use a box at about knee height or a bit lower. Dumbbells at your sides.', 'Put one whole foot on the box.'],
      move: ['Lean slightly forward and drive through the top foot to stand on the box.', 'Do not push off the bottom foot.', 'Lower slowly for 2 seconds. All reps on one leg, then switch.'],
      watch: ['Bouncing off the back foot.', 'Knee caving in on the way up.', 'Dropping down fast.'],
      cue: 'The top leg does all the work.' },
    { id: 'db_rdl', name: 'DB Romanian deadlift', pat: 'hinge', eq: 'db', loc: 'STH', tags: ['legs'], kind: 'reps', unit: 'each', start: 30,
      mus: 'Hamstrings, glutes, back',
      fig: F(P.stand, [['db', 'w']], P.hingeBottom, [['db', 'w']]),
      setup: ['Stand hip-width, dumbbells in front of your thighs.', 'Soft knees, shoulders back.'],
      move: ['Push your hips back and slide the dumbbells down your legs for 2 to 3 seconds.', 'Stop when you feel a strong hamstring stretch, usually just below the knees.', 'Drive your hips forward to stand tall.'],
      watch: ['Rounding your back.', 'Turning it into a squat (knees bending a lot).', 'Leaning back at the top.'],
      cue: 'Close the car door with your butt.' },
    { id: 'sl_rdl', name: 'Single-leg RDL', pat: 'hinge', eq: 'db', loc: 'STH', tags: ['legs'], kind: 'reps', unit: 'single', start: 25,
      mus: 'Hamstrings, glutes, balance',
      fig: F(P.slRdlTop, [['db', 'w']], P.slRdlBottom, [['db', 'w']]),
      setup: ['Hold one dumbbell in the hand opposite your standing leg.', 'Soft bend in the standing knee.'],
      move: ['Hinge forward as the free leg reaches straight back.', 'Lower until your torso is close to parallel, hips square to the floor.', 'Squeeze the standing glute to come back up. All reps, then switch.'],
      watch: ['Hips opening up toward the ceiling.', 'Rounding your back.', 'Rushing: balance comes from going slow.'],
      cue: 'Be a seesaw: head and heel move together.' },
    { id: 'trap_deadlift', name: 'Hex bar deadlift', pat: 'hinge', eq: 'trap', loc: 'S', tags: ['legs', 'barbell'], kind: 'reps', unit: 'total', start: 135,
      mus: 'Glutes, quads, hamstrings, back, grip',
      fig: F(P.trapBottom, [PLATE(76, 108), ['path', 'M60 92H96', 'm', 5]], P.stand, [PLATE(72, 82), ['path', 'M58 64H90', 'm', 5]]),
      setup: ['Stand in the center of the hex bar, feet hip-width.', 'Hinge and bend your knees to grab the handles; flat back, chest up.'],
      move: ['Brace, then push the floor away until you are standing tall.', 'Lower with control by pushing hips back first.', 'Reset your brace between reps.'],
      watch: ['Rounding the lower back.', 'Jerking the bar off the floor.', 'Leaning back at the top.'],
      cue: 'Push the floor away, don\'t pull the bar.' },
    { id: 'calf_raise', name: 'Standing calf raise', pat: 'calf', eq: 'bw', loc: 'STHO', tags: ['legs', 'rehab'], kind: 'reps', unit: 'bw', start: null,
      mus: 'Calves, ankles',
      fig: F(P.stand, [], P.calfUp, []),
      setup: ['Stand tall, feet hip-width. Hold dumbbells at your sides or use bodyweight.', 'Use a wall or rack lightly for balance if you need it.'],
      move: ['Rise onto the balls of your feet as high as you can.', 'Pause 1 second at the top.', 'Lower for 2 seconds.'],
      watch: ['Bouncing.', 'Rolling onto the outside of your feet.', 'Half reps.'],
      cue: 'Tall, pause, slow down.' },
    { id: 'kb_swing', name: 'Kettlebell swing', pat: 'hinge', eq: 'kb', loc: 'S', tags: ['legs', 'power'], stage: 2, kind: 'reps', unit: 'single', start: 20,
      mus: 'Glutes, hamstrings, power',
      fig: F(P.swingBottom, [['kb', 'w']], P.swingTop, [['kb', 'w']]),
      setup: ['Kettlebell a foot in front of you. Hinge and grip the handle with both hands.', 'Hike it back between your legs like a football snap.'],
      move: ['Snap your hips forward to float the bell to chest height.', 'Let it fall back and hinge to meet it.', 'Arms are just ropes; the hips do the work.'],
      watch: ['Squatting the swing.', 'Lifting with your arms.', 'Leaning back at the top.'],
      cue: 'Hips snap, arms float.' },

    // ===== Groin / hip durability =====
    { id: 'adductor_squeeze', name: 'Adductor ball squeeze', pat: 'groin', eq: 'mb', loc: 'SHO', tags: ['floor', 'rehab'], kind: 'time', unit: 'bw', start: null, secs: 20,
      mus: 'Adductors (inner thigh)',
      fig: F(P.squeeze, [['mb', [84, 96], 6]], P.squeeze, [['mb', [84, 96], 5], ['arrow', [100, 86], [90, 92]], ['arrow', [68, 86], [78, 92]]]),
      setup: ['Lie on your back, knees bent, feet flat.', 'Place a medicine ball, rolled towel or pillow between your knees.'],
      move: ['Squeeze the ball with steady, moderate effort.', 'Hold 5 seconds, relax 3 seconds; repeat for the time given.', 'Keep it pain-free.'],
      watch: ['Squeezing so hard it hurts.', 'Holding your breath.', 'Arching your lower back.'],
      cue: 'Steady squeeze, steady breath.' },
    { id: 'side_lying_adduction', name: 'Side-lying hip adduction', pat: 'groin', eq: 'bw', loc: 'SHO', tags: ['floor', 'rehab'], kind: 'reps', unit: 'bw', start: null,
      mus: 'Adductors',
      fig: F(P.sideAddA, [], P.sideAddB, []),
      setup: ['Lie on your side, head on your arm.', 'Cross your top leg over and plant that foot in front of you.'],
      move: ['Lift the straight bottom leg a few inches.', 'Pause 1 second.', 'Lower slowly. All reps, then switch sides.'],
      watch: ['Rolling backward.', 'Swinging the leg.', 'Pain in the groin: stop at a smaller range.'],
      cue: 'Small lift, slow lower.' },
    { id: 'copenhagen', name: 'Copenhagen plank (short lever)', pat: 'groin', eq: 'bench', loc: 'S', tags: ['floor', 'groin'], stage: 1, kind: 'time', unit: 'bw', start: null, secs: 15,
      mus: 'Adductors, obliques',
      fig: F(P.copDown, [['bench', 4, 46, 100]], P.copUp, [['bench', 4, 46, 100]]),
      setup: ['Lie on your side next to a bench, elbow under your shoulder.', 'Rest your top knee and lower leg on the bench.'],
      move: ['Lift your hips until your body is in a straight line.', 'Hold for the time given, breathing steadily.', 'Lower with control, then switch sides.'],
      watch: ['Hips sagging.', 'Shoulder shrugging up to your ear.', 'Any sharp groin pain: stop.'],
      cue: 'Press the bench down with your top knee.' },
    { id: 'hip_9090', name: '90/90 hip switches', pat: 'mobility', eq: 'bw', loc: 'SHO', tags: ['floor', 'rehab'], kind: 'reps', unit: 'bw', start: null,
      mus: 'Hip rotation, mobility',
      fig: F(P.hipA, [], P.hipB, []),
      setup: ['Sit on the floor with both knees bent at 90 degrees, both pointing to one side.', 'Hands behind you for support if needed.'],
      move: ['Lift both knees and rotate them to the other side.', 'Sit tall for a breath in each position.', 'Move slowly, in a pain-free range.'],
      watch: ['Forcing the range.', 'Slumping your back.', 'Any groin pinch: make the range smaller.'],
      cue: 'Smooth and slow, windshield wipers.' },

    // ===== Explosive / lateral (from the power start date) =====
    { id: 'lateral_band_walk', name: 'Lateral band walk', pat: 'lateral', eq: 'band', loc: 'S', tags: ['lateral', 'travel', 'legs'], stage: 1, kind: 'reps', unit: 'bw', start: null,
      mus: 'Glute medius, hip stability',
      fig: F(P.shuffleA, [['band', 'k', 'k2']], P.shuffleB, [['band', 'k', 'k2'], ['arrow', [50, 4], [110, 4]]]),
      setup: ['Loop a mini band around your legs just above the knees.', 'Quarter squat, chest up.'],
      move: ['Step sideways, keeping tension on the band.', 'Stay low and keep feet pointing forward.', 'Go the given number of steps, then come back.'],
      watch: ['Standing up tall.', 'Knees caving in.', 'Feet snapping together.'],
      cue: 'Stay low, keep the band tight.' },
    { id: 'side_shuffle', name: 'Side shuffle', pat: 'lateral', eq: 'bw', loc: 'SO', tags: ['lateral', 'travel', 'legs'], stage: 1, kind: 'time', unit: 'bw', start: null, secs: 15,
      mus: 'Hips, lateral movement',
      fig: F(P.shuffleA, [], P.shuffleB, [['arrow', [50, 4], [110, 4]]]),
      setup: ['Athletic stance: feet wider than shoulders, hips back, chest up.'],
      move: ['Shuffle sideways with quick, short steps.', 'Do not let your feet click together.', 'Change direction at the end of your space.'],
      watch: ['Crossing your feet.', 'Standing up tall.', 'Long reaching steps (hard on the groin).'],
      cue: 'Push the ground away to the side.' },
    { id: 'lateral_lunge', name: 'Lateral lunge', pat: 'lateral', eq: 'db', loc: 'STHO', tags: ['lateral', 'legs', 'groin'], stage: 1, kind: 'reps', unit: 'single', start: 0,
      mus: 'Glutes, quads, adductors',
      fig: F(P.latLungeA, [['db', [75, 38], 'v']], P.latLungeB, [['db', [94, 56], 'v']]),
      setup: ['Stand with feet wide. Hold one dumbbell at your chest, or use bodyweight.'],
      move: ['Sit back into one hip, bending that knee, the other leg straight.', 'Go only as low as stays comfortable in the groin.', 'Push back to center. Alternate sides or finish one side first.'],
      watch: ['Bent knee caving in.', 'Heel of the bent leg lifting.', 'Forcing depth.'],
      cue: 'Sit into the hip, chest proud.' },
    { id: 'box_step_off', name: 'Box step-off and stick', pat: 'power', eq: 'box', loc: 'S', tags: ['power', 'legs'], stage: 1, kind: 'reps', unit: 'bw', start: null,
      mus: 'Landing mechanics, knees, ankles',
      fig: F(P.onBox, [['box', 22, 100, 40, 24]], P.landing, [['box', 22, 100, 40, 24]]),
      setup: ['Stand on a low box, about 12 inches.'],
      move: ['Step (do not jump) off the box.', 'Land softly on both feet in a quarter squat.', 'Freeze for 2 seconds, then reset.'],
      watch: ['Knees caving in on landing.', 'Loud, stiff landings.', 'Landing on your heels.'],
      cue: 'Land quiet, like a ninja.' },
    { id: 'pogo_hops', name: 'Pogo hops', pat: 'power', eq: 'bw', loc: 'SHO', tags: ['power', 'impact', 'legs'], stage: 1, kind: 'time', unit: 'bw', start: null, secs: 15,
      mus: 'Calves, ankle stiffness',
      fig: F(P.stand, [], P.pogoUp, [['arrow', [100, 100], [100, 80]]]),
      setup: ['Stand tall, feet hip-width, on a forgiving surface.'],
      move: ['Bounce off the balls of your feet with short, quick hops.', 'Knees stay almost straight; the ankles do the work.', 'Stop if the landings get loud.'],
      watch: ['Bending the knees a lot.', 'Landing on your heels.', 'Going too high.'],
      cue: 'Quick off the ground, like it is hot.' },
    { id: 'mb_slam', name: 'Slam ball slam', pat: 'power', eq: 'slam', loc: 'S', tags: ['power', 'odd'], stage: 1, kind: 'reps', unit: 'single', start: 15,
      mus: 'Lats, core, total-body power',
      fig: F(P.slamTop, [['mb', [78, -10], 8]], P.slamBottom, [['mb', [100, 116], 8]]),
      setup: ['Feet shoulder-width, slam ball held overhead with arms long.'],
      move: ['Throw the ball hard into the floor just in front of your feet.', 'Hinge and bend your knees as you follow through.', 'Pick it up with a flat back and reset.'],
      watch: ['Rounding your back to pick it up.', 'Slamming onto your feet.', 'Getting sloppy as you tire.'],
      cue: 'Throw it through the floor.' },
    { id: 'lateral_bound', name: 'Lateral bound and stick', pat: 'power', eq: 'bw', loc: 'SO', tags: ['power', 'lateral', 'impact', 'legs'], stage: 2, kind: 'reps', unit: 'bw', start: null,
      mus: 'Hips, lateral power, skating',
      fig: F(P.skaterA, [], P.skaterB, [['arrow', [100, 6], [44, 6]]]),
      setup: ['Stand on one leg in a quarter squat, like a skating stride.'],
      move: ['Push off sideways and land on the opposite leg.', 'Stick the landing for 2 seconds, knee over toes.', 'Bound back. Start short; add distance over weeks.'],
      watch: ['Knee caving in on landing.', 'Bounding farther than you can stick.', 'Any groin twinge: shorten it.'],
      cue: 'Push, fly, freeze.' },
    { id: 'box_jump', name: 'Box jump', pat: 'power', eq: 'box', loc: 'S', tags: ['power', 'impact', 'legs'], stage: 2, kind: 'reps', unit: 'bw', start: null,
      mus: 'Legs, explosive power',
      fig: F(P.loadJump, [['box', 92, 92, 44, 32]], P.landOnBox, [['box', 92, 92, 44, 32]]),
      setup: ['Stand an arm\'s length from a low box, 12 to 20 inches.'],
      move: ['Swing your arms back and dip into a quarter squat.', 'Jump up and land softly on the box in the same quarter squat.', 'Stand, then STEP down. Never jump down.'],
      watch: ['Box too high (landing in a deep squat).', 'Loud landings.', 'Jumping back down.'],
      cue: 'Jump high, land soft.' },
    { id: 'broad_jump', name: 'Broad jump and stick', pat: 'power', eq: 'bw', loc: 'SO', tags: ['power', 'impact', 'legs', 'travel'], stage: 2, kind: 'reps', unit: 'bw', start: null,
      mus: 'Glutes, hamstrings, explosive power',
      fig: F(P.loadJump, [], P.landing, [['arrow', [40, 24], [100, 24]]]),
      setup: ['Feet hip-width, on grass or a mat.'],
      move: ['Swing your arms back and dip.', 'Jump forward as far as you can control.', 'Land in a quarter squat and stick it for 2 seconds. Walk back.'],
      watch: ['Knees caving in on landing.', 'Falling forward.', 'Max effort before you are warmed up.'],
      cue: 'Stick it like a gymnast.' },
    { id: 'mb_rot_throw', name: 'Med ball rotational throw', pat: 'power', eq: 'mb', loc: 'S', tags: ['power', 'odd'], stage: 2, kind: 'reps', unit: 'single', start: 10,
      mus: 'Obliques, hips, shot and pass power',
      fig: F(P.throwA, [['mb', [44, 66], 7]], P.throwB, [['mb', [132, 30], 7]]),
      setup: ['Stand side-on to a solid wall, about 4 feet away.', 'Hold the ball at your back hip.'],
      move: ['Rotate from your back foot and hips first.', 'Throw the ball into the wall at chest height.', 'Catch, reset, repeat. All reps, then switch sides.'],
      watch: ['Arms doing all the work.', 'Feet stuck flat (pivot the back foot).', 'Throwing while tired.'],
      cue: 'Hips throw, arms follow.' },
    { id: 'jump_rope', name: 'Jump rope', pat: 'cardio', eq: 'jumprope', loc: 'S', tags: ['impact', 'power'], stage: 1, kind: 'time', unit: 'bw', start: null, secs: 45,
      mus: 'Calves, footwork, conditioning',
      fig: F(P.ropeA, [['path', 'M52 64Q75 150 98 64', 'g', 2]], P.ropeB, [['path', 'M52 56Q75 -40 98 56', 'g', 2]]),
      setup: ['Rope handles at your hips, elbows close to your sides.'],
      move: ['Turn the rope with your wrists.', 'Small hops on the balls of your feet.', 'Stay relaxed and keep a steady rhythm.'],
      watch: ['Big jumps.', 'Swinging from the shoulders.', 'Landing on your heels.'],
      cue: 'Quiet feet, quick wrists.' },

    // ===== Push =====
    { id: 'db_bench', name: 'DB bench press', pat: 'push_h', eq: 'db', loc: 'S', tags: [], kind: 'reps', unit: 'each', start: 30,
      mus: 'Chest, triceps, front shoulders',
      fig: F(P.benchBottom, [BENCH, ['db', 'w']], P.benchTop, [BENCH, ['db', 'w']]),
      setup: ['Sit on the end of a flat bench with the dumbbells on your thighs.', 'Lie back and kick the weights up, one knee at a time.', 'Feet flat; squeeze your shoulder blades together and down.'],
      move: ['Start with arms straight over your shoulders.', 'Lower for 2 seconds until the dumbbells sit beside your mid-chest, elbows about 45 degrees from your body.', 'Press up and slightly in. Breathe out on the way up.'],
      watch: ['Elbows flared straight out to the sides.', 'Bouncing or lifting your lower back.', 'Clanging the dumbbells together.'],
      cue: 'Push the dumbbells apart as you press.' },
    { id: 'incline_db_bench', name: 'Incline DB press', pat: 'push_h', eq: 'db', loc: 'S', tags: [], kind: 'reps', unit: 'each', start: 25,
      mus: 'Upper chest, shoulders, triceps',
      fig: F(P.inclineBottom, [INCLINE, ['db', 'w']], P.inclineTop, [INCLINE, ['db', 'w']]),
      setup: ['Set an adjustable bench to about 30 degrees.', 'Kick the dumbbells up and lie back, shoulder blades pinned.'],
      move: ['Lower for 2 seconds to the top of your chest.', 'Elbows about 45 degrees from your body.', 'Press up until your arms are straight.'],
      watch: ['Bench too steep (turns into a shoulder press).', 'Arching off the bench.', 'Short reps.'],
      cue: 'Press up and slightly back over your face.' },
    { id: 'cable_press', name: 'Standing cable chest press', pat: 'push_h', eq: 'cable', loc: 'ST', tags: [], kind: 'reps', unit: 'stack', start: null,
      mus: 'Chest, triceps, core',
      fig: F(P.cPressA, [['cable', 20, 34, 'w']], P.cPressB, [['cable', 20, 34, 'w']]),
      setup: ['Set both cable handles at chest height. Face away from the machine.', 'Split stance, handles at your chest, slight forward lean.'],
      move: ['Press both handles forward until your arms are straight.', 'Pause 1 second.', 'Return for 2 seconds, keeping tension.'],
      watch: ['Arching your lower back.', 'Letting the stack slam.', 'Shoulders rolling forward.'],
      cue: 'Ribs down, press through the handles.' },
    { id: 'pushup', name: 'Push-up', pat: 'push_h', eq: 'bw', loc: 'SHO', tags: ['floor'], kind: 'reps', unit: 'bw', start: null,
      mus: 'Chest, triceps, core',
      fig: F(P.pushTop, [], P.pushBottom, []),
      setup: ['Hands a bit wider than shoulders, body in a straight line from head to heels.'],
      move: ['Lower for 2 seconds until your chest is a fist from the floor.', 'Elbows about 45 degrees from your body.', 'Press the floor away to the top.'],
      watch: ['Hips sagging or piking.', 'Elbows flared straight out.', 'Half reps.'],
      cue: 'Move as one solid plank.' },
    { id: 'floor_press', name: 'DB floor press', pat: 'push_h', eq: 'db', loc: 'H', tags: ['floor'], kind: 'reps', unit: 'each', start: 10,
      mus: 'Chest, triceps',
      fig: F(P.floorPressA, [['db', 'w']], P.floorPressB, [['db', 'w']]),
      setup: ['Lie on the mat, knees bent, a dumbbell in each hand.', 'Upper arms on the floor, forearms pointing up.'],
      move: ['Press both dumbbells up until your arms are straight.', 'Lower for 3 seconds until your elbows gently touch the floor.', 'Pause 1 second, then press.'],
      watch: ['Bouncing the elbows off the floor.', 'Elbows flared straight out.', 'Rushing the lowering.'],
      cue: 'Slow down, pause, press.' },
    { id: 'oh_press_1arm', name: 'Single-arm DB overhead press', pat: 'push_v', eq: 'db', loc: 'STH', tags: [], kind: 'reps', unit: 'single', start: 25,
      mus: 'Shoulders, triceps, core',
      fig: F(P.ohStart1, [['db', 'w2', 'v']], P.ohTop1, [['db', 'w2', 'v']]),
      setup: ['Stand with feet hip-width, one dumbbell at your shoulder, palm facing in.', 'Squeeze your glutes and brace; free hand on your hip.'],
      move: ['Press straight up until your arm is beside your ear.', 'Lower for 2 seconds back to your shoulder.', 'All reps on one side, then switch.'],
      watch: ['Leaning away from the dumbbell.', 'Pressing forward instead of up.', 'Shrugging.'],
      cue: 'Stand tall like a string pulls your head up.' },
    { id: 'oh_press', name: 'Standing DB overhead press', pat: 'push_v', eq: 'db', loc: 'STH', tags: [], kind: 'reps', unit: 'each', start: 20,
      mus: 'Shoulders, triceps, core',
      fig: F(P.ohStart2, [['db', 'w', 'v'], ['db', 'w2', 'v']], P.ohTop2, [['db', 'w', 'v'], ['db', 'w2', 'v']]),
      setup: ['Stand hip-width, dumbbells at your shoulders, palms facing in.', 'Glutes tight, ribs down.'],
      move: ['Press both dumbbells overhead until your arms are straight.', 'Finish with biceps by your ears.', 'Lower for 2 seconds.'],
      watch: ['Arching your lower back.', 'Dumbbells drifting forward.', 'Using your legs to push it up.'],
      cue: 'Ribs down, press to the ceiling.' },
    { id: 'landmine_press', name: 'Landmine press', pat: 'push_v', eq: 'landmine', loc: 'S', tags: ['barbell'], kind: 'reps', unit: 'total', start: 25,
      mus: 'Shoulders, upper chest, core',
      fig: F(P.landPressA, [['path', 'M8 122L82 30', 'm', 4]], P.landPressB, [['path', 'M8 122L104 4', 'm', 4]]),
      setup: ['Set one end of a barbell in the landmine base. Load plates on the other end (the weight logged is the plates).', 'Split stance, hold the end of the bar at your shoulder.'],
      move: ['Press the bar up and forward until your arm is straight.', 'Lower for 2 seconds back to your shoulder.', 'All reps on one side, then switch.'],
      watch: ['Leaning back.', 'Shrugging.', 'Twisting to finish the rep.'],
      cue: 'Punch up and out.' },

    // ===== Pull =====
    { id: 'pullup', name: 'Strict pull-up', pat: 'pull_v', eq: 'bar', loc: 'S', tags: [], kind: 'reps', unit: 'bw', start: null,
      mus: 'Lats, upper back, biceps, grip',
      fig: F(P.pullHang, [['bar', 14]], P.pullTop, [['bar', 30]]),
      setup: ['Grab the bar palms-away, hands just outside shoulder width.', 'Hang with straight arms, ribs down, legs together.'],
      move: ['Pull your shoulder blades down first, then drive your elbows to your back pockets.', 'Pull until your chin clears the bar.', 'Lower for 2 to 3 seconds to a full hang. No kipping.'],
      watch: ['Swinging or kicking.', 'Half reps.', 'Chin poking forward to reach.'],
      cue: 'Pull the bar to your chest.' },
    { id: 'chest_supported_row', name: 'Chest-supported DB row', pat: 'pull_h', eq: 'db', loc: 'S', tags: [], kind: 'reps', unit: 'each', start: 30,
      mus: 'Upper back, lats, rear shoulders',
      fig: F(P.rowStart, [ROWBENCH, ['db', 'w']], P.rowTop, [ROWBENCH, ['db', 'w']]),
      setup: ['Set a bench to about 30 to 45 degrees.', 'Lie chest-down, chin over the top, feet on the floor.', 'Dumbbells hanging straight down.'],
      move: ['Pull your elbows back toward your hips.', 'Squeeze your shoulder blades and pause 1 second.', 'Lower for 2 seconds to straight arms.'],
      watch: ['Lifting your chest off the pad.', 'Shrugging.', 'Stopping short at the bottom.'],
      cue: 'Lead with your elbows.' },
    { id: 'db_row', name: 'One-arm DB row (staggered stance)', pat: 'pull_h', eq: 'db', loc: 'STH', tags: [], kind: 'reps', unit: 'single', start: 30,
      mus: 'Lats, upper back, grip',
      fig: F(P.rowStagA, [['db', 'w']], P.rowStagB, [['db', 'w']]),
      setup: ['Staggered stance, free hand on your front knee.', 'Hinge forward with a flat back, dumbbell hanging under your shoulder.'],
      move: ['Pull the dumbbell toward your back pocket.', 'Pause 1 second at the top.', 'Lower for 2 seconds. All reps, then switch.'],
      watch: ['Twisting your torso to lift.', 'Rounding your back.', 'Pulling to your armpit with a shrug.'],
      cue: 'Elbow to back pocket.' },
    { id: 'cable_row', name: 'Standing cable row', pat: 'pull_h', eq: 'cable', loc: 'ST', tags: [], kind: 'reps', unit: 'stack', start: null,
      mus: 'Upper back, lats, core',
      fig: F(P.cRowA, [['cable', 134, 40, 'w']], P.cRowB, [['cable', 134, 40, 'w']]),
      setup: ['Set the handles at chest height and face the machine.', 'Split stance, arms straight, slight forward lean.'],
      move: ['Row the handles to your lower ribs.', 'Squeeze your shoulder blades for 1 second.', 'Reach back out for 2 seconds.'],
      watch: ['Leaning back to finish the rep.', 'Shrugging.', 'Letting the stack yank you forward.'],
      cue: 'Pull with your back, not your hands.' },
    { id: 'cable_pulldown', name: 'Half-kneeling cable pulldown', pat: 'pull_v', eq: 'cable', loc: 'ST', tags: [], kind: 'reps', unit: 'stack', start: null,
      mus: 'Lats, upper back, core',
      fig: F(P.pulldownA, [['cable', 134, -6, 'w']], P.pulldownB, [['cable', 134, -6, 'w']]),
      setup: ['Set a handle at the top of the cable column.', 'Half-kneel facing it, arm reaching up to the handle.'],
      move: ['Pull your elbow down to your side.', 'Pause 1 second with your shoulder blade pulled down.', 'Return for 2 seconds. All reps, then switch.'],
      watch: ['Leaning way back.', 'Shrugging.', 'Rushing the return.'],
      cue: 'Elbow to your hip pocket.' },
    { id: 'face_pull', name: 'Cable face pull', pat: 'pull_h', eq: 'cable', loc: 'ST', tags: [], kind: 'reps', unit: 'stack', start: null,
      mus: 'Rear shoulders, upper back, rotator cuff',
      fig: F(P.facePullA, [['cable', 134, 22, 'w']], P.facePullB, [['cable', 134, 22, 'w']]),
      setup: ['Rope at face height. Grab the ends, thumbs toward you.', 'Step back until the stack lifts.'],
      move: ['Pull the rope toward your forehead, hands ending beside your ears.', 'Elbows high, squeeze 1 second.', 'Return slowly.'],
      watch: ['Leaning back.', 'Elbows dropping.', 'Using too much weight.'],
      cue: 'Show off your biceps at the end.' },
    { id: 'trx_row', name: 'TRX row', pat: 'pull_h', eq: 'trx', loc: 'S', tags: [], kind: 'reps', unit: 'bw', start: null,
      mus: 'Upper back, biceps, core',
      fig: F(P.trxA, [['rope', 'w', [124, -12]]], P.trxB, [['rope', 'w', [124, -12]]]),
      setup: ['Hold the TRX handles, arms straight, walk your feet forward and lean back.', 'Body in a straight line. Steeper angle = harder.'],
      move: ['Pull your chest to your hands.', 'Squeeze your shoulder blades for 1 second.', 'Lower for 2 seconds.'],
      watch: ['Hips sagging.', 'Shrugging.', 'Letting the straps go slack.'],
      cue: 'Body is a plank, pull to your ribs.' },

    // ===== Core =====
    { id: 'dead_bug', name: 'Dead bug', pat: 'core', eq: 'bw', loc: 'SHO', tags: ['floor', 'rehab'], kind: 'reps', unit: 'bw', start: null,
      mus: 'Deep core',
      fig: F(P.deadA, [], P.deadB, []),
      setup: ['Lie on your back, arms pointing up, knees bent over hips.', 'Press your lower back into the floor.'],
      move: ['Slowly reach one arm back and the opposite leg out.', 'Stop just before your back lifts.', 'Return and switch sides.'],
      watch: ['Lower back arching off the floor.', 'Moving fast.', 'Holding your breath.'],
      cue: 'Back glued to the floor.' },
    { id: 'bird_dog', name: 'Bird dog', pat: 'core', eq: 'bw', loc: 'SHO', tags: ['floor', 'rehab'], kind: 'reps', unit: 'bw', start: null,
      mus: 'Core, glutes, back',
      fig: F(P.birdA, [], P.birdB, []),
      setup: ['On hands and knees, hands under shoulders, knees under hips.'],
      move: ['Reach one arm forward and the opposite leg back.', 'Hold 2 seconds with hips level.', 'Return slowly and switch.'],
      watch: ['Hips rotating.', 'Arching your back.', 'Rushing.'],
      cue: 'Balance a cup of water on your back.' },
    { id: 'plank', name: 'Forearm plank', pat: 'core', eq: 'bw', loc: 'SHO', tags: ['floor'], kind: 'time', unit: 'bw', start: null, secs: 30,
      mus: 'Abs, shoulders, glutes',
      fig: F(P.plank, [], P.plank, [['text', [75, 30], 'hold']]),
      setup: ['Forearms on the floor, elbows under shoulders, legs straight.'],
      move: ['Squeeze glutes and abs, body in a straight line.', 'Breathe steadily for the time given.', 'Stop when your hips start to drop.'],
      watch: ['Hips sagging or piking.', 'Looking up.', 'Holding your breath.'],
      cue: 'Pull your elbows toward your toes.' },
    { id: 'side_plank', name: 'Side plank', pat: 'core', eq: 'bw', loc: 'SHO', tags: ['floor'], kind: 'time', unit: 'bw', start: null, secs: 25,
      mus: 'Obliques, hip stability',
      fig: F(P.sidePlankDown, [], P.sidePlankUp, []),
      setup: ['Lie on your side, elbow under shoulder, feet stacked (or knees bent for easier).'],
      move: ['Lift your hips into a straight line.', 'Hold for the time given.', 'Switch sides.'],
      watch: ['Hips dropping.', 'Rolling forward.', 'Shoulder shrugged to your ear.'],
      cue: 'Push the floor away with your elbow.' },
    { id: 'pallof_press', name: 'Cable Pallof press', pat: 'rot_core', eq: 'cable', loc: 'ST', tags: [], kind: 'reps', unit: 'stack', start: null,
      mus: 'Deep core, obliques (anti-rotation)',
      fig: [[{ raw: pallofA, nf: 1 }, []], [{ raw: pallofB, nf: 1 }, []]],
      setup: ['Cable handle at chest height. Stand side-on to the machine.', 'Step out until there is tension; handle at your chest.'],
      move: ['Press the handle straight out in front of your chest.', 'Hold 2 seconds without letting it turn you.', 'Return. All reps, then face the other way.'],
      watch: ['Twisting toward the machine.', 'Standing too close.', 'Holding your breath.'],
      cue: 'Torso is a wall; only the arms move.' },
    { id: 'cable_chop', name: 'Cable chop (high to low)', pat: 'rot_core', eq: 'cable', loc: 'ST', tags: [], kind: 'reps', unit: 'stack', start: null,
      mus: 'Obliques, rotational strength',
      fig: F(P.chopA, [['cable', 138, -4, 'w']], P.chopB, [['cable', 138, -4, 'w']]),
      setup: ['Set a handle high. Stand side-on, feet wide, both hands on the handle.'],
      move: ['Pull the handle down and across your body to the opposite hip.', 'Rotate through your hips and pivot the back foot.', 'Return slowly. All reps, then switch sides.'],
      watch: ['Only moving your arms.', 'Rounding your back.', 'Yanking the weight.'],
      cue: 'Turn the hips, then the hands follow.' },
    { id: 'landmine_rotation', name: 'Landmine rotation', pat: 'rot_core', eq: 'landmine', loc: 'S', tags: ['barbell'], kind: 'reps', unit: 'total', start: 10,
      mus: 'Obliques, hips, shoulders',
      fig: F(P.landRotA, [['path', 'M75 128L54 62', 'm', 4]], P.landRotB, [['path', 'M75 128L96 62', 'm', 4]]),
      setup: ['Barbell end in the landmine base. Face it, holding the end with both hands at chest height, arms long.'],
      move: ['Rotate the bar down to one hip, pivoting your back foot.', 'Bring it up through center and over to the other hip.', 'That is 2 reps. Keep it smooth.'],
      watch: ['Bending your arms.', 'Feet stuck flat.', 'Going too heavy.'],
      cue: 'Rainbow with straight arms.' },
    { id: 'ab_wheel', name: 'Ab wheel rollout', pat: 'core', eq: 'wheel', loc: 'S', tags: ['floor', 'hardcore'], kind: 'reps', unit: 'bw', start: null,
      mus: 'Abs, lats, shoulders',
      fig: F(P.abA, [['wheel', 'w']], P.abB, [['wheel', 'w']]),
      setup: ['Kneel on a mat with the wheel under your shoulders.', 'Tuck your pelvis slightly and squeeze your glutes.'],
      move: ['Roll forward slowly, hips following shoulders.', 'Go only as far as your lower back stays flat.', 'Pull back with your abs.'],
      watch: ['Lower back sagging.', 'Hips staying back.', 'Going too far too soon.'],
      cue: 'Ribs down the whole time.' },
    { id: 'suitcase_march', name: 'Suitcase march', pat: 'core', eq: 'db', loc: 'STH', tags: [], kind: 'time', unit: 'single', start: 35, secs: 30,
      mus: 'Obliques, hips, grip',
      fig: F(P.marchA, [['db', 'w2']], P.marchB, [['db', 'w2']]),
      setup: ['Hold one heavy dumbbell at your side. Stand tall.'],
      move: ['March in place, lifting each knee to hip height.', 'Do not lean toward the weight.', 'Switch hands halfway.'],
      watch: ['Leaning to one side.', 'Shrugging the loaded shoulder.', 'Rushing.'],
      cue: 'Stand tall like there is no weight.' },
    { id: 'mountain_climber', name: 'Mountain climbers', pat: 'core', eq: 'bw', loc: 'SHO', tags: ['floor', 'hardcore', 'impact'], kind: 'time', unit: 'bw', start: null, secs: 30,
      mus: 'Core, hip flexors, conditioning',
      fig: F(P.climbA, [], P.climbB, []),
      setup: ['Start in a high plank, hands under shoulders.'],
      move: ['Drive one knee toward your chest.', 'Switch legs in a steady rhythm.', 'Keep your hips level with your shoulders.'],
      watch: ['Hips bouncing high.', 'Hands drifting forward.', 'Sloppy speed.'],
      cue: 'Quick feet, quiet hips.' },
    { id: 'high_knees', name: 'High-knee march', pat: 'cardio', eq: 'bw', loc: 'STHO', tags: ['rehab'], kind: 'time', unit: 'bw', start: null, secs: 30,
      mus: 'Hip flexors, conditioning',
      fig: F(P.kneeA, [], P.kneeB, []),
      setup: ['Stand tall, arms bent at 90 degrees.'],
      move: ['March in place, driving each knee to hip height.', 'Swing the opposite arm.', 'Stay tall and smooth.'],
      watch: ['Leaning back.', 'Knees staying low.', 'Stomping.'],
      cue: 'Tall posture, knees up.' },

    // ===== Mobility =====
    { id: 'hip_circles', name: 'Standing hip circles', pat: 'mobility', eq: 'bw', loc: 'STHO', tags: ['rehab'], kind: 'reps', unit: 'bw', start: null,
      mus: 'Hip mobility, balance',
      fig: F(P.hipCircA, [], P.hipCircB, [['arrow', [104, 60], [112, 74]]]),
      setup: ['Stand tall on one leg. Lightly hold a rack or wall for balance.'],
      move: ['Lift the free knee in front of you to hip height.', 'Slowly open the knee out to the side, then lower it, drawing a big circle.', 'Reverse the direction, then switch legs. Stay in a pain-free range.'],
      watch: ['Leaning your torso to make the circle bigger.', 'Rushing.', 'Forcing the range if the groin pinches.'],
      cue: 'Big slow circles, tall chest.' },
    { id: 'worlds_greatest', name: 'World\'s greatest stretch', pat: 'mobility', eq: 'bw', loc: 'SHO', tags: ['floor', 'rehab'], kind: 'reps', unit: 'bw', start: null,
      mus: 'Hips, hamstrings, upper back',
      fig: F(P.wgsA, [], P.wgsB, []),
      setup: ['Step into a long lunge, back knee down if you like.', 'Place the inside hand on the floor next to your front foot.'],
      move: ['Rotate and reach your other arm to the ceiling.', 'Hold 2 seconds, eyes on your hand.', 'Return and repeat, then switch sides.'],
      watch: ['Forcing the range.', 'Front knee caving in.', 'Holding your breath.'],
      cue: 'Open up like a book.' },
    { id: 'open_book', name: 'Open book', pat: 'mobility', eq: 'bw', loc: 'SHO', tags: ['floor', 'rehab'], kind: 'reps', unit: 'bw', start: null,
      mus: 'Upper back rotation',
      fig: F(P.openA, [], P.openB, []),
      setup: ['Lie on your side, knees bent toward your chest, arms stacked in front.'],
      move: ['Sweep the top arm open toward the floor behind you.', 'Let your eyes follow the hand; keep knees together.', 'Hold 2 seconds, return. All reps, then switch.'],
      watch: ['Knees separating.', 'Forcing the shoulder down.', 'Rushing.'],
      cue: 'Rotate from the upper back.' },

    // ===== Cardio =====
    { id: 'bike', name: 'Upright bike', pat: 'cardio', eq: 'machine', loc: 'ST', tags: ['rehab'], kind: 'cardio', unit: 'bw', start: null,
      mus: 'Aerobic base, legs',
      fig: F(P.bikeA, [BIKE], P.bikeB, [BIKE]),
      setup: ['Seat height: slight bend in the knee at the bottom of the pedal stroke.'],
      move: ['Easy: you could hold a conversation (about 5 to 6 out of 10).', 'Moderate: short sentences only (6 to 7).', 'Intervals: follow the work and rest times given.'],
      watch: ['Seat too low.', 'Bouncing in the saddle.', 'Going harder than prescribed on easy days.'],
      cue: 'Smooth circles, steady breathing.' },
    { id: 'air_bike', name: 'Air bike', pat: 'cardio', eq: 'machine', loc: 'S', tags: [], kind: 'cardio', unit: 'bw', start: null,
      mus: 'Conditioning, total body',
      fig: F(P.airA, [AIRBIKE], P.airB, [AIRBIKE]),
      setup: ['Adjust the seat like an upright bike. Hands on the moving handles.'],
      move: ['Push and pull the handles as you pedal.', 'The harder you go, the more resistance it gives.', 'Follow the work and rest times given.'],
      watch: ['Starting intervals too hard.', 'Shrugging.', 'Skipping the easy cooldown.'],
      cue: 'Push, pull, breathe.' },
    { id: 'treadmill', name: 'Treadmill run', pat: 'cardio', eq: 'machine', loc: 'ST', tags: ['impact'], kind: 'cardio', unit: 'bw', start: null,
      mus: 'Aerobic base, running',
      fig: F(P.runA, [TREAD], P.runB, [TREAD]),
      setup: ['Start walking for 3 to 5 minutes. Set incline to 1 percent.'],
      move: ['Run at the effort given: easy means you could talk in sentences.', 'Short quick steps, land under your hips.', 'Walk 2 to 3 minutes to finish.'],
      watch: ['Overstriding.', 'Holding the rails.', 'Speeding up on an easy day.'],
      cue: 'Quick, quiet feet.' },
    { id: 'incline_walk', name: 'Incline treadmill walk', pat: 'cardio', eq: 'machine', loc: 'ST', tags: ['rehab'], kind: 'cardio', unit: 'bw', start: null,
      mus: 'Aerobic base, calves, glutes',
      fig: F(P.walkA, [['path', 'M12 124L128 108L136 50', 'm', 5]], P.walkB, [['path', 'M12 124L128 108L136 50', 'm', 5]]),
      setup: ['Speed about 3.0 to 3.5 mph. Incline 5 to 10 percent.'],
      move: ['Walk tall without holding the rails.', 'Stay at a steady, conversational effort.', 'Lower the incline if your calves or groin complain.'],
      watch: ['Hanging on the rails.', 'Leaning forward.', 'Incline too steep too soon.'],
      cue: 'Tall chest, steady pace.' },
    { id: 'stairmaster', name: 'StairMaster', pat: 'cardio', eq: 'machine', loc: 'ST', tags: [], kind: 'cardio', unit: 'bw', start: null,
      mus: 'Glutes, quads, conditioning',
      fig: F(P.stairA, [STAIRS], P.stairB, [STAIRS]),
      setup: ['Start at a slow level for 2 minutes.'],
      move: ['Step with your whole foot on each stair.', 'Stand tall; rest your hands lightly on the rails.', 'Hold the effort given.'],
      watch: ['Leaning on the rails.', 'Tiny toe steps.', 'Going too fast too soon.'],
      cue: 'Whole foot, tall chest.' },
    { id: 'elliptical', name: 'Elliptical', pat: 'cardio', eq: 'machine', loc: 'ST', tags: ['rehab'], kind: 'cardio', unit: 'bw', start: null,
      mus: 'Aerobic base, low impact',
      fig: F(P.ellA, [ELLIPT], P.ellB, [ELLIPT]),
      setup: ['Feet flat on the pedals, hands on the moving handles.'],
      move: ['Smooth strides at the effort given.', 'Push and pull with your arms.', 'Keep a steady cadence.'],
      watch: ['Leaning on the handles.', 'Toes only on the pedals.', 'Bouncing.'],
      cue: 'Smooth and steady.' },
    { id: 'run_outdoor', name: 'Outdoor run', pat: 'cardio', eq: 'bw', loc: 'O', tags: ['impact', 'travel'], kind: 'cardio', unit: 'bw', start: null,
      mus: 'Aerobic base, running',
      fig: F(P.runA, [GRASS], P.runB, [GRASS]),
      setup: ['Walk 3 to 5 minutes to warm up.'],
      move: ['Run at the effort given. Easy means you can talk in full sentences.', 'Short, quick steps.', 'Walk 2 to 3 minutes to finish.'],
      watch: ['Starting too fast.', 'Overstriding.', 'Turning an easy run into a race.'],
      cue: 'Easy days easy.' },
    { id: 'battle_ropes', name: 'Battle ropes', pat: 'cardio', eq: 'rope', loc: 'S', tags: ['odd'], kind: 'time', unit: 'bw', start: null, secs: 20,
      mus: 'Shoulders, core, conditioning',
      fig: F(P.battleA, [['path', 'M94 46Q110 30 120 70T146 118', 'g', 3]], P.battleB, [['path', 'M94 78Q110 104 122 84T146 118', 'g', 3]]),
      setup: ['Hold one rope end in each hand. Athletic stance, hips back.'],
      move: ['Make fast alternating waves.', 'Keep your core tight and knees soft.', 'Work for the time given.'],
      watch: ['Standing up tall.', 'Only moving your wrists.', 'Holding your breath.'],
      cue: 'Waves all the way to the anchor.' },
    { id: 'hiit_video', name: 'YouTube HIIT (iPad)', pat: 'cardio', eq: 'video', loc: 'SHO', tags: [], kind: 'video', unit: 'bw', start: null,
      mus: 'Conditioning',
      fig: F(P.jackA, [IPAD, PLAY], P.jackB, [IPAD, PLAY]),
      setup: ['Search YouTube for the type and length given.', 'Pick a video that matches the impact level shown.'],
      move: ['Follow along at about the effort given.', 'Swap any jumping move for a step version if needed.', 'Log the minutes you did.'],
      watch: ['Videos with lots of jumping when the plan says low impact.', 'Sloppy reps to keep up.', 'Skipping the warm-up.'],
      cue: 'Your plan beats the video: modify freely.' }
  ];

  // Default drawing for exercises you add yourself, by movement pattern.
  var PATTERN_FIG = { squat: 'goblet_squat', hinge: 'db_rdl', single_leg: 'split_squat', calf: 'calf_raise', groin: 'adductor_squeeze',
    push_h: 'db_bench', push_v: 'oh_press', pull_h: 'db_row', pull_v: 'pullup', core: 'dead_bug', rot_core: 'cable_chop',
    power: 'box_step_off', lateral: 'side_shuffle', cardio: 'bike', mobility: 'worlds_greatest' };

  var PATTERNS = [['squat', 'Squat'], ['hinge', 'Hinge (RDL, deadlift)'], ['single_leg', 'Single-leg'], ['calf', 'Calves'], ['groin', 'Hip and groin'],
    ['push_h', 'Push (chest)'], ['push_v', 'Push (overhead)'], ['pull_h', 'Pull (row)'], ['pull_v', 'Pull (vertical)'],
    ['core', 'Core'], ['rot_core', 'Rotational core'], ['power', 'Power / plyo'], ['lateral', 'Lateral'], ['cardio', 'Cardio'], ['mobility', 'Mobility']];

  // Quotes: Stoic and discipline lines from public-domain translations and pre-1929 writers.
  var QUOTES = [
    ['In the morning when thou risest unwillingly, let this thought be present: I am rising to the work of a human being.', 'Marcus Aurelius, Meditations'],
    ['Let it make no difference to thee whether thou art cold or warm, if thou art doing thy duty.', 'Marcus Aurelius, Meditations'],
    ['Confine thyself to the present.', 'Marcus Aurelius, Meditations'],
    ['If it is not right, do not do it; if it is not true, do not say it.', 'Marcus Aurelius, Meditations'],
    ['Look within. Within is the fountain of good, and it will ever bubble up, if thou wilt ever dig.', 'Marcus Aurelius, Meditations'],
    ['Adapt thyself to the things with which thy lot has been cast.', 'Marcus Aurelius, Meditations'],
    ['Do not act as if thou wert going to live ten thousand years. While thou livest, while it is in thy power, be good.', 'Marcus Aurelius, Meditations'],
    ['No longer talk at all about the kind of man that a good man ought to be, but be such.', 'Marcus Aurelius, Meditations'],
    ['Very little indeed is necessary for living a happy life.', 'Marcus Aurelius, Meditations'],
    ['While we are postponing, life speeds by.', 'Seneca, Letters'],
    ['Hold every hour in your grasp. Lay hold of to-day\'s task, and you will not need to depend so much upon to-morrow\'s.', 'Seneca, Letters'],
    ['We are more often frightened than hurt; and we suffer more from imagination than from reality.', 'Seneca, Letters'],
    ['Associate with those who will make a better man of you.', 'Seneca, Letters'],
    ['No man is free who is not master of himself.', 'Epictetus'],
    ['First say to yourself what you would be; and then do what you have to do.', 'Epictetus, Discourses'],
    ['No great thing is created suddenly, any more than a bunch of grapes or a fig.', 'Epictetus, Discourses'],
    ['Every habit and faculty is preserved and increased by corresponding actions: the habit of walking by walking, the habit of running by running.', 'Epictetus, Discourses'],
    ['It is difficulties that show what men are.', 'Epictetus, Discourses'],
    ['We become just by doing just acts, temperate by doing temperate acts, brave by doing brave acts.', 'Aristotle, Nicomachean Ethics'],
    ['We are what we repeatedly do. Excellence, then, is not an act but a habit.', 'Will Durant, on Aristotle'],
    ['Do what you can, with what you have, where you are.', 'Theodore Roosevelt'],
    ['Well done is better than well said.', 'Benjamin Franklin'],
    ['Diligence is the mother of good luck.', 'Benjamin Franklin'],
    ['Lost time is never found again.', 'Benjamin Franklin']
  ];

  window.Bank = { EX: EX, PATTERN_FIG: PATTERN_FIG, PATTERNS: PATTERNS, QUOTES: QUOTES };
})();

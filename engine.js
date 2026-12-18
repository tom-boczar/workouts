/* Training rules engine.
   - buildContext(): reads your log + today's answers and works out what is allowed today.
   - buildPrompt(): the instructions Gemini gets (your rules + history + allowed exercises).
   - validate(): checks Gemini's workout against your rules and repairs it.
   - fallback(): builds a workout from the same rules when Gemini is unavailable. */
(function () {
  var DAY = 86400000;
  var BLOCK_START = '2026-12-13'; // 3-week training blocks count from this Sunday

  // ---------- date helpers (local dates as YYYY-MM-DD) ----------
  function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function parse(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return ymd(d); }
  function diffDays(a, b) { return Math.round((parse(a) - parse(b)) / DAY); }
  function weekStart(s) { var d = parse(s); d.setDate(d.getDate() - d.getDay()); return ymd(d); }

  // ---------- seeded random so a rebuild on the same day is stable ----------
  function rng(seed) { var h = 2166136261; for (var i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); } return function () { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; }

  function bank(custom) {
    var all = window.Bank.EX.slice();
    (custom || []).forEach(function (c) { if (c && c.id && !all.some(function (x) { return x.id === c.id; })) all.push(c); });
    return all;
  }
  function has(ex, t) { return (ex.tags || []).indexOf(t) >= 0; }
  function isLegEx(ex) { return has(ex, 'legs') || ['squat', 'hinge', 'single_leg'].indexOf(ex.pat) >= 0; }
  function isCardio(ex) { return ex.kind === 'cardio' || ex.kind === 'video'; }
  function eqClass(ex) { return { db: 'db', kb: 'kb', cable: 'cable', barbell: 'bar', trap: 'bar', landmine: 'bar', bar: 'bw', bw: 'bw', trx: 'bw', band: 'bw', box: 'bw', wheel: 'bw', mb: 'ball', slam: 'ball' }[ex.eq] || ex.eq; }

  // ---------- history ----------
  function sessionsBetween(data, from, to) {
    return (data.sessions || []).filter(function (s) { return s.status !== 'sample' && s.status !== 'logged_only' && s.date >= from && s.date <= to; });
  }
  function setsFor(data, sid) { return (data.sets || []).filter(function (r) { return r.sid === sid; }); }

  function lastExposure(data, exId) {
    var rows = (data.sets || []).filter(function (r) { return r.exId === exId; });
    if (!rows.length) return null;
    var latest = rows.reduce(function (a, r) { return r.date > a ? r.date : a; }, '');
    var sid = rows.filter(function (r) { return r.date === latest; })[0].sid;
    var mine = rows.filter(function (r) { return r.sid === sid; });
    var sess = (data.sessions || []).filter(function (s) { return s.id === sid; })[0] || {};
    var loads = mine.map(function (r) { return num(r.aLoad); }).filter(function (v) { return v != null; });
    var deficit = 0, allDone = true;
    mine.forEach(function (r) {
      var p = num(r.pReps), a = num(r.aReps);
      if (p != null && a != null && a < p) { allDone = false; deficit += p - a; }
      var pt = num(r.pTime), at = num(r.aTime);
      if (pt != null && at != null && at < pt) allDone = false;
    });
    return { date: latest, load: loads.length ? Math.max.apply(null, loads) : null, rounds: mine.length, allDone: allDone, deficit: deficit,
      feel: sess.feel || '', reps: mine.length ? mine[0].aReps : '', ended: sess.status === 'ended_early' };
  }
  function num(v) { if (v === '' || v == null) return null; var n = parseFloat(String(v)); return isNaN(n) ? null : n; }

  // ---------- loads ----------
  function snapLoad(ex, load, ctx) {
    if (load == null || ex.unit === 'bw' || ex.unit === 'stack') return load == null ? null : Math.max(0, Math.round(load));
    var loc = ctx.form.loc;
    if (ex.eq === 'kb') return load >= 18 ? 20 : 15;
    if (ex.eq === 'db' || ex.eq === 'slam' || ex.eq === 'mb') {
      if (loc === 'home') return load >= 9 ? 10 : (load <= 0 ? 0 : 8);
      if (load <= 0) return 0;
      if (ex.eq === 'slam') return Math.min(20, Math.max(5, Math.round(load / 5) * 5));
      if (ex.eq === 'mb') return Math.min(35, Math.max(10, Math.round(load / 5) * 5));
      return Math.min(80, Math.max(5, Math.round(load / 5) * 5));
    }
    return Math.max(0, Math.round(load / 5) * 5);
  }
  function suggestLoad(ex, ctx) {
    if (ex.unit === 'bw' || ex.kind === 'cardio' || ex.kind === 'video') return null;
    var last = ctx.last[ex.id], load;
    var step = ex.unit === 'total' && ex.eq !== 'landmine' ? 10 : 5;
    if (!last || last.load == null) load = ex.start;
    else {
      load = last.load;
      if (last.allDone && !last.ended && last.feel !== 'Harder' && ctx.gates.energy >= 2) load += step;
      else if (last.deficit >= 5 || (last.feel === 'Harder' && !last.allDone)) load -= step;
    }
    if (load == null) return null;
    if (ctx.gates.light) load = load * 0.85;
    return snapLoad(ex, load, ctx);
  }

  // ---------- context ----------
  function buildContext(form, data, now) {
    data = data || {};
    var today = ymd(now || new Date());
    var settings = data.settings || {};
    var powerStart = settings.powerStart || '2027-01-01';
    var plannedDays = settings.plannedDays || [1, 4, 5, 6];
    var hockey = (data.hockey || []).map(function (h) { return h.date; });
    var all = bank(data.custom);
    var dow = parse(today).getDay();

    // recent exercises (previous two calendar days and earlier today)
    var recentIds = {};
    sessionsBetween(data, addDays(today, -2), today).forEach(function (s) { setsFor(data, s.id).forEach(function (r) { recentIds[r.exId] = s.date; }); });

    // last leg day
    var legDates = [];
    (data.sessions || []).forEach(function (s) {
      if (s.status === 'sample' || s.status === 'logged_only') return;
      var legs = {}; setsFor(data, s.id).forEach(function (r) { var ex = all.filter(function (x) { return x.id === r.exId; })[0]; if (ex && isLegEx(ex) && ex.kind !== 'cardio') legs[r.exId] = 1; });
      if (Object.keys(legs).length >= 2) legDates.push(s.date);
    });
    legDates.sort();
    var lastLegs = legDates.length ? legDates[legDates.length - 1] : null;
    var daysSinceLegs = lastLegs ? diffDays(today, lastLegs) : 99;

    // power / groin complaints
    var recentText = sessionsBetween(data, addDays(today, -14), today).map(function (s) { return (s.comment || '') + ' ' + (s.feedback || ''); }).join(' ') + ' ' + (form.comment || '');
    var groinFlag = /adductor|groin|inner thigh/i.test(recentText);
    var powerOpen = today >= powerStart;
    var stage = !powerOpen ? 0 : (diffDays(today, powerStart) < 21 || groinFlag ? 1 : 2);
    var wk = weekStart(today);
    var powerThisWeek = 0;
    sessionsBetween(data, wk, today).forEach(function (s) {
      if (setsFor(data, s.id).some(function (r) { var ex = all.filter(function (x) { return x.id === r.exId; })[0]; return ex && has(ex, 'power'); })) powerThisWeek++;
    });

    var hockeyToday = hockey.indexOf(today) >= 0;
    var hockeyAdj = hockey.indexOf(addDays(today, 1)) >= 0 || hockey.indexOf(addDays(today, -1)) >= 0;
    var energy = form.energy || 3, soreness = form.soreness || 2, sleep = form.sleep || 3;
    var light = energy === 1;

    var gates = {
      today: today, dow: dow, powerStart: powerStart, powerOpen: powerOpen, stage: stage, groinFlag: groinFlag,
      powerThisWeek: powerThisWeek, hockeyToday: hockeyToday, hockeyAdj: hockeyAdj,
      energy: energy, soreness: soreness, sleep: sleep, light: light, ate: !!form.ate,
      students: form.loc === 'school' && !!form.students,
      daysSinceLegs: daysSinceLegs, lastLegs: lastLegs,
      legsDue: daysSinceLegs >= 2 && !hockeyToday && !hockeyAdj && soreness < 4 && !light,
      plannedToday: plannedDays.indexOf(dow) >= 0
    };
    gates.powerAllowed = powerOpen && !gates.ate && !gates.students && !hockeyToday && !hockeyAdj && !light && soreness < 4 && powerThisWeek < 2;

    // How long his recent workouts actually took versus the time he chose.
    var paced = (data.sessions || []).filter(function (x) { return x.status === 'completed' && +x.durationSec > 0 && +x.timeAvail > 0 && x.date >= addDays(today, -28); })
      .sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 5);
    var pace = { n: paced.length, ratio: 1 };
    if (paced.length) pace.ratio = paced.reduce(function (a, x) { return a + (+x.durationSec / 60) / +x.timeAvail; }, 0) / paced.length;
    var ctx = { pace: pace, form: form, data: data, today: today, gates: gates, all: all, recentIds: recentIds, last: {}, block: Math.floor(diffDays(today, BLOCK_START) / 21) + 1 };
    ctx.blockWeek = (diffDays(today, BLOCK_START) % 21 + 21) % 21 / 7 + 1 | 0;
    ctx.candidates = all.filter(function (ex) { return allowed(ex, ctx); });
    ctx.candidates.forEach(function (ex) { ctx.last[ex.id] = lastExposure(data, ex.id); });
    ctx.loads = {};
    ctx.candidates.forEach(function (ex) { ctx.loads[ex.id] = suggestLoad(ex, ctx); });
    return ctx;
  }

  function locLetter(form) { return form.loc === 'home' ? 'H' : form.loc === 'out' ? 'O' : (form.students ? 'T' : 'S'); }

  function allowed(ex, ctx, ignoreRecent) {
    var g = ctx.gates, L = locLetter(ctx.form);
    if ((ex.loc || '').indexOf(L) < 0) return false;
    if (g.students && (has(ex, 'floor') || has(ex, 'odd') || has(ex, 'travel'))) return false;
    if ((has(ex, 'power') || has(ex, 'lateral') || has(ex, 'groin')) && (!g.powerOpen || (ex.stage || 1) > g.stage)) return false;
    if (g.ate && (has(ex, 'impact') || has(ex, 'hardcore'))) return false;
    if (!ignoreRecent && ctx.recentIds[ex.id] && !isCardio(ex) && ex.pat !== 'mobility' && !has(ex, 'rehab')) return false;
    return true;
  }

  function equipText(ctx) {
    var f = ctx.form;
    if (f.loc === 'home') return 'exercise mat, bodyweight, one pair of 8 lb and one pair of 10 lb dumbbells. Nothing else';
    if (f.loc === 'out') return 'bodyweight only on grass or concrete' + (f.comment ? ' (plus anything his comment mentions)' : '');
    var base = 'dumbbells 5-80 lb, kettlebells 15 and 20 lb, 2 cable machines (handles, rope, ankle strap), barbells and plates, 2 hex bars, slam balls 5-20 lb, medicine balls 10-35 lb, mini bands, battle ropes, jump ropes, balance pads, treadmills, upright and recumbent bikes, air bikes, StairMasters, ellipticals';
    return f.students ? base + '. Students present: NO benches, NO pull-up bars, NO boxes, NO floor work, nothing that travels or looks unusual' : base + ', adjustable and flat benches, racks with pull-up bars, plyo boxes, TRX straps, ab wheels';
  }

  // ---------- prompt for Gemini ----------
  function buildPrompt(ctx) {
    var g = ctx.gates, f = ctx.form, data = ctx.data;
    var hist = sessionsBetween(data, addDays(ctx.today, -14), addDays(ctx.today, -0)).sort(function (a, b) { return a.date < b.date ? -1 : 1; }).map(function (s) {
      var rows = setsFor(data, s.id), byEx = {};
      rows.forEach(function (r) { (byEx[r.exName || r.exId] = byEx[r.exName || r.exId] || []).push(r); });
      var ex = Object.keys(byEx).map(function (k) {
        var rr = byEx[k];
        return k + ': ' + rr.map(function (r) {
          if (r.aTime) return r.aTime + (r.kind === 'cardio' ? ' min' : ' s') + (r.dist ? ' ' + r.dist + ' mi' : '');
          return (r.aReps || '?') + (r.aLoad ? ' @' + r.aLoad : '');
        }).join(', ');
      }).join('; ');
      return '- ' + s.date + ' [' + (s.title || s.activity || s.type) + ', ' + (s.status) + (+s.durationSec > 0 && +s.timeAvail > 0 ? ', took ' + Math.round(+s.durationSec / 60) + ' of ' + s.timeAvail + ' min chosen' : '') + (s.feel ? ', felt ' + s.feel : '') + (s.effort ? ', effort ' + s.effort + '/10' : '') + ']' +
        (ex ? ' ' + ex : (s.minutes ? ' ' + s.minutes + ' min' + (s.distance ? ', ' + s.distance + ' mi' : '') : '')) +
        (s.comment ? ' | pre-workout comment: "' + s.comment + '"' : '') + (s.feedback ? ' | feedback: "' + s.feedback + '"' : '');
    }).join('\n') || '- (no workouts logged in the last 14 days)';

    var usage = {};
    sessionsBetween(data, addDays(ctx.today, -21), ctx.today).forEach(function (se) { var seen = {}; setsFor(data, se.id).forEach(function (r) { if (!seen[r.exId]) { seen[r.exId] = 1; usage[r.exId] = (usage[r.exId] || 0) + 1; } }); });
    var cands = ctx.candidates.map(function (ex) {
      var last = ctx.last[ex.id], lt = '';
      if (last) lt = ' | last ' + last.date + ': ' + (last.load != null ? last.load + ' lb, ' : '') + (last.allDone ? 'all reps done' : 'missed reps') + (last.feel ? ', felt ' + last.feel : '');
      var s = ctx.loads[ex.id], uses = usage[ex.id] || 0;
      lt += uses ? ' | done ' + uses + 'x in last 21 days' : ' | not done in 21+ days';
      return ex.id + ' | ' + ex.name + ' | ' + ex.pat + ' | ' + ex.kind + (ex.unit && ex.unit !== 'bw' ? ' | load ' + ex.unit + (s != null ? ', suggested ' + s + ' lb' : ', you pick') : '') +
        ((ex.tags || []).length ? ' | ' + ex.tags.join(',') : '') + lt;
    }).join('\n');

    var hockeyList = (data.hockey || []).filter(function (h) { return h.date >= addDays(ctx.today, -3) && h.date <= addDays(ctx.today, 7); }).map(function (h) { return h.date; }).join(', ') || 'none scheduled';
    var locText = { school: g.students ? 'school weight room WITH STUDENTS PRESENT' : 'school weight room, no students', home: 'home (exercise mat, bodyweight, one pair of 8 lb and one pair of 10 lb dumbbells ONLY)', out: 'outside on grass or concrete, bodyweight only unless the comment names equipment' }[f.loc];
    var typeText = { best: 'Best fit (you choose the type that fits the week)', strength: 'Strength (stations)', cardio: 'Cardio machine', run: 'Run', hiit: 'YouTube HIIT on iPad', recovery: 'Recovery / active recovery' }[f.type];

    var rules = [
      'ATHLETE: male, 36-37, 5\'10", about 205 lb, recreational but competitive ice hockey. Goal: strong, athletic, agile, light on his feet, good conditioning; NOT bodybuilding. Big on leg work.',
      'Healthy working weights: goblet squat 40-45, DB bench 30-45 each, DB RDL 30-40 each, rows 30s, strict pull-ups 4-6. He is returning from a left adductor (groin) strain, grade 1-2: ramp up sensibly.',
      'FORMAT: 2 or 3 stations when stations are the whole workout (1-2 stations when paired with a run or cardio piece). Each strength station has 2-4 exercises done back-to-back with NO rest between exercises and minimal rest between rounds: restBetweenRounds 0-20 s (just time to reset; a power station may use 30 s). The only real break is breakAfter, the water break between stations: 60 s.',
      'Within a station, use the SAME dumbbell weight (or pair) when possible so he does not need several dumbbells on the floor, unless the exercises use different equipment (dumbbell + cable, + pull-up bar, + bodyweight). If a partner exercise\'s suggested load is within 5 lb, use the same load.',
      'Effort 6-7/10, leave 1-2 reps in reserve, never to failure. Prescribed sets are the CEILING. Typical strength session 25-35 min; fit the time available.',
      'Do NOT repeat the exact same exercise done in the previous two calendar days (the allowed list already excludes them). Avoid duplication inside a workout.',
      'Progression: use the suggested load unless you have a clear reason; never more than +5 lb (dumbbells) or +10 lb (barbell) over the suggestion. Do not auto-increase because a week passed.',
      'Main lifts stay the same through a 3-week block so weights can climb; accessories rotate for variety. This is block ' + ctx.block + ', week ' + ctx.blockWeek + ' of 3. At a new block, switch main lifts to a different variation of the same pattern.',
      'VARIETY: he does not want workouts to feel repetitive. Outside the main lifts, prefer exercises marked "not done in 21+ days" or done least often; vary rep schemes, tempos (e.g. 3-second lowering, pauses) and station themes; and regularly bring in a new exercise (see NEW EXERCISES) so the program keeps evolving.',
      'LEG PRIORITY: if it has been 2+ days since a real leg day (2+ lower-body exercises), make this strength session a good leg day: at least two lower-body stations covering a squat pattern, a hinge, single-leg work, and hip/groin durability. Never a hard leg day the day before, day of, or day after hockey.',
      'Explosive, plyometric and lateral work: only exercises in the allowed list (it is already filtered by date and recovery stage). When allowed and it is a strength day, include ONE short power station of 2 exercises FIRST (5-8 min) at most 2x per week.',
      g.ate ? 'He ATE in the last hour: no running, jumping, burpees, hard core, upside-down moves or hard intervals.' : 'He has not eaten recently; no food restrictions today.',
      g.students ? 'Students ARE present: standing, compact, normal-looking movements only; no bench, no pull-up bar, no floor work, nothing that travels.' : (f.loc === 'school' ? 'No students present: the whole weight room is available, floor work is fine.' : f.loc === 'home' ? 'He is at home, not school; ignore anything about students. Floor work on the mat is fine.' : 'He is outside, not at school; ignore anything about students. Ground work on grass is fine.'),
      'Energy 1 of 4 means he is forcing the workout: short session, 4-5/10 effort, fewer rounds, lighter loads, no explosive or intervals; still a real workout. Soreness 4: avoid loading the sore area hard. Sleep 1: trim volume.',
      'Cardio: distinguish easy aerobic (5-6/10, conversational), moderate steady, intervals, recovery. Most cardio should be easy. No demanding HIIT the day before/after hockey or hard leg days. No sprinting before the power start date.',
      'Weekly framework (flexible, never stack missed sessions): Mon strength, Tue hockey (when scheduled), Wed recovery, Thu easy run or cardio, Fri strength or easy run, Sat home workout, Sun rest. About 2 strength + 2 easy cardio sessions per week.',
      'No glute bridges, hip thrusts or floor thrusts. Pull-ups strict.',
      'Read his pre-workout comment carefully and obey it (time limits, soreness, equipment he mentions, how he feels).',
      'FILL THE TIME: the workout must take close to the minutes available. Rough timing: a set of reps about 45 s (75 s if per side), plus rest between rounds, plus about 60 s between stations. 20 min = 2 stations of 2-3 exercises; 30 min = 2-3 stations of 3 exercises; 45 min = 3 stations of 3-4 exercises (a power station counts as one), usually 3 rounds each. Do not hand him a 20-minute workout when he has 45.',
      'Write "why" and every note speaking directly to him as "you" (never "he" or "his").'
    ].join('\n');

    var lines = [
      'You are a practical strength and conditioning coach building ONE workout for today. Follow every rule.',
      '', 'RULES:', rules, '',
      'TODAY: ' + ctx.today + ' (' + ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][g.dow] + ')',
      'Location: ' + locText,
      'Workout type requested: ' + typeText,
      'Time available: ' + f.time + ' minutes (include warm-up inside the stations or keep it brief).',
      ctx.pace.n >= 2 && ctx.pace.ratio < 0.9 ? 'PACE: his last ' + ctx.pace.n + ' workouts took only about ' + Math.round(ctx.pace.ratio * 100) + '% of the time he chose. He moves faster than standard timing: add an exercise or a round so this one truly fills ' + f.time + ' minutes.' :
        ctx.pace.n >= 2 && ctx.pace.ratio > 1.15 ? 'PACE: his last ' + ctx.pace.n + ' workouts ran about ' + Math.round(ctx.pace.ratio * 100) + '% of the time he chose. Trim volume so this one fits ' + f.time + ' minutes.' : (ctx.pace.n >= 2 ? 'PACE: recent workouts fit the time he chose.' : null),
      'Readiness (1-4): energy ' + (f.energy || 'not given') + ', soreness ' + (f.soreness || 'not given') + ' (4 = very sore), sleep ' + (f.sleep || 'not given') + '.',
      'Ate in the last hour: ' + (g.ate ? 'YES' : 'no'),
      'Pre-workout comment: ' + (f.comment ? '"' + f.comment + '"' : '(none)'),
      'Hockey dates near today: ' + hockeyList + (g.hockeyToday ? ' (HOCKEY TONIGHT)' : '') + (g.hockeyAdj ? ' (hockey the day before or after: no hard legs, no plyo, no HIIT)' : ''),
      'Days since last real leg day: ' + (g.daysSinceLegs >= 99 ? 'none logged' : g.daysSinceLegs) + (g.legsDue ? ' -> LEG DAY DUE if this is a strength session' : ''),
      'Explosive/lateral work today: ' + (g.powerAllowed ? 'allowed (stage ' + g.stage + ')' : 'NOT allowed') + '. Power sessions this week so far: ' + g.powerThisWeek + '.',
      '', 'LAST 14 DAYS (most recent last):', hist, '',
      'ALLOWED EXERCISES (id | name | pattern | kind | load info | tags | last time). Use ONLY these ids:', cands, '',
      'For kind "reps" give "reps" (like "10" or "8/side"). For kind "time" give "seconds". For kind "cardio" or "video" give "minutes" and a "target" (effort and structure, e.g. "easy 5-6/10, conversational" or "6 x 30 s hard / 90 s easy"). For "video" the target must say what to search on YouTube and the impact level.',
      'Give "load" in pounds (per dumbbell for "each", the one dumbbell/kettlebell for "single", total for "total"); null for bodyweight or cable ("stack") unless you know it.',
      '',
      'Reply with JSON only, exactly this shape:',
      '{"title":"short name","type":"strength|cardio|run|hiit|recovery","why":"1-2 sentences explaining the choice using his history","effort":"6-7/10","minutes":30,',
      ' "stations":[{"name":"Push & pull","rounds":3,"restBetweenRounds":30,"breakAfter":60,"note":"one short line: how to run the station",',
      '   "exercises":[{"id":"db_bench","reps":"10","seconds":null,"minutes":null,"load":30,"target":null}]}],',
      ' "newExercise":null}',
      'NEW EXERCISES: you MAY use up to 2 exercises that are NOT in the allowed list when they clearly help his goals (variety, hockey, weak links). For those, set "id": null and add a "new" object to that exercise: {"name":"Cossack squat","pattern":"squat|hinge|single_leg|calf|groin|push_h|push_v|pull_h|pull_v|core|rot_core|power|lateral|cardio|mobility","equipment":"db|kb|cable|barbell|bw|band|mb|slam|trx|box|other","kind":"reps|time","unit":"each|single|total|bw|stack","floor":false,"explosive":false,"lateral":false,"impact":false,"muscles":"...","setup":["..."],"move":["...","...","..."],"watch":["...","..."],"cue":"..."}. It must use ONLY equipment available today (below), obey every restriction above that applies today (including no glute bridges or hip thrusts), and must not be a near-copy of an allowed exercise. Prefer the allowed list; new ones are the spice, not the meal.',
      'Equipment today: ' + equipText(ctx) + '.'
    ];
    return lines.filter(function (x) { return x !== null; }).join('\n');
  }

  // ---------- plan normalising / validation ----------
  function byId(ctx, id) { for (var i = 0; i < ctx.all.length; i++) if (ctx.all[i].id === id) return ctx.all[i]; return null; }
  function candOK(ctx, id) { return ctx.candidates.some(function (x) { return x.id === id; }); }

  function normItem(ex, it, ctx) {
    var o = { id: ex.id, name: ex.name, kind: ex.kind, unit: ex.unit, eq: ex.eq };
    if (ex.kind === 'reps') o.reps = String(it.reps || (ex.pat === 'core' || ex.pat === 'mobility' || ex.pat === 'groin' ? '8/side' : '10'));
    if (ex.id === 'pullup' && (parseInt(o.reps, 10) || 0) > 8) { var lp = ctx.last.pullup; o.reps = String(Math.min(8, Math.max(3, parseInt(lp && lp.reps, 10) || 4))); }
    if (ex.kind === 'time') o.seconds = Math.max(10, Math.min(120, parseInt(it.seconds, 10) || ex.secs || 30));
    if (ex.kind === 'cardio' || ex.kind === 'video') { o.minutes = Math.max(5, Math.min(60, parseInt(it.minutes, 10) || 20)); o.target = it.target || 'Easy, 5-6/10, conversational'; }
    if (ex.unit !== 'bw' && ex.kind !== 'cardio' && ex.kind !== 'video') {
      var l = it.load == null || it.load === '' ? ctx.loads[ex.id] : snapLoad(ex, parseFloat(it.load), ctx);
      var s = ctx.loads[ex.id];
      if (l != null && s != null) l = Math.min(l, s + (ex.unit === 'total' ? 10 : 5));
      o.load = l == null || isNaN(l) ? null : l;
    }
    if (ex.id === 'calf_raise' && !o.load) o.load = null;
    return o;
  }

  // A new exercise Gemini invented for today: checked against your rules before it can appear.
  var PATS = ['squat', 'hinge', 'single_leg', 'calf', 'groin', 'push_h', 'push_v', 'pull_h', 'pull_v', 'core', 'rot_core', 'power', 'lateral', 'cardio', 'mobility'];
  function makeNewEx(n, ctx, count) {
    var g = ctx.gates, f = ctx.form;
    var name = String(n.name || '').trim().slice(0, 50);
    if (!name) return { error: 'new exercise without a name' };
    var existing = ctx.all.filter(function (x) { return x.name.toLowerCase() === name.toLowerCase(); })[0];
    if (existing) return candOK(ctx, existing.id) ? { ex: existing } : { error: name + ' not allowed today' };
    if (count >= 2) return { error: 'more than 2 new exercises' };
    if (/bridge|thrust/i.test(name)) return { error: name + ' is on your no list' };
    if (/landmine/i.test(name) || eq === 'landmine') return { error: name + ': no landmine at your school' };
    var eq = String(n.equipment || 'bw').toLowerCase();
    if (f.loc === 'home' && ['bw', 'db'].indexOf(eq) < 0) return { error: name + ' needs equipment you don\'t have at home' };
    if (f.loc === 'out' && eq !== 'bw' && !f.comment) return { error: name + ' needs equipment (outside is bodyweight)' };
    if (g.students && (n.floor || ['bench', 'box', 'trx', 'wheel', 'barbell', 'landmine'].indexOf(eq) >= 0 || /bench|pull-?up|chin-?up/i.test(name))) return { error: name + ' not OK with students present' };
    if ((n.explosive || n.lateral) && !g.powerAllowed) return { error: name + ': explosive/lateral work not allowed today' };
    if (g.ate && (n.impact || n.explosive)) return { error: name + ': not right after eating' };
    var pat = PATS.indexOf(n.pattern) >= 0 ? n.pattern : 'core';
    var kind = n.kind === 'time' ? 'time' : 'reps';
    var unit = ['each', 'single', 'total', 'bw', 'stack'].indexOf(n.unit) >= 0 ? n.unit : (eq === 'db' ? 'each' : eq === 'cable' ? 'stack' : eq === 'barbell' ? 'total' : ['kb', 'mb', 'slam'].indexOf(eq) >= 0 ? 'single' : 'bw');
    var L = f.loc === 'home' ? 'H' : f.loc === 'out' ? 'O' : (g.students ? 'ST' : 'S');
    var tags = [];
    if (['squat', 'hinge', 'single_leg'].indexOf(pat) >= 0) tags.push('legs');
    if (n.floor) tags.push('floor'); if (n.explosive) tags.push('power'); if (n.lateral) tags.push('lateral'); if (n.impact) tags.push('impact');
    function arr(a, k) { return (Array.isArray(a) ? a : []).map(function (x) { return String(x).slice(0, 200); }).filter(Boolean).slice(0, k); }
    var ex = { id: 'g_' + name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40), name: name, pat: pat, eq: eq, loc: L, tags: tags, kind: kind, unit: unit, start: null,
      custom: true, auto: true, mus: String(n.muscles || '').slice(0, 80), setup: arr(n.setup, 3), move: arr(n.move, 4), watch: arr(n.watch, 3), cue: String(n.cue || '').slice(0, 120) };
    if (n.explosive || n.lateral) ex.stage = 1;
    return { ex: ex };
  }

  function validate(raw, ctx) {
    var issues = [];
    if (!raw || !Array.isArray(raw.stations)) return null;
    var used = {}, stations = [], newEx = [];
    raw.stations.slice(0, 3).forEach(function (st, i) {
      var items = [];
      (st.exercises || []).forEach(function (it) {
        var ex = byId(ctx, it && it.id);
        if (!ex && it && it.new) {
          var made = makeNewEx(it.new, ctx, newEx.length);
          if (made.error) { issues.push(made.error); return; }
          ex = made.ex;
          if (byId(ctx, ex.id)) ex = byId(ctx, ex.id); else { newEx.push(ex); ctx.all.push(ex); ctx.candidates.push(ex); ctx.loads[ex.id] = null; ctx.last[ex.id] = lastExposure(ctx.data, ex.id); }
        }
        if (!ex) { issues.push('unknown exercise ' + (it && it.id)); return; }
        if (!candOK(ctx, ex.id)) { issues.push(ex.name + ' not allowed today'); return; }
        if (used[ex.id]) { issues.push('duplicate ' + ex.name); return; }
        used[ex.id] = 1; items.push(normItem(ex, it, ctx));
      });
      if (!items.length) return;
      var cardioOnly = items.every(function (x) { return x.kind === 'cardio' || x.kind === 'video'; });
      if (!cardioOnly && items.length < 2) {
        var p = pickPartner(ctx, items[0], used, rng(ctx.today + i));
        if (p) { used[p.id] = 1; items.push(normItem(p, {}, ctx)); issues.push('added a partner exercise'); }
      }
      if (items.length > 4) items = items.slice(0, 4);
      stations.push({
        name: String(st.name || 'Station ' + 'ABC'[i]).slice(0, 40),
        rounds: cardioOnly ? 1 : Math.max(1, Math.min(5, parseInt(st.rounds, 10) || 3)),
        restBetweenRounds: Math.max(0, Math.min(/power/i.test(st.name || '') ? 30 : 20, parseInt(st.restBetweenRounds, 10) || 15)),
        breakAfter: Math.max(45, Math.min(60, parseInt(st.breakAfter, 10) || 60)),
        note: String(st.note || '').slice(0, 160),
        items: items
      });
    });
    if (!stations.length) return null;
    var vplan = { stations: stations };
    var easyType = raw.type === 'recovery';
    var before = Math.round(estMinutes(vplan));
    fillTime(vplan, ctx, used, rng(ctx.today + 'fill'), ctx.form.time || 30, easyType);
    stations = vplan.stations;
    if (Math.round(estMinutes(vplan)) > before + 2) issues.push('lengthened to fit ' + (ctx.form.time || 30) + ' min');
    groupLoads(stations, ctx);
    var plan = {
      title: String(raw.title || 'Today\'s workout').slice(0, 40), type: raw.type || ctx.form.type,
      why: String(raw.why || '').slice(0, 300), effort: String(raw.effort || (ctx.gates.light ? '4-5/10' : '6-7/10')).slice(0, 12),
      minutes: parseInt(raw.minutes, 10) || ctx.form.time, stations: stations, issues: issues
    };
    plan.newEx = newEx.filter(function (x) { return stations.some(function (st) { return st.items.some(function (i) { return i.id === x.id; }); }); });
    var ne = raw.newExercise;
    if (ne && ne.name && !ctx.all.some(function (x) { return x.name.toLowerCase() === String(ne.name).toLowerCase(); })) plan.newExercise = ne;
    return plan;
  }

  // Same dumbbell weight inside a station where it makes sense.
  function groupLoads(stations, ctx) {
    stations.forEach(function (st) {
      var db = st.items.filter(function (x) { return x.eq === 'db' && x.load != null && x.load > 0; });
      if (db.length < 2) return;
      var anchor = db[0].load;
      db.forEach(function (x) { if (Math.abs(x.load - anchor) <= 5) x.load = anchor; });
    });
  }

  function pickPartner(ctx, item, used, rand) {
    var first = byId(ctx, item.id);
    var pool = ctx.candidates.filter(function (x) { return !used[x.id] && !isCardio(x) && x.id !== item.id && x.pat !== first.pat && !has(x, 'power') && !has(x, 'lateral') && !has(x, 'barbell') && !(ctx.gates.light && has(x, 'hardcore')); });
    if (!pool.length) return null;
    var sameLoad = pool.filter(function (x) { var l = ctx.loads[x.id]; return eqClass(x) !== 'db' || (l != null && item.load != null && Math.abs(l - item.load) <= 5); });
    var src = sameLoad.length ? sameLoad : pool;
    return src[Math.floor(rand() * src.length)];
  }

  // ---------- offline workout builder ----------
  var MAIN = {
    squat: ['goblet_squat', 'back_squat', 'bw_squat'], hinge: ['db_rdl', 'trap_deadlift', 'sl_rdl'],
    single_leg: ['split_squat', 'step_up', 'rfe_split_squat', 'reverse_lunge', 'bw_reverse_lunge'],
    push_h: ['db_bench', 'incline_db_bench', 'cable_press', 'floor_press', 'pushup'], push_v: ['oh_press_1arm', 'oh_press'],
    pull_h: ['chest_supported_row', 'db_row', 'cable_row', 'trx_row'], pull_v: ['pullup', 'cable_pulldown'],
    core: ['dead_bug', 'plank', 'side_plank', 'suitcase_march', 'ab_wheel', 'bird_dog', 'mountain_climber'], rot_core: ['pallof_press', 'cable_chop'],
    groin: ['adductor_squeeze', 'copenhagen', 'side_lying_adduction'], calf: ['calf_raise'],
    recov_core: ['dead_bug', 'bird_dog', 'pallof_press', 'suitcase_march', 'side_plank'], recov_groin: ['adductor_squeeze', 'side_lying_adduction', 'hip_circles', 'high_knees'], mobility: ['hip_9090', 'worlds_greatest', 'open_book', 'hip_circles'],
    power1: ['box_step_off', 'mb_slam', 'pogo_hops', 'lateral_band_walk', 'side_shuffle', 'jump_rope'], power2: ['lateral_bound', 'box_jump', 'broad_jump', 'mb_rot_throw', 'kb_swing']
  };
  function choose(ctx, key, used, rand, mainLift) {
    var ids = (MAIN[key] || []).filter(function (id) { return !used[id] && candOK(ctx, id); });
    if (mainLift) {
      // barbell lifts only every other block ("barbell OK sometimes")
      var nb = ids.filter(function (id) { var ex = byId(ctx, id); return !has(ex, 'barbell') || ctx.block % 2 === 0; });
      if (nb.length) ids = nb;
      if (!ids.length) return null;
      return byId(ctx, ids[(ctx.block - 1) % ids.length]);
    }
    if (!ids.length) {
      var pool = ctx.candidates.filter(function (x) { return !used[x.id] && (x.pat === key || (key === 'power1' && has(x, 'power'))); });
      return pool.length ? pool[Math.floor(rand() * pool.length)] : null;
    }
    return byId(ctx, ids[Math.floor(rand() * ids.length)]);
  }
  function item(ctx, ex, reps, extra) {
    var it = { id: ex.id, reps: reps };
    if (extra) for (var k in extra) it[k] = extra[k];
    return normItem(ex, it, ctx);
  }
  // Minimal rest inside a station; the ~60 s water break between stations is the real rest.
  function station(name, rounds, rest, brk, note, items) { return { name: name, rounds: rounds, restBetweenRounds: Math.min(rest, name === 'Power' ? 30 : 20), breakAfter: 60, note: note, items: items.filter(Boolean) }; }

  function decideType(ctx) {
    var g = ctx.gates, f = ctx.form;
    if (f.type !== 'best') return f.type;
    if (g.light && (g.hockeyToday || g.hockeyAdj)) return 'recovery';
    if (f.loc === 'out') return g.ate ? 'recovery' : (g.legsDue ? 'strength' : 'run');
    if (g.dow === 3 || g.dow === 0) return 'recovery';
    if (g.dow === 4) return 'cardio';
    if (g.hockeyToday) return 'recovery';
    return 'strength';
  }

  // ---------- station size and time helpers ----------
  function cardioOnly(st) { return st.items.every(function (x) { return x.kind === 'cardio' || x.kind === 'video'; }); }
  function estMinutes(plan) {
    var sec = 0;
    plan.stations.forEach(function (st) {
      if (cardioOnly(st)) { st.items.forEach(function (x) { sec += (x.minutes || 0) * 60; }); }
      else {
        var per = 0;
        st.items.forEach(function (x) {
          var side = /side/.test(x.reps || '') || /side/.test(x.note || '');
          per += x.kind === 'time' ? (x.seconds || 30) * (side ? 2 : 1) + 10 : (side ? 75 : 45);
        });
        sec += st.rounds * (per + st.restBetweenRounds);
      }
      sec += st.breakAfter || 60;
    });
    return sec / 60;
  }
  function easyPool(ctx, used) {
    return ctx.candidates.filter(function (x) { return !used[x.id] && !isCardio(x) && !has(x, 'power') && !has(x, 'hardcore') && (has(x, 'rehab') || ['core', 'mobility', 'groin', 'calf', 'rot_core'].indexOf(x.pat) >= 0); });
  }
  function addOne(st, ctx, used, rand, easy) {
    var ex;
    if (easy) { var pool = easyPool(ctx, used).filter(function (x) { return !st.items.some(function (i) { return byId(ctx, i.id).pat === x.pat; }); }); if (!pool.length) pool = easyPool(ctx, used); ex = pool.length ? pool[Math.floor(rand() * pool.length)] : null; }
    else ex = pickPartner(ctx, st.items[0], used, rand);
    if (!ex) return false;
    used[ex.id] = 1;
    st.items.push(normItem(ex, { reps: ex.kind === 'reps' ? (ex.id === 'ab_wheel' ? '6' : (['core', 'mobility', 'groin', 'single_leg'].indexOf(ex.pat) >= 0 ? '8/side' : ex.pat === 'rot_core' ? '10/side' : '10')) : null }, ctx));
    return true;
  }
  // Every station that is not just cardio gets 2-4 exercises.
  function ensureMin(plan, ctx, used, rand, easy) {
    plan.stations.forEach(function (st) { var guard = 0; while (!cardioOnly(st) && st.items.length < 2 && guard++ < 3) { if (!addOne(st, ctx, used, rand, easy)) break; } });
  }
  // Grow the session toward the time he chose: longer cardio, a 3rd exercise, then an extra round.
  function fillTime(plan, ctx, used, rand, t, easy) {
    var guard = 0;
    var goal = ctx.gates.light ? t * 0.7 : t - 4;
    // He has consistently finished early (or late): plan to his real pace.
    if (ctx.pace && ctx.pace.n >= 2 && (ctx.pace.ratio < 0.9 || ctx.pace.ratio > 1.15)) goal = Math.max(t * 0.75, Math.min(t * 1.35, goal / ctx.pace.ratio));
    while (estMinutes(plan) < goal && guard++ < 12) {
      var grew = false;
      var c = plan.stations.filter(cardioOnly)[0];
      if (c && plan.stations.length === 1) { c.items[0].minutes = Math.min(60, c.items[0].minutes + 5); continue; }
      var strength = plan.stations.filter(function (s) { return !cardioOnly(s) && !s.fixed; });
      for (var i = 0; i < strength.length && !grew; i++) if (strength[i].items.length < (t >= 45 ? 4 : 3) && (strength[i].items.length < 3 || plan.stations.length >= 3)) grew = addOne(strength[i], ctx, used, rand, easy);
      if (!grew && strength.length && plan.stations.length < 3) {
        var core = easyPool(ctx, used).filter(function (x) { return x.pat === 'core' || x.pat === 'rot_core'; });
        var c1 = core.length ? core[Math.floor(rand() * core.length)] : null;
        var ns = { name: easy ? 'Core + mobility' : 'Accessory + core', rounds: easy ? 2 : 3, restBetweenRounds: 15, breakAfter: 60, note: '', items: [] };
        if (c1) { used[c1.id] = 1; ns.items.push(normItem(c1, { reps: c1.kind === 'reps' ? (c1.id === 'ab_wheel' ? '6' : '10/side') : null }, ctx)); }
        if (ns.items.length) { addOne(ns, ctx, used, rand, easy); addOne(ns, ctx, used, rand, easy); }
        if (ns.items.length >= 2) {
          plan.stations.push(ns);
          if (estMinutes(plan) > t + 3) { ns.items = ns.items.slice(0, 2); ns.rounds = 2; }
          if (estMinutes(plan) > t + 3) { plan.stations.pop(); ns.items.forEach(function (x) { delete used[x.id]; }); }
          else grew = true;
        }
      }
      for (var j = 0; j < strength.length && !grew; j++) if (strength[j].rounds < (easy ? 3 : 4)) { strength[j].rounds++; grew = true; }
      if (!grew && c) { c.items[0].minutes = Math.min(60, c.items[0].minutes + 5); grew = true; }
      if (!grew) break;
    }
  }

  function fallback(ctx) {
    var g = ctx.gates, f = ctx.form, rand = rng(ctx.today + f.loc + f.type + f.time), used = {};
    var type = decideType(ctx);
    var t = f.time || 30, plan = { type: type, effort: g.light ? '4-5/10' : '6-7/10', minutes: t, stations: [] };
    function take(key, main) { var ex = choose(ctx, key, used, rand, main); if (ex) used[ex.id] = 1; return ex; }
    var repsMain = f.loc === 'home' ? '12-15' : (g.light ? '8' : '10'), rounds = g.light ? 2 : (t <= 20 ? 2 : 3);
    if (g.sleep === 1 && rounds > 2) rounds--;
    var homeNote = f.loc === 'home' ? ' Light dumbbells: lower for 3 seconds on every rep.' : '';

    if (type === 'strength') {
      var leg = g.legsDue || (f.loc === 'home' && !g.hockeyAdj && !g.hockeyToday);
      var hard = !g.hockeyAdj && !g.hockeyToday && g.soreness < 4;
      var nStations = t <= 20 ? 2 : 3;
      if (g.powerAllowed && t >= 30) {
        var p1 = take('power1'), p2 = g.stage >= 2 ? take('power2') : take('power1');
        plan.stations.push(Object.assign(station('Power', 3, 45, 60, 'Fresh and fast; quality over speed. 30 s between rounds so every rep is explosive.', [p1 && item(ctx, p1, has(p1, 'impact') || p1.pat === 'power' ? '4' : '6'), p2 && item(ctx, p2, '4')]), { fixed: true }));
        nStations--;
      }
      if (leg && hard) {
        var sq = take('squat', true), up = take('pull_v') || take('pull_h');
        plan.stations.push(station('Legs: squat + pull', rounds, 45, 90, homeNote.trim(), [sq && item(ctx, sq, repsMain), up && item(ctx, up, up.pat === 'pull_v' && up.unit === 'bw' ? '4' : repsMain)]));
        var sl = take('single_leg', true), gr = take('groin') || take('core');
        plan.stations.push(station('Single-leg + hips', rounds, 30, 60, ('Finish one leg, then the other.' + homeNote), [sl && item(ctx, sl, '8/side'), gr && item(ctx, gr, '8/side'), t >= 45 ? (function () { var c = take('calf'); return c && item(ctx, c, '15'); })() : null]));
        if (nStations >= 3 || (nStations === 2 && plan.stations.length < 3 && t >= 30)) {
          var hi = take('hinge', true), ps = take('push_h') || take('push_v');
          if (plan.stations.length < 3) plan.stations.push(station('Hinge + push', rounds, 45, 60, 'Same dumbbells for both when you can.' + homeNote, [hi && item(ctx, hi, repsMain), ps && item(ctx, ps, repsMain)]));
        }
        plan.title = 'Leg day + full body';
        plan.why = 'It has been ' + (g.daysSinceLegs >= 99 ? 'a while' : g.daysSinceLegs + ' days') + ' since your last real leg day, so legs lead today.';
      } else {
        var ph = take('push_h', true), pl = take('pull_h', true);
        plan.stations.push(station('Push & pull', rounds, 30, 60, homeNote.trim(), [ph && item(ctx, ph, repsMain), pl && item(ctx, pl, repsMain)]));
        var pv = take('pull_v', true), pu = take('push_v', true);
        plan.stations.push(station('Pull-ups & shoulders', rounds, 30, 60, '', [pv && item(ctx, pv, pv.unit === 'bw' ? '4' : '10'), pu && item(ctx, pu, '8')]));
        if (plan.stations.length < 3 && t >= 30) {
          var lightLeg = (g.hockeyAdj || g.hockeyToday) ? take('groin') : take('single_leg');
          var c1 = take('rot_core') || take('core'), c2 = take('core');
          plan.stations.push(station('Core' + (lightLeg ? ' + legs' : ''), 2, 20, 60, '', [c1 && item(ctx, c1, '10/side'), lightLeg && item(ctx, lightLeg, lightLeg.kind === 'time' ? null : '8/side'), c2 && item(ctx, c2, '8/side')]));
        }
        plan.title = 'Upper body + core';
        plan.why = g.hockeyAdj || g.hockeyToday ? 'Hockey is next to today, so legs stay light and the upper body does the work.' :
          g.soreness >= 4 ? 'You reported high soreness, so today skips heavy legs.' : 'Legs were trained recently, so today works upper body and core.';
      }
    } else if (type === 'cardio' || type === 'run') {
      var machine;
      if (type === 'run') machine = byId(ctx, f.loc === 'out' ? 'run_outdoor' : 'treadmill');
      if (!machine || !candOK(ctx, machine.id)) {
        var opts = ['bike', 'elliptical', 'incline_walk', 'stairmaster', 'air_bike', 'treadmill', 'run_outdoor'].filter(function (id) { return candOK(ctx, id); });
        machine = opts.length ? byId(ctx, opts[Math.floor(rand() * Math.min(3, opts.length))]) : null;
      }
      var intervals = !g.hockeyAdj && !g.hockeyToday && g.energy >= 3 && !g.ate && type === 'cardio' && machine && ['bike', 'air_bike'].indexOf(machine.id) >= 0 && rand() < 0.35;
      var mins = Math.max(15, t - (t >= 45 ? 12 : 0));
      if (machine) plan.stations.push(station(machine.name, 1, 0, 60, '', [item(ctx, machine, null, { minutes: mins, target: intervals ? '5 min easy, then 6 x 30 s hard / 90 s easy, then easy to finish' : 'Easy aerobic, 5-6/10, conversational the whole time' })]));
      if (t >= 45) {
        var m1 = take('core'), m2 = take('groin') || take('mobility');
        plan.stations.push(station('Core finisher', 2, 20, 60, '', [m1 && item(ctx, m1, '8/side'), m2 && item(ctx, m2, '8/side')]));
      }
      plan.title = machine ? (type === 'run' ? 'Easy run' : (intervals ? 'Bike intervals' : 'Easy ' + machine.name.toLowerCase())) : 'Cardio';
      plan.why = g.ate && type === 'run' ? 'You ate recently, so this is a steady, low-impact session instead of a run.' : 'Builds your aerobic base for hockey without beating up your legs.';
    } else if (type === 'hiit') {
      var low = !g.powerOpen || g.ate || g.hockeyAdj || g.energy <= 2;
      var vm = Math.max(15, t - 5);
      plan.stations.push(station('YouTube HIIT', 1, 0, 60, '', [item(ctx, byId(ctx, 'hiit_video'), null, { minutes: vm, target: 'Search YouTube: "' + vm + ' minute ' + (low ? 'low impact HIIT no jumping' : 'HIIT workout') + '". Effort ' + (low ? '6/10' : '7/10') + '.' })]));
      plan.title = (low ? 'Low-impact ' : '') + 'HIIT';
      plan.why = low ? 'Kept low impact today to protect your adductor and recovery.' : 'A conditioning day to build hockey engine.';
    } else {
      // recovery: easy machine + mobility/trunk stations sized to the time available
      plan.effort = '4-5/10';
      var cm = ['bike', 'elliptical', 'incline_walk'].filter(function (id) { return candOK(ctx, id); })[0];
      var flush = t <= 20 ? 8 : t <= 30 ? 12 : 20;
      if (cm) plan.stations.push(station('Easy flush', 1, 0, 60, '', [item(ctx, byId(ctx, cm), null, { minutes: flush, target: 'Very easy, 4-5/10. Just move.' })]));
      var r1 = take('recov_core'), r2 = take('mobility'), r3 = take('calf'), r4 = take('recov_groin');
      plan.stations.push(station('Mobility + trunk', t >= 45 ? 3 : 2, 20, 60, 'Slow and controlled. No aggressive adductor stretching.', [r1 && item(ctx, r1, '8/side'), r2 && item(ctx, r2, '5/side'), r3 && item(ctx, r3, '15'), r4 && item(ctx, r4, '8/side')]));
      if (t >= 45) {
        var r5 = take('recov_core'), r6 = take('rot_core') || take('mobility');
        plan.stations.push(station('Core + hips', 2, 20, 60, '', [r5 && item(ctx, r5, '8/side'), r6 && item(ctx, r6, '8/side')]));
      }
      plan.title = 'Recovery session';
      plan.why = 'An easy day to recover and keep moving.';
    }
    if (type === 'cardio' || type === 'run') plan.effort = /hard/.test(JSON.stringify(plan.stations)) ? '6-8/10' : '5-6/10';
    plan.stations = plan.stations.filter(function (s) { return s.items.length; });
    ensureMin(plan, ctx, used, rand, type === 'recovery');
    fillTime(plan, ctx, used, rand, t, type === 'recovery');
    groupLoads(plan.stations, ctx);
    plan.issues = [];
    plan.offline = true;
    return plan;
  }

  window.Engine = { ymd: ymd, addDays: addDays, diffDays: diffDays, weekStart: weekStart, parse: parse, bank: bank, byIdIn: function (all, id) { for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i]; return null; },
    buildContext: buildContext, buildPrompt: buildPrompt, validate: validate, fallback: fallback, isLegEx: isLegEx, has: has };
})();

// Clean Up Names: finding different spellings of the same person, merging and renaming them, and undo.
// The person at the page decides; this file only suggests.

var REQUESTS_HEADER = ['Name', 'Month', 'Day', 'Timestamp', 'Year'];
// The last change, kept for Undo. Details is JSON. Each row it renamed also carries its old name in an extra
// column, so the mark goes wherever the row goes (into a backup and back) and is gone once the row is replaced.
var CHANGE_HEADER = ['Saved at', 'What changed', 'Details'];
var OLD_NAME = 'Old name (for Undo)';
var MAX_NAME_LENGTH = 40;
var NAMES_PARTIAL = 'The save stopped partway through, so some names may be mixed up on the site. Press Undo to go back to the earlier names.';
var NAMES_UNDO_PARTIAL = 'The undo stopped partway through, so some names may be mixed up on the site. Press Undo again to finish.';

// ---------- Requests ----------

function reviewNames() {
  var ss = openSchedule();
  var data = readNameData(ss);
  var people = collectNames(data);
  var change = lastChange(readTable(ss, 'Name changes', CHANGE_HEADER));
  return {
    status: 'success',
    version: nameVersion(data),
    names: Array.from(people.values()).map(function(p) {
      return {name: p.name, shifts: p.shifts.length, requestDays: p.requestDays, months: monthCounts(p.shifts), alsoWrittenAs: p.alsoWrittenAs, listed: p.listed};
    }).sort(function(a, b) { return a.name.localeCompare(b.name); }),
    likely: likelySame(people, data.roster.rows),
    checks: scheduleChecks(data),
    lastChange: change && {savedAt: change.savedAt, summary: change.summary}
  };
}

function previewNames(request) {
  var data = readNameData(openSchedule());
  checkVersion(data, request);
  var plan = planNames(data, request);
  return {status: 'success', changes: plan.changes, warnings: plan.warnings, problems: plan.problems, canSave: !plan.problems.length && !plan.inPlace};
}

function saveNames(request) {
  return withLock(function() {
    var ss = openSchedule();
    var data = readNameData(ss);
    var record = readTable(ss, 'Name changes', CHANGE_HEADER);
    var plan = planNames(data, request);
    if (plan.inPlace) {
      // The browser sent the same save again. Repeat the first answer if that save is still the last one.
      var last = lastChange(record);
      var counts = last && last.request === plan.request ? last.counts : {shifts: 0, requestDays: 0, different: 0};
      return Object.assign({status: 'success'}, counts, {unchanged: true});
    }
    checkVersion(data, request);
    if (plan.problems.length) fail('INVALID', 'Nothing was saved. ' + plan.problems[0]);

    var backups = readTable(ss, 'Backups', BACKUPS_HEADER);
    var saved = renameEverywhere(data, backups, plan);
    saveTables([
      {table: record, rows: saved.record, role: 'undo'},
      {table: backups, rows: saved.backups},
      {table: data.schedule, rows: saved.schedule},
      {table: data.requests, rows: saved.requests},
      {table: data.roster.table, rows: saved.starters}
    ].filter(hasChanged), NAMES_PARTIAL);
    return Object.assign({status: 'success'}, saved.counts);
  });
}

function undoNames() {
  return withLock(function() {
    var ss = openSchedule();
    var data = readNameData(ss);
    var record = readTable(ss, 'Name changes', CHANGE_HEADER);
    var change = lastChange(record);
    if (!change) fail('NO_BACKUP', 'There is no name change to undo.');
    var backups = readTable(ss, 'Backups', BACKUPS_HEADER);
    var undone = putNamesBack(data, backups, change);
    saveTables([
      {table: backups, rows: undone.backups},
      {table: data.schedule, rows: undone.schedule},
      {table: data.requests, rows: undone.requests},
      {table: data.roster.table, rows: undone.starters},
      {table: record, rows: [], role: 'undo'}
    ].filter(hasChanged), NAMES_UNDO_PARTIAL);
    return {status: 'success', restored: undone.restored, skipped: Math.max(0, change.counts.shifts + change.counts.requestDays - undone.restored)};
  });
}

function hasChanged(change) {
  var width = change.table.width;
  function text(rows) { return JSON.stringify(rows.map(function(r) { return fitWidth(r, width); })); }
  return text(change.rows) !== text(change.table.rows);
}

function readNameData(ss) {
  var schedule = readTable(ss, 'Assigned Schedule', SCHEDULE_HEADER);
  return {schedule: schedule, requests: readTable(ss, 'Requests', REQUESTS_HEADER), roster: readRoster(ss, schedule)};
}

// Changes whenever a shift, request or starter does
function nameVersion(data) {
  var text = JSON.stringify([data.schedule.rows, data.requests.rows, data.roster.rows]);
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8));
}

function checkVersion(data, request) {
  if (request.version !== nameVersion(data)) fail('CHANGED', 'The schedule changed while this page was open. Please look again.');
}

// ---------- Who is in the schedule ----------

// -> Map of name, exactly as written, to {name, shifts, requestDays, listed, alsoWrittenAs}
function collectNames(data) {
  var people = new Map();
  function person(name) {
    if (!people.has(name)) people.set(name, {name: name, shifts: [], requestDays: 0, listed: false, alsoWrittenAs: []});
    return people.get(name);
  }
  data.schedule.rows.forEach(function(r) {
    if (tidy(r[4])) person(String(r[4])).shifts.push(readShift(r));
  });
  data.requests.rows.forEach(function(r) {
    if (tidy(r[0])) person(String(r[0])).requestDays++;
  });
  data.roster.rows.forEach(function(r) {
    var starter = person(tidy(r[0]));
    starter.listed = true;
    starter.alsoWrittenAs = splitNames(r[1]);
  });
  return people;
}

// readable is false when the site can't tell which date the row is for
function readShift(r) {
  var month = String(r[1]), day = Number(r[0]), year = rowYear(r[6]);
  return {
    day: day, month: month, year: year, course: String(r[2]), slot: String(r[3]), name: String(r[4]), shift: String(r[5]).replace(/^S:/, ''),
    readable: MONTHS.indexOf(month) >= 0 && !yearUnreadable(r[6]) && Math.floor(day) === day && day >= 1 && day <= daysInMonth(month, year)
  };
}

function yearUnreadable(value) {
  if (value === '' || value === null) return false; // a blank year has always meant DEFAULT_YEAR
  var year = typedYear(value);
  return !(year >= 2000 && year <= 2100);
}

function splitNames(text) {
  return String(text || '').split(',').map(tidy).filter(Boolean);
}

function dateOrder(a, b) {
  return a.year - b.year || MONTHS.indexOf(a.month) - MONTHS.indexOf(b.month) || a.day - b.day;
}

function fullDate(shift) {
  return dayLabel(shift.month, shift.day) + ', ' + shift.year;
}

function monthCounts(shifts) {
  var months = [];
  shifts.slice().sort(dateOrder).forEach(function(s) {
    var last = months[months.length - 1];
    if (last && last.month === s.month && last.year === s.year) last.shifts++;
    else months.push({month: s.month, year: s.year, shifts: 1});
  });
  return months;
}

// The days both people worked, in date order
function sharedDays(a, b) {
  var days = {};
  a.shifts.forEach(function(s) { if (s.readable) days[fullDate(s)] = true; });
  return b.shifts.filter(function(s) {
    var both = s.readable && days[fullDate(s)];
    if (both) delete days[fullDate(s)];
    return both;
  }).sort(dateOrder).map(fullDate);
}

// ---------- Suggestions ----------

function likelySame(people, starterRows) {
  var list = Array.from(people.values());
  var pairs = [];
  list.forEach(function(a, i) {
    list.slice(i + 1).forEach(function(b) {
      var why = whySame(a, b);
      if (!why || sharedDays(a, b).length || saidDifferent(starterRows, a.name, b.name)) return;
      pairs.push({a: a, b: b, why: why, first: isFirstNameOf(a.name, b.name) ? a : isFirstNameOf(b.name, a.name) ? b : null});
    });
  });

  var likely = [];
  list.forEach(function(person) {
    var fits = pairs.filter(function(p) { return p.first === person; });
    if (fits.length < 2) return;
    pairs = pairs.filter(function(p) { return fits.indexOf(p) < 0; });
    var others = fits.map(function(p) { return p.a === person ? p.b : p.a; });
    likely.push({names: [person.name].concat(others.map(function(o) { return o.name; })), keep: null,
      why: [person.name + ' could be any of these people.'].concat(neverTogether([person].concat(others), person.name + ' never worked on the same day as any of them.'))});
  });
  pairs.forEach(function(p) {
    var keep = p.a.listed !== p.b.listed ? (p.a.listed ? p.a : p.b) : (p.b.shifts.length > p.a.shifts.length ? p.b : p.a);
    likely.push({names: [keep === p.a ? p.b.name : p.a.name, keep.name], keep: keep.name, why: [p.why].concat(neverTogether([p.a, p.b], 'They never worked on the same day.'))});
  });
  return likely.sort(function(x, y) { return x.names[0].localeCompare(y.names[0]); });
}

// Only worth saying when everybody has shifts to compare
function neverTogether(people, text) {
  return people.every(function(p) { return p.shifts.length; }) ? [text] : [];
}

function whySame(a, b) {
  var reason = null;
  [[a, b], [b, a]].forEach(function(pair) {
    var one = pair[0], other = pair[1];
    if (other.alsoWrittenAs.map(nameKey).indexOf(nameKey(one.name)) >= 0) reason = 'The Excel upload already reads ' + one.name + ' as ' + other.name + '.';
  });
  if (reason) return reason;
  if (lettersOf(a.name) === lettersOf(b.name)) return 'They differ only in capitals, spaces or punctuation.';
  if (isFirstNameOf(a.name, b.name)) return a.name + ' is just the first name of ' + b.name + '.';
  if (isFirstNameOf(b.name, a.name)) return b.name + ' is just the first name of ' + a.name + '.';
  if (oneTypo(a.name, b.name)) return 'They are one small typing mistake apart.';
  return null;
}

function lettersOf(name) {
  return name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

function isFirstNameOf(first, full) {
  var words = nameKey(full).split(' ');
  return words.length > 1 && nameKey(first) === words[0];
}

// One letter missing, added or changed, or two swapped. Another last initial is another person: Ann A, Ann B.
function oneTypo(x, y) {
  var clean = function(name) { return tidy(name.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '')); };
  var a = clean(x), b = clean(y);
  var lastA = a.split(' ').pop(), lastB = b.split(' ').pop();
  if (lastA.length === 1 && lastB.length === 1 && lastA !== lastB) return false;
  if (a.length > b.length) { var swap = a; a = b; b = swap; }
  var i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (b.length - a.length === 1) return a.slice(i) === b.slice(i + 1);
  if (a.length !== b.length) return false;
  return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

function saidDifferent(starterRows, a, b) {
  function lists(row, one, other) {
    return nameKey(row[0]) === nameKey(one) && splitNames(row[2]).map(nameKey).indexOf(nameKey(other)) >= 0;
  }
  return starterRows.some(function(row) { return lists(row, a, b) || lists(row, b, a); });
}

// ---------- Things to look at ----------

function scheduleChecks(data) {
  var checks = [], unread = [];
  function check(shift, message) { checks.push({month: shift.month, year: shift.year, day: shift.day, message: message}); }
  function cannotRead(month, message) { unread.push({month: MONTHS.indexOf(month) >= 0 ? month : null, year: null, day: null, message: message}); }

  var seen = {}, byDay = {}, bySpot = {};
  data.schedule.rows.forEach(function(r) {
    if (!tidy(r[4])) return;
    var s = readShift(r);
    if (!s.readable) {
      cannotRead(s.month, 'A shift for ' + s.name + ' has a date that can\'t be read: day "' + shortText(r[0]) + '", month "' + shortText(r[1]) + '", year "' + shortText(r[6]) + '".');
      return;
    }
    var row = JSON.stringify(s);
    if (seen[row]) {
      if (seen[row]++ === 1) check(s, fullDate(s) + ', ' + s.course + ': the same row for ' + s.name + ' is there more than once.');
      return;
    }
    seen[row] = 1;
    if (!isShiftTime(s.shift)) {
      check(s, fullDate(s) + ', ' + s.course + ': ' + s.name + (tidy(s.shift) ? ' has the shift "' + s.shift + '", which isn\'t a time.' : ' has no shift time.'));
    }
    group(byDay, fullDate(s) + '|' + s.name, s);
    group(bySpot, fullDate(s) + '|' + s.course + '|' + s.slot, s);
  });
  function group(groups, key, s) { (groups[key] = groups[key] || []).push(s); }

  Object.keys(byDay).forEach(function(key) {
    var list = byDay[key], courses = list.map(function(s) { return s.course; }).filter(function(c, i, all) { return all.indexOf(c) === i; });
    if (list.length > 1) check(list[0], fullDate(list[0]) + ': ' + list[0].name + (courses.length > 1 ? ' is on both courses.' : ' is on ' + courses[0] + ' more than once.'));
  });
  Object.keys(bySpot).forEach(function(key) {
    var names = bySpot[key].map(function(s) { return s.name; }).filter(function(n, i, all) { return all.indexOf(n) === i; });
    if (names.length > 1) check(bySpot[key][0], fullDate(bySpot[key][0]) + ', ' + bySpot[key][0].course + ': ' + listNames(names) + ' are in the same ' + bySpot[key][0].slot + ' spot.');
  });
  data.requests.rows.forEach(function(r) {
    var day = Number(r[2]);
    if (!tidy(r[0]) || (!yearUnreadable(r[4]) && Math.floor(day) === day && day >= 1 && day <= 31)) return;
    cannotRead(String(r[1]), 'A day-off request from ' + r[0] + ' has a date that can\'t be read: day "' + shortText(r[2]) + '", month "' + shortText(r[1]) + '", year "' + shortText(r[4]) + '".');
  });
  return checks.sort(dateOrder).concat(unread);
}

function shortText(value) {
  return tidy(value).slice(0, 40);
}

function isShiftTime(text) {
  var found = tidy(text).match(SHIFT);
  return Boolean(found) && found.length === 1 && found[0] === tidy(text);
}

// ---------- Working out a change ----------

// -> {merges, different, changes, warnings, problems, inPlace, request}
function planNames(data, request) {
  var people = collectNames(data);
  var rows = data.roster.rows;
  var problems = [], warnings = [];
  function problem(text) { if (problems.indexOf(text) < 0) problems.push(text); }

  var asked = (Array.isArray(request.merges) ? request.merges : []).map(function(m) { return {from: String(m && m.from || ''), to: tidy(m && m.to)}; });
  var froms = asked.map(function(m) { return m.from; });
  // "ann a" typed for a name that is already there as "Ann A" means that name.
  var merges = asked.map(function(m) {
    var known = people.has(m.to) ? m.to : Array.from(people.keys()).find(function(name) { return nameKey(name) === nameKey(m.to) && froms.indexOf(name) < 0; });
    return {from: m.from, to: known || m.to};
  });
  function newName(name) {
    var merge = merges.find(function(m) { return m.from === name; });
    return merge ? merge.to : name;
  }
  var pairs = (Array.isArray(request.different) ? request.different : []).map(function(pair) { return Array.isArray(pair) ? pair.map(String) : []; });
  var different = pairs.map(function(pair) { return pair.map(newName); });

  var inPlace = merges.every(function(m) {
    var kept = people.get(m.to);
    return !people.has(m.from) && kept && kept.listed && (nameKey(m.from) === nameKey(m.to) || !canList(m.from) || kept.alsoWrittenAs.map(nameKey).indexOf(nameKey(m.from)) >= 0);
  }) && different.every(function(pair) { return pair.length === 2 && saidDifferent(rows, pair[0], pair[1]); });

  merges.forEach(function(m, i) {
    checkName(m.to, problem);
    if (!people.has(m.from)) problem(m.from ? 'There is no ' + m.from + ' in the schedule.' : 'A name is empty.');
    if (froms.indexOf(m.from) !== i) problem(m.from + ' is changed more than once.');
    if (froms.indexOf(m.to) >= 0) problem(m.to + ' is being changed too, so ' + m.from + ' can\'t become ' + m.to + '.');
  });
  pairs.forEach(function(pair, i) {
    if (pair.length !== 2) return problem('Two names are needed to say they are different people.');
    pair.forEach(function(name) {
      checkName(name, problem);
      if (!people.has(name)) problem('There is no ' + name + ' in the schedule.');
    });
    if (nameKey(different[i][0]) === nameKey(different[i][1])) problem(pair[0] + ' and ' + pair[1] + ' can\'t be both the same person and different people.');
  });

  if (!problems.length) {
    merges.forEach(function(m, i) {
      // Compare with the kept person and with everyone before this one who becomes the same person
      var others = merges.slice(0, i).filter(function(o) { return o.to === m.to; }).map(function(o) { return o.from; });
      [m.to].concat(others).forEach(function(other) {
        if (!people.has(other)) return;
        var days = sharedDays(people.get(m.from), people.get(other));
        if (days.length) {
          warnings.push(m.from + ' and ' + other + ' both worked on ' + days[0] + (days.length > 1 ? ' and ' + (days.length - 1) + ' other day' + (days.length > 2 ? 's' : '') : '') + ', so they may be different people.');
        }
        if (saidDifferent(rows, m.from, other)) warnings.push(m.from + ' and ' + other + ' were marked as different people before.');
      });
    });
  }

  return {
    merges: merges,
    different: different,
    problems: problems,
    warnings: warnings,
    inPlace: inPlace,
    request: JSON.stringify([asked, pairs]),
    changes: problems.length ? [] : merges.map(function(m) {
      var person = people.get(m.from);
      return {from: m.from, to: m.to, shifts: person.shifts.length, requestDays: person.requestDays,
        months: monthCounts(person.shifts).map(function(c) { return c.month + ' ' + c.year; })};
    })
  };
}

function checkName(name, problem) {
  if (!tidy(name)) problem('A name is empty.');
  else if (name.length > MAX_NAME_LENGTH) problem('"' + name.slice(0, MAX_NAME_LENGTH) + '..." is too long. A name can have up to ' + MAX_NAME_LENGTH + ' letters.');
  else if (!canList(name) || /[<>"|]/.test(name)) problem(name + ' can\'t be used, because a name can\'t contain < > " | or a comma.');
}

// The Starters tab separates names with commas
function canList(name) {
  return name.indexOf(',') < 0;
}

// The column with a row's old name: the one a cleanup added before, or a new one after everything already there.
function oldNameColumn(table) {
  var column = table.header.indexOf(OLD_NAME);
  if (column >= 0) return column;
  table.header.push(OLD_NAME);
  return table.width++;
}

// Every row of a tab, renamed where the person's name changed. Only this change can be undone, so marks from
// an earlier one are cleared.
function renameRow(row, nameColumn, oldColumn, to) {
  var copy = fitWidth(row, oldColumn + 1).slice();
  var name = String(row[nameColumn]);
  copy[oldColumn] = to.has(name) ? name : '';
  if (to.has(name)) copy[nameColumn] = to.get(name);
  return copy;
}

// Applies edit to every row stored in the backups
function changeBackups(backups, edit) {
  return backups.rows.map(function(b) {
    var before = b[5] || '[]', after = JSON.stringify(JSON.parse(before).map(edit));
    if (after === before) return b;
    var copy = b.slice();
    copy[5] = after;
    return copy;
  });
}

// -> new rows for each tab, and what Undo needs
function renameEverywhere(data, backups, plan) {
  var to = new Map(plan.merges.map(function(m) { return [m.from, m.to]; }));
  var column = oldNameColumn(data.schedule), requestColumn = oldNameColumn(data.requests);
  function shiftRow(r) { return renameRow(r, 4, column, to); }
  var shifts = data.schedule.rows.filter(function(r) { return to.has(String(r[4])); }).length;

  // If both spellings asked for the same day off, one request stays.
  var asked = {}, requests = [], removed = [], requestDays = 0;
  data.requests.rows.forEach(function(r) { if (!to.has(String(r[0]))) asked[requestKey(r)] = true; });
  data.requests.rows.forEach(function(r) {
    var renamed = renameRow(r, 0, requestColumn, to), key = requestKey(renamed);
    if (to.has(String(r[0]))) {
      requestDays++;
      if (asked[key]) return removed.push(r.slice(0, REQUESTS_HEADER.length).map(packDate));
      asked[key] = true;
    }
    requests.push(renamed);
  });

  var starters = changeStarters(data.roster.table.rows, plan.merges, plan.different);
  var counts = {shifts: shifts, requestDays: requestDays, different: plan.different.length};
  var savedAt = Utilities.formatDate(new Date(), 'America/New_York', 'yyyy-MM-dd HH:mm');
  var summary = plan.changes.map(function(c) {
    var parts = [c.shifts && countOf(c.shifts, 'shift'), c.requestDays && countOf(c.requestDays, 'day') + ' off'].filter(Boolean);
    return c.from + ' became ' + c.to + (parts.length ? ' (' + parts.join(', ') + ')' : '') + '.';
  }).concat(plan.different.map(function(pair) { return pair[0] + ' and ' + pair[1] + ' are different people.'; }));
  var details = {request: plan.request, counts: counts, merges: plan.merges, removed: removed, starters: {before: data.roster.table.rows, after: starters}};
  return {
    schedule: data.schedule.rows.map(shiftRow),
    requests: requests,
    // Undoing an upload later must not bring an old spelling back, so the backups change too.
    backups: changeBackups(backups, shiftRow),
    starters: starters,
    record: [[savedAt, summary.join('\n'), JSON.stringify(details)]],
    counts: counts
  };
}

function requestKey(r) {
  return JSON.stringify([String(r[0]), String(r[1]), String(r[2]), typedYear(r[4])]);
}

// A date in a cell, kept through JSON
function packDate(value) {
  return value && typeof value.getTime === 'function' ? {date: value.getTime()} : value;
}

function unpackDate(value) {
  return value && value.date !== undefined ? new Date(value.date) : value;
}

function countOf(number, word) {
  return number + ' ' + word + (number === 1 ? '' : 's');
}

// -> new rows for each tab with the last change undone, and how many shifts and requests got their old name back.
// A row replaced since then has no mark, so it stays as it is.
function putNamesBack(data, backups, change) {
  var to = new Map(change.merges.map(function(m) { return [m.from, m.to]; }));
  var column = oldNameColumn(data.schedule), requestColumn = oldNameColumn(data.requests);
  var restored = 0;
  function putBackRow(row, nameColumn, oldColumn, count) {
    var copy = fitWidth(row, oldColumn + 1).slice();
    var old = String(copy[oldColumn]);
    if (to.has(old) && to.get(old) === String(row[nameColumn])) {
      copy[nameColumn] = old;
      if (count) restored++;
    }
    copy[oldColumn] = '';
    return copy;
  }

  var schedule = data.schedule.rows.map(function(r) { return putBackRow(r, 4, column, true); });
  var requests = data.requests.rows.map(function(r) { return putBackRow(r, 0, requestColumn, true); });
  change.removed.forEach(function(packed) {
    var row = packed.map(unpackDate);
    if (requests.some(function(r) { return requestKey(r) === requestKey(row); })) return;
    requests.push(fitWidth(row, data.requests.width));
    restored++;
  });
  var used = {};
  schedule.forEach(function(r) { used[nameKey(r[4])] = true; });
  requests.forEach(function(r) { used[nameKey(r[0])] = true; });
  return {
    schedule: schedule,
    requests: requests,
    backups: changeBackups(backups, function(r) { return putBackRow(r, 4, column, false); }),
    starters: startersBefore(data.roster.table.rows, change.starters, used),
    restored: restored
  };
}

// The Starters tab as it was before a change, keeping what was added or taken out since.
function startersBefore(rows, saved, used) {
  function byName(list) {
    var found = new Map();
    list.forEach(function(r) { if (nameKey(r[0]) && !found.has(nameKey(r[0]))) found.set(nameKey(r[0]), r); });
    return found;
  }
  function minus(names, others) {
    var keys = others.map(nameKey);
    return names.filter(function(n) { return keys.indexOf(nameKey(n)) < 0; });
  }
  var before = byName(saved.before), after = byName(saved.after), now = byName(rows);
  var result = [];
  before.forEach(function(old, key) {
    var current = now.get(key), then = after.get(key);
    if (then && !current) return; // taken out by hand since
    var row = fitWidth((current || old).slice(), STARTERS_HEADER.length);
    row[0] = old[0];
    [1, 2].forEach(function(column) {
      var had = splitNames(old[column]), has = splitNames(current && current[column]), left = splitNames(then && then[column]);
      var kept = minus(had, minus(left, has));
      var names = kept.concat(minus(minus(has, left), kept));
      row[column] = names.join() === had.join() ? old[column] : names.join(', ');
    });
    result.push(row);
  });
  rows.forEach(function(r) {
    var key = nameKey(r[0]);
    if (before.has(key)) return;
    if (!after.has(key)) return result.push(r);
    // A name this change made up. It stays only if newer shifts use it.
    if (!used[key]) return;
    var row = r.slice();
    [1, 2].forEach(function(column) { row[column] = minus(splitNames(r[column]), splitNames(after.get(key)[column])).join(', '); });
    result.push(row);
  });
  return result;
}

// The Starters tab after a change. The old spelling, and other ways to write it, move to the kept person.
function changeStarters(starterRows, merges, different) {
  var rows = starterRows.map(function(r) { return fitWidth(r, STARTERS_HEADER.length); });
  function rowOf(name) {
    return rows.find(function(r) { return tidy(r[0]) === name; }) || rows.find(function(r) { return nameKey(r[0]) === nameKey(name); });
  }
  function change(row, column, edit) {
    var before = splitNames(row[column]), after = edit(before);
    if (after.join() !== before.join()) row[column] = after.join(', ');
  }
  function without(key) { return function(names) { return names.filter(function(n) { return nameKey(n) !== key; }); }; }
  function plus(more) {
    return function(names) {
      return names.concat(more).filter(function(n, i, all) { return all.map(nameKey).indexOf(nameKey(n)) === i; });
    };
  }

  merges.forEach(function(m) {
    var old = rows.find(function(r) { return tidy(r[0]) === m.from; });
    var kept = rows.find(function(r) { return r !== old && tidy(r[0]) === m.to; }) || rows.find(function(r) { return r !== old && nameKey(r[0]) === nameKey(m.to); });
    var spellings = [tidy(m.from)].concat(old ? splitNames(old[1]) : []).filter(canList);
    if (!kept) {
      // A new name takes over the old row, or gets one.
      kept = old || fitWidth([''], STARTERS_HEADER.length);
      if (!old) rows.push(kept);
      kept[0] = m.to;
    } else if (old) {
      change(kept, 2, plus(splitNames(old[2])));
      rows.splice(rows.indexOf(old), 1);
    }
    rows.forEach(function(r) {
      if (r !== kept) spellings.concat(m.to).forEach(function(s) { change(r, 1, without(nameKey(s))); });
      change(r, 2, function(names) { return plus([])(names.map(function(n) { return nameKey(n) === nameKey(m.from) ? m.to : n; })); });
    });
    change(kept, 1, plus(spellings));
    [1, 2].forEach(function(column) { change(kept, column, without(nameKey(kept[0]))); });
  });

  // Two different people each need a row, or the next upload would still read one as the other.
  different.forEach(function(pair) {
    pair.forEach(function(name, i) {
      var other = rowOf(pair[1 - i]);
      if (other) change(other, 1, without(nameKey(name)));
      var someoneElse = rows.some(function(r) { return splitNames(r[1]).map(nameKey).indexOf(nameKey(name)) >= 0; });
      if (!rowOf(name) && !someoneElse) rows.push(fitWidth([tidy(name)], STARTERS_HEADER.length));
    });
    if (saidDifferent(rows, pair[0], pair[1])) return;
    var first = rowOf(pair[0]) ? 0 : 1;
    if (!rowOf(pair[first])) rows.push(fitWidth([tidy(pair[first])], STARTERS_HEADER.length));
    change(rowOf(pair[first]), 2, plus([tidy(pair[1 - first])]));
  });
  return rows;
}

// The last change, or null when there is nothing to undo
function lastChange(record) {
  var row = record.rows.find(function(r) { return r[2]; });
  return row ? Object.assign({savedAt: String(row[0]), summary: String(row[1]).split('\n')}, JSON.parse(row[2])) : null;
}

// Edit Schedule: saves one month, its shifts and course notes together, or changes nothing. Also its Undo.
// The page sends the month as it read it (base) and the whole month as it should become.

var SLOTS = ['Early', 'Late'];
var MONTH_PARTIAL = 'The save stopped partway through, so this month may be mixed up on the site. Press Undo to go back to the earlier version, or Save again to finish.';
var MONTH_UNDO_PARTIAL = 'The undo stopped partway through, so this month may be mixed up on the site. Press Undo again to finish.';

function saveMonth(request) {
  var edit = readEdit(request);
  var month = edit.month, year = edit.year;
  return withLock(function() {
    var ss = openSchedule();
    var schedule = readTable(ss, 'Assigned Schedule', SCHEDULE_HEADER);
    var notes = readTable(ss, 'Course Notes', NOTES_HEADER);
    var current = shownMonth(storedMonth(schedule, notes, month, year));
    var starters = edit.newStarters.length ? [addStarters(readRoster(ss, schedule), edit.newStarters)].filter(hasChanged) : [];
    var reply = {status: 'success', month: month, year: year, saved: edit.next.shifts.length, notesSaved: edit.next.notes.length};

    // The browser sent the same save again. Backing up now would leave Undo nothing older to go back to.
    if (sameMonth(current, edit.next)) {
      if (starters.length) saveTables(starters);
      forgetUnfinished(month, year);
      reply.unchanged = true;
      return reply;
    }

    var backups = readTable(ss, 'Backups', BACKUPS_HEADER);
    // After a save that stopped partway, the Sheet holds a mixture. Sending that save again has to work, so the
    // version from before it is a good base too.
    var unfinished = unfinishedBackup(backups.rows, month, year);
    if (!sameMonth(current, edit.base) && !(unfinished && sameMonth(backedUpMonth(unfinished, month, year), edit.base))) {
      fail('CHANGED', 'Nothing was saved, because someone changed this month while this page was open.');
    }
    var kept = backUpMonth(backups, month, year, schedule, notes, EDITED);
    writeMonth(month, year, kept.backup, kept.changes.concat([
      {table: schedule, rows: editRows(schedule, month, year, edit.next.shifts, readShiftRow, function(s) {
        return [s.day, month, s.course, s.slot, s.name, s.shift && 'S:' + s.shift, year];
      })},
      {table: notes, rows: editRows(notes, month, year, edit.next.notes, readNoteRow, function(n) {
        return [month, n.day, n.course, n.note, year];
      })}
    ].filter(hasChanged), starters), MONTH_PARTIAL);
    return reply;
  });
}

// Goes back to the month from before the last save. The backup stays, so pressing Undo twice does no harm.
// base is the month as the page has it, so an old page can't undo what someone else saved after it.
function undoMonth(request) {
  var when = monthAsked(request);
  var month = when.month, year = when.year;
  var base = shownMonth(request.base);
  return withLock(function() {
    var ss = openSchedule();
    var backups = readTable(ss, 'Backups', BACKUPS_HEADER).rows;
    // While the Sheet holds a half-saved month, no page can have the right base. Going back to the version from
    // before it is always right.
    var unfinished = unfinishedBackup(backups, month, year);
    var backup = unfinished || newestBackup(backups, month, year);
    // After a whole upload, the last save is no longer what Undo would undo.
    if (!backup || (!unfinished && madeBy(backup) !== EDITED)) fail('NO_BACKUP', 'There is no saved change to that month to undo.');
    var schedule = readTable(ss, 'Assigned Schedule', SCHEDULE_HEADER);
    var notes = readTable(ss, 'Course Notes', NOTES_HEADER);
    var current = shownMonth(storedMonth(schedule, notes, month, year));
    var known = sameMonth(current, base) || sameMonth(current, backedUpMonth(backup, month, year));
    if (!unfinished && !known) {
      fail('CHANGED', 'Nothing was undone, because someone changed this month after that save.');
    }
    return restoreMonth(schedule, notes, month, year, backup, MONTH_UNDO_PARTIAL);
  });
}

function backedUpMonth(backup, month, year) {
  return shownMonth(storedMonth({rows: JSON.parse(backup[5])}, {rows: JSON.parse(backup[6])}, month, year));
}

// ---------- Reading and checking the request (no Google services) ----------

function readEdit(request) {
  var edit = monthAsked(request);
  edit.base = asMonth(request.base);
  edit.next = asMonth(request);
  edit.newStarters = (Array.isArray(request.newStarters) ? request.newStarters : []).map(tidy);
  var problems = checkEdit(edit);
  if (problems.length) fail('INVALID', 'Nothing was saved. ' + problems[0]);
  edit.base = shownMonth(edit.base);
  edit.next = shownMonth(edit.next);
  return edit;
}

function monthAsked(request) {
  var month = String(request.month), year = Number(request.year);
  if (MONTHS.indexOf(month) < 0 || Math.floor(year) !== year || year < 2000 || year > 2100) fail('INVALID', 'Nothing was saved, because no month was chosen.');
  return {month: month, year: year};
}

// A month from the page or the Sheet in one form, so the two can be compared. Extra spaces don't count,
// and an empty note is no note.
function asMonth(month) {
  // A list that is missing must never be read as an empty month.
  if (!month || !Array.isArray(month.shifts) || !Array.isArray(month.notes)) fail('INVALID', 'Nothing was saved, because part of the month is missing. Please reload the page and try again.');
  return {shifts: month.shifts.map(asShift), notes: month.notes.map(asNote).filter(function(n) { return n.note; })};
}

// Without the rows the site can't show, such as one with a whole date typed as its day. Saving leaves those alone,
// and they must not make every save look like a clash.
function shownMonth(month) {
  var all = asMonth(month);
  return {shifts: all.shifts.filter(isShown), notes: all.notes.filter(isShown)};
}

function isShown(item) {
  return Math.floor(item.day) === item.day && item.day >= 1 && item.day <= 31 && Boolean(item.name || item.note);
}

function asShift(s) {
  s = s || {};
  return {day: Number(s.day), course: tidy(s.course), slot: tidy(s.slot), name: tidy(s.name), shift: tidy(s.shift)};
}

function asNote(n) {
  n = n || {};
  return {day: Number(n.day), course: tidy(n.course), note: tidy(n.note)};
}

function readShiftRow(row) { return asShift(storedShift(row)); }
function readNoteRow(row) { return asNote(storedNote(row)); }

// Everything wrong with the rows that are new or changed. Rows that were on the site already are left alone,
// because an old shift such as "9-float" must not stop a whole month from being saved. That time may also stay
// when someone else gets the shift.
function checkEdit(edit) {
  var problems = [], spots = {}, was = {}, times = {};
  function timeAt(s) { return [s.day, s.course, s.slot, s.shift].join('|'); }
  edit.base.shifts.concat(edit.base.notes).forEach(function(item) { was[JSON.stringify(item)] = true; });
  edit.base.shifts.forEach(function(s) { times[timeAt(s)] = true; });
  function isNew(item) { return !was[JSON.stringify(item)]; }
  function checkPlace(item) {
    if (!isDayOf(item.day, edit.month, edit.year)) problems.push('One of the days is not in ' + edit.month + ' ' + edit.year + '.');
    else if (COURSES.indexOf(item.course) < 0) problems.push(dayLabel(edit.month, item.day) + ': "' + item.course + '" is not a course.');
    else return true;
  }

  edit.next.shifts.forEach(function(s) {
    var key = [s.day, s.course, s.slot].join('|');
    (spots[key] = spots[key] || []).push(s);
    if (!isNew(s) || !checkPlace(s)) return;
    var where = dayLabel(edit.month, s.day) + ', ' + s.course + ': ';
    if (SLOTS.indexOf(s.slot) < 0) problems.push(where + '"' + s.slot + '" is not Early or Late.');
    checkName(s.name, function(text) { problems.push(where + text); });
    if (times[timeAt(s)]) return;
    if (!s.shift) problems.push(where + s.name + ' has no shift time.');
    // Without "am" or spaces, because the site counts hours from times such as 7-3 and 8:30-5.
    else if (!isShiftTime(s.shift) || /[^\d:-]/.test(s.shift)) problems.push(where + '"' + s.shift + '" can\'t be read as a shift time. Please write it like 7-3 or 8:30-5.');
  });
  Object.keys(spots).forEach(function(key) {
    var there = spots[key], s = there[0];
    if (there.length < 2 || !there.some(isNew)) return;
    var names = there.map(function(x) { return x.name; }).filter(function(name, i, all) { return all.indexOf(name) === i; });
    problems.push(dayLabel(edit.month, s.day) + ', ' + s.course + ' ' + s.slot + ': ' + (names.length < 2 ? names[0] + ' is there twice.' : 'there is room for one person, not ' + listNames(names) + '.'));
  });
  edit.next.notes.filter(isNew).forEach(checkPlace);
  edit.newStarters.forEach(function(name) { checkName(name, function(text) { problems.push(text); }); });
  return problems;
}

// ---------- What to save ----------

// The table's rows with one month as it should become, in date order and where the month was.
// Rows that stay the same are kept as they are, with any old name that Clean Up Names needs for its Undo.
function editRows(table, month, year, wanted, read, make) {
  var missing = wanted.map(function(item) { return JSON.stringify(item); });
  var old = monthRows(table, month, year).filter(function(r) { return isShown(read(r)); });
  var rows = old.filter(function(r) {
    var at = missing.indexOf(JSON.stringify(read(r)));
    if (at >= 0) missing.splice(at, 1);
    return at >= 0;
  }).concat(missing.map(function(text) { return make(JSON.parse(text)); }));
  rows.sort(function(a, b) {
    var x = read(a), y = read(b);
    return x.day - y.day || COURSES.indexOf(x.course) - COURSES.indexOf(y.course) || SLOTS.indexOf(x.slot) - SLOTS.indexOf(y.slot);
  });
  var others = table.rows.filter(function(r) { return old.indexOf(r) < 0; });
  var at = old.length ? table.rows.indexOf(old[0]) : others.length;
  return others.slice(0, at).concat(rows, others.slice(at));
}

// The Starters tab with the new names, apart from those it already lists in some spelling
function addStarters(roster, names) {
  var rows = roster.table.rows.slice(), listed = {};
  rows.forEach(function(r) {
    [r[0]].concat(splitNames(r[1])).forEach(function(name) { listed[nameKey(name)] = true; });
  });
  names.forEach(function(name) {
    if (!listed[nameKey(name)]) rows.push(fitWidth([name], roster.table.width));
    listed[nameKey(name)] = true;
  });
  return {table: roster.table, rows: rows, role: 'extra'};
}

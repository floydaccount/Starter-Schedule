// Uploading a month from the Excel schedule workbook: preview, publish, undo, and the starter list.
// Xlsx.js reads the file, Parser.js applies the schedule rules, this file handles requests and saving.
//
// Script Properties, set by hand: ADMIN_PASSWORD (the upload password) and SHEET_ID.

var SCHEDULE_HEADER = ['DayNum', 'Month', 'Course', 'Slot', 'Name', 'Shift', 'Year'];
var NOTES_HEADER = ['Month', 'Day', 'Course', 'Note', 'Year'];
var STARTERS_HEADER = ['Name', 'Also written as', 'Not the same as'];
var BACKUPS_HEADER = ['Saved at', 'Month', 'Year', 'Shifts', 'Notes', 'Schedule rows', 'Note rows', 'Made by'];

// What a backup was made for. Uploads and Edit Schedule each have their own Undo, so neither pushes out the
// other's backups. Backups from before there was a "Made by" column are from uploads.
var UPLOADED = 'Upload', EDITED = 'Edit Schedule';
var BACKUPS_KEPT = {'Upload': 5, 'Edit Schedule': 1};
var LOCK_WAIT_MS = 25000;
var UPLOAD_PARTIAL = 'The save stopped partway through, so this month may be mixed up on the site. Press Undo to go back to the earlier version, or Publish again to finish.';
var MAX_WRONG_PASSWORDS = 5;
var WRONG_PASSWORD_SECONDS = 300;

// Used until the Starters tab exists. These names are already in index.html.
var SEED_STARTERS = ['Adam', 'Andrew L', 'Bill', 'Bill I', 'Bob B', 'Bob J', 'Bobby M', 'Bud D', 'Carl', 'Cary', 'Coach Bob', 'Dick E', 'Floyd', 'Gary', 'Gary M', 'Geno', 'George', 'Greg S', 'Jeff C', 'Joe N', 'John F', 'John J', 'John S', 'Kevin I', 'Mark L', 'Mike', 'Mike K', 'Nick', 'Rick V', 'Seamus'];
var SEED_NICKNAMES = {
  'Seamus': ['Seamous', 'Semous'],
  'John F': ['Johm F'],
  'George': ['Geroge'],
  'Coach Bob': ['Coach B'],
  'Dick E': ['Dick'],
  'Bud D': ['Bud'],
  'Bobby M': ['Bobby'],
  'Greg S': ['Greg'],
  'Rick V': ['Rick'],
  'Kevin I': ['Kevin']
};

// ---------- Requests ----------

// What a request with the password can ask for
var PASSWORD_ACTIONS = {
  previewUpload: function(request) { return previewUpload(request); },
  publishUpload: function(request) { return publishUpload(request); },
  undoUpload: function(request) { return undoUpload(request); },
  reviewNames: function(request) { return reviewNames(request); },
  previewNames: function(request) { return previewNames(request); },
  saveNames: function(request) { return saveNames(request); },
  undoNames: function(request) { return undoNames(request); }
};
// Saving from Edit Schedule and Request Days Off asks for no password yet, like the older ways to save.
var OPEN_ACTIONS = {
  saveMonth: function(request) { return saveMonth(request); },
  undoMonth: function(request) { return undoMonth(request); },
  saveDaysOff: function(request) { return saveDaysOff(request); }
};

// The request in a POST body, if it is one of those above, or null. The password is only ever accepted here, never from a URL.
function uploadRequest(e) {
  var body = null;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    // Not JSON, so not an upload. Don't log err: its message can quote the body.
  }
  return body && Object.keys(PASSWORD_ACTIONS).concat(Object.keys(OPEN_ACTIONS)).indexOf(body.action) >= 0 ? body : null;
}

function handleUpload(request) {
  return answer(function() {
    if (OPEN_ACTIONS[request.action]) return OPEN_ACTIONS[request.action](request);
    checkPassword(request.password);
    return PASSWORD_ACTIONS[request.action](request);
  });
}

function getRoster() {
  return answer(function() {
    return {status: 'success', starters: readRoster(openSchedule()).names};
  });
}

function answer(work) {
  try {
    return out(work());
  } catch (err) {
    if (!err.uploadCode) console.error(err.stack || String(err));
    return out({
      status: 'error',
      code: err.uploadCode || 'SERVER',
      message: err.uploadCode ? err.message : 'Something went wrong and nothing was saved. Please try again.'
    });
  }
}

function previewUpload(request) {
  var workbook = readWorkbook(request.fileBase64);
  var upload = readUpload(request, workbook, openSchedule());
  return {
    status: 'success',
    tabs: upload.tabs.map(function(t) { return {tab: t.tab, month: t.month, year: t.year}; }),
    tab: upload.tab,
    month: upload.month,
    year: upload.year,
    currentCount: upload.current.shifts.length,
    newCount: upload.next.shifts.length,
    days: upload.days,
    changes: describeChanges(upload.month, upload.current, upload.next),
    problems: upload.problems,
    checks: upload.checks,
    unknownNames: upload.unknownNames,
    starters: upload.roster.names,
    canPublish: upload.canPublish
  };
}

function publishUpload(request) {
  var workbook = readWorkbook(request.fileBase64);
  if (!request.tab) fail('INVALID', 'Nothing was saved, because no month was chosen.');
  return withLock(function() {
    var ss = openSchedule();
    var upload = readUpload(request, workbook, ss);
    if (!upload.canPublish) {
      fail('INVALID', 'Nothing was saved. ' + (upload.problems.length
        ? upload.problems[0].message
        : 'Please say who ' + listNames(upload.unknownNames.map(function(u) { return u.name; })) + ' is first.'));
    }
    var month = upload.month, year = upload.year;
    var roster = {table: upload.roster.table, rows: upload.roster.rowsToSave, role: 'extra'};
    var reply = {status: 'success', month: month, year: year, saved: upload.next.shifts.length, notesSaved: upload.next.notes.length, replaced: upload.current.shifts.length};

    // Browsers can send the same publish twice. Saving it again would back up the new version,
    // and Undo would have nothing older to go back to. Only answers not yet remembered are kept.
    if (sameMonth(upload.current, upload.next)) {
      if (JSON.stringify(roster.rows) !== JSON.stringify(roster.table.rows)) saveTables([roster]);
      forgetUnfinished(month, year);
      reply.unchanged = true;
      return reply;
    }

    var kept = backUpMonth(readTable(ss, 'Backups', BACKUPS_HEADER), month, year, upload.schedule, upload.notes, UPLOADED);
    writeMonth(month, year, kept.backup, kept.changes.concat([
      {table: upload.schedule, rows: replaceMonth(upload.schedule, month, year, upload.next.shifts.map(function(s) {
        return [s.day, month, s.course, s.slot, s.name, 'S:' + s.shift, year];
      }))},
      {table: upload.notes, rows: replaceMonth(upload.notes, month, year, upload.next.notes.map(function(n) {
        return [month, n.day, n.course, n.note, year];
      }))},
      roster
    ]), UPLOAD_PARTIAL);
    return reply;
  });
}

// Puts back the newest backup. The backup stays, so pressing Undo twice does no harm.
function undoUpload(request) {
  return withLock(function() {
    var ss = openSchedule();
    var month = String(request.month), year = Number(request.year);
    var backup = newestBackup(readTable(ss, 'Backups', BACKUPS_HEADER).rows, month, year, UPLOADED);
    if (!backup) fail('NO_BACKUP', 'There is no earlier version of that month to go back to.');
    return restoreMonth(readTable(ss, 'Assigned Schedule', SCHEDULE_HEADER), readTable(ss, 'Course Notes', NOTES_HEADER), month, year, backup, UPLOAD_PARTIAL);
  });
}

// ---------- Password ----------

function checkPassword(typed) {
  var password = tidy(PropertiesService.getScriptProperties().getProperty('ADMIN_PASSWORD'));
  if (!password) fail('NOT_CONFIGURED', 'Uploading has not been set up yet: the upload password is missing.');
  var cache = CacheService.getScriptCache();
  var wrong = Number(cache.get('wrongPasswords')) || 0;
  if (wrong >= MAX_WRONG_PASSWORDS) fail('TOO_MANY_TRIES', 'The password was wrong too many times. Please wait five minutes and try again.');
  if (tidy(typed) !== password) {
    cache.put('wrongPasswords', String(wrong + 1), WRONG_PASSWORD_SECONDS);
    fail('BAD_PASSWORD', 'That password is not right.');
  }
  if (wrong) cache.remove('wrongPasswords');
}

// ---------- Working out what an upload would do (reads only) ----------

function readUpload(request, workbook, ss) {
  var found = findMonthTabs(workbook);
  if (!found.tabs.length) {
    fail('BAD_FILE', 'There is no month in that workbook that can be uploaded. ' + (found.warnings[0] || 'Each month needs its own tab with a title such as "January 2027 SCHEDULE" at the top.'));
  }
  var tab = found.tabs[0];
  if (request.tab) {
    tab = found.tabs.find(function(t) { return t.tab === request.tab; });
    if (!tab) fail('BAD_FILE', 'That workbook has no month tab called "' + request.tab + '".');
  }

  var schedule = readTable(ss, 'Assigned Schedule', SCHEDULE_HEADER);
  var notes = readTable(ss, 'Course Notes', NOTES_HEADER);
  var roster = readRoster(ss, schedule);
  var people = useAnswers(roster, request.answers);
  var read = readMonthTab(tab, people.find);
  roster.rowsToSave = people.rowsToSave();

  return {
    tabs: found.tabs,
    tab: tab.tab,
    month: tab.month,
    year: tab.year,
    days: read.days,
    problems: read.problems,
    checks: found.warnings.map(function(message) { return {day: null, message: message}; }).concat(read.checks),
    unknownNames: read.unknownNames,
    canPublish: !read.problems.length && !read.unknownNames.length,
    current: storedMonth(schedule, notes, tab.month, tab.year),
    next: uploadedMonth(read.days),
    schedule: schedule,
    notes: notes,
    roster: roster
  };
}

// A month in the form used to compare and save:
// {shifts: [{day, course, slot, name, shift}], notes: [{day, course, note}]}
function uploadedMonth(days) {
  var month = {shifts: [], notes: []};
  days.forEach(function(day) {
    COURSES.forEach(function(course) {
      day[course].forEach(function(p) {
        month.shifts.push({day: day.day, course: course, slot: p.slot, name: p.name, shift: p.shift});
      });
    });
    day.notes.forEach(function(n) {
      n.courses.forEach(function(course) { month.notes.push({day: day.day, course: course, note: n.note}); });
    });
  });
  return month;
}

// The same shifts getSchedule and getCourseNotes give the page
function storedMonth(schedule, notes, month, year) {
  var seen = {};
  return {
    shifts: schedule.rows.filter(isScheduleOf(month, year)).map(storedShift).filter(function(s) {
      var key = [s.day, s.course, s.slot, s.name].join('|');
      if (!(s.day > 0) || !s.name || seen[key]) return false;
      seen[key] = true;
      return true;
    }),
    notes: notes.rows.filter(isNoteOf(month, year)).map(storedNote)
  };
}

function storedShift(r) {
  return {day: Number(r[0]), course: String(r[2]), slot: String(r[3]), name: String(r[4]), shift: String(r[5]).replace(/^S:/, '')};
}

function storedNote(r) {
  return {day: Number(r[1]), course: String(r[2]), note: String(r[3])};
}

function sameMonth(a, b) {
  function sorted(list) { return list.map(function(item) { return JSON.stringify(item); }).sort().join(); }
  return sorted(a.shifts) === sorted(b.shifts) && sorted(a.notes) === sorted(b.notes);
}

// One plain sentence per difference, in day order. A month that is not on the site yet has no
// shift changes, but notes typed on the site would still be replaced, so those are listed.
function describeChanges(month, current, next) {
  var changes = [];
  for (var day = 1; day <= 31; day++) {
    if (current.shifts.length) {
      COURSES.forEach(function(course) {
        changes = changes.concat(shiftChanges(dayLabel(month, day) + ', ' + course + ': ', on(current.shifts, course), on(next.shifts, course)));
      });
    }
    changes = changes.concat(noteChanges(day));
  }
  return changes;

  function on(list, course) {
    return list.filter(function(item) { return item.day === day && item.course === course; });
  }

  function noteChanges(day) {
    var found = {};
    COURSES.forEach(function(course) {
      var before = on(current.notes, course).map(function(n) { return tidy(n.note); }).join('; ');
      var after = on(next.notes, course).map(function(n) { return n.note; }).join('; ');
      if (before.toLowerCase() === after.toLowerCase() || (!before && !current.shifts.length)) return;
      var text = !before ? 'the note "' + after + '" is added.'
        : !after ? 'the note "' + before + '" is removed.'
        : 'the note changes from "' + before + '" to "' + after + '".';
      (found[text] = found[text] || []).push(course);
    });
    return Object.keys(found).map(function(text) { return dayLabel(month, day) + ', ' + listNames(found[text]) + ': ' + text; });
  }
}

function shiftChanges(where, before, after) {
  var changes = [];
  function same(a) { return function(b) { return nameKey(a.name) === nameKey(b.name); }; }
  var removed = before.filter(function(b) { return !after.some(same(b)); });
  var added = after.filter(function(a) { return !before.some(same(a)); });

  removed.slice().forEach(function(old) {
    var swap = added.find(function(a) { return a.slot === old.slot; });
    if (!swap) return;
    changes.push(swap.name + ' replaces ' + old.name + ' (' + (swap.shift === old.shift ? swap.shift : old.shift + ' becomes ' + swap.shift) + ').');
    added.splice(added.indexOf(swap), 1);
    removed.splice(removed.indexOf(old), 1);
  });
  removed.forEach(function(b) { changes.push(b.name + ' is removed (' + b.shift + ').'); });
  added.forEach(function(a) { changes.push(a.name + ' is added (' + a.shift + ').'); });
  after.forEach(function(a) {
    var old = before.find(same(a));
    if (!old) return;
    if (old.shift !== a.shift) changes.push(a.name + ' changes from ' + old.shift + ' to ' + a.shift + '.');
    else if (old.slot !== a.slot) changes.push(a.name + ' (' + a.shift + ') moves from the ' + old.slot + ' spot to the ' + a.slot + ' spot.');
  });
  return changes.map(function(text) { return where + text; });
}

// ---------- Starters and nicknames ----------

// -> {names, rows, table}. rows are [name, nicknames]; the tab itself is created by the first publish.
function readRoster(ss, schedule) {
  var table = readTable(ss, 'Starters', STARTERS_HEADER);
  var rows = table.rows.filter(function(r) { return tidy(r[0]); });
  if (!rows.length) {
    rows = seedRoster(schedule || readTable(ss, 'Assigned Schedule', SCHEDULE_HEADER)).map(function(r) { return fitWidth(r, table.width); });
    table.rows = rows;
  }
  return {
    table: table,
    rows: rows,
    names: rows.map(function(r) { return tidy(r[0]); }).sort(function(a, b) { return a.localeCompare(b); })
  };
}

function seedRoster(schedule) {
  var nicknames = {};
  Object.keys(SEED_NICKNAMES).forEach(function(name) {
    SEED_NICKNAMES[name].forEach(function(nickname) { nicknames[nameKey(nickname)] = true; });
  });
  var names = {};
  SEED_STARTERS.concat(schedule.rows.map(function(r) { return tidy(r[4]); })).forEach(function(name) {
    var key = nameKey(name);
    if (key && !nicknames[key] && !names[key]) names[key] = name;
  });
  return Object.keys(names).map(function(key) { return names[key]; }).sort(function(a, b) { return a.localeCompare(b); })
    .map(function(name) { return [name, (SEED_NICKNAMES[name] || []).join(', ')]; });
}

// Looks names up in the starter list, then the nicknames, then the answers sent with the upload.
// rowsToSave() is the Starters tab including any answers that were needed.
function useAnswers(roster, answers) {
  var starters = {}, nicknames = {}, given = {}, used = {};
  roster.rows.forEach(function(r) { starters[nameKey(r[0])] = starters[nameKey(r[0])] || tidy(r[0]); });
  roster.rows.forEach(function(r) {
    String(r[1] || '').split(',').map(nameKey).filter(Boolean).forEach(function(key) { nicknames[key] = nicknames[key] || tidy(r[0]); });
  });
  var names = answers && answers.names || {};
  Object.keys(names).forEach(function(name) {
    if (names[name] && names[name].newStarter) given[nameKey(name)] = capitalized(tidy(name).replace(/[\s.]+$/, ''));
  });
  Object.keys(names).forEach(function(name) {
    var key = names[name] && names[name].starter && nameKey(names[name].starter);
    if (key && !given[nameKey(name)] && (starters[key] || given[key])) given[nameKey(name)] = starters[key] || given[key];
  });

  return {
    find: function(typed) {
      var key = nameKey(typed);
      if (starters[key] || nicknames[key]) return starters[key] || nicknames[key];
      if (given[key]) used[key] = tidy(typed);
      return given[key] || null;
    },
    rowsToSave: function() {
      var rows = roster.table.rows.map(function(r) { return r.slice(); });
      Object.keys(used).forEach(function(key) {
        var row = rows.find(function(r) { return nameKey(r[0]) === nameKey(given[key]); });
        if (!row) rows.push(row = [given[key], '']);
        if (nameKey(row[0]) !== key) row[1] = [row[1], used[key]].filter(Boolean).join(', ');
      });
      return rows;
    }
  };
}

function capitalized(name) {
  return name === name.toLowerCase() ? name.replace(/(^|\s)\S/g, function(c) { return c.toUpperCase(); }) : name;
}

// ---------- Reading and saving the Sheet ----------

function openSchedule() {
  if (!SHEET_ID) fail('NOT_CONFIGURED', 'Uploading has not been set up yet: the schedule Sheet is missing.');
  return SpreadsheetApp.openById(SHEET_ID);
}

// Take the lock before reading anything that will be written back.
function withLock(work) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(LOCK_WAIT_MS)) fail('BUSY', 'Someone else is saving right now, so nothing was saved. Please try again in a minute.');
  try {
    var result = work();
    SpreadsheetApp.flush();
    return result;
  } finally {
    lock.releaseLock();
  }
}

// -> {ss, name, sheet, header, width, rows, original}. sheet is null when the tab does not exist yet.
// original is every cell as it was, used to put the tab back if a save fails.
function readTable(ss, name, header) {
  var sheet = ss.getSheetByName(name);
  var range = sheet && sheet.getDataRange();
  var original = range ? withoutDates(range, header.indexOf('Year')) : [];
  var width = Math.max(header.length, original.length ? original[0].length : 0);
  var rows = original.map(function(r) { return fitWidth(r, width); });
  if (name === 'Assigned Schedule' && rows.length) {
    // The site shows a shift as the Sheet displays it, so a shift that Sheets turned into a date
    // is kept as the text people see.
    var shown = null;
    rows.forEach(function(r, i) {
      if (i === 0 || typeof r[5] === 'string') return;
      shown = shown || range.getDisplayValues();
      r[5] = shown[i][5] ? 'S:' + shown[i][5] : '';
    });
  }
  return {
    ss: ss,
    name: name,
    sheet: sheet,
    header: fitWidth(rows[0] || [], width).map(function(cell, i) { return cell || header[i] || ''; }),
    width: width,
    rows: rows.slice(1),
    original: original
  };
}

// A range's values with no date objects in them. Writing one back moves it by hours when the Sheet and the script
// are in different time zones. A year that Sheets turned into a date becomes the number that was typed, and any
// other date (when a request was sent) becomes the text people see.
function withoutDates(range, yearColumn) {
  var values = range.getValues();
  if (!values.some(function(r) { return r.some(isDate); })) return values;
  var shown = range.getDisplayValues();
  return values.map(function(r, i) {
    return r.map(function(value, column) {
      if (!isDate(value)) return value;
      return column === yearColumn && typedYear(value) !== null ? typedYear(value) : shown[i][column];
    });
  });
}

function fitWidth(row, width) {
  return row.concat(new Array(Math.max(0, width - row.length)).fill(''));
}

function isScheduleOf(month, year) {
  return function(r) { return String(r[1]) === month && rowYear(r[6]) === year; };
}

function isNoteOf(month, year) {
  return function(r) { return String(r[0]) === month && rowYear(r[4]) === year; };
}

// maker is UPLOADED or EDITED, or left out for both
function isBackupOf(month, year, maker) {
  return function(r) { return String(r[1]) === month && Number(r[2]) === year && (!maker || madeBy(r) === maker); };
}

function madeBy(backup) {
  return backup[7] === EDITED ? EDITED : UPLOADED;
}

function monthRows(table, month, year) {
  return table.rows.filter(table.name === 'Course Notes' ? isNoteOf(month, year) : isScheduleOf(month, year));
}

// The table's rows with one month swapped for newRows. Every other row stays as it is.
function replaceMonth(table, month, year, newRows) {
  var old = monthRows(table, month, year);
  return table.rows.filter(function(r) { return old.indexOf(r) < 0; }).concat(newRows);
}

function newestBackup(rows, month, year, maker) {
  return rows.filter(isBackupOf(month, year, maker)).pop();
}

// The backup that Undo needs for a change to this month, and the tab to save with it, if it is new.
// If the last save of this month stopped partway, the Sheet holds a mixture. Undo needs the version from before
// that, so the mixture itself is never backed up.
function backUpMonth(table, month, year, schedule, notes, maker) {
  var unfinished = unfinishedBackup(table.rows, month, year);
  if (unfinished && madeBy(unfinished) === maker) return {backup: unfinished, changes: []};
  var rows = unfinished
    ? addBackup(table.rows, month, year, JSON.parse(unfinished[5]), JSON.parse(unfinished[6]), maker)
    : addBackup(table.rows, month, year, monthRows(schedule, month, year), monthRows(notes, month, year), maker);
  return {backup: rows[rows.length - 1], changes: [{table: table, rows: rows, role: 'undo'}]};
}

function addBackup(rows, month, year, shifts, noteRows, maker) {
  var older = rows.filter(isBackupOf(month, year, maker));
  var dropped = older.slice(0, Math.max(0, older.length - BACKUPS_KEPT[maker] + 1));
  var savedAt = Utilities.formatDate(new Date(), 'America/New_York', 'yyyy-MM-dd HH:mm:ss');
  return rows.filter(function(r) { return dropped.indexOf(r) < 0; })
    .concat([[savedAt, month, year, shifts.length, noteRows.length, JSON.stringify(shifts), JSON.stringify(noteRows), maker]]);
}

// Saves a month and its notes. backup is the one that holds the month as it was.
// While this runs, a Script Property names that backup. It stays there if the save stops partway, even when
// Google cuts the script off, so that the next save knows the month on the Sheet is a mixture.
function writeMonth(month, year, backup, changes, partialMessage) {
  var properties = PropertiesService.getScriptProperties();
  var key = unfinishedKey(month, year);
  var earlier = properties.getProperty(key);
  properties.setProperty(key, String(backup[0]));
  try {
    saveTables(changes, partialMessage);
  } catch (err) {
    // The rows were put back, so the month is as whole, or as mixed, as it was before.
    if (err.uploadCode !== 'PARTIAL') {
      if (earlier === null) properties.deleteProperty(key);
      else properties.setProperty(key, earlier);
    }
    throw err;
  }
  forgetUnfinished(month, year);
}

// Puts a month back as it is in one of its backups
function restoreMonth(schedule, notes, month, year, backup, partialMessage) {
  var shifts = JSON.parse(backup[5]), noteRows = JSON.parse(backup[6]);
  if (shifts.some(function(r) { return r.length > schedule.width; })) oldNameColumn(schedule);
  writeMonth(month, year, backup, [
    {table: schedule, rows: replaceMonth(schedule, month, year, shifts)},
    {table: notes, rows: replaceMonth(notes, month, year, noteRows)}
  ], partialMessage);
  return {status: 'success', restored: shifts.length, notesRestored: noteRows.length};
}

function unfinishedKey(month, year) {
  return 'unfinished ' + month + ' ' + year;
}

// The backup from before a save that stopped partway, or null if the month on the Sheet is whole
function unfinishedBackup(backups, month, year) {
  var savedAt = PropertiesService.getScriptProperties().getProperty(unfinishedKey(month, year));
  return backups.filter(isBackupOf(month, year)).filter(function(r) { return String(r[0]) === savedAt; }).pop() || null;
}

// Called once a month is whole again. year null means every year. The save itself went well by then,
// so a problem here must not be reported as a failed save.
function forgetUnfinished(month, year) {
  try {
    var properties = PropertiesService.getScriptProperties();
    var keys = year === null ? properties.getKeys().filter(function(key) { return key.indexOf('unfinished ' + month + ' ') === 0; }) : [unfinishedKey(month, year)];
    keys.forEach(function(key) { properties.deleteProperty(key); });
  } catch (err) {
    console.error('Could not forget the unfinished save of ' + month + ': ' + err.stack);
  }
}

// Saves several tabs so that either all of them change or none do.
// changes: [{table, rows, role}], with what Undo needs first so it is there if anything later goes wrong.
// role 'undo' is that table. role 'extra' is one the site still reads correctly if it can't be put back.
function saveTables(changes, partialMessage) {
  var started = [];
  try {
    changes.forEach(function(change) {
      var table = change.table;
      change.rows = change.rows.map(function(r) { return fitWidth(r, table.width); });
      started.push(change);
      if (!table.sheet) table.sheet = table.ss.insertSheet(table.name, table.ss.getSheets().length);
      writeRows(table.sheet, [table.header].concat(change.rows), table.original.length);
    });
    SpreadsheetApp.flush();
    changes.forEach(checkSaved);
  } catch (err) {
    putBack(started, err, partialMessage || UPLOAD_PARTIAL);
    throw err;
  }
}

// Undoes a save that failed. Returns if the schedule is as it was; otherwise answers PARTIAL.
function putBack(started, cause, partialMessage) {
  var broken = false;
  started.slice().reverse().forEach(function(change) {
    var table = change.table;
    // While the schedule is broken, leave in place what Undo needs.
    if (change.role === 'undo' && broken) return;
    try {
      if (table.original.length) writeRows(table.sheet, table.original.map(function(r) { return fitWidth(r, table.width); }), change.rows.length + 1);
      else if (table.sheet) table.ss.deleteSheet(table.sheet);
      SpreadsheetApp.flush();
    } catch (err) {
      console.error('Could not put back ' + table.name + ': ' + err.stack + '\nafter: ' + cause.stack);
      if (!change.role) broken = true;
    }
  });
  if (broken) fail('PARTIAL', partialMessage);
}

// Writes over the old rows in one go, then clears only what is left below. The tab is never empty in between.
// Dates are only ever written as text. A cell that was formatted as a date would turn a day or a year into one,
// so the cells lose that format.
function writeRows(sheet, rows, oldCount) {
  var width = rows[0].length;
  var short = rows.length - sheet.getMaxRows();
  if (short > 0) sheet.insertRowsAfter(sheet.getMaxRows(), short);
  var narrow = width - sheet.getMaxColumns();
  if (narrow > 0) sheet.insertColumnsAfter(sheet.getMaxColumns(), narrow);
  sheet.getRange(1, 1, rows.length, width).setNumberFormat('General').setValues(rows.map(function(row) { return row.map(asTypedText); }));
  if (oldCount > rows.length) sheet.getRange(rows.length + 1, 1, oldCount - rows.length, width).clearContent();
}

function isDate(value) {
  return Boolean(value) && typeof value.getFullYear === 'function';
}

// Sheets turns text such as "=1+1" into a formula and "11:00" into a time. A leading apostrophe
// keeps it as text, and is not part of the saved value.
function asTypedText(value) {
  if (typeof value !== 'string' || value === '') return value;
  var plain = /^(S:|[A-Za-z][A-Za-z .,&'!\/-]*$)/.test(value) && !/^(true|false)$/i.test(value);
  return plain ? value : "'" + value;
}

function checkSaved(change) {
  var wanted = [change.table.header].concat(change.rows);
  var saved = change.table.sheet.getRange(1, 1, wanted.length, change.table.width).getValues();
  wanted.forEach(function(row, i) {
    row.forEach(function(value, column) {
      if (JSON.stringify(saved[i][column]) === JSON.stringify(value)) return;
      throw new Error('The ' + change.table.name + ' tab did not save as expected: row ' + (i + 1) + ', column ' + (column + 1) + ' is ' + JSON.stringify(saved[i][column]) + ', not ' + JSON.stringify(value));
    });
  });
}

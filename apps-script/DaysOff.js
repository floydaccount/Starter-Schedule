// Request Days Off: adds and removes single days, so two people saving at once keep each other's.

var DAYS_PARTIAL = 'The save stopped partway through, so some days may be missing. Please save again to finish.';

// changes is a list of {year, month, name, add: [days], remove: [days]}. All of them are saved, or none.
function saveDaysOff(request) {
  var changes = readDayChanges(request.changes);
  return withLock(function() {
    var ss = openSchedule();
    if (changes.some(function(c) { return c.add.length; })) checkStarters(changes, readRoster(ss).names);
    var table = readTable(ss, 'Requests', REQUESTS_HEADER);
    var change = {table: table, rows: changeDays(table.rows, changes, new Date().toLocaleString())};
    if (hasChanged(change)) saveTables([change], DAYS_PARTIAL);
    return {status: 'success'};
  });
}

// ---------- The rules (no Google services) ----------

function readDayChanges(list) {
  if (!Array.isArray(list) || !list.length) fail('INVALID', 'Nothing was saved, because no days were chosen.');
  return list.map(function(item) {
    var change = monthAsked(item || {});
    // Not tidied, because removing has to find old entries exactly as the page was given them.
    change.name = String(item.name === undefined || item.name === null ? '' : item.name);
    if (!tidy(change.name)) fail('INVALID', 'Nothing was saved, because no name was chosen.');
    ['add', 'remove'].forEach(function(what) {
      var days = item[what] === undefined ? [] : item[what];
      if (!Array.isArray(days)) fail('INVALID', 'Nothing was saved, because the days could not be read.');
      change[what] = days.map(Number);
    });
    // Old entries can hold a day that never existed, and those can still be removed.
    if (!change.add.every(function(day) { return isDayOf(day, change.month, change.year); })) {
      fail('INVALID', 'Nothing was saved, because one of the days is not in ' + change.month + ' ' + change.year + '.');
    }
    return change;
  });
}

function checkStarters(changes, names) {
  changes.forEach(function(c) {
    if (c.add.length && names.indexOf(c.name) < 0) fail('INVALID', 'Nothing was saved, because ' + c.name + ' is not in the list of starters.');
  });
}

// A request without a year shows in every year
function showsIn(row, month, year) {
  return String(row[1]) === month && (year === null || row[4] === '' || row[4] === null || typedYear(row[4]) === year);
}

// The Requests rows after the changes. Sending the same changes again leaves them as they are.
function changeDays(rows, changes, now) {
  changes.forEach(function(c) {
    function shows(row, day) { return String(row[0]) === c.name && Number(row[2]) === day && showsIn(row, c.month, c.year); }
    rows = rows.filter(function(r) {
      return !c.remove.some(function(day) { return c.add.indexOf(day) < 0 && shows(r, day); });
    });
    c.add.forEach(function(day) {
      if (!rows.some(function(r) { return shows(r, day); })) rows = rows.concat([[c.name, c.month, day, now, c.year]]);
    });
  });
  return rows;
}

// {month: {name: [days]}} for a whole year
function daysOffByMonth(rows, year) {
  var months = {};
  rows.forEach(function(r) {
    var month = String(r[1]), name = String(r[0]), day = Number(r[2]);
    if (MONTHS.indexOf(month) < 0 || !showsIn(r, month, year)) return;
    var names = months[month] = months[month] || {};
    var days = names[name] = names[name] || [];
    if (days.indexOf(day) < 0) days.push(day);
  });
  return months;
}

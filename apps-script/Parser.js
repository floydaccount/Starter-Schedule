// Turns the sheets of a schedule workbook into one month of shifts and course notes.
// Works on plain values only: no Google services here.
//
// Problems stop a publish. Checks are shown to the person uploading but do not stop it.

var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
var WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
var COURSES = ['Links', 'Harbor'];

// A shift such as 7-3, 8:30-6 or 7am - 3pm. A number that touches more digits (17-3) is not one.
var SHIFT = /(?<![\d:])(0?[1-9]|1[0-2])(:[0-5]\d)?\s*(?:[ap]\.?m\b\.?)?\s*[-\u2013\u2014]\s*(0?[1-9]|1[0-2])(:[0-5]\d)?(?![\d:])(?:\s*[ap]\.?m\b\.?)?/gi;

// ---------- Small helpers ----------

function tidy(text) {
  return String(text === undefined || text === null ? '' : text).replace(/\s+/g, ' ').trim();
}

// Two spellings with the same key are the same name: "ann a", "Ann A." and " Ann  A "
function nameKey(name) {
  return tidy(name).replace(/[\s.]+$/, '').toLowerCase();
}

function listNames(names) {
  return names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
}

function dayLabel(month, day) {
  return month.substring(0, 3) + ' ' + day;
}

function daysInMonth(month, year) {
  return new Date(Date.UTC(year, MONTHS.indexOf(month) + 1, 0)).getUTCDate();
}

function isDayOf(day, month, year) {
  return Math.floor(day) === day && day >= 1 && day <= daysInMonth(month, year);
}

function weekdayOf(month, day, year) {
  return WEEKDAYS[new Date(Date.UTC(year, MONTHS.indexOf(month), day)).getUTCDay()];
}

function monthIn(text) {
  var words = tidy(text).toLowerCase().match(/[a-z]+/g) || [];
  return MONTHS.find(function(month) {
    var full = month.toLowerCase();
    return words.indexOf(full) >= 0 || words.indexOf(full.slice(0, 3)) >= 0 || (full === 'september' && words.indexOf('sept') >= 0);
  });
}

function yearIn(text) {
  var m = /(?:^|\D)(20\d\d)(?!\d)/.exec(tidy(text));
  return m ? Number(m[1]) : null;
}

// ---------- Finding the month tabs ----------

// The page has January to June 2026 built in and ignores the Sheet for them.
function isBuiltIn(month, year) {
  return year === 2026 && MONTHS.indexOf(month) < 6;
}

// -> {tabs: [{tab, month, year, sheet, columns}] newest first, warnings: [sentence]}
// A warning explains a tab that was left out or is easy to mistake for another.
function findMonthTabs(sheets) {
  var tabs = [];
  var warnings = [];
  sheets.forEach(function(sheet) {
    var title = tidy(sheet.rows.length && sheet.rows[0].number === 1 ? sheet.rows[0].cells[0] : '');
    var titleMonth = monthIn(title);
    var tabMonth = monthIn(sheet.name);
    var tabYear = yearIn(sheet.name);
    var month = titleMonth || tabMonth;
    var year = yearIn(title) || tabYear;
    var columns = findColumns(sheet);
    var hasCourses = columns.Links !== undefined || columns.Harbor !== undefined;
    if (!hasCourses && !(titleMonth && year)) return;

    var tab = {tab: sheet.name, month: month, year: year, sheet: sheet, columns: columns};
    if (!month || !year) {
      warnings.push('The tab "' + sheet.name + '" was left out, because the title in its top left cell does not say which ' + (month ? 'year' : 'month') + ' it is.');
    } else if (isBuiltIn(month, year)) {
      if ((tabYear && tabYear !== year) || mostWeekdaysWrong(tab)) {
        warnings.push('The tab "' + sheet.name + '" was left out, because its title says ' + month + ' ' + year + '. Is the year in the title right?');
      }
    } else {
      if (titleMonth && tabMonth && (titleMonth !== tabMonth || (tabYear && tabYear !== year))) {
        warnings.push('The tab "' + sheet.name + '" has the title ' + month + ' ' + year + ', so it is read as ' + month + ' ' + year + '.');
      }
      tabs.push(tab);
    }
  });

  tabs.sort(function(a, b) { return b.year - a.year || MONTHS.indexOf(b.month) - MONTHS.indexOf(a.month); });
  tabs.forEach(function(tab, i) {
    var next = tabs[i + 1];
    if (next && next.month === tab.month && next.year === tab.year) {
      warnings.push('The tabs "' + tab.tab + '" and "' + next.tab + '" are both titled ' + tab.month + ' ' + tab.year + '. Please make sure the right one is chosen.');
    }
  });
  return {tabs: tabs, warnings: warnings};
}

// The order of the columns changes between months, so go by the header text.
// -> {row, Links, Harbor, notes} with column numbers; missing headers are left undefined
function findColumns(sheet) {
  var headers = {links: 'Links', harbor: 'Harbor', 'course notes': 'notes'};
  var columns = {};
  sheet.rows.some(function(row) {
    row.cells.forEach(function(value, column) {
      var header = headers[tidy(value).toLowerCase()];
      if (header && columns[header] === undefined) {
        columns[header] = column;
        columns.row = row.number;
      }
    });
    return columns.row !== undefined;
  });
  return columns;
}

// ---------- Reading one month ----------

// findName(typed) gives the starter's name, or null when nobody knows the name.
// -> {days, problems, checks, unknownNames}
function readMonthTab(tab, findName) {
  var month = tab.month;
  var result = {days: [], problems: [], checks: [], unknownNames: []};
  function problem(day, message) { result.problems.push({day: day, message: message}); }
  function check(day, message) { result.checks.push({day: day, message: message}); }

  COURSES.forEach(function(course) {
    if (tab.columns[course] === undefined) problem(null, 'The ' + tab.tab + ' tab has no column with the heading "' + course + '".');
  });
  if (result.problems.length) return result;
  if (tab.columns.notes === undefined) check(null, 'The ' + tab.tab + ' tab has no column with the heading "Course Notes", so no notes will be saved.');

  var rows = readDayRows(tab, problem, check);
  checkWeekdays(tab, rows, problem, check);
  checkEveryDay(tab, rows, problem);

  var unknown = {};
  rows.forEach(function(row) {
    var day = {day: row.day, weekday: weekdayOf(month, row.day, tab.year), Links: [], Harbor: [], notes: []};
    COURSES.forEach(function(course) {
      day[course] = readCourse(row, course, month, findName, problem, check);
      day[course].forEach(function(person) {
        if (person.known) return;
        var key = nameKey(person.name);
        unknown[key] = unknown[key] || {name: person.name, days: []};
        if (unknown[key].days.indexOf(row.day) < 0) unknown[key].days.push(row.day);
      });
    });
    checkTwiceInOneDay(day, month, check);
    if (row.notes) day.notes.push(placeNote(row, day, month, findName, check));
    COURSES.forEach(function(course) { day[course].forEach(function(person) { delete person.known; }); });
    result.days.push(day);
  });
  result.unknownNames = Object.keys(unknown).map(function(key) { return unknown[key]; });

  if (rows.length && !result.days.some(function(day) { return day.Links.length || day.Harbor.length; })) {
    problem(null, month + ' ' + tab.year + ' has no names in it yet.');
  }
  return result;
}

// -> [{day, weekday, Links, Harbor, notes, noteColor}] as typed, in day order, one per day
function readDayRows(tab, problem, check) {
  var length = daysInMonth(tab.month, tab.year);
  var days = {};
  tab.sheet.rows.forEach(function(row) {
    if (row.number <= tab.columns.row) return;
    var links = tidy(row.cells[tab.columns.Links]);
    var harbor = tidy(row.cells[tab.columns.Harbor]);
    var notes = tab.columns.notes === undefined ? '' : tidy(row.cells[tab.columns.notes]);
    var day = dayNumber(row.cells[1], tab.sheet.date1904);
    if (day === null) {
      var stray = [links, harbor, notes].filter(Boolean).join(', ');
      if ((links + ' ' + harbor).match(SHIFT)) {
        problem(null, 'Row ' + row.number + ' of the ' + tab.tab + ' tab has shifts but no date: "' + stray + '".');
      } else if (stray) {
        check(null, 'Row ' + row.number + ' of the ' + tab.tab + ' tab has no date, so "' + stray + '" is not used.');
      }
    } else if (day > length) {
      problem(null, 'Row ' + row.number + ' of the ' + tab.tab + ' tab is dated ' + dayLabel(tab.month, day) + ', but ' + tab.month + ' has only ' + length + ' days.');
    } else if (days[day]) {
      problem(day, dayLabel(tab.month, day) + ' is in the ' + tab.tab + ' tab more than once.');
    } else {
      days[day] = {day: day, weekday: tidy(row.cells[0]), Links: links, Harbor: harbor, notes: notes, noteColor: row.colors[tab.columns.notes]};
    }
  });
  return Object.keys(days).map(function(day) { return days[day]; });
}

// Only the day number is used: the month and year in the date cells are often wrong.
function dayNumber(value, date1904) {
  var day = NaN;
  if (typeof value === 'number') {
    var serial = Math.floor(value);
    if (serial >= 1 && serial <= 31) return serial;
    day = new Date(Date.UTC(1899, 11, 30) + (serial + (date1904 ? 1462 : 0)) * 864e5).getUTCDate();
  } else {
    var text = tidy(value);
    var m = /^\d{4}-\d{1,2}-(\d{1,2})/.exec(text)                  // 2027-01-14
      || /^\d{1,2}[\/.-](\d{1,2})([\/.-]\d{2,4})?$/.exec(text)      // 1/14/2027
      || /^(\d{1,2})[ -][a-z]{3}/i.exec(text)                       // 14-Jan
      || /^[a-z., ]*(\d{1,2})(?:st|nd|rd|th)?(?:,? *\d{4})?$/i.exec(text); // 14, Jan 14, January 14th, 2027
    if (m) day = Number(m[1]);
  }
  return day >= 1 && day <= 31 ? day : null;
}

function wrongWeekdays(tab, rows) {
  return rows.filter(function(row) {
    var typed = row.weekday.replace(/\./g, '').toLowerCase();
    return typed && (typed.length < 3 || weekdayOf(tab.month, row.day, tab.year).toLowerCase().indexOf(typed) !== 0);
  });
}

function mostWeekdaysWrong(tab) {
  function ignore() {}
  var rows = readDayRows(tab, ignore, ignore);
  return wrongWeekdays(tab, rows).length > rows.length / 2;
}

function checkWeekdays(tab, rows, problem, check) {
  var wrong = wrongWeekdays(tab, rows);
  if (wrong.length > rows.length / 2) {
    problem(null, 'The days of the week don\'t match ' + tab.month + ' ' + tab.year + '. Is the year in the title right?');
    return;
  }
  wrong.forEach(function(row) {
    check(row.day, dayLabel(tab.month, row.day) + ' is a ' + weekdayOf(tab.month, row.day, tab.year) + ', but the workbook says "' + row.weekday + '".');
  });
}

function checkEveryDay(tab, rows, problem) {
  var missing = [];
  for (var day = 1; day <= daysInMonth(tab.month, tab.year); day++) {
    if (!rows.some(function(row) { return row.day === day; })) missing.push(day);
  }
  if (missing.length > 3) {
    problem(null, 'These days are missing from the ' + tab.tab + ' tab: ' + tab.month + ' ' + listNames(missing) + '.');
  } else {
    missing.forEach(function(day) { problem(day, dayLabel(tab.month, day) + ' is missing from the ' + tab.tab + ' tab.'); });
  }
}

// ---------- People ----------

// -> [{slot, name, shift, typed?, known}], Early first
function readCourse(row, course, month, findName, problem, check) {
  var where = dayLabel(month, row.day) + ', ' + course + ': ';
  var cell = splitCourseCell(row[course]);
  var people = cell.people;

  // "Links Closed" means nobody, but a starter's name beside it still counts.
  if (cell.closed && !people.some(function(p) { return p.shift; })) {
    people = people.filter(function(p) { return findName(p.typed); });
  }
  cell.unreadable.forEach(function(text) {
    problem(row.day, where + '"' + text + '" has no name beside it that I can read.');
  });
  cell.closedHours.forEach(function(text) {
    check(row.day, where + '"' + text + '" is not read as a person.');
  });

  people = people.map(function(p, i) {
    var name = findName(p.typed);
    var person = {slot: '', name: name || p.typed, shift: p.shift};
    if (!person.shift) {
      person.shift = i === 0 ? '7-3' : '9-6';
      check(row.day, where + person.name + (p.broken ? ' has a shift time that cannot be read ("' + p.broken + '")' : ' has no shift time') + ', so ' + person.shift + ' will be used.');
    }
    person.slot = /^7(:00)?-/.test(person.shift) ? 'Early' : 'Late';
    if (sameLetters(p.typed) !== sameLetters(person.name)) person.typed = p.typed;
    person.known = Boolean(name);
    return person;
  });

  cell.missingCommas.forEach(function(piece) {
    check(row.day, where + 'a comma is missing in "' + piece + '", so it is read as separate people.');
  });
  if (people.length > 2) {
    problem(row.day, where + listNames(people.map(function(p) { return p.name; })) + ' are all listed, but the site has room for two people per course.');
  } else if (people.length === 2 && people[0].slot === people[1].slot) {
    var taken = people[0].slot;
    people[1].slot = taken === 'Early' ? 'Late' : 'Early';
    check(row.day, where + people[0].name + ' (' + people[0].shift + ') and ' + people[1].name + ' (' + people[1].shift + ') would share the ' + taken + ' spot, so ' + people[1].name + ' goes in the ' + people[1].slot + ' spot.');
  }
  return people.sort(function(a, b) { return a.slot < b.slot ? -1 : a.slot > b.slot ? 1 : 0; });
}

function sameLetters(name) {
  return name.toLowerCase().replace(/[\s.]/g, '');
}

// "Ann A 7-3, 9-6 Ben B" -> people [{typed, shift, broken}], in the order typed.
// shift is null when it is missing or unreadable; broken is what was typed in its place.
function splitCourseCell(text) {
  var cell = {people: [], unreadable: [], missingCommas: [], closedHours: [], closed: false};
  var plain = text.replace(/\([^)]*(\)|$)/g, ' ').replace(/\bfloat\b/gi, ' ');

  plain.split(',').forEach(function(piece) {
    var tokens = splitPiece(piece);
    var found = 0;
    var shifts = tokens.filter(function(t) { return t.shift; }).length;

    // "Ann A, 7-3": a shift left over at the start belongs to the name before the comma.
    var last = cell.people[cell.people.length - 1];
    if (tokens.length && !tokens[0].name && last && !last.shift && (!tokens[0].shift || shifts > tokens.length - shifts)) {
      last.shift = tokens[0].shift || null;
      last.broken = tokens[0].broken;
      tokens.shift();
    }

    for (var i = 0; i < tokens.length; i++) {
      var person = null;
      var next = tokens[i + 1];
      if (tokens[i].shift) {
        if (next && next.name) {
          person = {typed: next.name, shift: tokens[i].shift};
          i++;
        } else {
          cell.unreadable.push(tokens[i].shift);
        }
      } else if (tokens[i].name) {
        person = {typed: tokens[i].name, shift: null, broken: tokens[i].broken};
        if (next && next.shift) {
          person.shift = next.shift;
          i++;
        }
      } else {
        cell.unreadable.push(tokens[i].broken);
      }
      if (!person) continue;
      if (/\bclosed?\b|\bcloses\b/i.test(person.typed)) {
        cell.closed = true;
        if (person.shift) cell.closedHours.push(person.typed + ' ' + person.shift);
      } else {
        cell.people.push(person);
        found++;
      }
    }
    if (found > 1) cell.missingCommas.push(tidy(piece));
  });
  return cell;
}

// "Ann A 7-3 Ben B 9-6" -> [{name}, {shift}, {name}, {shift}]
function splitPiece(piece) {
  var tokens = [];
  var from = 0;
  function addName(text) {
    // Digits left in a name are a shift that could not be read, such as "9-"
    var broken = tidy((text.match(/\d[\d:;.\/\u2013\u2014-]*/g) || []).join(' '));
    var name = tidy(text.replace(/\d[\d:;.\/\u2013\u2014-]*/g, ' ')).replace(/^(?:and\b|[^\p{L}])+|[^\p{L}]+$/giu, '');
    if (name || broken) tokens.push({name: name, broken: broken});
  }
  Array.from(piece.matchAll(SHIFT)).forEach(function(m) {
    addName(piece.slice(from, m.index));
    tokens.push({shift: Number(m[1]) + (m[2] || '') + '-' + Number(m[3]) + (m[4] || '')});
    from = m.index + m[0].length;
  });
  addName(piece.slice(from));
  return tokens;
}

function checkTwiceInOneDay(day, month, check) {
  var places = {};
  COURSES.forEach(function(course) {
    day[course].forEach(function(person) {
      var key = nameKey(person.name);
      places[key] = places[key] || {name: person.name, at: []};
      places[key].at.push(course + ' ' + person.shift);
    });
  });
  Object.keys(places).forEach(function(key) {
    if (places[key].at.length > 1) {
      check(day.day, dayLabel(month, day.day) + ': ' + places[key].name + ' is listed twice on the same day (' + listNames(places[key].at) + ').');
    }
  });
}

// ---------- Course notes ----------

// Green cells are for Links and blue ones for Harbor, in any shade. White, grey, black and other colors say nothing.
function courseOfColor(rgb) {
  if (!rgb) return null;
  var parts = [0, 2, 4].map(function(at) { return parseInt(rgb.substr(at, 2), 16) / 255; });
  var red = parts[0], green = parts[1], blue = parts[2];
  var max = Math.max(red, green, blue), min = Math.min(red, green, blue), range = max - min;
  if (range < 0.04 || range / (1 - Math.abs(max + min - 1)) < 0.25) return null; // too pale, dark or grey to have a color
  var hue = 60 * (max === red ? (green - blue) / range : max === green ? 2 + (blue - red) / range : 4 + (red - green) / range);
  if (hue >= 75 && hue < 165) return 'Links';
  if (hue >= 180 && hue < 260) return 'Harbor';
  return null;
}

// Decides which course a note belongs to. -> {courses, note}
function placeNote(row, day, month, findName, check) {
  var note = row.notes;
  var working = COURSES.filter(function(course) { return day[course].length; });
  var everyone = working.length ? working : COURSES;
  var colored = courseOfColor(row.noteColor);
  var m;
  // What the note says comes before its color.
  function fromText(courses, text) {
    if (colored && courses.length === 1 && courses[0] !== colored) {
      check(row.day, dayLabel(month, row.day) + ': the note "' + note + '" is in the color for ' + colored + ', but it says ' + courses[0] + ', so it goes on ' + courses[0] + '.');
    }
    return {courses: courses, note: text};
  }

  // 1. "H- Opens late" or "Night golf-H"
  if ((m = /^(H\s*[\/&]\s*L|L\s*[\/&]\s*H|H|L)\s*[-\u2013\u2014]\s*(.+)$/i.exec(note))) return fromText(codeCourses(m[1]), m[2]);
  if ((m = /\S\s*[-\u2013\u2014]\s*(H\s*[\/&]\s*L|L\s*[\/&]\s*H|H|L)$/i.exec(note))) return fromText(codeCourses(m[1]), note);

  // 2. "Links opens at noon"
  var named = COURSES.filter(function(course) { return note.toLowerCase().indexOf(course.toLowerCase()) >= 0; });
  if (named.length) return fromText(named, note);

  // 3. A green or blue cell
  if (colored) return {courses: [colored], note: note};

  // 4. "Ann Float"
  if ((m = /^(.+?)\s+float[^a-z]*$/i.exec(note))) {
    var at = whereWorking(m[1], day, findName);
    if (at) return {courses: at, note: note};
    check(row.day, dayLabel(month, row.day) + ': the note "' + note + '" does not match exactly one person working that day, so it goes on ' + listNames(everyone) + '.');
  }

  // 5. Anything else
  return {courses: everyone, note: note};
}

function codeCourses(code) {
  return COURSES.filter(function(course) { return code.toUpperCase().indexOf(course.charAt(0)) >= 0; });
}

// The course where this person works that day, by full name or by a first name that fits only one person
function whereWorking(typed, day, findName) {
  function courses(matches) {
    return COURSES.filter(function(course) { return day[course].some(matches); });
  }
  var key = nameKey(findName(typed) || typed);
  var exact = courses(function(person) { return nameKey(person.name) === key; });
  if (exact.length) return exact;

  var first = nameKey(typed);
  var fits = {};
  COURSES.forEach(function(course) {
    day[course].forEach(function(person) {
      if (nameKey(person.name).split(' ')[0] === first) fits[nameKey(person.name)] = true;
    });
  });
  var names = Object.keys(fits);
  return names.length === 1 ? courses(function(person) { return nameKey(person.name) === names[0]; }) : null;
}

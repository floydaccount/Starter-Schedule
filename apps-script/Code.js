// The Sheet's ID and the passwords are kept in Script Properties, not in this public repo.
var SETTINGS = PropertiesService.getScriptProperties().getProperties();
var SHEET_ID = SETTINGS.SHEET_ID;
// Rows with no Year in Assigned Schedule / Course Notes are treated as this year.
var DEFAULT_YEAR = 2026;

function doGet(e) {
  var callback = e.parameter.callback;
  var result = handleRequest(e);
  var json = result.getContent();
  if (callback) {
    return ContentService
      .createTextOutput(callback + '(' + json + ')')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService
    .createTextOutput(json)
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var body = jsonBody(e);
  var result = body ? handlePost(body) : handleRequest(e);
  return ContentService
    .createTextOutput(result.getContent())
    .setMimeType(ContentService.MimeType.JSON);
}

// What a POST sends as JSON, or null. Passwords and keys are only ever accepted here, never from a web address.
function jsonBody(e) {
  var body = null;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    // Not JSON. Don't log err: its message can quote the body.
  }
  return body && typeof body.action === 'string' ? body : null;
}

function handlePost(body) {
  if (body.action === 'signIn') return answer(function() { return signIn(body); });
  if (has(PASSWORD_ACTIONS, body.action)) {
    // The page sends a key. The page before signing in sends the password itself. A key that ran out must not
    // count as a wrong password, because too many of those stop uploads for everyone.
    var byKey = roleOf(body.key) === 'tools' || (body.key !== undefined && body.password === undefined);
    return (byKey && keyRefusal(body.action, body.key)) || answer(function() {
      if (!byKey) checkPassword(body.password);
      return PASSWORD_ACTIONS[body.action](body);
    });
  }
  if (has(KEY_ACTIONS, body.action)) {
    return refusal(body.action, body.key) || answer(function() { return KEY_ACTIONS[body.action](body); });
  }
  return handleRequest({parameter: asParameters(body), key: body.key});
}

function has(list, name) {
  return Object.prototype.hasOwnProperty.call(list, name);
}

// A JSON request as the older requests get theirs from a web address: everything as text
function asParameters(body) {
  var params = {};
  Object.keys(body).forEach(function(name) {
    var value = body[name];
    if (name === 'key' || value === null) return;
    params[name] = typeof value === 'object' ? JSON.stringify(value) : String(value);
  });
  return params;
}

// Year asked for by the page (null if the page didn't send one)
function reqYear(params) {
  var y = parseInt(params.year, 10);
  return isNaN(y) ? null : y;
}

// Year stored in a row; blank means DEFAULT_YEAR
function rowYear(v) {
  var y = typedYear(v);
  return y === null ? DEFAULT_YEAR : y;
}

// The year as it was typed, or null. In a column formatted as dates, Sheets shows 2026 as a day in 1905
// and gives us that date, so count its days back to the number.
function typedYear(v) {
  if (isDate(v)) {
    var days = Math.round((Date.UTC(v.getFullYear(), v.getMonth(), v.getDate(), v.getHours()) - Date.UTC(1899, 11, 30)) / 864e5);
    var plausible = [days, v.getFullYear()].filter(function(y) { return y >= 2000 && y <= 2100; });
    return plausible.length ? plausible[0] : null;
  }
  var y = parseInt(v, 10);
  return isNaN(y) ? null : y;
}

// Shifts as the page reads them. month null means every month; year null means every year.
// Each trip to the Sheet takes about a fifth of a second, so this reads the tab once.
function scheduleEntries(ss, month, year) {
  var range = ss.getSheetByName('Assigned Schedule').getDataRange();
  var data = range.getValues();
  var shown = null;
  var entries = [];
  var seen = {};
  for (var i = 1; i < data.length; i++) {
    var rowMonth = String(data[i][1]);
    if (month !== null && rowMonth !== month) continue;
    var ry = rowYear(data[i][6]);
    if (year !== null && ry !== year) continue;
    var dayNum = Number(data[i][0]);
    if (!dayNum || isNaN(dayNum) || dayNum <= 0) continue;
    var dateStr = rowMonth.substring(0,3) + ' ' + dayNum;
    var course = String(data[i][2]);
    var slot = String(data[i][3]);
    var name = String(data[i][4]);
    var rawShift = data[i][5];
    if (typeof rawShift !== 'string') {
      // Sheets turned a shift typed by hand into a date or a number, so give the text people see.
      shown = shown || range.getDisplayValues();
      rawShift = String(shown[i][5] || '');
    }
    var shift = rawShift.indexOf('S:') === 0 ? rawShift.substring(2) : rawShift;
    var key = ry+'|'+dateStr+'|'+course+'|'+slot+'|'+name;
    if (!seen[key] && name) {
      seen[key] = true;
      entries.push({date:dateStr, month:rowMonth, year:ry, course:course, slot:slot, name:name, shift:shift});
    }
  }
  return entries;
}

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// Actions that change the Sheet take turns, so two saves can't mix.
function handleRequest(e) {
  var action = e.parameter.action;
  var refused = refusal(action, e.key);
  if (refused) return refused;
  if (action === 'getRoster') return getRoster();
  if (['submitRequest', 'clearMonth', 'appendEntries', 'saveCourseNote'].indexOf(action) < 0) return handleAction(e);
  try {
    return withLock(function() {
      var reply = handleAction(e);
      // The Scheduler replaces the whole month, so nothing of a half-saved upload is left in it.
      if (action === 'clearMonth') forgetUnfinished(e.parameter.month, reqYear(e.parameter));
      return reply;
    });
  } catch(err) {
    return out({status:'error', code:err.uploadCode, message:err.message});
  }
}

function handleAction(e) {
  var ss = SpreadsheetApp.openById(SHEET_ID);
  var params = e.parameter;
  var action = params.action;
  var year = reqYear(params);

  try {

    // ---------- Requests tab: Name | Month | Day | Timestamp | Year ----------
    // Older requests have no Year; they are shown in every year so nothing is lost.

    if (action === 'submitRequest') {
      var sheet = ss.getSheetByName('Requests');
      var name = params.name;
      var month = params.month;
      var days = params.days;
      var data = sheet.getDataRange().getValues();
      var dayArray = days ? days.split(',').map(Number).filter(function(n){ return !isNaN(n); }) : [];
      // Add the new rows first, so nothing is lost if this is cut off, and all at once, because each trip
      // to the Sheet takes time.
      if (dayArray.length) {
        var newRows = dayArray.map(function(day) {
          return [asTypedText(name), asTypedText(month), day, new Date().toLocaleString(), year === null ? '' : year];
        });
        var short = data.length + newRows.length - sheet.getMaxRows();
        if (short > 0) sheet.insertRowsAfter(sheet.getMaxRows(), short);
        // In a column formatted as dates the year would turn into a date.
        sheet.getRange(data.length + 1, 5, newRows.length, 1).setNumberFormat('0');
        sheet.getRange(data.length + 1, 1, newRows.length, 5).setValues(newRows);
      }
      // Then remove this person's old rows for the month, neighbors together, from the bottom up.
      var together = 0;
      for (var i = data.length - 1; i >= 0; i--) {
        var ry = data[i][4];
        var yearMatch = (year === null) || ry === '' || ry === null || typedYear(ry) === year;
        if (i > 0 && data[i][0] === name && data[i][1] === month && yearMatch) {
          together++;
        } else if (together) {
          sheet.deleteRows(i + 2, together);
          together = 0;
        }
      }
      return out({status:'success', days:dayArray.length});
    }

    if (action === 'getRequests') {
      var sheet = ss.getSheetByName('Requests');
      var month = params.month;
      var data = sheet.getDataRange().getValues();
      if (!month) return out({status:'success', requests:daysOffByMonth(data.slice(1), year)});
      var requests = {};
      for (var i = 1; i < data.length; i++) {
        var ry = data[i][4];
        var yearMatch = (year === null) || ry === '' || ry === null || typedYear(ry) === year;
        if (data[i][1] === month && yearMatch) {
          var name = data[i][0];
          var day = Number(data[i][2]);
          if (!requests[name]) requests[name] = [];
          if (requests[name].indexOf(day) < 0) requests[name].push(day);
        }
      }
      return out({status:'success', requests:requests});
    }

    // ---------- Assigned Schedule: DayNum | Month | Course | Slot | Name | Shift | Year ----------

    if (action === 'clearMonth') {
      // Remove this month (for the chosen year only), keep everything else, including the Year column.
      var sheet = ss.getSheetByName('Assigned Schedule');
      var month = params.month;
      var allData = sheet.getDataRange().getValues();
      // Columns after Year stay with their row: Clean Up Names keeps old names there for Undo.
      var keepRows = [['DayNum','Month','Course','Slot','Name','Shift','Year'].concat(allData[0].slice(7))];
      for (var i = 1; i < allData.length; i++) {
        var r = allData[i];
        var sameMonth = String(r[1]) === month;
        var sameYear = (year === null) || rowYear(r[6]) === year;
        if (!(sameMonth && sameYear)) {
          keepRows.push([r[0], r[1], r[2], r[3], r[4], r[5], r[6] === '' ? DEFAULT_YEAR : isDate(r[6]) ? rowYear(r[6]) : r[6]].concat(r.slice(7)));
        }
      }
      sheet.clearContents();
      sheet.getRange(1, 1, keepRows.length, keepRows[0].length).setValues(keepRows.map(function(row) { return row.map(asTypedText); }));
      return out({status:'success', kept:keepRows.length-1});
    }

    if (action === 'appendEntries') {
      var sheet = ss.getSheetByName('Assigned Schedule');
      var month = params.month;
      var saveYear = year === null ? DEFAULT_YEAR : year;
      var entries = JSON.parse(params.entries);
      var newRows = [];
      entries.forEach(function(entry) {
        var dateStr = String(entry.date || '');
        var parts = dateStr.split(' ');
        var dayNum = 0;
        for (var i = parts.length - 1; i >= 0; i--) {
          var n = parseInt(parts[i]);
          if (!isNaN(n) && n > 0 && n <= 31) { dayNum = n; break; }
        }
        var shift = String(entry.shift || '');
        var safeShift = shift ? 'S:' + shift : '';
        if (dayNum > 0 && String(entry.name || '')) {
          newRows.push([dayNum, String(month), String(entry.course || ''), String(entry.slot || ''), String(entry.name || ''), safeShift, saveYear]);
        }
      });
      if (newRows.length > 0) {
        var lastRow = sheet.getLastRow();
        sheet.getRange(lastRow + 1, 1, newRows.length, 7).setValues(newRows.map(function(row) { return row.map(asTypedText); }));
      }
      return out({status:'success', saved:newRows.length});
    }

    if (action === 'getSchedule') {
      return out({status:'success', entries:scheduleEntries(ss, params.month, year)});
    }

    if (action === 'getYear') {
      if (year === null) return out({status:'error', message:'No year was given.'});
      return out({status:'success', entries:scheduleEntries(ss, null, year)});
    }

    // ---------- Course Notes: Month | Day | Course | Note | Year ----------

    if (action === 'getCourseNotes') {
      var sheet = ss.getSheetByName('Course Notes');
      if (!sheet) return out({status:'success', notes:[]});
      // A note such as "10-2" may have become a date in the Sheet, so give the text people see there.
      var data = withoutDates(sheet.getDataRange(), 4);
      var notes = [];
      var month = params.month || '';
      for (var i = 1; i < data.length; i++) {
        if (!data[i][0]) continue;
        if (month && String(data[i][0]) !== month) continue;
        var ry = rowYear(data[i][4]);
        if (year !== null && ry !== year) continue;
        notes.push({
          month: String(data[i][0]),
          day: Number(data[i][1]),
          course: String(data[i][2]),
          note: String(data[i][3]),
          year: ry
        });
      }
      return out({status:'success', notes:notes});
    }

    if (action === 'saveCourseNote') {
      var sheet = ss.getSheetByName('Course Notes');
      var month = params.month;
      var day = Number(params.day);
      var course = params.course;
      var note = params.note;
      var saveYear = year === null ? DEFAULT_YEAR : year;
      var data = sheet.getDataRange().getValues();
      for (var i = data.length - 1; i >= 1; i--) {
        if (String(data[i][0]) === month && Number(data[i][1]) === day && String(data[i][2]) === course && rowYear(data[i][4]) === saveYear) {
          sheet.deleteRow(i + 1);
        }
      }
      if (note) {
        sheet.appendRow([month, day, course, note, saveYear].map(asTypedText));
      }
      return out({status:'success'});
    }

    return out({status:'error', message:'Unknown action'});

  } catch(err) {
    return out({status:'error', message:err.toString()});
  }
}

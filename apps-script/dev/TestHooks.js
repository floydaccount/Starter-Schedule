// Added to the Google TEST project only, by google.js. Never part of the live script.
// Test requests are POSTs with {"test": name}; everything else goes to the real backend.
// Names ending in _ are filled in or renamed by google.js.

function doPost(e) {
  var body = null;
  try { body = JSON.parse(e.postData.contents); } catch (err) {}
  if (!body || !body.test) return realDoPost(e);
  if (body.password !== TEST_PASSWORD_) return out({error: 'wrong test password'});
  try {
    return out({result: TESTS_[body.test](body)});
  } catch (err) {
    return out({error: err.stack || String(err)});
  }
}

// Run once in the editor so the test project may use its own Sheet.
function allowThisTestSheet() {
  return SpreadsheetApp.getActiveSpreadsheet().getName();
}

function sheet_() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

// {tab: rows} for the whole Sheet
function contents_() {
  SpreadsheetApp.flush();
  var tabs = {};
  sheet_().getSheets().forEach(function(sheet) {
    if (sheet.getName() !== 'Test base') tabs[sheet.getName()] = sheet.getDataRange().getValues();
  });
  return tabs;
}

function same_(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

// Makes the Sheet hold exactly these tabs, and resets the password count.
function reset_(tabs) {
  var ss = sheet_();
  if (!ss.getSheetByName('Test base')) ss.insertSheet('Test base');
  ss.getSheets().forEach(function(sheet) {
    var name = sheet.getName();
    if (name !== 'Test base' && !tabs[name]) ss.deleteSheet(sheet);
  });
  Object.keys(tabs).forEach(function(name) {
    var sheet = ss.getSheetByName(name) || ss.insertSheet(name, ss.getSheets().length);
    sheet.clear();
    // clear() leaves number formats behind, and a column formatted as dates would turn years into dates.
    sheet.getRange(1, 1, sheet.getMaxRows(), sheet.getMaxColumns()).setNumberFormat('General');
    writeRows(sheet, tabs[name], 0);
  });
  PropertiesService.getScriptProperties().setProperties({ADMIN_PASSWORD: TEST_PASSWORD_, SHEET_ID: 'the test Sheet'}, true);
  CacheService.getScriptCache().removeAll(['wrongPasswords', 'wrongSignIns']);
  SpreadsheetApp.flush();
}

// Types into cells as a person would, so Sheets may turn the text into a date or a number. typed: [{tab, row, column, text}]
function type_(typed) {
  (typed || []).forEach(function(cell) { sheet_().getSheetByName(cell.tab).getRange(cell.row, cell.column).setValue(cell.text); });
}

// Runs an upload with its nth write failing, before or after that write reaches the Sheet
function withBrokenWrite_(request, n, when, forGood) {
  var realWrite = writeRows;
  var count = 0;
  writeRows = function(sheet, rows, oldCount) {
    count++;
    if ((count === n && when === 'before') || (count > n && forGood)) throw new Error('broken on purpose');
    realWrite(sheet, rows, oldCount);
    if (count === n) { SpreadsheetApp.flush(); throw new Error('broken on purpose'); }
  };
  try {
    return JSON.parse(handlePost(request).getContent());
  } finally {
    writeRows = realWrite;
  }
}

// The same rows in any order, looking only at each tab's first columns: {tab: how many}
function sameRows_(a, b, columns) {
  columns = columns || {'Assigned Schedule': 7, 'Course Notes': 5};
  return Object.keys(columns).every(function(name) {
    function sorted(tabs) { return tabs[name].slice(1).map(function(row) { return JSON.stringify(fitWidth(row, columns[name]).slice(0, columns[name])); }).sort().join(); }
    return sorted(a) === sorted(b);
  });
}

function ask_(handler, params) {
  return JSON.parse(handler({parameter: params}).getContent());
}

var TESTS_ = {
  version: function() { return PUSHED_; },
  contents: contents_,
  reset: function(body) { reset_(body.tabs); type_(body.typed); return true; },

  setProperty: function(body) {
    var properties = PropertiesService.getScriptProperties();
    if (body.value === null) properties.deleteProperty(body.name);
    else properties.setProperty(body.name, body.value);
    return true;
  },

  // As if the password had been wrong this many times
  setTries: function(body) { CacheService.getScriptCache().put(body.counter, String(body.count), 60); return true; },

  // A key as signing in gives it, but running out when the test wants
  makeKey: function(body) { return makeKey(body.role, body.expires); },

  // Formats a whole column as dates, which is how a year typed as 2026 turns into a day in 1905.
  formatAsDates: function(body) {
    var sheet = sheet_().getSheetByName(body.tab);
    sheet.getRange(1, body.column, sheet.getMaxRows(), 1).setNumberFormat('M/d/yyyy');
    return sheet.getDataRange().getValues();
  },

  // Runs a password request and gives the real error, which the page never sees.
  explain: function(body) {
    try { return PASSWORD_ACTIONS[body.request.action](body.request); } catch (err) { return err.stack; }
  },

  // How long each step of answering a read takes, in milliseconds, several times over.
  timeSteps: function(body) {
    var steps = {};
    function time(name, work) {
      var start = Date.now();
      var result = work();
      (steps[name] = steps[name] || []).push(Date.now() - start);
      return result;
    }
    for (var i = 0; i < body.times; i++) {
      var ss = time('open the Sheet', function() { return SpreadsheetApp.getActiveSpreadsheet(); });
      var sheet = time('find the tab', function() { return ss.getSheetByName('Assigned Schedule'); });
      var range = time('find its size', function() { return sheet.getDataRange(); });
      time('getValues', function() { return range.getValues(); });
      time('getDisplayValues', function() { return range.getDisplayValues(); });
      time('Script Property', function() { return PropertiesService.getScriptProperties().getProperty('SHEET_ID'); });
      var cache = CacheService.getScriptCache();
      time('cache put, 90 KB', function() { cache.put('probe', new Array(90001).join('x'), 60); });
      time('cache get, 90 KB', function() { return cache.get('probe'); });
      ['getSchedule', 'getYear', 'getCourseNotes', 'getRequests', 'getRoster'].forEach(function(action) {
        time(action + ' in all', function() { return handleRequest({parameter: {action: action, month: action === 'getCourseNotes' ? '' : 'July', year: '2026'}}); });
      });
    }
    return steps;
  },

  // Runs requests and counts their trips to the Sheet. Each one takes about a fifth of a second, so that is
  // what makes an answer slow. The real Sheet does the work; this only watches.
  countTrips: function(body) {
    var trips = ['getDataRange', 'getValues', 'getDisplayValues', 'getLastRow', 'setValues', 'setNumberFormat', 'appendRow', 'deleteRow', 'deleteRows'];
    var realApp = SpreadsheetApp, counts;
    function watch(object) {
      return new Proxy({}, {get: function(target, name) {
        if (typeof object[name] !== 'function') return object[name];
        return function() {
          var result = object[name].apply(object, arguments);
          var label = name === 'getSheetByName' ? 'open ' + arguments[0] : name;
          if (name === 'getSheetByName' || trips.indexOf(name) >= 0) counts[label] = (counts[label] || 0) + 1;
          return result && typeof result === 'object' && !Array.isArray(result) ? watch(result) : result;
        };
      }});
    }
    try {
      SpreadsheetApp = watch(realApp);
      return body.requests.map(function(request) {
        counts = {};
        handlePost(request);
        return counts;
      });
    } finally {
      SpreadsheetApp = realApp;
    }
  },

  // Holds the save lock, as another save would.
  holdLock: function(body) {
    var lock = LockService.getScriptLock();
    lock.waitLock(5000);
    CacheService.getScriptCache().put('holding', 'yes', 30);
    Utilities.sleep(body.ms);
    lock.releaseLock();
    CacheService.getScriptCache().remove('holding');
    return true;
  },
  isHeld: function() { return CacheService.getScriptCache().get('holding') === 'yes'; },

  // Runs one upload many times, breaking a different write each time, once before and once after
  // that write reaches the Sheet. Reports what the Sheet looked like after each.
  breakEachWrite: function(body) {
    var before = contents_();
    var report = [];
    body.writes.forEach(function(n) {
      ['before', 'after'].forEach(function(when) {
        var reply = withBrokenWrite_(body.request, n, when, false);
        report.push({write: n, when: when, code: reply.code, message: reply.message, unchanged: same_(contents_(), before)});
      });
    });
    return report;
  },

  // Breaks one write and every write after it, so the old rows can't be put back either.
  // Then lets writes work again and presses Undo if the month was left broken.
  breakForGood: function(body) {
    return body.writes.map(function(n) {
      reset_(body.tabs);
      var before = contents_();
      var reply = withBrokenWrite_(body.request, n, 'after', true);
      var result = {write: n, code: reply.code, message: reply.message, monthUnchanged: sameRows_(contents_(), before, body.columns)};
      if (reply.code === 'PARTIAL') {
        result.undo = JSON.parse(handlePost(body.undo).getContent()).status;
        result.undone = sameRows_(contents_(), before, body.columns);
      }
      return result;
    });
  },

  // Runs lists of steps, each from a fresh Sheet. A step names a request, and can break one of its writes, or
  // that write and all later ones (forGood) so the old rows can't be put back.
  runSteps: function(body) {
    return body.runs.map(function(steps) {
      reset_(body.tabs);
      var before = contents_();
      var replies = steps.map(function(step) {
        var request = body.requests[step.request];
        return step.write ? withBrokenWrite_(request, step.write, 'after', step.forGood) : JSON.parse(handlePost(request).getContent());
      });
      var last = replies[replies.length - 1];
      return {replies: replies.map(function(r) { return r.code || r.status; }), restored: last.restored, asBefore: sameRows_(contents_(), before)};
    });
  },

  // Runs the same requests through the script that is live today and through this one.
  // The Sheet is compared after each change and at the end of each run of reads.
  compareWithLive: function(body) {
    function run(handler) {
      reset_(body.tabs);
      type_(body.typed);
      return body.requests.map(function(params, i) {
        var reply = ask_(handler, params);
        var next = body.requests[i + 1];
        if (next && /^get/.test(params.action) && /^get/.test(next.action)) return {reply: reply, tabs: {}};
        var tabs = contents_();
        (tabs.Requests || []).forEach(function(row, i) { if (i) row[3] = isDate(row[3]) ? 'a time' : 'text'; });
        return {reply: reply, tabs: tabs};
      });
    }
    var live = run(liveHandleRequest_());
    var now = run(handleRequest);
    return body.requests.map(function(params, i) {
      return {action: params.action, same: same_(live[i], now[i]), live: same_(live[i], now[i]) ? undefined : live[i], now: same_(live[i], now[i]) ? undefined : now[i]};
    });
  },

  // How Sheets stores text written plainly and through asTypedText.
  textProbe: function(body) {
    var sheet = sheet_().getSheetByName('Test base');
    sheet.clear();
    var range = sheet.getRange(1, 1, body.texts.length, 2);
    range.setValues(body.texts.map(function(text) { return [text, asTypedText(text)]; }));
    SpreadsheetApp.flush();
    var values = range.getValues(), formulas = range.getFormulas();
    sheet.clear();
    return body.texts.map(function(text, i) {
      return {text: text, plain: formulas[i][0] ? 'formula' : typeof values[i][0], kept: values[i][1] === text && !formulas[i][1]};
    });
  }
};

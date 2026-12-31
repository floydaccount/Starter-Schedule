// Reads an .xlsx workbook into plain values. An .xlsx is a zip of XML files, so this needs
// no Google Drive access. Knows nothing about schedules; Parser.js does that.

var MAX_FILE_BYTES = 2 * 1024 * 1024;

// Stops the request with an error the page can show. Only errors made here carry an uploadCode.
function fail(code, message) {
  var err = new Error(message);
  err.uploadCode = code;
  throw err;
}

// base64 file -> [{name, date1904, rows: [{number, cells: [value, ...]}]}]
// Column A is cells[0]. A value is a string or a number; empty cells are undefined.
function readWorkbook(base64) {
  var parts = unzipParts(decodeFile(base64));
  if (!parts.has('xl/workbook.xml')) {
    if (parts.has('xl/workbook.bin')) {
      fail('BAD_FILE', 'That workbook is in the .xlsb format. In Excel choose Save As, pick "Excel Workbook (.xlsx)", and upload the new file.');
    }
    fail('BAD_FILE', 'That file is not an Excel workbook. Please choose the schedule workbook, which ends in .xlsx.');
  }

  try {
    var workbook = readPart(parts, 'xl/workbook.xml');
    var settings = findAll(workbook, 'workbookPr')[0];
    var date1904 = Boolean(settings) && /^(1|true)$/.test(settings.attrs.date1904 || '');
    var targets = {};
    findAll(readPart(parts, 'xl/_rels/workbook.xml.rels'), 'Relationship').forEach(function(rel) {
      var target = rel.attrs.Target;
      targets[rel.attrs.Id] = target.charAt(0) === '/' ? target.slice(1) : 'xl/' + target;
    });
    var strings = parts.has('xl/sharedstrings.xml')
      ? findAll(readPart(parts, 'xl/sharedStrings.xml'), 'si').map(stringText)
      : [];

    return findAll(workbook, 'sheet').map(function(sheet) {
      return {
        name: sheet.attrs.name,
        date1904: date1904,
        rows: readRows(readPart(parts, targets[sheet.attrs.id]), strings)
      };
    });
  } catch (err) {
    if (err.uploadCode) throw err;
    fail('BAD_FILE', 'That workbook could not be read. It may be damaged. Open it in Excel, save it again, and upload the new copy.');
  }
}

function decodeFile(base64) {
  var text = String(base64 || '').replace(/^data:[^,]*,/, '');
  if (!text) fail('BAD_FILE', 'No workbook arrived. Please choose the file again.');
  if (text.length * 3 / 4 > MAX_FILE_BYTES + 2) {
    fail('BAD_FILE', 'That file is over 2 MB, which is much bigger than a schedule workbook. Is it the right file?');
  }
  try {
    return Utilities.base64Decode(text);
  } catch (err) {
    fail('BAD_FILE', 'The workbook did not arrive in one piece. Please choose the file again.');
  }
}

// bytes -> Map of lower-case part name to blob
function unzipParts(bytes) {
  // Old .xls files and password-protected .xlsx files share this container format.
  if (startsWith(bytes, [0xD0, 0xCF, 0x11, 0xE0])) {
    if (containsUtf16(bytes, 'EncryptedPackage')) {
      fail('BAD_FILE', 'That workbook is protected with a password, so it cannot be read. Remove the password in Excel, save it, and upload it again.');
    }
    fail('BAD_FILE', 'That is an older Excel file (.xls). In Excel choose Save As, pick "Excel Workbook (.xlsx)", and upload the new file.');
  }
  if (!startsWith(bytes, [0x50, 0x4B])) {
    fail('BAD_FILE', 'That file is not an Excel workbook. Please choose the schedule workbook, which ends in .xlsx.');
  }

  // A damaged zip can give an error or simply an empty list.
  var blobs = [];
  try {
    blobs = Utilities.unzip(Utilities.newBlob(bytes, 'application/zip', 'workbook.zip'));
  } catch (err) {}
  if (!blobs.length) {
    fail('BAD_FILE', 'That workbook could not be opened. It may be damaged. Open it in Excel, save it again, and upload the new copy.');
  }
  var parts = new Map();
  blobs.forEach(function(blob) {
    parts.set(String(blob.getName()).replace(/\\/g, '/').replace(/^\//, '').toLowerCase(), blob);
  });
  return parts;
}

// Apps Script bytes are signed, so compare the low eight bits.
function startsWith(bytes, signature) {
  return signature.every(function(b, i) { return (bytes[i] & 0xFF) === b; });
}

function containsUtf16(bytes, word) {
  for (var i = 0; i + word.length * 2 <= bytes.length; i += 2) {
    var j = 0;
    while (j < word.length && bytes[i + j * 2] === word.charCodeAt(j) && bytes[i + j * 2 + 1] === 0) j++;
    if (j === word.length) return true;
  }
  return false;
}

function readPart(parts, name) {
  return parseXml(parts.get(name.toLowerCase()).getDataAsString('UTF-8'));
}

// ---------- Sheets ----------

function readRows(sheetXml, strings) {
  var rows = new Map();
  var rowNumber = 0;
  findAll(sheetXml, 'row').forEach(function(row) {
    rowNumber = Number(row.attrs.r) || rowNumber + 1;
    var cells = [];
    var column = -1;
    row.children.forEach(function(cell) {
      if (cell.name !== 'c') return;
      column = cell.attrs.r ? columnIndex(cell.attrs.r) : column + 1;
      var value = cellValue(cell, strings);
      if (value !== undefined) cells[column] = value;
    });
    rows.set(rowNumber, cells);
  });

  // Excel keeps the value of a merged block only in its top cell. Repeat it down the rows,
  // so a note merged across two days counts for both.
  findAll(sheetXml, 'mergeCell').forEach(function(merge) {
    var ends = merge.attrs.ref.split(':');
    var top = rowIndex(ends[0]);
    var bottom = rowIndex(ends[1] || ends[0]);
    var column = columnIndex(ends[0]);
    var value = (rows.get(top) || [])[column];
    if (value === undefined) return;
    for (var r = top + 1; r <= bottom; r++) {
      if (rows.has(r)) rows.get(r)[column] = value;
    }
  });

  return Array.from(rows.keys())
    .sort(function(a, b) { return a - b; })
    .map(function(number) { return {number: number, cells: rows.get(number)}; });
}

function columnIndex(ref) {
  return ref.replace(/[^A-Za-z]/g, '').toUpperCase().split('').reduce(function(total, letter) {
    return total * 26 + letter.charCodeAt(0) - 64;
  }, 0) - 1;
}

function rowIndex(ref) {
  return Number(ref.replace(/\D/g, ''));
}

// Formula cells keep their last result in <v>, so they need no special case.
function cellValue(cell, strings) {
  var type = cell.attrs.t || 'n';
  if (type === 'inlineStr') {
    var inline = findAll(cell, 'is')[0];
    return inline && stringText(inline);
  }
  var v = findAll(cell, 'v')[0];
  if (!v || v.text === '') return undefined;
  if (type === 's') return strings[Number(v.text)];
  if (type === 'n') return Number(v.text);
  return excelText(v.text);
}

// Text of a shared or inline string. Rich text is split into runs; phonetic hints are not text.
function stringText(node) {
  return node.children.map(function(child) {
    if (child.name === 't') return excelText(child.text);
    return child.name === 'rPh' ? '' : stringText(child);
  }).join('');
}

// Excel writes some characters as _x000D_
function excelText(text) {
  return text.replace(/_x([0-9A-Fa-f]{4})_/g, function(all, hex) { return String.fromCharCode(parseInt(hex, 16)); });
}

// ---------- XML ----------
// A small reader instead of XmlService: it is much faster on Apps Script, where every XmlService
// call has a cost, and the tests run the same code that goes live.

// Returns nodes as {name, attrs, children, text}, with namespace prefixes removed.
function parseXml(xml) {
  var root = {name: '', attrs: {}, children: [], text: ''};
  var open = [root];
  var token = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<(\/?)([^\s\/>!?]+)((?:"[^"]*"|'[^']*'|[^"'>])*?)(\/?)>|([^<]+)/g;
  var m;
  while ((m = token.exec(xml))) {
    var parent = open[open.length - 1];
    if (m[1] !== undefined) {
      parent.text += m[1];
    } else if (m[6] !== undefined) {
      parent.text += unescapeXml(m[6]);
    } else if (m[2]) {
      if (open.length < 2 || open.pop().name !== localName(m[3])) throw new Error('XML tags do not match');
    } else if (m[3]) {
      var node = {name: localName(m[3]), attrs: xmlAttributes(m[4]), children: [], text: ''};
      parent.children.push(node);
      if (!m[5]) open.push(node);
    }
  }
  if (open.length !== 1) throw new Error('XML ends too early');
  return root;
}

function localName(name) {
  return name.slice(name.indexOf(':') + 1);
}

function xmlAttributes(text) {
  var attrs = {};
  var pair = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  var m;
  while ((m = pair.exec(text))) {
    if (m[1].indexOf('xmlns') !== 0) attrs[localName(m[1])] = unescapeXml(m[2] === undefined ? m[3] : m[2]);
  }
  return attrs;
}

function unescapeXml(text) {
  var named = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'"};
  return text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi, function(all, hex, dec, name) {
    if (name) return named[name.toLowerCase()];
    return String.fromCodePoint(hex ? parseInt(hex, 16) : Number(dec));
  });
}

// Every node with this name, at any depth, in document order
function findAll(node, name, found) {
  found = found || [];
  node.children.forEach(function(child) {
    if (child.name === name) found.push(child);
    findAll(child, name, found);
  });
  return found;
}

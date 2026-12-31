// Builds small .xlsx files with invented names for the tests.
const zlib = require('zlib');

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function zip(files) {
  const bodies = [], directory = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text), packed = zlib.deflateRawSync(data), nameBytes = Buffer.from(name);
    const common = Buffer.alloc(26);
    common.writeUInt16LE(20, 0);
    common.writeUInt16LE(8, 4);
    common.writeUInt16LE(0x21, 8);
    common.writeUInt32LE(zlib.crc32(data), 10);
    common.writeUInt32LE(packed.length, 14);
    common.writeUInt32LE(data.length, 18);
    common.writeUInt16LE(nameBytes.length, 22);
    const local = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), common, nameBytes, packed]);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(offset, 10);
    directory.push(Buffer.concat([Buffer.from('PK\x01\x02\x14\x00', 'latin1'), common, tail, nameBytes]));
    bodies.push(local);
    offset += local.length;
  }
  const list = Buffer.concat(directory), end = Buffer.alloc(22);
  end.write('PK\x05\x06', 'latin1');
  end.writeUInt16LE(directory.length, 8);
  end.writeUInt16LE(directory.length, 10);
  end.writeUInt32LE(list.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...bodies, list, end]);
}

const escape = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// sheets: [{name, rows: [[cell, ...]], merges: ['E4:E5']}]
// A cell is a string, a number, null, or {rich: ['a', 'b']}, {inline: 'text'} or {formula: 'A1', value: 'text' or 5}.
function makeWorkbook(sheets, {date1904 = false} = {}) {
  const strings = [];
  const shared = xml => strings.push(xml) - 1;
  const cell = (value, ref) => {
    if (value === null || value === undefined) return '';
    if (typeof value === 'number') return `<c r="${ref}"><v>${value}</v></c>`;
    if (value.inline !== undefined) return `<c r="${ref}" t="inlineStr"><is><t>${escape(value.inline)}</t></is></c>`;
    if (value.formula !== undefined) return `<c r="${ref}"${typeof value.value === 'string' ? ' t="str"' : ''}><f>${escape(value.formula)}</f><v>${escape(value.value)}</v></c>`;
    const xml = value.rich
      ? value.rich.map(run => `<r><rPr><b/></rPr><t xml:space="preserve">${escape(run)}</t></r>`).join('') + '<rPh sb="0" eb="1"><t>not text</t></rPh>'
      : `<t xml:space="preserve">${escape(value)}</t>`;
    return `<c r="${ref}" s="1" t="s"><v>${shared(xml)}</v></c>`;
  };
  const files = {'[Content_Types].xml': '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'};
  sheets.forEach((sheet, i) => {
    const rows = sheet.rows.map((row, r) => `<row r="${r + 1}">${row.map((value, c) => cell(value, 'ABCDEFG'[c] + (r + 1))).join('')}</row>`).join('');
    const merges = (sheet.merges || []).map(ref => `<mergeCell ref="${ref}"/>`).join('');
    files[`xl/worksheets/sheet${i + 1}.xml`] = `<?xml version="1.0"?><worksheet xmlns="m"><!-- <row> --><sheetData>${rows}</sheetData>${merges && `<mergeCells>${merges}</mergeCells>`}</worksheet>`;
  });
  files['xl/workbook.xml'] = `<?xml version="1.0"?><workbook xmlns="m" xmlns:r="r"><workbookPr${date1904 ? ' date1904="1"' : ''}/><sheets>${sheets.map((s, i) => `<sheet name="${escape(s.name)}" sheetId="${i + 7}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`;
  files['xl/_rels/workbook.xml.rels'] = `<?xml version="1.0"?><Relationships>${sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`;
  files['xl/sharedStrings.xml'] = `<?xml version="1.0"?><sst>${strings.map(xml => `<si>${xml}</si>`).join('')}</sst>`;
  return zip(files);
}

// One month laid out like the real workbook. days: {14: {links, harbor, notes, weekday, date}} changes
// single days; every other day has Ann A on Links and Ben B on Harbor.
function monthSheet(month, year, days = {}, options = {}) {
  const monthIndex = MONTH_NAMES.indexOf(month);
  const rows = [[options.title === undefined ? `${month} ${year} SCHEDULE` : options.title], ['Resort Course', null, null, 'Member Course'], [null, null, 'Links', 'Harbor', 'Course Notes']];
  const length = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  for (let day = 1; day <= length; day++) {
    const change = days[day] || {};
    if (change.missing) continue;
    // The real date cells often hold the wrong year, so these do too.
    const serial = Date.UTC(year - 1, monthIndex, day) / 864e5 + 25569;
    rows.push([
      change.weekday === undefined ? DAY_NAMES[new Date(Date.UTC(year, monthIndex, day)).getUTCDay()] : change.weekday,
      change.date === undefined ? serial : change.date,
      change.links === undefined ? 'Ann A 7-3' : change.links,
      change.harbor === undefined ? 'Ben B 7-3' : change.harbor,
      change.notes === undefined ? null : change.notes
    ]);
  }
  return {name: options.tab || month, rows: rows.concat(options.extraRows || []), merges: options.merges};
}

module.exports = {makeWorkbook, monthSheet, zip};

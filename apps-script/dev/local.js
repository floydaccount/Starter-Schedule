// Runs the real backend files in Node for the parts that need no Google service:
// reading the workbook, the schedule rules, the starter list and the list of changes.
// Saving, locks and passwords are tested on real Apps Script instead (see README.md).
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const zlib = require('zlib');

const FILES = ['Code.js', 'Xlsx.js', 'Parser.js', 'Upload.js', 'Names.js', 'Month.js', 'DaysOff.js', 'SignIn.js'];

// Stands in for Utilities.unzip. Real Google was compared with this on all three real workbooks.
function unzip(bytes) {
  const buf = Buffer.from(bytes);
  let end = buf.length - 22;
  while (end >= 0 && buf.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) return [];
  const parts = [];
  let at = buf.readUInt32LE(end + 16);
  for (let n = buf.readUInt16LE(end + 10); n > 0; n--) {
    const method = buf.readUInt16LE(at + 10);
    const size = buf.readUInt32LE(at + 20);
    const nameLength = buf.readUInt16LE(at + 28);
    const file = buf.readUInt32LE(at + 42);
    const name = buf.toString('utf8', at + 46, at + 46 + nameLength);
    const start = file + 30 + buf.readUInt16LE(file + 26) + buf.readUInt16LE(file + 28);
    const raw = buf.subarray(start, start + size);
    const data = method ? zlib.inflateRawSync(raw) : raw;
    parts.push({getName: () => name, getDataAsString: () => data.toString('utf8')});
    at += 46 + nameLength + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
  }
  return parts;
}

function loadBackend() {
  const context = vm.createContext({
    console,
    PropertiesService: {getScriptProperties: () => ({getProperties: () => ({})})}, // read while Code.js loads
    Utilities: {
      formatDate: () => '2027-01-02 10:15',
      base64Decode: text => Array.from(new Int8Array(Buffer.from(text, 'base64'))),
      newBlob: bytes => bytes,
      unzip
    }
  });
  FILES.forEach(name => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', name), 'utf8'), context, {filename: name}));
  return context;
}

// The real workbooks and schedules are kept out of Git, beside the main checkout.
function fixturesFolder() {
  const candidates = [process.env.FIXTURES, path.join(__dirname, '../../../../fixtures'), path.join(__dirname, '../../.claude/fixtures')];
  return candidates.find(folder => folder && fs.existsSync(path.join(folder, 'workbook.xlsx'))) || null;
}

// Spellings in the real workbooks that aren't public, with who they are: {"Typed name": {"starter": "Name"}}
function knownNames() {
  const file = fixturesFolder() && path.join(fixturesFolder(), 'known-names.json');
  return file && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
}

module.exports = {loadBackend, fixturesFolder, knownNames};

// The schedule, course notes and day-off requests. What was read last is kept in this browser, so a page can show it
// right away while the newest is read behind it.
import { apiRead } from './backend.js';
import { BACKEND_URL } from './config.js';

export const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
export const COURSES=['Links','Harbor'], SLOTS=['Early','Late'];

var FRESH=60000;   // read again after a minute, so going back and forth is quick but old shifts don't stay
var had={};        // what is in memory, by key: {at, value}
var reading={};    // reads on their way, by key
var generation=0;  // a read that started before a save is out of date when it arrives
var PREFIX='starter-schedule|'+BACKEND_URL.slice(-16)+'|'; // a test script never mixes with the live one

// The newest copy we have, or null: {at, value}. "at" is when it was read
export function known(key){
  if(!had[key]) try { had[key]=JSON.parse(localStorage.getItem(PREFIX+key)); } catch(e){}
  return had[key] || null;
}

export function isReading(key){ return !!reading[key]; }
export function isFresh(key){ return !!known(key) && Date.now()-known(key).at<FRESH; }

// Reads from the website, unless that was done within the last minute
export function fetchNow(key, force){
  if(!force && isFresh(key)) return Promise.resolve(known(key).value);
  if(reading[key] && !force) return reading[key];
  var mine=generation, p=apiRead(paramsFor(key)).then(function(data){
    if(!data || data.status!=='success') throw new Error('could not be read');
    var value=data.entries || data.notes || data.requests || data.starters;
    if(mine===generation) keep(key, value);
    return value;
  });
  reading[key]=p;
  function done(){ if(reading[key]===p) delete reading[key]; }
  p.then(done, done);
  return p;
}

function keep(key, value){
  had[key]={at:Date.now(), value:value};
  try { localStorage.setItem(PREFIX+key, JSON.stringify(had[key])); } catch(e){} // a full or closed store only makes opening slower
}

// Keys: "year|2026", "notes|2026", "requests|2026", "month|2026|December", "roster"
function paramsFor(key){
  var p=key.split('|');
  if(p[0]==='year') return {action:'getYear', year:p[1]};
  if(p[0]==='notes') return {action:'getCourseNotes', year:p[1]};
  if(p[0]==='requests') return {action:'getRequests', year:p[1]}; // {January: {name: [days]}}
  if(p[0]==='month') return {action:'getSchedule', month:p[2], year:p[1]};
  return {action:'getRoster'};
}

// Anything saved, published or undone makes every copy old. The browser still shows it until the new one is there
export function everythingChanged(){
  generation++; reading={};
  for(var k in had) if(had[k]) had[k].at=0;
}

export function sameYearCopy(year, month, entries){ // after a save: put the saved month into the year we have
  var y=known('year|'+year); if(!y) return;
  keep('year|'+year, y.value.filter(function(e){ return e.month!==month; }).concat(entries.map(function(e){ return Object.assign({month:month}, e); })));
}

export function sameNotesCopy(year, month, notes){ // the same for course notes
  var n=known('notes|'+year); if(n) keep('notes|'+year, n.value.filter(function(x){ return x.month!==month; }).concat(notes));
}

export function sameRequestsCopy(year, month, name, days){ // and for the days off of one person
  var all=known('requests|'+year), value=Object.assign({}, all && all.value); value[month]=Object.assign({}, value[month]); value[month][name]=days; keep('requests|'+year, value);
}

// ---- small helpers ----
export function dayOf(e){ return parseInt(String(e.date).split(' ')[1],10); }
export function byDay(entries, month){
  var days={};
  entries.forEach(function(e){ if(e.month===undefined || e.month===month) (days[dayOf(e)]=days[dayOf(e)] || []).push(e); });
  for(var d in days) days[d].sort(inOrder);
  return days;
}
export function inOrder(a,b){ return COURSES.indexOf(a.course)-COURSES.indexOf(b.course) || SLOTS.indexOf(a.slot)-SLOTS.indexOf(b.slot); }
export function dateOf(year, month, day){ return new Date(year, MONTHS.indexOf(month), day); }
export function daysIn(year, month){ return new Date(year, MONTHS.indexOf(month)+1, 0).getDate(); }
export function shiftHours(shift){
  if(!shift) return 0;
  shift = shift.replace(/[^0-9:\-]/g,'').trim();
  var parts = shift.split('-');
  if(parts.length < 2) return 0;
  function toMins(t){
    t = t.replace(':','.');
    var h = parseFloat(t);
    if(isNaN(h)) return 0;
    var hr = Math.floor(h);
    var mn = Math.round((h - hr) * 100);
    return hr * 60 + mn;
  }
  var start = toMins(parts[0]);
  var end = toMins(parts[1]);
  if(end < start) end += 12 * 60;
  var hrs = (end - start) / 60;
  return hrs > 0 && hrs < 16 ? Math.round(hrs) : 0;
}

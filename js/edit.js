// The scheduler's copy of one month: changing shifts and course notes, and saving them. Saving is only possible from the newest copy.
import { apiCall } from './backend.js';
import { COURSES, MONTHS, dayOf, everythingChanged, fetchNow, inOrder, sameNotesCopy, sameYearCopy } from './data.js';

export const copy = { year:0, month:'', there:null, shifts:null, base:'', notes:{}, notesBase:{}, saving:false }; // notes: {"19|Harbor": text}
// there: the month row for row as the script gave it, {shifts, notes}, where only the date became a day number. It goes along with a save, and the
// script saves nothing when the Sheet no longer matches it. "base" and "notesBase" are the same month tidied for the screen, so never send those.
var saved=null; // the last save, for Undo: {year, month, before, after}, in the form of "there"

function text(list){ return list.map(function(e){ return [dayOf(e),e.course,e.slot,e.name,e.shift||''].join('|'); }).sort().join('\n'); }
export function isOpen(year, month){ return !!copy.shifts && copy.year===year && copy.month===month; }
// What differs from the website, one line for each shift: {day, course, slot, was, now}. "was" and "now" are {name, shift} or null
export function changeList(){
  if(!copy.shifts) return [];
  var was=read(copy.base), now=read(text(copy.shifts)), all={};
  Object.keys(was).concat(Object.keys(now)).forEach(function(k){ all[k]=1; });
  return Object.keys(all).filter(function(k){ return JSON.stringify(was[k])!==JSON.stringify(now[k]); }).map(function(k){
    var p=k.split('|'); return {day:Number(p[0]), course:p[1], slot:p[2], was:was[k]||null, now:now[k]||null};
  }).sort(function(a,b){ return a.day-b.day || inOrder(a,b); });
}
function read(lines){
  var out={};
  lines.split('\n').filter(Boolean).forEach(function(l){ var p=l.split('|'); out[p.slice(0,3).join('|')]={name:p[3], shift:p[4]}; });
  return out;
}
function noteMap(list){
  var out={};
  list.forEach(function(n){ var k=Number(n.day)+'|'+n.course, t=String(n.note||'').trim(); if(t && out[k]!==t) out[k]=out[k]?out[k]+'; '+t:t; });
  return out;
}
function changedNotes(){ // the keys
  var all=Object.assign({}, copy.notesBase, copy.notes); return Object.keys(all).filter(function(k){ return (copy.notes[k]||'')!==(copy.notesBase[k]||''); });
}
// The notes that differ from the website: {day, course, was, now}. The same change for both courses is there once, with course ''
export function noteChanges(){
  if(!copy.shifts) return [];
  var list=changedNotes().map(function(k){ var p=k.split('|'); return {day:Number(p[0]), course:p[1], was:copy.notesBase[k]||'', now:copy.notes[k]||''}; });
  var twin=function(a){ return list.find(function(b){ return b!==a && b.day===a.day && b.was===a.was && b.now===a.now; }); };
  return list.filter(function(a){ return !twin(a) || a.course===COURSES[0]; }).map(function(a){ return twin(a)?Object.assign({}, a, {course:''}):a; }).sort(function(a,b){ return a.day-b.day; });
}
export function setNote(day, course, text){ if(text) copy.notes[day+'|'+course]=text; else delete copy.notes[day+'|'+course]; }
export function changes(){ return changeList().length+noteChanges().length; }

// Someone else saved this month: take their version and put these changes on it. Resolves to the ones that clash
export function moveToNew(){
  var mine=changeList(), notes=changedNotes().map(function(k){ return {k:k, was:copy.notesBase[k]||'', now:copy.notes[k]||''}; }), year=copy.year, month=copy.month;
  return openMonth(year, month, true).then(function(){
    var theirs=read(copy.base);
    var clash=notes.filter(function(c){
      var there=copy.notesBase[c.k]||'', p=c.k.split('|'); if(there===c.now) return false;
      c.day=Number(p[0]); c.course=p[1]; c.note=true; c.theirs=there; if(there!==c.was) return true;
      setNote(c.day, c.course, c.now); return false;
    });
    return mine.filter(function(c){
      var there=theirs[[c.day,c.course,c.slot].join('|')]||null;
      if(JSON.stringify(there)===JSON.stringify(c.now)) return false;
      if(JSON.stringify(there)===JSON.stringify(c.was)){ setShift(c.day, c.course, c.slot, c.now?c.now.name:'', c.now?c.now.shift:''); return false; }
      c.theirs=there; return true;
    }).concat(clash);
  });
}

// Always from the website itself, never from what the browser kept
var asked=0; // counts openings, so a slow answer for a month left behind is ignored
export function openMonth(year, month, dropMine){
  var mine=++asked;
  return Promise.all([fetchNow('month|'+year+'|'+month, true), fetchNow('notes|'+year, true)]).then(function(got){
    if(mine!==asked) return null;
    if(!dropMine && isOpen(year,month) && changes()) return copy; // changed while this was on its way: Save compares it again
    copy.saving=false; show(year, month, rows(got, month));
    return copy;
  });
}
function rows(got, month){ // got: the answers of getSchedule and getCourseNotes
  return {shifts:got[0].map(function(e){ return {day:dayOf(e), course:e.course, slot:e.slot, name:e.name, shift:e.shift}; }),
    notes:got[1].filter(function(n){ return n.month===month; }).map(function(n){ return {day:n.day, course:n.course, note:n.note}; })};
}
function dated(month, list){ return list.filter(function(e){ return e.name; }).map(function(e){ return {date:month.substring(0,3)+' '+e.day, course:e.course, slot:e.slot, name:String(e.name), shift:String(e.shift||'')}; }); }
function show(year, month, there){
  copy.year=year; copy.month=month; copy.there=there; copy.shifts=dated(month, there.shifts); copy.base=text(copy.shifts);
  copy.notes=noteMap(there.notes); copy.notesBase=Object.assign({}, copy.notes);
}
// Back to what the website has. Right away from the copy these changes were made on, then openMonth reads the newest
export function discardChanges(){ show(copy.year, copy.month, copy.there); }
export function closeMonth(){ copy.there=null; copy.shifts=null; copy.base=''; copy.notes={}; copy.notesBase={}; }

// name '' leaves the shift open
export function setShift(day, course, slot, name, shift){
  copy.shifts=copy.shifts.filter(function(e){ return !(dayOf(e)===day && e.course===course && e.slot===slot); });
  if(name) copy.shifts.push({date:copy.month.substring(0,3)+' '+day, course:course, slot:slot, name:name, shift:shift||''});
}

// The whole month as it should become: what the website has, with only the changed shifts and notes replaced
function wanted(){
  var mine=changeList(), spots={}, notes={}, spot=function(e){ return [e.day,e.course,e.slot].join('|'); };
  mine.forEach(function(c){ spots[spot(c)]=1; }); changedNotes().forEach(function(k){ notes[k]=1; });
  return {shifts:copy.there.shifts.filter(function(e){ return !spots[spot(e)]; }).concat(mine.filter(function(c){ return c.now; }).map(function(c){ return {day:c.day, course:c.course, slot:c.slot, name:c.now.name, shift:c.now.shift}; })),
    notes:copy.there.notes.filter(function(n){ return !notes[n.day+'|'+n.course]; }).concat(Object.keys(notes).filter(function(k){ return copy.notes[k]; }).map(function(k){ var p=k.split('|'); return {day:Number(p[0]), course:p[1], note:copy.notes[k]}; }))};
}
function same(a, b){ var t=function(x){ return JSON.stringify([x.shifts.map(function(e){ return [e.day,e.course,e.slot,e.name,e.shift].join('|'); }).sort(), x.notes.map(function(n){ return [n.day,n.course,n.note].join('|'); }).sort()]); }; return t(a)===t(b); }

// The script does all of it or nothing. Rejects with the script's .code and .message, or NOT_SENT (nothing was sent) or UNSURE (no answer came back)
function ask(body){
  function fail(code, message){ var e=new Error(message || code); e.code=code; throw e; }
  if(navigator.onLine===false) return Promise.reject(Object.assign(new Error('NOT_SENT'), {code:'NOT_SENT'}));
  return apiCall(body).then(function(data){ if(!data || data.status!=='success') fail(data && data.code || 'UNSURE', data && data.message); return data; }, function(){ fail('UNSURE'); });
}
function everyoneSees(year, month, there){
  everythingChanged(); sameYearCopy(year, month, dated(month, there.shifts));
  sameNotesCopy(year, month, there.notes.map(function(n){ return Object.assign({month:month, year:year}, n); }));
}

// The month's shifts and course notes, in one request. "people" are the new names in it. CHANGED: somebody else saved this month in the
// meantime. After UNSURE the same request can be sent again: the script sees when it is there already
export function saveMonth(people){
  var year=copy.year, month=copy.month, before=copy.there, after=wanted();
  copy.saving=true;
  return ask({action:'saveMonth', year:year, month:month, base:before, shifts:after.shifts, notes:after.notes, newStarters:people}).then(function(){
    copy.saving=false; show(year, month, after); saved={year:year, month:month, before:before, after:after}; everyoneSees(year, month, after);
  }, function(e){ copy.saving=false; throw e; });
}

export function canUndo(){ return !!saved; }
export function forgetSave(){ saved=null; }
// Puts the month back to how it was before the last save. CHANGED: it isn't the month that was saved any more. NO_BACKUP: it was uploaded since
export function undoSave(){
  var s=saved; copy.saving=true;
  return ask({action:'undoMonth', year:s.year, month:s.month, base:s.after}).catch(function(e){
    if(e.code!=='CHANGED' && e.code!=='UNSURE') throw e; // otherwise an earlier try may have arrived, so look
    return Promise.all([fetchNow('month|'+s.year+'|'+s.month, true), fetchNow('notes|'+s.year, true)]).then(function(got){ return same(rows(got, s.month), s.before); }, function(){ return false; }).then(function(back){ if(!back) throw e; });
  }).then(function(){
    copy.saving=false; saved=null; if(isOpen(s.year, s.month)) show(s.year, s.month, s.before); everyoneSees(s.year, s.month, s.before);
  }, function(e){ copy.saving=false; if(e.code==='CHANGED' || e.code==='NO_BACKUP') saved=null; throw e; });
}
export function monthAfter(year, month, by){ var i=year*12+MONTHS.indexOf(month)+by; return {year:Math.floor(i/12), month:MONTHS[((i%12)+12)%12]}; }

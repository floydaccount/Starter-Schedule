// The scheduler's copy of one month: changing shifts and course notes, and saving them. Saving is only possible from the newest copy.
import { apiCall } from './backend.js';
import { COURSES, MONTHS, dayOf, everythingChanged, fetchNow, inOrder, sameNotesCopy, sameYearCopy } from './data.js';

export const copy = { year:0, month:'', shifts:null, base:'', notes:{}, notesBase:{}, saving:false, half:false }; // notes: {"19|Harbor": text}
// half: a save of ours broke off, so the website no longer matches "base"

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
function noteMap(list, month){
  var out={};
  list.forEach(function(n){ var k=Number(n.day)+'|'+n.course, t=String(n.note||'').trim(); if(n.month===month && t && out[k]!==t) out[k]=out[k]?out[k]+'; '+t:t; });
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
    var list=got[0]; if(mine!==asked) return null;
    if(!dropMine && isOpen(year,month) && changes()) return copy; // changed while this was on its way: Save compares it again
    copy.year=year; copy.month=month; copy.saving=false; copy.half=false;
    copy.shifts=list.filter(function(e){ return e.name; }).map(function(e){ return {date:e.date, course:e.course, slot:e.slot, name:String(e.name), shift:String(e.shift||'')}; });
    copy.base=text(copy.shifts); copy.notes=noteMap(got[1],month); copy.notesBase=Object.assign({}, copy.notes);
    return copy;
  });
}
// Back to what the website has. Right away from the copy these changes were made on, then openMonth reads the newest
export function discardChanges(){
  var was=read(copy.base);
  copy.shifts=Object.keys(was).map(function(k){ var p=k.split('|'); return {date:copy.month.substring(0,3)+' '+p[0], course:p[1], slot:p[2], name:was[k].name, shift:was[k].shift}; });
  copy.notes=Object.assign({}, copy.notesBase);
}
export function closeMonth(){ copy.shifts=null; copy.base=''; copy.notes={}; copy.notesBase={}; }

// name '' leaves the shift open
export function setShift(day, course, slot, name, shift){
  copy.shifts=copy.shifts.filter(function(e){ return !(dayOf(e)===day && e.course===course && e.slot===slot); });
  if(name) copy.shifts.push({date:copy.month.substring(0,3)+' '+day, course:course, slot:slot, name:name, shift:shift||''});
}

// Resolves when saved. Rejects with .code: OLD_COPY (nothing was sent), NOT_SENT (nothing was changed), UNSURE (the month may be half saved)
// or NOTES (the shifts are saved, but not every course note). "tell" is called with the number of notes still to go.
export function saveMonth(tell){
  var year=copy.year, month=copy.month, now=copy.shifts.slice().sort(function(a,b){ return dayOf(a)-dayOf(b) || inOrder(a,b); });
  var shifts=copy.half || changeList().length>0, notes=changedNotes();
  function fail(code){ return function(e){ copy.saving=false; if(e && e.code) throw e; var err=new Error(code); err.code=code; throw err; }; }
  copy.saving=true;
  return Promise.all([shifts?fetchNow('month|'+year+'|'+month, true):null, notes.length?fetchNow('notes|'+year, true):null]).catch(fail('NOT_SENT')).then(function(got){
    if(shifts && !copy.half && text(got[0].filter(function(e){ return e.name; }))!==copy.base) fail('OLD_COPY')();
    var there=notes.length?noteMap(got[1],month):{}, theirs=function(k){ return there[k]||''; };
    if(notes.some(function(k){ return theirs(k)!==(copy.notesBase[k]||'') && theirs(k)!==(copy.notes[k]||''); })) fail('OLD_COPY')();
    notes=notes.filter(function(k){ if(theirs(k)!==(copy.notes[k]||'')) return true; copy.notesBase[k]=copy.notes[k]||''; return false; }); // it is there already, so an earlier try did arrive
    return shifts?saveShifts():null;
  }).then(function(){
    // One at a time. Each one replaces the note of that day and course, so sending it again does no harm
    return notes.reduce(function(before, k, i){
      return before.then(function(){
        if(tell) tell(notes.length-i);
        var p=k.split('|'); return apiCall({action:'saveCourseNote', month:month, day:p[0], course:p[1], note:copy.notes[k]||'', year:year}).then(must);
      }).then(function(){ copy.notesBase[k]=copy.notes[k]||''; });
    }, Promise.resolve()).then(keepNotes, function(e){ keepNotes(); fail('NOTES')(e); });
  }).then(function(){ copy.saving=false; });

  function keepNotes(){ if(notes.length){ everythingChanged(); sameNotesCopy(year, month, Object.keys(copy.notesBase).filter(function(k){ return copy.notesBase[k]; }).map(function(k){ var p=k.split('|'); return {month:month, day:Number(p[0]), course:p[1], note:copy.notesBase[k], year:year}; })); } }
  function saveShifts(){
    copy.half=true;
    return apiCall({action:'clearMonth', month:month, year:year}).then(must).catch(fail('UNSURE')).then(function(){
      var parts=[]; for(var i=0;i<now.length;i+=50) parts.push(now.slice(i,i+50));
      return parts.reduce(function(before, part){
        return before.then(function(){ return apiCall({action:'appendEntries', month:month, entries:JSON.stringify(part), year:year}).then(must); });
      }, Promise.resolve()).catch(fail('UNSURE'));
    }).then(function(){
      everythingChanged(); sameYearCopy(year, month, now);
      copy.shifts=now; copy.base=text(now); copy.half=false;
    });
  }
}
function must(data){ if(!data || data.status!=='success') throw new Error('refused'); }
export function monthAfter(year, month, by){ var i=year*12+MONTHS.indexOf(month)+by; return {year:Math.floor(i/12), month:MONTHS[((i%12)+12)%12]}; }

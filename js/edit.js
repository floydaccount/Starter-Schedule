// The scheduler's copy of one month: changing shifts, and saving the whole month. Saving is only possible from the newest copy.
import { apiCall } from './backend.js';
import { MONTHS, dayOf, everythingChanged, fetchNow, inOrder, sameYearCopy } from './data.js';

export const copy = { year:0, month:'', shifts:null, base:'', saving:false, half:false }; // half: a save of ours broke off, so the website no longer matches "base"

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
export function changes(){ return changeList().length; }

// Someone else saved this month: take their version and put these changes on it. Resolves to the ones that clash
export function moveToNew(){
  var mine=changeList(), year=copy.year, month=copy.month;
  return openMonth(year, month, true).then(function(){
    var theirs=read(copy.base);
    return mine.filter(function(c){
      var there=theirs[[c.day,c.course,c.slot].join('|')]||null;
      if(JSON.stringify(there)===JSON.stringify(c.now)) return false;
      if(JSON.stringify(there)===JSON.stringify(c.was)){ setShift(c.day, c.course, c.slot, c.now?c.now.name:'', c.now?c.now.shift:''); return false; }
      c.theirs=there; return true;
    });
  });
}

// Always from the website itself, never from what the browser kept
var asked=0; // counts openings, so a slow answer for a month left behind is ignored
export function openMonth(year, month, dropMine){
  var mine=++asked;
  return fetchNow('month|'+year+'|'+month, true).then(function(list){
    if(mine!==asked) return null;
    if(!dropMine && isOpen(year,month) && changes()) return copy; // changed while this was on its way: Save compares it again
    copy.year=year; copy.month=month; copy.saving=false; copy.half=false;
    copy.shifts=list.filter(function(e){ return e.name; }).map(function(e){ return {date:e.date, course:e.course, slot:e.slot, name:String(e.name), shift:String(e.shift||'')}; });
    copy.base=text(copy.shifts);
    return copy;
  });
}
// Back to what the website has. Right away from the copy these changes were made on, then openMonth reads the newest
export function discardChanges(){
  var was=read(copy.base);
  copy.shifts=Object.keys(was).map(function(k){ var p=k.split('|'); return {date:copy.month.substring(0,3)+' '+p[0], course:p[1], slot:p[2], name:was[k].name, shift:was[k].shift}; });
}
export function closeMonth(){ copy.shifts=null; copy.base=''; }

// name '' leaves the shift open
export function setShift(day, course, slot, name, shift){
  copy.shifts=copy.shifts.filter(function(e){ return !(dayOf(e)===day && e.course===course && e.slot===slot); });
  if(name) copy.shifts.push({date:copy.month.substring(0,3)+' '+day, course:course, slot:slot, name:name, shift:shift||''});
}

// Resolves when saved. Rejects with .code: OLD_COPY (nothing was sent), NOT_SENT (nothing was changed) or UNSURE (the month may be half saved).
export function saveMonth(){
  var year=copy.year, month=copy.month, now=copy.shifts.slice().sort(function(a,b){ return dayOf(a)-dayOf(b) || inOrder(a,b); });
  function fail(code){ return function(e){ copy.saving=false; if(e && e.code) throw e; var err=new Error(code); err.code=code; throw err; }; }
  copy.saving=true;
  return fetchNow('month|'+year+'|'+month, true).catch(fail('NOT_SENT')).then(function(list){
    if(!copy.half && text(list.filter(function(e){ return e.name; }))!==copy.base) fail('OLD_COPY')();
    copy.half=true;
    return apiCall({action:'clearMonth', month:month, year:year}).then(must).catch(fail('UNSURE'));
  }).then(function(){
    var parts=[]; for(var i=0;i<now.length;i+=50) parts.push(now.slice(i,i+50));
    return parts.reduce(function(before, part){
      return before.then(function(){ return apiCall({action:'appendEntries', month:month, entries:JSON.stringify(part), year:year}).then(must); });
    }, Promise.resolve()).catch(fail('UNSURE'));
  }).then(function(){
    everythingChanged(); sameYearCopy(year, month, now);
    copy.shifts=now; copy.base=text(now); copy.saving=false; copy.half=false;
  });
}
function must(data){ if(!data || data.status!=='success') throw new Error('refused'); }
export function monthAfter(year, month, by){ var i=year*12+MONTHS.indexOf(month)+by; return {year:Math.floor(i/12), month:MONTHS[((i%12)+12)%12]}; }

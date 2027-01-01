// Fixing one shift, other hours, someone new, a course note, and the list of what is not saved yet. All are shown in the page's <dialog>.
import { COURSES, SLOTS, dayOf, daysIn } from './data.js';
import { changeList, copy, noteChanges } from './edit.js';
import { esc } from './escape.js';
import { clockText, minutesOf, shiftFrom } from './typing-rules.js';
import { OLD, dayNotes, hours, hoursMap, lately, names, notesOn, offOn, short, usualTimes } from './ui.js';

const at=(day,course,slot)=>copy.shifts.find(e=>dayOf(e)===day && e.course===course && e.slot===slot);
export const othersThatDay=(p,name)=>copy.shifts.filter(e=>e.name===name && dayOf(e)===p.day && !(e.course===p.course && e.slot===p.slot));
const say=x=>x?x.name+' '+x.shift:'open';

// p: {day, course, slot}. Without a course it is the first empty shift of the day
export function fixForm(p){
  const y=copy.year, m=copy.month;
  if(!p.course) COURSES.forEach(c=>SLOTS.forEach(s=>{ if(!p.course && !at(p.day,c,s)) Object.assign(p,{course:c, slot:s}); }));
  const e=at(p.day,p.course,p.slot), map=hoursMap(y,true), c=n=>(map[n]||{})[m], off=offOn(y,m,p.day), times=usualTimes(p), time=e?e.shift:times[0];
  const everyone=[...new Set(names().concat(copy.shifts.map(x=>x.name)))].sort(), left=new Set(everyone), near=lately();
  const group=(label,keep,extra)=>{
    const list=everyone.filter(n=>left.has(n) && keep(n)); list.forEach(n=>left.delete(n)); if(extra===hours) list.sort((a,b)=>c(a).h-c(b).h || a.localeCompare(b));
    return list.length?`<optgroup label="${esc(label)}"${label===OLD?' class="old"':''}>${list.map(n=>`<option value="${esc(n)}"${e && e.name===n?' selected':''}>${esc(n+(extra?', '+(extra===hours?hours(c(n)):extra(n)):''))}</option>`).join('')}</optgroup>`:'';
  };
  const asked=group('Asked for the day off',n=>off.includes(n)), busy=group('Working that day',n=>othersThatDay(p,n).length,n=>othersThatDay(p,n).map(x=>x.course+' '+x.slot).join(' and ')), free=group('Free, fewest hours first',n=>c(n),hours), old=group(OLD,n=>!near.has(n)), none=group('Free, no hours in '+m,()=>true);
  return `<form id="fix-form" data-day="${p.day}"><h2>${esc(short(y,m,p.day))}</h2>
  <label>Shift <select id="fix-slot">${COURSES.map(k=>SLOTS.map(s=>`<option value="${k}|${s}"${k===p.course && s===p.slot?' selected':''}>${k} ${s}</option>`).join('')).join('')}</select></label>
  <label>Starter <select id="fix-who"><option value="">Open, nobody yet</option>${free+none+asked+busy+old}<option id="fix-someone" value="">Someone not listed…</option></select></label>
  <label id="fix-new-row" hidden>Name <input id="fix-new" autocomplete="off"></label>
  <label id="fix-both-row" class="tick" hidden><input type="checkbox" id="fix-both"> <span id="fix-both-say"></span></label>
  <label id="fix-time-row">Time <select id="fix-time">${[...new Set([time].concat(times))].filter(Boolean).map(t=>`<option value="${esc(t)}"${t===time?' selected':''}>${esc(t)}</option>`).join('')}<option id="fix-another" value="">Another time…</option></select></label>
  <div id="fix-other-row" hidden>${hoursRows(time)}</div>
  <p id="fix-say" role="alert"></p><div class="buttons"><button class="btn">Done</button><button type="button" class="btn plain" data-act="closeAsk">Cancel</button></div></form>`;
}

// Two lists on the half hour, so only hours that exist can be chosen
function hoursRows(shift){ const [from,to]=minutesOf(shift) || [420,900]; return `<label>Starts <select id="from">${halfHours(300,1080,from)}</select></label><label>Ends <select id="to">${halfHours(from+60,1320,to)}</select></label>`; }
const halfHours=(from,to,at)=>{ let h=''; for(let m=from;m<=to;m+=30) h+=`<option value="${m}"${m===at?' selected':''}>${clockText(m)}</option>`; return h; };
export function moveEnd(){ // a later start moves the end along, so the shift stays as long as it was
  const from=document.getElementById('from'), to=document.getElementById('to'), was=Number(from.dataset.was || from.querySelector('[selected]').value), now=Number(from.value);
  to.innerHTML=halfHours(now+60,1320,Math.min(1320,Number(to.value)+now-was)); from.dataset.was=now;
}
export const chosenHours=()=>shiftFrom(Number(document.getElementById('from').value), Number(document.getElementById('to').value));
const where=p=>esc(short(copy.year,copy.month,p.day)+', '+p.course+' '+p.slot);
export function hoursForm(p){ const e=at(p.day,p.course,p.slot); return `<form id="hours-form" class="ask"><h2>Hours for ${esc(e.name)}</h2><p>${where(p)}</p>${hoursRows(e.shift)}<div class="buttons"><button class="btn">Done</button><button type="button" class="btn plain" data-act="closeAsk">Cancel</button></div></form>`; }
export function newForm(p){ return `<form id="new-form" class="ask"><h2>Add someone new</h2><p>${where(p)}</p><label>Name <input id="new-name" autocomplete="off" maxlength="30"></label><p id="new-say" role="alert"></p><div class="buttons"><button class="btn">Add</button><button type="button" class="btn plain" data-act="closeAsk">Cancel</button></div></form>`; }
export function nearForm(name, near){ return `<h2>Is ${esc(name)} someone new?</h2><p>Already in the list: ${esc(near.join(', '))}.</p>${near.map(n=>`<button class="btn" data-act="useName" data-name="${esc(n)}">Use ${esc(n)}</button>`).join('')}<button class="btn plain" data-act="useName" data-name="${esc(name)}">${esc(name)} is someone new</button><button class="btn plain" data-act="closeAsk">Cancel</button>`; }

// The note of one day. On a computer notes are typed in the sheet, this is for a phone
export function noteForm(day){
  const y=copy.year, m=copy.month, all=dayNotes(notesOn(y,m,day,true)), one=all[0] || {text:'', course:''}, had=all.length?one.course || 'both':'';
  return `<form id="note-form" class="ask" data-had="${esc(had)}"><h2>Course note</h2><label>Day <select id="note-day">${Array.from({length:daysIn(y,m)},(_,i)=>`<option value="${i+1}"${i+1===day?' selected':''}>${esc(short(y,m,i+1))}</option>`).join('')}</select></label>
  <label>Course <select id="note-course">${['',...COURSES].map(c=>`<option value="${c}"${c===one.course?' selected':''}>${c || 'Both'}</option>`).join('')}</select></label><label>Note <input id="note-text" value="${esc(one.text)}" maxlength="80" autocomplete="off"></label>
  <p id="note-say" role="alert"></p><div class="buttons"><button class="btn">Done</button><button type="button" class="btn plain" data-act="closeAsk">Cancel</button></div></form>`;
}

export function changesForm(){
  const y=copy.year, m=copy.month;
  return '<h2>Not saved yet</h2>'+(changeList().map(c=>`<div class="change"><p><b>${esc(short(y,m,c.day)+', '+c.course+' '+c.slot)}</b><br>${esc(say(c.was))} → <b>${esc(say(c.now))}</b></p><button class="btn plain" data-act="putBack" data-day="${c.day}" data-course="${c.course}" data-slot="${c.slot}">Put back</button></div>`).concat(noteChanges().map(c=>`<div class="change"><p><b>${esc(short(y,m,c.day)+', '+(c.course?c.course+' note':'note for both'))}</b><br>${esc(c.was || 'none')} → <b>${esc(c.now || 'none')}</b></p><button class="btn plain" data-act="putNote" data-day="${c.day}" data-course="${c.course}">Put back</button></div>`)).join('')||'<p>Nothing is waiting.</p>')+'<div class="buttons"><button class="btn" data-act="closeAsk">Close</button></div>';
}
